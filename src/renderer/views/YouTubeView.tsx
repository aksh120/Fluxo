import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  Youtube,
  Download,
  Play,
  CheckCircle2,
  Zap,
  HardDrive,
  ListPlus,
  Globe,
  ArrowLeft,
  ArrowRight,
  RotateCcw,
  ExternalLink,
  Compass,
  Disc,
  ListMusic,
  User,
  LogOut,
  ShieldAlert,
  Lock,
  X,
  Trash2,
  Music
} from 'lucide-react';
import { Button } from '../components/Button';
import { KeyBadge, BpmBadge, SourceBadge } from '../components/Badge';
import type { TrackMetadata, PlaylistMetadata, PlaylistDownloadProgress } from '../../shared/types';
import type { SearchResultItem } from '../../shared/sources/IMusicSourceProvider';
import { formatTime } from '../utils/formatters';

export interface YouTubeViewProps {
  onLoadToDeck?: (deckId: 'A' | 'B', track: TrackMetadata) => void;
  onAddToQueue?: (track: TrackMetadata) => void;
  onPlayTrack?: (track: TrackMetadata) => void;
  onTrackExtracted?: (track: TrackMetadata) => void;
}

export const YouTubeView: React.FC<YouTubeViewProps> = ({
  onLoadToDeck,
  onAddToQueue,
  onPlayTrack,
  onTrackExtracted
}) => {
  const [activeTab, setActiveTab] = useState<'search' | 'browse'>('search');
  const [query, setQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [extractingId, setExtractingId] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<SearchResultItem[]>([]);
  const [extractedTracks, setExtractedTracks] = useState<Map<string, TrackMetadata>>(new Map());
  const [cacheStats, setCacheStats] = useState<{ totalBytes: number; trackCount: number; formattedSize: string }>({
    totalBytes: 0,
    trackCount: 0,
    formattedSize: '0 KB'
  });
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Downloaded Songs Library & Direct URL Downloader states
  const [downloadedList, setDownloadedList] = useState<TrackMetadata[]>([]);
  const [downloadFilter, setDownloadFilter] = useState('');
  const [directDownloadUrl, setDirectDownloadUrl] = useState('');
  const [isDirectDownloading, setIsDirectDownloading] = useState(false);

  // Persistent Login states
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [isCheckingLogin, setIsCheckingLogin] = useState(false);

  // Playlist & Album states
  const [detectedPlaylistId, setDetectedPlaylistId] = useState<string | null>(null);
  const [detectedPlaylist, setDetectedPlaylist] = useState<PlaylistMetadata | null>(null);
  const [isFetchingPlaylist, setIsFetchingPlaylist] = useState(false);
  const [showPlaylistDrawer, setShowPlaylistDrawer] = useState(false);

  // Active playlist batch download state
  const [activeDownload, setActiveDownload] = useState<PlaylistDownloadProgress | null>(null);

  // Embedded Webview states
  const [browserUrl, setBrowserUrl] = useState('https://www.youtube.com');
  const [browserInputUrl, setBrowserInputUrl] = useState('https://www.youtube.com');
  const [detectedVideoId, setDetectedVideoId] = useState<string | null>(null);
  const [detectedVideoTitle, setDetectedVideoTitle] = useState<string | null>(null);
  const webviewRef = useRef<any>(null);

  const showStatus = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(null), 4000);
  };

  const refreshDownloadedList = async () => {
    refreshCacheStats();
    if (typeof window !== 'undefined' && (window as any).fluxoAPI?.getYoutubeCachedTracks) {
      try {
        const cachedList: TrackMetadata[] = await (window as any).fluxoAPI.getYoutubeCachedTracks();
        if (cachedList) {
          setDownloadedList(cachedList);
          setExtractedTracks((prev) => {
            const next = new Map(prev);
            for (const t of cachedList) {
              const videoId = t.id.replace(/^yt-/, '');
              next.set(videoId, t);
              next.set(t.id, t);
            }
            return next;
          });
        }
      } catch (err) {
        console.warn('Failed to load cached tracks:', err);
      }
    }
  };

  // Load cache statistics, login status, and pre-populate all cached tracks on mount
  useEffect(() => {
    refreshCacheStats();
    checkLoginStatus();
    refreshDownloadedList();
  }, []);

  // Listen to batch playlist download progress
  useEffect(() => {
    if (typeof window !== 'undefined' && window.fluxoAPI?.onPlaylistDownloadProgress) {
      const unsub = window.fluxoAPI.onPlaylistDownloadProgress((progress) => {
        setActiveDownload(progress);
        if (progress.isComplete) {
          showStatus(`✓ ${progress.statusMessage}`);
          refreshCacheStats();
          setTimeout(() => setActiveDownload(null), 6000);
        } else if (progress.isCancelled) {
          showStatus(`Download cancelled.`);
          setTimeout(() => setActiveDownload(null), 3000);
        }
      });
      return unsub;
    }
  }, []);

  // Listen to background login status changes (e.g. from dedicated sign-in window)
  useEffect(() => {
    if (typeof window !== 'undefined' && window.fluxoAPI?.onYouTubeLoginStatusChanged) {
      const unsub = window.fluxoAPI.onYouTubeLoginStatusChanged((status) => {
        setIsLoggedIn(!!status.isLoggedIn);
        if (status.isLoggedIn) {
          showStatus('✓ Signed in to Google/YouTube! Session persisted permanently.');
          refreshCacheStats();
          // If user was on a sign-in or rejected screen, navigate back to YouTube homepage
          setBrowserUrl('https://www.youtube.com');
          setBrowserInputUrl('https://www.youtube.com');
        }
      });
      return unsub;
    }
  }, []);

  const handleOpenLoginWindow = async () => {
    if (window.fluxoAPI?.openYouTubeLoginWindow) {
      try {
        showStatus('Opening secure Google / YouTube sign-in window...');
        await window.fluxoAPI.openYouTubeLoginWindow();
      } catch (err) {
        console.warn('Failed to open login window:', err);
      }
    }
  };

  const handleResetAuthAndRetry = async () => {
    if (window.fluxoAPI?.clearYouTubeLoginRejection) {
      try {
        await window.fluxoAPI.clearYouTubeLoginRejection();
        showStatus('Cleared rejection markers. Reloading fresh sign-in...');
      } catch {}
    }
    handleQuickNavigate(
      'https://accounts.google.com/ServiceLogin?service=youtube&continue=https%3A%2F%2Fwww.youtube.com'
    );
  };

  const checkLoginStatus = async () => {
    if (typeof window !== 'undefined' && window.fluxoAPI?.getYouTubeLoginStatus) {
      try {
        setIsCheckingLogin(true);
        const status = await window.fluxoAPI.getYouTubeLoginStatus();
        setIsLoggedIn(!!status.isLoggedIn);
      } catch (err) {
        console.warn('Failed to check YouTube login status:', err);
      } finally {
        setIsCheckingLogin(false);
      }
    }
  };

  const refreshCacheStats = async () => {
    if (window.fluxoAPI) {
      try {
        const stats = await window.fluxoAPI.getYouTubeCacheStats();
        setCacheStats(stats);
      } catch (err) {
        console.warn('Failed to load YouTube cache stats:', err);
      }
    }
  };

  // Listen to navigation events on embedded webview
  useEffect(() => {
    if (activeTab !== 'browse') return;

    const wv = webviewRef.current;
    if (!wv) return;

    const checkUrl = (url: string) => {
      setBrowserInputUrl(url);
      checkLoginStatus();

      // Check single video
      const match = url.match(/(?:v=|\/embed\/|youtu\.be\/|\/v\/|^)([a-zA-Z0-9_-]{11})/);
      if (match && match[1]) {
        setDetectedVideoId(match[1]);
        try {
          if (wv.getTitle) {
            const rawTitle = wv.getTitle();
            if (rawTitle) {
              setDetectedVideoTitle(rawTitle.replace(/- YouTube$/i, '').trim());
            }
          }
        } catch {}
      } else {
        setDetectedVideoId(null);
        setDetectedVideoTitle(null);
      }

      // Check playlist or album
      const listMatch = url.match(/[?&]list=([a-zA-Z0-9_-]+)/);
      if (listMatch && listMatch[1]) {
        const pId = listMatch[1];
        if (pId !== detectedPlaylistId) {
          setDetectedPlaylistId(pId);
          setIsFetchingPlaylist(true);
          if (window.fluxoAPI?.fetchPlaylistInfo) {
            window.fluxoAPI
              .fetchPlaylistInfo(url)
              .then((info) => {
                setDetectedPlaylist(info);
              })
              .catch((e) => {
                console.warn('Failed to fetch playlist info:', e);
              })
              .finally(() => {
                setIsFetchingPlaylist(false);
              });
          }
        }
      } else {
        setDetectedPlaylistId(null);
        setDetectedPlaylist(null);
      }
    };

    const handleNav = (e: any) => {
      if (e.url) checkUrl(e.url);
    };

    try {
      wv.addEventListener('did-navigate', handleNav);
      wv.addEventListener('did-navigate-in-page', handleNav);
    } catch {}

    return () => {
      try {
        wv.removeEventListener('did-navigate', handleNav);
        wv.removeEventListener('did-navigate-in-page', handleNav);
      } catch {}
    };
  }, [activeTab, detectedPlaylistId]);

  const handleSearch = async () => {
    if (!query.trim()) return;
    setIsSearching(true);

    // If query is a playlist/album URL or ID, automatically fetch playlist metadata
    const listMatch = query.match(/[?&]list=([a-zA-Z0-9_-]+)/);
    const isPlaylistQuery =
      listMatch ||
      query.startsWith('PL') ||
      query.startsWith('OLAK') ||
      query.includes('/playlist') ||
      query.includes('/browse/VL');

    if (isPlaylistQuery && window.fluxoAPI?.fetchPlaylistInfo) {
      setStatusMessage(`Inspecting YouTube Playlist / Album...`);
      try {
        const info = await window.fluxoAPI.fetchPlaylistInfo(query.trim());
        if (info) {
          setDetectedPlaylist(info);
          setDetectedPlaylistId(info.id);
          setShowPlaylistDrawer(true);
          showStatus(`Found "${info.title}" with ${info.trackCount} tracks!`);
          setIsSearching(false);
          return;
        }
      } catch (e) {
        console.warn('Playlist lookup failed:', e);
      }
    }

    setStatusMessage(`Searching YouTube via bundled yt-dlp...`);

    try {
      if (window.fluxoAPI) {
        const results = await window.fluxoAPI.searchYouTube(query.trim(), 10);
        setSearchResults(results);
        if (results.length === 0) {
          showStatus(`No YouTube results found for "${query.trim()}". Try different keywords or paste a video URL.`);
        } else {
          showStatus(`Found ${results.length} real YouTube tracks.`);
        }
      } else {
        // Fallback for mock test environment only
        const mockItem: SearchResultItem = {
          id: 'dQw4w9WgXcQ',
          sourceType: 'youtube',
          title: query.trim() || 'Never Gonna Give You Up',
          artist: 'Rick Astley',
          duration: 212,
          bpm: 113.0,
          key: '9B',
          isExtracted: false
        };
        setSearchResults([mockItem]);
      }
    } catch (err) {
      showStatus(`Search failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setIsSearching(false);
    }
  };

  const handleExtractAudio = async (item: SearchResultItem): Promise<TrackMetadata | null> => {
    setExtractingId(item.id);
    setStatusMessage(`Extracting high-bitrate audio for "${item.title}"...`);

    try {
      let meta: TrackMetadata;
      if (window.fluxoAPI) {
        meta = await window.fluxoAPI.extractYouTubeAudio(item.id);
      } else {
        meta = {
          id: `yt-${item.id}`,
          filePath: `C:\\Music\\cache\\${item.id}.mp3`,
          fileSize: 4500000,
          mtime: Date.now(),
          title: item.title,
          artist: item.artist,
          album: 'YouTube',
          duration: item.duration || 180,
          sampleRate: 44100,
          channels: 2,
          format: 'mp3',
          bpm: item.bpm || 124,
          musicalKey: item.key || '8B',
          camelotCode: item.key || '8B',
          sourceType: 'youtube'
        };
      }

      setExtractedTracks((prev) => {
        const next = new Map(prev);
        next.set(item.id, meta);
        next.set(meta.id, meta);
        return next;
      });
      setSearchResults((prev) =>
        prev.map((r) => (r.id === item.id ? { ...r, isExtracted: true, filePath: meta.filePath } : r))
      );

      onTrackExtracted?.(meta);
      await refreshDownloadedList();
      showStatus(`Extracted & ready: "${meta.title}"`);
      return meta;
    } catch (err) {
      showStatus(`Extraction failed: ${err instanceof Error ? err.message : String(err)}`);
      return null;
    } finally {
      setExtractingId(null);
    }
  };

  const handleExtractDetectedVideo = async (targetDeck?: 'A' | 'B') => {
    if (!detectedVideoId) return;
    const item: SearchResultItem = {
      id: detectedVideoId,
      sourceType: 'youtube',
      title: detectedVideoTitle || `YouTube Video (${detectedVideoId})`,
      artist: 'YouTube Stream',
      duration: 200,
      url: `https://www.youtube.com/watch?v=${detectedVideoId}`
    };

    const track = await handleExtractAudio(item);
    if (track && targetDeck && onLoadToDeck) {
      onLoadToDeck(targetDeck, track);
      showStatus(`Loaded "${track.title}" onto Deck ${targetDeck}`);
    }
  };

  const handleLoadDeck = async (deckId: 'A' | 'B', item: SearchResultItem) => {
    let track = extractedTracks.get(item.id);
    if (!track) {
      track = (await handleExtractAudio(item)) || undefined;
    }
    if (track && onLoadToDeck) {
      onLoadToDeck(deckId, track);
      showStatus(`Loaded "${track.title}" onto Deck ${deckId}`);
    }
  };

  const handlePlayDirect = async (item: SearchResultItem) => {
    let track = extractedTracks.get(item.id);
    if (!track) {
      track = (await handleExtractAudio(item)) || undefined;
    }
    if (track && onPlayTrack) {
      onPlayTrack(track);
    }
  };

  const handleQueueDirect = async (item: SearchResultItem) => {
    let track = extractedTracks.get(item.id);
    if (!track) {
      track = (await handleExtractAudio(item)) || undefined;
    }
    if (track && onAddToQueue) {
      onAddToQueue(track);
      showStatus(`Added "${track.title}" to play queue`);
    }
  };

  const handleClearCache = async () => {
    if (window.fluxoAPI?.clearYouTubeCache) {
      try {
        const res = await window.fluxoAPI.clearYouTubeCache();
        setDownloadedList([]);
        setExtractedTracks(new Map());
        refreshCacheStats();
        showStatus(`Cleared YouTube cache: freed ${(res.freedBytes / (1024 * 1024)).toFixed(1)} MB`);
      } catch (err) {
        showStatus(`Failed to clear cache: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  };

  const handleDeleteDownloadedTrack = async (track: TrackMetadata) => {
    if (window.fluxoAPI?.deleteLibraryTrack) {
      try {
        await window.fluxoAPI.deleteLibraryTrack(track.id);
        setDownloadedList((prev) => prev.filter((t) => t.id !== track.id));
        setExtractedTracks((prev) => {
          const next = new Map(prev);
          const vId = track.id.replace(/^yt-/, '');
          next.delete(vId);
          next.delete(track.id);
          return next;
        });
        refreshCacheStats();
        showStatus(`Deleted "${track.title}" from downloaded library`);
      } catch (err) {
        showStatus(`Failed to delete track: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  };

  const handleDirectDownload = async () => {
    const raw = directDownloadUrl.trim() || query.trim();
    if (!raw) {
      showStatus('Please paste a YouTube song or playlist URL.');
      return;
    }

    // Check if playlist
    const listMatch = raw.match(/[?&]list=([a-zA-Z0-9_-]+)/);
    if (listMatch && listMatch[1]) {
      setIsDirectDownloading(true);
      showStatus('Fetching playlist metadata...');
      try {
        if (window.fluxoAPI?.fetchPlaylistInfo) {
          const playlist = await window.fluxoAPI.fetchPlaylistInfo(raw);
          if (playlist) {
            setDetectedPlaylist(playlist);
            setShowPlaylistDrawer(true);
            await handleDownloadPlaylist(playlist.id);
            setDirectDownloadUrl('');
          }
        }
      } catch (err) {
        showStatus(`Playlist download failed: ${err instanceof Error ? err.message : String(err)}`);
      } finally {
        setIsDirectDownloading(false);
      }
      return;
    }

    // Single video URL or ID
    const match = raw.match(/(?:v=|\/embed\/|youtu\.be\/|\/v\/|^)([a-zA-Z0-9_-]{11})/);
    const videoId = match ? match[1] : raw;

    setIsDirectDownloading(true);
    showStatus(`Downloading song "${videoId}"...`);
    try {
      const item: SearchResultItem = {
        id: videoId,
        sourceType: 'youtube',
        title: `YouTube Audio (${videoId})`,
        artist: 'YouTube Stream',
        duration: 180,
        url: `https://www.youtube.com/watch?v=${videoId}`
      };
      const track = await handleExtractAudio(item);
      if (track) {
        setDirectDownloadUrl('');
        showStatus(`✓ Downloaded "${track.title}" to library!`);
        await refreshDownloadedList();
      }
    } catch (err) {
      showStatus(`Download failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setIsDirectDownloading(false);
    }
  };

  const handleNavigateBrowser = () => {
    let url = browserInputUrl.trim();
    if (!url) return;
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      url = `https://www.youtube.com/results?search_query=${encodeURIComponent(url)}`;
    }
    setBrowserUrl(url);
    if (webviewRef.current) {
      try {
        webviewRef.current.loadURL(url);
      } catch {
        webviewRef.current.src = url;
      }
    }
  };

  const handleQuickNavigate = (url: string) => {
    setBrowserUrl(url);
    setBrowserInputUrl(url);
    if (webviewRef.current) {
      try {
        webviewRef.current.loadURL(url);
      } catch {
        webviewRef.current.src = url;
      }
    }
  };

  const handleDownloadPlaylist = async (urlOrId?: string) => {
    const target = urlOrId || detectedPlaylist?.url || detectedPlaylistId;
    if (!target) return;
    if (!window.fluxoAPI?.downloadPlaylist) {
      showStatus('Playlist batch downloader is active in Fluxo desktop app.');
      return;
    }

    showStatus(`Starting whole playlist/album download for "${detectedPlaylist?.title || 'Playlist'}"...`);
    try {
      const res = await window.fluxoAPI.downloadPlaylist(target);
      if (res.success) {
        showStatus(`✓ Successfully downloaded ${res.tracksCount} tracks into your Library!`);
        refreshCacheStats();
      } else if (res.error) {
        showStatus(`Playlist download: ${res.error}`);
      }
    } catch (err: any) {
      showStatus(`Playlist download failed: ${err.message || String(err)}`);
    }
  };

  const handleCancelDownload = async () => {
    if (activeDownload && window.fluxoAPI?.cancelPlaylistDownload) {
      await window.fluxoAPI.cancelPlaylistDownload(activeDownload.playlistId);
      showStatus('Cancelling download...');
    }
  };

  const handleLogout = async () => {
    if (window.fluxoAPI?.logoutYouTube) {
      await window.fluxoAPI.logoutYouTube();
      setIsLoggedIn(false);
      showStatus('Logged out of YouTube session.');
      if (webviewRef.current?.reload) {
        webviewRef.current.reload();
      }
    }
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        gap: '14px',
        position: 'relative'
      }}
      data-testid="youtube-view"
    >
      {/* Toast message banner */}
      {statusMessage && (
        <div
          style={{
            position: 'absolute',
            top: '8px',
            right: '24px',
            backgroundColor: 'var(--bg-elevated)',
            border: '1px solid var(--accent-cyan)',
            borderRadius: '8px',
            padding: '10px 16px',
            fontSize: '12px',
            fontWeight: 600,
            color: 'var(--text-primary)',
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.4)',
            zIndex: 1000,
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}
        >
          <Zap size={14} color="var(--accent-cyan)" />
          {statusMessage}
        </div>
      )}

      {/* Main Header Banner */}
      <div
        className="glass-panel"
        style={{
          padding: '16px 20px',
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-default)',
          borderRadius: '12px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-primary)' }}>
            <Youtube size={18} strokeWidth={1.5} color="var(--text-secondary)" />
            <span
              style={{
                fontFamily: 'var(--font-display)',
                fontWeight: 500,
                fontSize: '18px',
                color: 'var(--text-primary)'
              }}
            >
              YouTube High-Fidelity Audio Extractor
            </span>
            <SourceBadge sourceType="youtube" />
          </div>

          {/* Mode Switcher Tabs */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              onClick={() => setActiveTab('search')}
              style={{
                background: activeTab === 'search' ? 'rgba(239, 68, 68, 0.2)' : 'rgba(255, 255, 255, 0.05)',
                border: `1px solid ${activeTab === 'search' ? '#EF4444' : 'rgba(255, 255, 255, 0.1)'}`,
                borderRadius: '6px',
                color: activeTab === 'search' ? '#FFF' : 'var(--text-secondary)',
                fontSize: '12px',
                fontWeight: 600,
                padding: '6px 14px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
              data-testid="tab-search"
            >
              <Compass size={13} /> Stream Finder
            </button>
            <button
              onClick={() => setActiveTab('browse')}
              style={{
                background: activeTab === 'browse' ? 'rgba(239, 68, 68, 0.2)' : 'rgba(255, 255, 255, 0.05)',
                border: `1px solid ${activeTab === 'browse' ? '#EF4444' : 'rgba(255, 255, 255, 0.1)'}`,
                borderRadius: '6px',
                color: activeTab === 'browse' ? '#FFF' : 'var(--text-secondary)',
                fontSize: '12px',
                fontWeight: 600,
                padding: '6px 14px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
              data-testid="tab-browse"
            >
              <Globe size={13} /> Browse YouTube (Web)
            </button>

            {/* Cache Stats Widget */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginLeft: '12px', borderLeft: '1px solid rgba(255,255,255,0.1)', paddingLeft: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: 'var(--text-secondary)' }}>
                <HardDrive size={13} color="var(--accent-cyan)" />
                <span>Cached: <strong>{cacheStats.trackCount}</strong> ({cacheStats.formattedSize})</span>
              </div>
              {cacheStats.trackCount > 0 && (
                <button
                  onClick={handleClearCache}
                  style={{
                    background: 'transparent',
                    border: '1px solid rgba(255, 255, 255, 0.1)',
                    borderRadius: '4px',
                    color: 'var(--text-muted)',
                    fontSize: '10px',
                    padding: '2px 6px',
                    cursor: 'pointer'
                  }}
                  title="Purge YouTube disk cache"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        </div>

        {activeTab === 'search' ? (
          /* Search / URL Input Box */
          <div style={{ display: 'flex', gap: '10px', maxWidth: '780px', marginTop: '6px' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                backgroundColor: 'rgba(0, 0, 0, 0.45)',
                border: '1px solid var(--border-glass-hover)',
                borderRadius: '8px',
                padding: '8px 12px',
                flex: 1
              }}
            >
              <Search size={16} color="var(--text-muted)" />
              <input
                type="text"
                placeholder="Paste YouTube video/playlist URL or search by track title, artist..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    if (query.includes('youtube.com') || query.includes('youtu.be')) {
                      handleDirectDownload();
                    } else {
                      handleSearch();
                    }
                  }
                }}
                style={{
                  background: 'transparent',
                  border: 'none',
                  outline: 'none',
                  color: 'var(--text-primary)',
                  fontFamily: 'var(--font-body)',
                  fontSize: '13px',
                  width: '100%'
                }}
              />
              {query && (
                <button
                  onClick={() => {
                    setQuery('');
                    setSearchResults([]);
                  }}
                  style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '2px' }}
                  title="Clear input"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <Button
              variant="primary"
              onClick={handleSearch}
              disabled={isSearching}
              leftIcon={isSearching ? <Zap size={14} strokeWidth={1.5} /> : <Search size={14} strokeWidth={1.5} />}
            >
              {isSearching ? 'Searching...' : 'Search'}
            </Button>
            <Button
              variant="secondary"
              onClick={handleDirectDownload}
              disabled={isDirectDownloading || !query.trim()}
              leftIcon={<Download size={14} />}
              title="Download song or playlist directly from URL"
            >
              {isDirectDownloading ? 'Downloading...' : 'Download URL'}
            </Button>
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px', flexWrap: 'wrap' }}>
            <button
              onClick={() => webviewRef.current?.goBack?.()}
              style={{
                background: 'rgba(255, 255, 255, 0.05)',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                borderRadius: '6px',
                color: 'var(--text-secondary)',
                padding: '6px 8px',
                cursor: 'pointer'
              }}
              title="Back"
            >
              <ArrowLeft size={14} />
            </button>
            <button
              onClick={() => webviewRef.current?.goForward?.()}
              style={{
                background: 'rgba(255, 255, 255, 0.05)',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                borderRadius: '6px',
                color: 'var(--text-secondary)',
                padding: '6px 8px',
                cursor: 'pointer'
              }}
              title="Forward"
            >
              <ArrowRight size={14} />
            </button>
            <button
              onClick={() => webviewRef.current?.reload?.()}
              style={{
                background: 'rgba(255, 255, 255, 0.05)',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                borderRadius: '6px',
                color: 'var(--text-secondary)',
                padding: '6px 8px',
                cursor: 'pointer'
              }}
              title="Reload"
            >
              <RotateCcw size={14} />
            </button>

            {/* Quick Destination Pills */}
            <button
              onClick={() => handleQuickNavigate('https://www.youtube.com')}
              style={{
                background: !browserUrl.includes('music.youtube.com') ? 'rgba(239, 68, 68, 0.2)' : 'rgba(255, 255, 255, 0.05)',
                border: `1px solid ${!browserUrl.includes('music.youtube.com') ? '#EF4444' : 'rgba(255, 255, 255, 0.1)'}`,
                borderRadius: '6px',
                color: !browserUrl.includes('music.youtube.com') ? '#FFF' : 'var(--text-secondary)',
                fontSize: '11px',
                fontWeight: 600,
                padding: '6px 10px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '5px'
              }}
              title="Browse YouTube"
            >
              <Youtube size={12} color="#EF4444" /> YouTube
            </button>
            <button
              onClick={() => handleQuickNavigate('https://music.youtube.com')}
              style={{
                background: browserUrl.includes('music.youtube.com') ? 'rgba(239, 68, 68, 0.2)' : 'rgba(255, 255, 255, 0.05)',
                border: `1px solid ${browserUrl.includes('music.youtube.com') ? '#EF4444' : 'rgba(255, 255, 255, 0.1)'}`,
                borderRadius: '6px',
                color: browserUrl.includes('music.youtube.com') ? '#FFF' : 'var(--text-secondary)',
                fontSize: '11px',
                fontWeight: 600,
                padding: '6px 10px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '5px'
              }}
              title="Browse YouTube Music"
            >
              <Disc size={12} color="#EF4444" /> YouTube Music
            </button>

            {/* Search / URL input */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                backgroundColor: 'rgba(0, 0, 0, 0.45)',
                border: '1px solid var(--border-glass-hover)',
                borderRadius: '8px',
                padding: '6px 12px',
                flex: 1,
                minWidth: '200px'
              }}
            >
              <Globe size={14} color="var(--text-muted)" />
              <input
                type="text"
                placeholder="Enter YouTube URL or search terms..."
                value={browserInputUrl}
                onChange={(e) => setBrowserInputUrl(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleNavigateBrowser()}
                style={{
                  background: 'transparent',
                  border: 'none',
                  outline: 'none',
                  color: 'var(--text-primary)',
                  fontFamily: 'var(--font-body)',
                  fontSize: '12px',
                  width: '100%'
                }}
              />
            </div>

            <Button variant="secondary" size="sm" onClick={handleNavigateBrowser}>
              Go
            </Button>

            {/* Persistent Login Indicator & Control */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              {isLoggedIn ? (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    backgroundColor: 'rgba(16, 185, 129, 0.15)',
                    border: '1px solid rgba(16, 185, 129, 0.4)',
                    borderRadius: '6px',
                    padding: '5px 10px',
                    fontSize: '11px',
                    color: '#34D399',
                    fontWeight: 600
                  }}
                  title="Signed In: Cookies and session persist across application restarts."
                >
                  <CheckCircle2 size={12} color="#10B981" />
                  <span>Signed In</span>
                  <button
                    onClick={handleLogout}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--text-muted)',
                      cursor: 'pointer',
                      padding: '0 2px',
                      display: 'flex',
                      alignItems: 'center'
                    }}
                    title="Log Out of YouTube"
                  >
                    <LogOut size={11} />
                  </button>
                </div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <button
                    onClick={handleOpenLoginWindow}
                    style={{
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border-default)',
                      borderRadius: 'var(--radius-sm)',
                      padding: '5px 12px',
                      fontSize: '11px',
                      color: 'var(--text-primary)',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px',
                      transition: 'border-color 0.15s ease'
                    }}
                    title="Sign in securely to your Google / YouTube account in a dedicated window. Session is remembered permanently."
                  >
                    <Lock size={11} /> Sign In
                  </button>
                  <button
                    onClick={handleResetAuthAndRetry}
                    style={{
                      background: 'rgba(255, 255, 255, 0.05)',
                      border: '1px solid var(--border-glass)',
                      borderRadius: '6px',
                      padding: '5px 8px',
                      fontSize: '11px',
                      color: 'var(--text-muted)',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}
                    title="Clear login cache & reload fresh sign-in"
                  >
                    <RotateCcw size={10} />
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Active Batch Download Progress Notification */}
      {activeDownload && (
        <div
          style={{
            padding: '12px 18px',
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-default)',
            borderRadius: 'var(--radius-md)',
            boxShadow: 'var(--shadow-md)',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Disc size={18} color="var(--accent-cyan)" />
              <div>
                <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                  Downloading: {activeDownload.playlistTitle}
                </span>
                <span style={{ fontSize: '11px', color: 'var(--text-muted)', marginLeft: '8px' }}>
                  (Track {activeDownload.currentTrackIndex} of {activeDownload.totalTracks})
                </span>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--accent-cyan)' }}>
                {Math.round(activeDownload.overallProgress * 100)}%
              </span>
              {!activeDownload.isComplete && !activeDownload.isCancelled && (
                <Button variant="secondary" size="sm" onClick={handleCancelDownload}>
                  Cancel
                </Button>
              )}
            </div>
          </div>

          <div
            style={{
              height: '4px',
              backgroundColor: 'var(--bg-primary)',
              borderRadius: '2px',
              overflow: 'hidden'
            }}
          >
            <div
              style={{
                height: '100%',
                width: `${Math.round(activeDownload.overallProgress * 100)}%`,
                background: 'var(--accent-cyan)',
                transition: 'width 0.2s ease'
              }}
            />
          </div>

          <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
            {activeDownload.statusMessage}
          </div>
        </div>
      )}

      {/* Embedded YouTube Browser View */}
      {activeTab === 'browse' ? (
        <div
          className="glass-panel"
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            borderRadius: '12px',
            border: '1px solid var(--border-glass)',
            position: 'relative'
          }}
        >
          {/* Floating Action Banner if playlist/album is detected */}
          {detectedPlaylist && (
            <div
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderBottom: '1px solid var(--border-default)',
                padding: '12px 18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                zIndex: 11
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: 'var(--radius-sm)',
                    backgroundColor: 'var(--bg-surface)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: '1px solid var(--border-default)'
                  }}
                >
                  <Disc size={18} color="var(--accent-cyan)" />
                </div>
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span>{detectedPlaylist.title}</span>
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: 500,
                        fontFamily: 'var(--font-mono)',
                        fontVariantNumeric: 'tabular-nums',
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--text-secondary)',
                        border: '1px solid var(--border-default)',
                        padding: '2px 8px',
                        borderRadius: 'var(--radius-xs)'
                      }}
                    >
                      {detectedPlaylist.trackCount} tracks
                    </span>
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    Curated by {detectedPlaylist.author || 'YouTube'} • Ready for library import
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => handleDownloadPlaylist()}
                  disabled={activeDownload !== null && !activeDownload.isComplete}
                  leftIcon={<Download size={13} />}
                >
                  {activeDownload !== null && !activeDownload.isComplete ? 'Downloading...' : 'Download Whole Album / Playlist'}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowPlaylistDrawer(!showPlaylistDrawer)}
                  leftIcon={<ListMusic size={13} />}
                >
                  {showPlaylistDrawer ? 'Hide Tracks' : 'View Tracks'}
                </Button>
              </div>
            </div>
          )}

          {/* Drawer for playlist tracks in browser mode */}
          {showPlaylistDrawer && detectedPlaylist && detectedPlaylist.tracks.length > 0 && (
            <div
              style={{
                backgroundColor: 'rgba(15, 23, 42, 0.95)',
                borderBottom: '1px solid var(--border-glass)',
                padding: '12px 18px',
                maxHeight: '220px',
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
                zIndex: 10
              }}
            >
              {detectedPlaylist.tracks.map((t, idx) => (
                <div
                  key={t.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '6px 10px',
                    borderRadius: '6px',
                    backgroundColor: 'rgba(255, 255, 255, 0.03)'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)', width: '20px' }}>{idx + 1}</span>
                    <span style={{ fontSize: '12px', fontWeight: 600, color: '#FFF' }}>{t.title}</span>
                    <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>• {t.artist}</span>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleExtractAudio(t as any)}
                    leftIcon={<Download size={12} />}
                  >
                    Extract
                  </Button>
                </div>
              ))}
            </div>
          )}

          {/* Floating Action Banner if single video is detected */}
          {detectedVideoId && (
            <div
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderBottom: '1px solid var(--border-default)',
                padding: '10px 18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                zIndex: 9
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Youtube size={20} color="#EF4444" />
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                    {detectedVideoTitle || `YouTube Video (${detectedVideoId})`}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    Click to extract full quality audio and load directly onto a deck
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => handleExtractDetectedVideo()}
                  disabled={extractingId === detectedVideoId}
                  leftIcon={<Download size={13} />}
                >
                  {extractingId === detectedVideoId ? 'Extracting...' : 'Extract Audio'}
                </Button>
                <Button
                  variant="deck-a"
                  size="sm"
                  onClick={() => handleExtractDetectedVideo('A')}
                  disabled={extractingId === detectedVideoId}
                >
                  Load Deck A
                </Button>
                <Button
                  variant="deck-b"
                  size="sm"
                  onClick={() => handleExtractDetectedVideo('B')}
                  disabled={extractingId === detectedVideoId}
                >
                  Load Deck B
                </Button>
              </div>
            </div>
          )}

          {/* Active rejected security banner if Google blocked inline webview */}
          {(browserUrl.includes('signin/rejected') || browserInputUrl.includes('signin/rejected')) && (
            <div
              style={{
                backgroundColor: 'rgba(239, 68, 68, 0.14)',
                border: '1px solid rgba(239, 68, 68, 0.4)',
                borderRadius: '8px',
                padding: '12px 16px',
                marginBottom: '12px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                boxShadow: '0 4px 14px rgba(0, 0, 0, 0.3)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#FCA5A5', fontSize: '12px' }}>
                <ShieldAlert size={18} color="#EF4444" style={{ flexShrink: 0 }} />
                <span>
                  <strong>Google Security Prompt:</strong> Google blocks webview sign-ins. Click <strong>Open Sign-In Window</strong> to authenticate securely in our dedicated window.
                </span>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
                <Button variant="primary" size="sm" onClick={handleOpenLoginWindow} leftIcon={<Lock size={12} />}>
                  Open Sign-In Window
                </Button>
                <Button variant="secondary" size="sm" onClick={handleResetAuthAndRetry} leftIcon={<RotateCcw size={12} />}>
                  Reset & Retry
                </Button>
              </div>
            </div>
          )}

          {/* Electron webview tag with persistent partition and modern dynamic User Agent */}
          {typeof window !== 'undefined' && (window as any).fluxoAPI ? (
            // @ts-ignore
            <webview
              ref={webviewRef}
              src={browserUrl}
              partition="persist:youtube_session"
              useragent={
                browserUrl.includes('accounts.google.com') || browserInputUrl.includes('accounts.google.com')
                  ? 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0'
                  : 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
              }
              style={{
                flex: 1,
                width: '100%',
                minHeight: '560px',
                height: '100%',
                border: 'none',
                backgroundColor: '#000'
              }}
              allowpopups="true"
            />
          ) : (
            <iframe
              src={browserUrl}
              style={{
                flex: 1,
                width: '100%',
                height: '100%',
                border: 'none'
              }}
              title="YouTube Web Browser"
            />
          )}
        </div>
      ) : searchResults.length > 0 ? (
        /* Search Results View */
        <div
          className="glass-panel"
          style={{
            flex: 1,
            padding: '18px',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            borderRadius: '12px',
            border: '1px solid var(--border-glass)'
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '14px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div className="section-title">Search Results ({searchResults.length})</div>
              <button
                onClick={() => setSearchResults([])}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-default)',
                  borderRadius: 'var(--radius-xs)',
                  color: 'var(--text-secondary)',
                  padding: '2px 8px',
                  fontSize: '11px',
                  cursor: 'pointer'
                }}
                title="Return to Downloaded Songs"
              >
                <X size={12} /> Back to Downloaded
              </button>
            </div>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              Real-time high bitrate audio extraction via bundled yt-dlp + FFmpeg
            </span>
          </div>

          {/* Detected Album / Playlist Card in Search Mode */}
          {detectedPlaylist && (
            <div
              style={{
                marginBottom: '16px',
                padding: '16px',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-default)',
                background: 'var(--bg-surface)',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                  <div
                    style={{
                      width: '44px',
                      height: '44px',
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border-default)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      boxShadow: 'var(--shadow-sm)'
                    }}
                  >
                    <Disc size={22} color="var(--accent-cyan)" />
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>
                        {detectedPlaylist.title}
                      </span>
                      <span
                        style={{
                          fontSize: '11px',
                          backgroundColor: 'var(--bg-elevated)',
                          color: 'var(--text-secondary)',
                          border: '1px solid var(--border-default)',
                          padding: '2px 8px',
                          borderRadius: 'var(--radius-xs)',
                          fontWeight: 600
                        }}
                      >
                        {detectedPlaylist.trackCount} Tracks
                      </span>
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                      Album / Playlist by {detectedPlaylist.author || 'YouTube'}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <Button
                    variant="primary"
                    onClick={() => handleDownloadPlaylist()}
                    disabled={activeDownload !== null && !activeDownload.isComplete}
                    leftIcon={<Download size={14} />}
                  >
                    {activeDownload !== null && !activeDownload.isComplete ? 'Downloading Album...' : 'Download Whole Album / Playlist'}
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => setShowPlaylistDrawer(!showPlaylistDrawer)}
                    leftIcon={<ListMusic size={14} />}
                  >
                    {showPlaylistDrawer ? 'Hide Tracks' : 'Inspect Tracks'}
                  </Button>
                </div>
              </div>

              {/* Expandable track list */}
              {showPlaylistDrawer && detectedPlaylist.tracks.length > 0 && (
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                    maxHeight: '260px',
                    overflowY: 'auto',
                    borderTop: '1px solid rgba(255, 255, 255, 0.1)',
                    paddingTop: '10px'
                  }}
                >
                  {detectedPlaylist.tracks.map((t, idx) => (
                    <div
                      key={t.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '8px 12px',
                        borderRadius: '6px',
                        backgroundColor: 'rgba(255, 255, 255, 0.03)'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <span style={{ fontSize: '11px', color: 'var(--text-muted)', width: '22px' }}>
                          {idx + 1}
                        </span>
                        <div>
                          <div style={{ fontSize: '12px', fontWeight: 600, color: '#FFF' }}>
                            {t.title}
                          </div>
                          <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                            {t.artist} • {formatTime(t.duration)}
                          </div>
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleExtractAudio(t as any)}
                        leftIcon={<Download size={12} />}
                      >
                        Extract
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '8px', overflowY: 'auto' }}>
            {searchResults.map((item) => {
              const isExtractingThis = extractingId === item.id;
              const isCached =
                item.isExtracted ||
                extractedTracks.has(item.id) ||
                extractedTracks.has('yt-' + item.id);

              return (
                <div
                  key={item.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px 16px',
                    borderRadius: '8px',
                    backgroundColor: 'rgba(0, 0, 0, 0.3)',
                    border: `1px solid ${isCached ? 'rgba(34, 197, 94, 0.25)' : 'rgba(255, 255, 255, 0.05)'}`,
                    transition: 'background-color 0.15s ease'
                  }}
                  data-testid={`yt-item-${item.id}`}
                >
                  {/* Left info block */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                    {item.thumbnailUrl ? (
                      <img
                        src={item.thumbnailUrl}
                        alt={item.title}
                        style={{
                          width: '54px',
                          height: '38px',
                          borderRadius: '6px',
                          objectFit: 'cover',
                          border: '1px solid rgba(255,255,255,0.1)'
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          width: '42px',
                          height: '38px',
                          borderRadius: '6px',
                          backgroundColor: 'rgba(239, 68, 68, 0.12)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: '#EF4444'
                        }}
                      >
                        <Youtube size={20} />
                      </div>
                    )}

                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontWeight: 700, fontSize: '13px', color: 'var(--text-primary)' }}>
                          {item.title}
                        </span>
                        {isCached && (
                          <span
                            style={{
                              fontSize: '10px',
                              fontWeight: 600,
                              color: '#22C55E',
                              backgroundColor: 'rgba(34, 197, 94, 0.12)',
                              border: '1px solid rgba(34, 197, 94, 0.3)',
                              padding: '2px 8px',
                              borderRadius: '4px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px'
                            }}
                          >
                            <CheckCircle2 size={11} /> Downloaded
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                        {item.artist} • {formatTime(item.duration)}
                      </div>
                    </div>
                  </div>

                  {/* Right controls */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    {item.key && <KeyBadge camelot={item.key} />}
                    {item.bpm && <BpmBadge bpm={item.bpm} />}

                    {/* Extract / Downloaded Button */}
                    {!isCached ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleExtractAudio(item)}
                        disabled={isExtractingThis}
                        leftIcon={isExtractingThis ? <Zap size={13} strokeWidth={1.5} /> : <Download size={13} strokeWidth={1.5} />}
                      >
                        {isExtractingThis ? 'Extracting...' : 'Extract'}
                      </Button>
                    ) : (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handlePlayDirect(item)}
                        leftIcon={<CheckCircle2 size={13} color="#22C55E" />}
                        style={{
                          borderColor: 'rgba(34, 197, 94, 0.4)',
                          color: '#4ADE80',
                          backgroundColor: 'rgba(34, 197, 94, 0.08)'
                        }}
                        title="Downloaded to local library - click to play"
                      >
                        Downloaded
                      </Button>
                    )}

                    {/* Add to Queue */}
                    <button
                      onClick={() => handleQueueDirect(item)}
                      style={{
                        background: 'rgba(255, 255, 255, 0.04)',
                        border: '1px solid rgba(255, 255, 255, 0.08)',
                        borderRadius: '6px',
                        color: 'var(--text-secondary)',
                        padding: '6px',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}
                      title="Add to Play Queue"
                      aria-label="Add to Queue"
                    >
                      <ListPlus size={14} />
                    </button>

                    {/* Load Deck Buttons */}
                    <Button
                      variant="deck-a"
                      size="sm"
                      onClick={() => handleLoadDeck('A', item)}
                      disabled={isExtractingThis}
                    >
                      Deck A
                    </Button>
                    <Button
                      variant="deck-b"
                      size="sm"
                      onClick={() => handleLoadDeck('B', item)}
                      disabled={isExtractingThis}
                    >
                      Deck B
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* DOWNLOAD SONGS SECTION (Replaces mock crossover streams) */
        <div
          className="glass-panel"
          style={{
            flex: 1,
            padding: '18px',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            borderRadius: '12px',
            border: '1px solid var(--border-glass)'
          }}
        >
          {/* Header */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '16px',
              paddingBottom: '12px',
              borderBottom: '1px solid var(--border-subtle)'
            }}
          >
            <div>
              <div className="section-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <HardDrive size={15} color="var(--accent-cyan)" />
                <span>Downloaded Songs ({downloadedList.length})</span>
              </div>
              <p style={{ fontSize: '11px', color: 'var(--text-muted)', margin: '4px 0 0 0' }}>
                Local offline library extracted at high-bitrate • Instant deck loading, beatmatching, and stem isolation
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              {downloadedList.length > 0 && (
                <span
                  style={{
                    fontSize: '11px',
                    fontFamily: 'var(--font-mono)',
                    color: 'var(--text-secondary)',
                    backgroundColor: 'var(--bg-elevated)',
                    padding: '3px 8px',
                    borderRadius: 'var(--radius-xs)',
                    border: '1px solid var(--border-default)'
                  }}
                >
                  {cacheStats.formattedSize}
                </span>
              )}
              {downloadedList.length > 0 && (
                <button
                  onClick={handleClearCache}
                  style={{
                    background: 'transparent',
                    border: '1px solid rgba(239, 68, 68, 0.3)',
                    borderRadius: 'var(--radius-xs)',
                    color: '#F87171',
                    fontSize: '11px',
                    padding: '3px 8px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                  title="Purge all downloaded songs from disk"
                >
                  <Trash2 size={12} />
                  <span>Purge Cache</span>
                </button>
              )}
            </div>
          </div>

          {/* Quick Filter if many tracks */}
          {downloadedList.length > 3 && (
            <div style={{ marginBottom: '12px' }}>
              <input
                type="text"
                placeholder="Filter downloaded songs by title or artist..."
                value={downloadFilter}
                onChange={(e) => setDownloadFilter(e.target.value)}
                style={{
                  width: '100%',
                  maxWidth: '360px',
                  backgroundColor: 'rgba(0, 0, 0, 0.4)',
                  border: '1px solid var(--border-default)',
                  borderRadius: 'var(--radius-xs)',
                  padding: '6px 10px',
                  fontSize: '12px',
                  color: 'var(--text-primary)',
                  outline: 'none'
                }}
              />
            </div>
          )}

          {/* Downloaded Songs List OR Empty State */}
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '8px', overflowY: 'auto' }}>
            {downloadedList.length > 0 ? (
              downloadedList
                .filter((t) => {
                  if (!downloadFilter.trim()) return true;
                  const term = downloadFilter.toLowerCase();
                  return (
                    t.title.toLowerCase().includes(term) ||
                    t.artist.toLowerCase().includes(term) ||
                    (t.album && t.album.toLowerCase().includes(term))
                  );
                })
                .map((track) => {
                  return (
                    <div
                      key={track.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '12px 16px',
                        borderRadius: '8px',
                        backgroundColor: 'rgba(0, 0, 0, 0.3)',
                        border: '1px solid rgba(34, 197, 94, 0.25)',
                        transition: 'background-color 0.15s ease'
                      }}
                      data-testid={`downloaded-track-${track.id}`}
                    >
                      {/* Left info block */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                        <div
                          style={{
                            width: '42px',
                            height: '38px',
                            borderRadius: '6px',
                            backgroundColor: 'rgba(56, 189, 248, 0.12)',
                            border: '1px solid rgba(56, 189, 248, 0.3)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: 'var(--accent-cyan)'
                          }}
                        >
                          <Music size={18} />
                        </div>

                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span style={{ fontWeight: 700, fontSize: '13px', color: 'var(--text-primary)' }}>
                              {track.title}
                            </span>
                            <span
                              style={{
                                fontSize: '10px',
                                fontWeight: 600,
                                color: '#22C55E',
                                backgroundColor: 'rgba(34, 197, 94, 0.12)',
                                border: '1px solid rgba(34, 197, 94, 0.3)',
                                padding: '2px 8px',
                                borderRadius: '4px',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px'
                              }}
                            >
                              <CheckCircle2 size={11} /> Downloaded
                            </span>
                          </div>
                          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                            {track.artist} • {formatTime(track.duration)} • {track.format.toUpperCase()}
                          </div>
                        </div>
                      </div>

                      {/* Right controls */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        {track.camelotCode && <KeyBadge camelot={track.camelotCode} />}
                        {track.bpm && <BpmBadge bpm={track.bpm} />}

                        {/* Play button */}
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => onPlayTrack?.(track)}
                          leftIcon={<Play size={12} fill="currentColor" />}
                        >
                          Play
                        </Button>

                        {/* Add to Queue */}
                        <button
                          onClick={() => {
                            onAddToQueue?.(track);
                            showStatus(`Added "${track.title}" to play queue`);
                          }}
                          style={{
                            background: 'rgba(255, 255, 255, 0.04)',
                            border: '1px solid rgba(255, 255, 255, 0.08)',
                            borderRadius: '6px',
                            color: 'var(--text-secondary)',
                            padding: '6px',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center'
                          }}
                          title="Add to Play Queue"
                          aria-label="Add to Queue"
                        >
                          <ListPlus size={14} />
                        </button>

                        {/* Load Deck Buttons */}
                        <Button
                          variant="deck-a"
                          size="sm"
                          onClick={() => {
                            onLoadToDeck?.('A', track);
                            showStatus(`Loaded "${track.title}" onto Deck A`);
                          }}
                        >
                          Deck A
                        </Button>
                        <Button
                          variant="deck-b"
                          size="sm"
                          onClick={() => {
                            onLoadToDeck?.('B', track);
                            showStatus(`Loaded "${track.title}" onto Deck B`);
                          }}
                        >
                          Deck B
                        </Button>

                        {/* Delete Track */}
                        <button
                          onClick={() => handleDeleteDownloadedTrack(track)}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: 'var(--text-muted)',
                            padding: '6px',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center'
                          }}
                          title="Delete from downloaded library"
                          onMouseEnter={(e) => (e.currentTarget.style.color = '#EF4444')}
                          onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-muted)')}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })
            ) : (
              /* EMPTY STATE */
              <div
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '48px 20px',
                  textAlign: 'center',
                  gap: '14px'
                }}
              >
                <div
                  style={{
                    width: '64px',
                    height: '64px',
                    borderRadius: '50%',
                    backgroundColor: 'var(--bg-elevated)',
                    border: '1px solid var(--border-default)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--accent-cyan)'
                  }}
                >
                  <Download size={28} />
                </div>
                <div>
                  <h4 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                    No Downloaded Songs Yet
                  </h4>
                  <p style={{ fontSize: '12px', color: 'var(--text-secondary)', maxWidth: '440px', lineHeight: '1.5' }}>
                    Search YouTube above or paste a video/playlist URL to download songs directly for offline mixing and instant deck loading.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
