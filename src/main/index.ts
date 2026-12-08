import { app, BrowserWindow, ipcMain, dialog, shell, session } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { FluxoDatabase } from './db/database';
import { LibraryManager } from './library/LibraryManager';
import { AnalysisPipeline } from './analysis/AnalysisPipeline';
import { StemSeparationManager } from './stems/StemSeparationManager';
import { FFmpegEncoder } from './export/FFmpegEncoder';
import { YouTubeAudioExtractorProvider } from './sources/YouTubeAudioExtractorProvider';

// Hardware acceleration and Chromium configuration for older GPUs & silencing device polling
// 1. Force Direct3D 11 backend for ANGLE: GT 730 / Kepler / Fermi GPUs do not support D3D12 Tier 2 resource binding
app.commandLine.appendSwitch('use-angle', 'd3d11');
// 2. Disable WebBluetooth scanning: avoids repetitive WinRT "Getting Default Adapter failed" logs when no BT adapter is present
app.commandLine.appendSwitch('disable-features', 'WebBluetooth');

let mainWindow: BrowserWindow | null = null;
let activeEncoder: FFmpegEncoder | null = null;

// Determine environment paths
const isDev = !app.isPackaged;
const PRELOAD_PATH = path.join(__dirname, '../preload/index.js');

function checkTool(command: string): boolean {
  try {
    execSync(command, { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 840,
    minWidth: 1024,
    minHeight: 680,
    title: 'Fluxo — Dual-Deck DJ Audio Engine',
    backgroundColor: '#080809',
    frame: false, // Custom sleek hardware header
    webPreferences: {
      preload: PRELOAD_PATH,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false, // Required for custom preload IPC access
      webSecurity: true,
      webviewTag: true
    }
  });

  // Load dev server URL or production index.html
  if (isDev && process.env['VITE_DEV_SERVER_URL']) {
    mainWindow.loadURL(process.env['VITE_DEV_SERVER_URL']);
    if (process.env['OPEN_DEVTOOLS'] === '1') {
      mainWindow.webContents.openDevTools({ mode: 'detach' });
    }
  } else {
    mainWindow.loadFile(path.join(__dirname, '../../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Window control IPC handlers
ipcMain.handle('window:minimize', () => {
  mainWindow?.minimize();
});

ipcMain.handle('window:maximize', () => {
  if (mainWindow?.isMaximized()) {
    mainWindow.unmaximize();
  } else {
    mainWindow?.maximize();
  }
});

ipcMain.handle('window:close', () => {
  mainWindow?.close();
});

// Platform and environment inspection
ipcMain.handle('system:get-platform-info', async () => {
  const ffmpegAvailable = FFmpegEncoder.isAvailable();
  const pythonAvailable = checkTool('py --version') || checkTool('python --version');

  return {
    platform: process.platform,
    version: app.getVersion(),
    ffmpegAvailable,
    pythonAvailable
  };
});

// File dialog handlers
ipcMain.handle('dialog:select-music-dir', async () => {
  if (!mainWindow) return null;
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory'],
    title: 'Select Music Folder to Import'
  });
  if (result.canceled || result.filePaths.length === 0) {
    return null;
  }
  return result.filePaths[0];
});

ipcMain.handle('dialog:open-audio-files', async () => {
  if (!mainWindow) return [];
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile', 'multiSelections'],
    title: 'Select Audio Files',
    filters: [
      { name: 'Audio Files', extensions: ['mp3', 'wav', 'flac', 'm4a', 'aac', 'ogg', 'opus'] }
    ]
  });
  if (result.canceled) return [];
  return result.filePaths;
});

// Audio binary file reader for local playback
ipcMain.handle('audio:read-file', async (_event, filePath: string) => {
  if (!fs.existsSync(filePath)) {
    // If it was a cached track whose file was deleted/purged, cleanly prune from DB
    try {
      const track = database.getTrackByPath(filePath);
      if (track) {
        database.deleteTrack(track.id);
        mainWindow?.webContents.send('library:tracks-updated');
      }
    } catch {}
    throw new Error(`File not found: ${filePath}`);
  }
  const buffer = await fs.promises.readFile(filePath);
  return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
});

// Database & Library Management
const dbPath = path.join(app.getPath('userData'), 'fluxo.sqlite');
const coversDir = path.join(app.getPath('userData'), 'covers');
const database = new FluxoDatabase({ dbPath });
const libraryManager = new LibraryManager(database, coversDir);

ipcMain.handle('library:get-tracks', async () => {
  try {
    youtubeProvider.syncCacheToDatabase();
  } catch {}
  return libraryManager.getDatabase().getAllTracks();
});

ipcMain.handle('library:scan-directory', async (_event, dirPath: string) => {
  return libraryManager.scanDirectory(dirPath, (progress) => {
    mainWindow?.webContents.send('library:scan-progress', progress);
  });
});

ipcMain.handle('library:import-files', async (_event, filePaths: string[]) => {
  return libraryManager.importFiles(filePaths, (progress) => {
    mainWindow?.webContents.send('library:scan-progress', progress);
  });
});

ipcMain.handle('library:delete-track', async (_event, trackId: string) => {
  return libraryManager.deleteTrack(trackId);
});

ipcMain.handle('library:search-tracks', async (_event, query: string) => {
  return libraryManager.searchTracks(query);
});

// Audio Analysis Pipeline
const peaksDir = path.join(app.getPath('userData'), 'peaks');
const analysisPipeline = new AnalysisPipeline(database, { peaksCacheDir: peaksDir });

ipcMain.handle('analysis:get', async (_event, trackId: string) => {
  return database.getAnalysis(trackId);
});

ipcMain.handle(
  'analysis:analyze-pcm',
  async (_event, trackId: string, channelData: Float32Array, sampleRate: number) => {
    const track = database.getTrackById(trackId);
    if (!track) {
      throw new Error(`Track ${trackId} not found in database`);
    }
    return analysisPipeline.analyzeTrack(track, channelData, sampleRate);
  }
);

// Stem Separation Manager (Phase 10)
const stemsCacheDir = path.join(app.getPath('userData'), 'media_cache', 'stems');
const stemManager = new StemSeparationManager({ cacheDir: stemsCacheDir });

// Play History & Feedback Operations
ipcMain.handle('history:record-play', async (_event, entry: any) => {
  return database.recordPlayEvent(entry);
});

ipcMain.handle('history:get-feedback-stats', async (_event, trackId: string) => {
  return database.getTrackFeedbackStats(trackId);
});

ipcMain.handle('history:get-artist-affinity', async (_event, artist: string) => {
  return database.getArtistAffinity(artist);
});

// Cue Points Operations (Phase 10)
ipcMain.handle('cue:save', async (_event, cue: any) => {
  return database.saveCuePoint(cue);
});

ipcMain.handle('cue:get', async (_event, trackId: string) => {
  return database.getCuePoints(trackId);
});

ipcMain.handle('cue:delete', async (_event, cueId: string) => {
  return database.deleteCuePoint(cueId);
});

// Stem Separation & Caching Operations (Phase 10)
ipcMain.handle(
  'stems:separate',
  async (_event, trackId: string, filePath: string, sampleRate?: number, duration?: number) => {
    return stemManager.separateStems(trackId, filePath, sampleRate, duration);
  }
);

ipcMain.handle('stems:get-cache-stats', async () => {
  return stemManager.getCacheStats();
});

ipcMain.handle('stems:clear-cache', async () => {
  return stemManager.clearCache();
});

// Mix Creator & Project Persistence (Phase 11)
ipcMain.handle('project:save', async (_event, project: any, customPath?: string) => {
  try {
    let savePath = customPath;
    if (!savePath && mainWindow) {
      const result = await dialog.showSaveDialog(mainWindow, {
        title: 'Save Fluxo Project',
        defaultPath: `${project.name || 'Untitled'}.fluxo`,
        filters: [{ name: 'Fluxo Project (*.fluxo)', extensions: ['fluxo'] }]
      });
      if (result.canceled || !result.filePath) {
        return { success: false, error: 'Save was cancelled.' };
      }
      savePath = result.filePath;
    }
    if (!savePath) return { success: false, error: 'No save path specified.' };
    fs.writeFileSync(savePath, JSON.stringify(project, null, 2), 'utf-8');
    return { success: true, filePath: savePath };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
});

ipcMain.handle('project:load', async (_event, customPath?: string) => {
  try {
    let loadPath = customPath;
    if (!loadPath && mainWindow) {
      const result = await dialog.showOpenDialog(mainWindow, {
        title: 'Open Fluxo Project',
        filters: [{ name: 'Fluxo Project (*.fluxo)', extensions: ['fluxo'] }],
        properties: ['openFile']
      });
      if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
        return { success: false, error: 'Open was cancelled.' };
      }
      loadPath = result.filePaths[0];
    }
    if (!loadPath) return { success: false, error: 'No load path specified.' };
    const raw = fs.readFileSync(loadPath, 'utf-8');
    const project = JSON.parse(raw);
    return { success: true, project };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
});

ipcMain.handle('project:select-save-path', async (_event, defaultName = 'Untitled') => {
  if (!mainWindow) return null;
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Select Project File Location',
    defaultPath: `${defaultName}.fluxo`,
    filters: [{ name: 'Fluxo Project (*.fluxo)', extensions: ['fluxo'] }]
  });
  return result.canceled ? null : result.filePath;
});

ipcMain.handle('export:select-audio-path', async (_event, defaultName = 'Fluxo_Mix', format = 'mp3') => {
  if (!mainWindow) return null;
  const ext = format === 'wav' ? 'wav' : format === 'flac' ? 'flac' : 'mp3';
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Export Rendered Mix Audio',
    defaultPath: `${defaultName}.${ext}`,
    filters: [{ name: `${format.toUpperCase()} Audio (*.${ext})`, extensions: [ext] }]
  });
  return result.canceled ? null : result.filePath;
});

ipcMain.handle('export:encode-audio', async (_event, request: any) => {
  const encoder = new FFmpegEncoder();
  activeEncoder = encoder;
  try {
    const res = await encoder.encode(request);
    activeEncoder = null;
    return res;
  } catch (err) {
    activeEncoder = null;
    return {
      success: false,
      outputPath: request.outputPath,
      duration: 0,
      fileSize: 0,
      error: err instanceof Error ? err.message : String(err)
    };
  }
});

ipcMain.handle('export:cancel', async () => {
  if (activeEncoder) {
    activeEncoder.cancel();
    activeEncoder = null;
  }
});

ipcMain.handle('shell:show-item-in-folder', async (_event, fullPath: string) => {
  if (fs.existsSync(fullPath)) {
    shell.showItemInFolder(fullPath);
  }
});

// YouTube Audio Extraction & Streaming (Phase 12)
const YT_SESSION_PARTITION = 'persist:youtube_session';
const CHROME_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const GOOGLE_AUTH_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0';

const youtubeCacheDir = path.join(app.getPath('userData'), 'media_cache', 'youtube');
const youtubeCookiesPath = path.join(youtubeCacheDir, 'youtube_cookies.txt');

const youtubeProvider = new YouTubeAudioExtractorProvider({
  cacheDir: youtubeCacheDir,
  database,
  cookiesFilePath: fs.existsSync(youtubeCookiesPath) ? youtubeCookiesPath : undefined
});

// Immediately sync any existing cached YouTube audio tracks into SQLite library
try {
  youtubeProvider.syncCacheToDatabase();
} catch (err) {
  console.warn('Failed to sync existing YouTube cache to database on startup:', err);
}

// Netscape Cookie Exporter for yt-dlp authentication
async function syncYouTubeCookiesToFile(sessionObj: Electron.Session, filePath: string): Promise<boolean> {
  try {
    const ytCookies = await sessionObj.cookies.get({ domain: '.youtube.com' });
    const gCookies = await sessionObj.cookies.get({ domain: '.google.com' });
    const allCookies = [...ytCookies, ...gCookies];

    if (allCookies.length === 0) {
      if (fs.existsSync(filePath)) {
        try { fs.unlinkSync(filePath); } catch {}
      }
      return false;
    }

    let content = '# Netscape HTTP Cookie File\n# Generated by Fluxo for YouTube/Google session persistence\n\n';
    for (const c of allCookies) {
      const domain = c.domain?.startsWith('.') ? c.domain : `.${c.domain || 'youtube.com'}`;
      const flag = domain.startsWith('.') ? 'TRUE' : 'FALSE';
      const pathStr = c.path || '/';
      const secure = c.secure ? 'TRUE' : 'FALSE';
      const expiry = Math.floor(c.expirationDate || Date.now() / 1000 + 86400 * 365);
      content += `${domain}\t${flag}\t${pathStr}\t${secure}\t${expiry}\t${c.name}\t${c.value}\n`;
    }

    fs.writeFileSync(filePath, content, 'utf-8');
    return true;
  } catch (err) {
    console.warn('Failed to sync cookies to Netscape format:', err);
    return false;
  }
}

ipcMain.handle('youtube:search', async (_event, query: string, limit?: number) => {
  return youtubeProvider.search(query, limit);
});

ipcMain.handle('youtube:extract', async (_event, identifier: string) => {
  const track = await youtubeProvider.extractAudio(identifier);
  if (track) {
    try {
      database.upsertTrack(track);
    } catch {}
    mainWindow?.webContents.send('library:track-added', track);
  }
  return track;
});

ipcMain.handle('youtube:get-cached-tracks', async () => {
  return youtubeProvider.getCachedTracks();
});

ipcMain.handle('youtube:get-cache-stats', async () => {
  return youtubeProvider.getCacheStats();
});

ipcMain.handle('youtube:clear-cache', async () => {
  const result = await youtubeProvider.clearCache();
  mainWindow?.webContents.send('library:tracks-updated');
  return result;
});

// Playlist & Album Batch Download & YouTube Login Handlers
const activePlaylistDownloads = new Map<string, { cancelled: boolean }>();

ipcMain.handle('youtube:fetch-playlist', async (_event, urlOrId: string) => {
  return youtubeProvider.fetchPlaylistInfo(urlOrId);
});

ipcMain.handle('youtube:download-playlist', async (_event, urlOrId: string) => {
  const cancelToken = { cancelled: false };
  activePlaylistDownloads.set(urlOrId, cancelToken);

  try {
    const result = await youtubeProvider.downloadPlaylist(
      urlOrId,
      (progress) => {
        mainWindow?.webContents.send('youtube:playlist-progress', progress);
      },
      cancelToken
    );

    // Ensure all downloaded tracks are immediately notified to renderer
    if (result.tracks && result.tracks.length > 0) {
      for (const t of result.tracks) {
        mainWindow?.webContents.send('library:track-added', t);
      }
    }
    return result;
  } finally {
    activePlaylistDownloads.delete(urlOrId);
  }
});

ipcMain.handle('youtube:cancel-playlist-download', async (_event, playlistId: string) => {
  for (const [key, token] of activePlaylistDownloads.entries()) {
    if (key.includes(playlistId) || playlistId === 'all') {
      token.cancelled = true;
    }
  }
});

ipcMain.handle('youtube:get-login-status', async () => {
  const ytSession = session.fromPartition(YT_SESSION_PARTITION);
  const cookies = await ytSession.cookies.get({ domain: '.youtube.com' });
  const hasAuthCookie = cookies.some((c) =>
    ['LOGIN_INFO', 'SID', 'HSID', 'SSID', 'APISID', 'SAPISID'].includes(c.name)
  );

  if (hasAuthCookie) {
    await syncYouTubeCookiesToFile(ytSession, youtubeCookiesPath);
    youtubeProvider.setCookiesFilePath(youtubeCookiesPath);
  }
  return { isLoggedIn: hasAuthCookie };
});

ipcMain.handle('youtube:logout', async () => {
  const ytSession = session.fromPartition(YT_SESSION_PARTITION);
  await ytSession.clearStorageData({
    storages: ['cookies', 'localstorage', 'indexdb', 'serviceworkers', 'cachestorage']
  });
  if (fs.existsSync(youtubeCookiesPath)) {
    try { fs.unlinkSync(youtubeCookiesPath); } catch {}
  }
  youtubeProvider.setCookiesFilePath(undefined);
  return { success: true };
});

ipcMain.handle('youtube:clear-login-rejections', async () => {
  const ytSession = session.fromPartition(YT_SESSION_PARTITION);
  try {
    await ytSession.clearStorageData({
      origin: 'https://accounts.google.com',
      storages: ['cookies', 'localstorage', 'cachestorage']
    });
  } catch (err) {
    console.warn('Failed to clear Google rejection storage:', err);
  }
  return { success: true };
});

let ytLoginWindow: BrowserWindow | null = null;

ipcMain.handle('youtube:open-login-window', async () => {
  if (ytLoginWindow && !ytLoginWindow.isDestroyed()) {
    ytLoginWindow.focus();
    return { success: true };
  }

  const ytSession = session.fromPartition(YT_SESSION_PARTITION);

  // Clear any existing rejection markers on accounts.google.com so login starts clean
  try {
    await ytSession.clearStorageData({
      origin: 'https://accounts.google.com',
      storages: ['cookies', 'localstorage', 'cachestorage']
    });
  } catch {}

  ytLoginWindow = new BrowserWindow({
    width: 540,
    height: 720,
    title: 'Sign In — Google / YouTube',
    autoHideMenuBar: true,
    parent: mainWindow || undefined,
    modal: false,
    backgroundColor: '#0F172A',
    webPreferences: {
      partition: YT_SESSION_PARTITION,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  ytLoginWindow.webContents.setUserAgent(GOOGLE_AUTH_USER_AGENT);

  const checkRedirectAndAuth = async (url: string) => {
    if (
      (url.includes('youtube.com') || url.includes('music.youtube.com')) &&
      !url.includes('accounts.google.com') &&
      !url.includes('signin')
    ) {
      const cookies = await ytSession.cookies.get({ domain: '.youtube.com' });
      const hasAuthCookie = cookies.some((c) =>
        ['LOGIN_INFO', 'SID', 'HSID', 'SSID', 'APISID', 'SAPISID'].includes(c.name)
      );

      if (hasAuthCookie) {
        await syncYouTubeCookiesToFile(ytSession, youtubeCookiesPath);
        youtubeProvider.setCookiesFilePath(youtubeCookiesPath);
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('youtube:login-status-changed', { isLoggedIn: true });
        }
        if (ytLoginWindow && !ytLoginWindow.isDestroyed()) {
          ytLoginWindow.close();
          ytLoginWindow = null;
        }
      }
    }
  };

  ytLoginWindow.webContents.on('did-navigate', (_event, url) => {
    checkRedirectAndAuth(url);
  });
  ytLoginWindow.webContents.on('did-navigate-in-page', (_event, url) => {
    checkRedirectAndAuth(url);
  });

  ytLoginWindow.webContents.on('dom-ready', () => {
    const currentUrl = ytLoginWindow?.webContents.getURL() || '';
    if (currentUrl.includes('accounts.google.com') || currentUrl.includes('accounts.youtube.com')) {
      ytLoginWindow?.webContents.executeJavaScript(`
        try {
          delete Object.getPrototypeOf(navigator).webdriver;
          Object.defineProperty(navigator, 'webdriver', { get: () => false });
        } catch(e) {}
        try {
          delete Object.getPrototypeOf(navigator).userAgentData;
          Object.defineProperty(navigator, 'userAgentData', { get: () => undefined });
        } catch(e) {}
      `).catch(() => {});
    }
  });

  ytLoginWindow.on('closed', async () => {
    ytLoginWindow = null;
    const cookies = await ytSession.cookies.get({ domain: '.youtube.com' });
    const hasAuthCookie = cookies.some((c) =>
      ['LOGIN_INFO', 'SID', 'HSID', 'SSID', 'APISID', 'SAPISID'].includes(c.name)
    );
    if (hasAuthCookie) {
      await syncYouTubeCookiesToFile(ytSession, youtubeCookiesPath);
      youtubeProvider.setCookiesFilePath(youtubeCookiesPath);
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('youtube:login-status-changed', { isLoggedIn: true });
      }
    }
  });

  await ytLoginWindow.loadURL(
    'https://accounts.google.com/ServiceLogin?service=youtube&continue=https%3A%2F%2Fwww.youtube.com'
  );

  return { success: true };
});

// App lifecycle
app.whenReady().then(() => {
  // Strip Electron and Fluxo tokens from global fallback UA so it never leaks
  app.userAgentFallback = CHROME_USER_AGENT;

  // Configure persistent YouTube embed session & clean modern User-Agent
  const ytSession = session.fromPartition(YT_SESSION_PARTITION);
  ytSession.setUserAgent(CHROME_USER_AGENT);

  // Intercept and sanitize headers for YouTube and Google
  ytSession.webRequest.onBeforeSendHeaders(
    { urls: ['*://*.google.com/*', '*://*.youtube.com/*'] },
    (details, callback) => {
      const url = details.url.toLowerCase();
      const isGoogleAuth =
        url.includes('accounts.google.com') ||
        url.includes('accounts.youtube.com') ||
        url.includes('myaccount.google.com') ||
        url.includes('oauth2.googleapis.com');

      if (isGoogleAuth) {
        // Set Gecko/Firefox User Agent to bypass Chromium embedded botguard blocks
        details.requestHeaders['User-Agent'] = GOOGLE_AUTH_USER_AGENT;
        // Strip all sec-ch-ua headers so Google does not detect Blink signature
        for (const key of Object.keys(details.requestHeaders)) {
          if (key.toLowerCase().startsWith('sec-ch-ua')) {
            delete details.requestHeaders[key];
          }
        }
      } else {
        // For YouTube web browsing and streaming, ensure clean Chrome UA without Electron tokens
        if (!details.requestHeaders['User-Agent'] || details.requestHeaders['User-Agent'].includes('Electron')) {
          details.requestHeaders['User-Agent'] = CHROME_USER_AGENT;
        }
      }

      callback({ cancel: false, requestHeaders: details.requestHeaders });
    }
  );

  // Detect and auto-prune rejection cookies if user lands on Google's rejected endpoint
  ytSession.webRequest.onCompleted(
    { urls: ['https://accounts.google.com/*'] },
    async (details) => {
      if (details.url.includes('/signin/rejected')) {
        console.warn('Encountered Google sign-in rejected endpoint, clearing rejection markers...');
        await ytSession.clearStorageData({
          origin: 'https://accounts.google.com',
          storages: ['cookies', 'cachestorage']
        });
      }
    }
  );

  // Sync cookies initially if present
  syncYouTubeCookiesToFile(ytSession, youtubeCookiesPath)
    .then((hasCookies) => {
      if (hasCookies) {
        youtubeProvider.setCookiesFilePath(youtubeCookiesPath);
      }
    })
    .catch(() => {});

  // Handle Google OAuth/sign-in popups and webviews within the same persistent partition
  app.on('web-contents-created', (_event, contents) => {
    const updateContentsUA = (targetUrl: string) => {
      if (
        targetUrl.includes('accounts.google.com') ||
        targetUrl.includes('accounts.youtube.com') ||
        targetUrl.includes('myaccount.google.com')
      ) {
        contents.setUserAgent(GOOGLE_AUTH_USER_AGENT);
      } else {
        contents.setUserAgent(CHROME_USER_AGENT);
      }
    };

    contents.on('will-navigate', (_e, navUrl) => updateContentsUA(navUrl));
    contents.on('did-start-navigation', (_e, navUrl) => updateContentsUA(navUrl));

    contents.on('dom-ready', () => {
      const currentUrl = contents.getURL();
      if (currentUrl.includes('accounts.google.com') || currentUrl.includes('accounts.youtube.com')) {
        contents.executeJavaScript(`
          try {
            delete Object.getPrototypeOf(navigator).webdriver;
            Object.defineProperty(navigator, 'webdriver', { get: () => false });
          } catch(e) {}
          try {
            delete Object.getPrototypeOf(navigator).userAgentData;
            Object.defineProperty(navigator, 'userAgentData', { get: () => undefined });
          } catch(e) {}
        `).catch(() => {});
      }
    });

    if (contents.getType() === 'webview') {
      contents.setWindowOpenHandler((_details) => {
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            width: 520,
            height: 700,
            autoHideMenuBar: true,
            title: 'Sign In — Google / YouTube',
            webPreferences: {
              partition: YT_SESSION_PARTITION,
              sandbox: true
            }
          }
        };
      });
    }
  });

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
