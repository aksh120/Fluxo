/**
 * AutopilotView.tsx
 * Fully Autonomous AI DJ Mixing Studio & Library Intelligence Hub.
 * Manages autonomous sessions, set planning, live waveform performance,
 * progressive analysis metrics, upcoming track sequences, and safe manual takeover.
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Play,
  Pause,
  Square,
  SkipForward,
  Lock,
  Unlock,
  ArrowUp,
  ArrowDown,
  Trash2,
  RefreshCw,
  Sliders,
  Zap,
  Volume2,
  ThumbsUp,
  ThumbsDown,
  ShieldAlert,
  Compass,
  Music
} from 'lucide-react';
import type { TrackMetadata, TrackAnalysis, DeckState } from '../../shared/types';
import { ScrollingWaveformCanvas } from '../components/ScrollingWaveformCanvas';
import { AudioEngine } from '../audio/AudioEngine';
import { AutopilotEngine } from '../audio/AutopilotEngine';
import { AutopilotMetricsService } from '../audio/AutopilotMetricsService';
import type {
  AutopilotState,
  AutopilotConfig,
  AutopilotEnergyProfile,
  PlannedSetItem,
  LibraryIntelligenceMetrics,
  TransitionUserFeedback,
  ProcessingQuality,
  TransitionComplexity
} from '../audio/AutopilotTypes';

export interface AutopilotViewProps {
  libraryTracks: TrackMetadata[];
  analyses?: Map<string, TrackAnalysis> | Record<string, TrackAnalysis>;
  isScanning?: boolean;
  onTakeoverToStudio?: (targetDeck: 'A' | 'B', track: TrackMetadata | null) => void;
  deckAState?: DeckState;
  deckBState?: DeckState;
  activeDeckId?: 'A' | 'B';
}

export const AutopilotView: React.FC<AutopilotViewProps> = ({
  libraryTracks,
  analyses = new Map(),
  isScanning = false,
  onTakeoverToStudio
}) => {
  const engineRef = useRef<AutopilotEngine>(AutopilotEngine.getInstance());
  const engine = engineRef.current;

  // Local state
  const [engineState, setEngineState] = useState<AutopilotState>(engine.getState());
  const [config, setConfig] = useState<AutopilotConfig>(engine.getConfig());
  const [upcomingQueue, setUpcomingQueue] = useState<PlannedSetItem[]>(engine.getUpcomingQueue());
  const [currentTrack, setCurrentTrack] = useState<TrackMetadata | null>(engine.getCurrentTrack());
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [activeDeckId, setActiveDeckId] = useState<'A' | 'B'>(engine.getActiveDeckId());
  const [selectedFeedback, setSelectedFeedback] = useState<TransitionUserFeedback | null>(null);
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);
  const [sessionName] = useState('Main Room Autonomous Session');
  const [showConfigDrawer, setShowConfigDrawer] = useState(false);

  // Authoritative Deck States for ScrollingWaveformCanvas and meters
  const [deckAState, setDeckAState] = useState<DeckState>(() => {
    try {
      return AudioEngine.getInstance().deckA.getState();
    } catch {
      return {
        deckId: 'A',
        currentTrack: null,
        isPlaying: false,
        currentTime: 0,
        duration: 0,
        playbackRate: 1.0,
        volume: 0.8,
        isMuted: false,
        lowGain: 1.0,
        midGain: 1.0,
        highGain: 1.0,
        filterFreq: 20000,
        filterResonance: 1.0
      };
    }
  });

  const [deckBState, setDeckBState] = useState<DeckState>(() => {
    try {
      return AudioEngine.getInstance().deckB.getState();
    } catch {
      return {
        deckId: 'B',
        currentTrack: null,
        isPlaying: false,
        currentTime: 0,
        duration: 0,
        playbackRate: 1.0,
        volume: 0.8,
        isMuted: false,
        lowGain: 1.0,
        midGain: 1.0,
        highGain: 1.0,
        filterFreq: 20000,
        filterResonance: 1.0
      };
    }
  });

  // Analyses map normalization
  const analysesMap = React.useMemo(() => {
    if (analyses instanceof Map) return analyses;
    const map = new Map<string, TrackAnalysis>();
    for (const [k, v] of Object.entries(analyses)) {
      map.set(k, v);
    }
    return map;
  }, [analyses]);

  // Genuine Library Intelligence Metrics
  const libraryMetrics: LibraryIntelligenceMetrics = React.useMemo(() => {
    return AutopilotMetricsService.calculateMetrics(libraryTracks, analysesMap, isScanning);
  }, [libraryTracks, analysesMap, isScanning]);

  // Sync library with engine
  useEffect(() => {
    engine.setLibrary(libraryTracks, analysesMap);
  }, [libraryTracks, analysesMap, engine]);

  // Subscribe to engine state, queue, and track changes
  useEffect(() => {
    const unsubState = engine.onStateChange((s) => setEngineState(s));
    const unsubQueue = engine.onQueueChange((q) => setUpcomingQueue(q));
    const unsubTrack = engine.onTrackChange((track, deckId) => {
      setCurrentTrack(track);
      setActiveDeckId(deckId);
    });

    return () => {
      unsubState();
      unsubQueue();
      unsubTrack();
    };
  }, [engine]);

  // Throttled tracking loop for live timecode and waveform synchronization (only active while playing/transitioning)
  useEffect(() => {
    if (engineState !== 'playing' && engineState !== 'transitioning') {
      return;
    }

    const syncFromEngine = () => {
      const activeDeck = engine.getActiveDeckId();
      setActiveDeckId((prev) => (prev === activeDeck ? prev : activeDeck));
      const track = engine.getCurrentTrack();
      setCurrentTrack((prev) => (prev?.id === track?.id ? prev : track));

      try {
        const audioEngine = AudioEngine.getInstance();
        const stateA = audioEngine.deckA.getState();
        const stateB = audioEngine.deckB.getState();
        setDeckAState(stateA);
        setDeckBState(stateB);

        const activeDeckEngine = activeDeck === 'A' ? stateA : stateB;
        if (activeDeckEngine) {
          setCurrentTime(activeDeckEngine.currentTime || 0);
          setDuration(activeDeckEngine.duration || 0);
          engine.checkAutoTransition(activeDeckEngine.currentTime || 0, activeDeckEngine.duration || 0);
        }
      } catch {
        // Fallback for test / headless environments
      }
    };

    syncFromEngine();
    const intervalId = setInterval(syncFromEngine, 100);
    return () => clearInterval(intervalId);
  }, [engine, engineState]);

  // Handlers
  const handleToggleStartStop = async () => {
    if (engineState === 'playing' || engineState === 'transitioning' || engineState === 'ready') {
      engine.stopSession(true);
    } else {
      await engine.startSession();
    }
  };

  const handlePauseResume = () => {
    if (engineState === 'playing') {
      engine.pauseSession();
    } else if (engineState === 'paused') {
      engine.resumeSession();
    }
  };

  const handleSkip = () => {
    engine.skipTrack();
  };

  const handleLockToggle = (itemId: string, currentLock: boolean) => {
    engine.lockTrack(itemId, !currentLock);
  };

  const handleMoveQueue = (fromIndex: number, toIndex: number) => {
    engine.reorderQueue(fromIndex, toIndex);
  };

  const handleRemoveQueue = (itemId: string) => {
    engine.removeFromQueue(itemId);
  };

  const handleRegenerate = () => {
    engine.regenerateQueue();
  };

  const handleFeedback = (feedback: TransitionUserFeedback) => {
    setSelectedFeedback(feedback);
    engine.submitFeedback(feedback);
    setFeedbackToast(`Feedback noted: ${feedback.replace('_', ' ')}`);
    setTimeout(() => setFeedbackToast(null), 3000);
  };

  const handleSafeTakeover = () => {
    const takeover = engine.takeoverToManual();
    if (onTakeoverToStudio) {
      onTakeoverToStudio(takeover.activeDeck, takeover.currentTrack);
    }
  };

  const handleEnergyProfileChange = (profile: AutopilotEnergyProfile) => {
    const updated = { ...config, energyProfile: profile };
    setConfig(updated);
    engine.updateConfig(updated);
  };

  const nextUpcoming = upcomingQueue[0];

  return (
    <div
      data-testid="autopilot-view"
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        width: '100%',
        backgroundColor: 'var(--bg-primary)',
        color: 'var(--text-primary)',
        overflowY: 'auto',
        padding: '20px 28px',
        gap: '20px',
        fontFamily: 'Inter, system-ui, sans-serif'
      }}
    >
      {/* 1. Main Header */}
      <header
        data-testid="autopilot-header"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: 'var(--bg-secondary)',
          border: '1px solid var(--border-default)',
          borderRadius: '12px',
          padding: '16px 24px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: 'var(--radius-md)',
              backgroundColor: 'var(--bg-elevated)',
              border: '1px solid var(--border-default)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <Compass size={18} strokeWidth={1.5} color="var(--accent-cyan)" />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 500, color: 'var(--text-primary)' }}>
                FLUXO AUTOPILOT
              </h1>
              <span
                data-testid="autopilot-state-badge"
                style={{
                  fontSize: '11px',
                  fontWeight: 500,
                  fontFamily: 'var(--font-mono)',
                  padding: '2px 8px',
                  borderRadius: '6px',
                  backgroundColor:
                    engineState === 'playing'
                      ? 'rgba(16, 185, 129, 0.2)'
                      : engineState === 'transitioning'
                      ? 'rgba(236, 72, 153, 0.2)'
                      : 'rgba(148, 163, 184, 0.2)',
                  color:
                    engineState === 'playing'
                      ? '#10B981'
                      : engineState === 'transitioning'
                      ? '#EC4899'
                      : '#94A3B8',
                  border:
                    engineState === 'playing'
                      ? '1px solid rgba(16, 185, 129, 0.4)'
                      : engineState === 'transitioning'
                      ? '1px solid rgba(236, 72, 153, 0.4)'
                      : '1px solid rgba(148, 163, 184, 0.3)'
                }}
              >
                {engineState}
              </span>
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted, #94A3B8)', marginTop: '2px' }}>
              {sessionName} • Deck {activeDeckId} Active
            </div>
          </div>
        </div>

        {/* Audio Output & Quick Status */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: '12px',
              color: '#94A3B8',
              background: 'rgba(255, 255, 255, 0.04)',
              padding: '6px 14px',
              borderRadius: '20px',
              border: '1px solid rgba(255, 255, 255, 0.06)'
            }}
          >
            <Volume2 size={15} color="var(--accent-cyan)" />
            <span>WASAPI 48kHz Stereo</span>
          </div>

          {/* Configuration drawer toggle */}
          <button
            onClick={() => setShowConfigDrawer(!showConfigDrawer)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              background: showConfigDrawer ? 'rgba(56, 189, 248, 0.15)' : 'rgba(255, 255, 255, 0.05)',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              borderRadius: '10px',
              padding: '8px 14px',
              color: showConfigDrawer ? 'var(--accent-cyan)' : 'var(--text-primary)',
              cursor: 'pointer',
              fontSize: '13px',
              fontWeight: 600,
              transition: 'all 0.2s ease'
            }}
          >
            <Sliders size={16} />
            <span>Config</span>
          </button>

          {/* Safe Takeover Action */}
          <button
            data-testid="autopilot-takeover-btn"
            onClick={handleSafeTakeover}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              background: 'rgba(245, 158, 11, 0.12)',
              border: '1px solid rgba(245, 158, 11, 0.3)',
              borderRadius: '10px',
              padding: '8px 14px',
              color: '#F59E0B',
              cursor: 'pointer',
              fontSize: '13px',
              fontWeight: 600
            }}
            title="Transfer live playback to manual DJ Studio control"
          >
            <ShieldAlert size={16} />
            <span>Takeover</span>
          </button>

          {/* Primary Start DJ / Stop DJ Button */}
          <button
            data-testid="autopilot-toggle-btn"
            onClick={handleToggleStartStop}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              background:
                engineState === 'playing' || engineState === 'transitioning'
                  ? '#EF4444'
                  : 'var(--accent-emerald)',
              color: engineState === 'playing' || engineState === 'transitioning' ? '#FFF' : '#080809',
              border: 'none',
              borderRadius: 'var(--radius-sm)',
              padding: '9px 18px',
              fontSize: '13px',
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: 'var(--shadow-sm)',
              transition: 'background-color 0.15s ease'
            }}
          >
            {engineState === 'playing' || engineState === 'transitioning' ? (
              <>
                <Square size={16} fill="#FFF" />
                <span>Stop DJ</span>
              </>
            ) : (
              <>
                <Play size={16} fill="#080809" />
                <span>Start DJ</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* 2. Library Intelligence Panel */}
      <section
        data-testid="library-intelligence-panel"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
          gap: '12px',
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-default)',
          borderRadius: '12px',
          padding: '16px 20px'
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 500 }}>
            Discovered
          </span>
          <span style={{ fontSize: '20px', fontWeight: 500, fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums', color: 'var(--text-primary)' }}>
            {libraryMetrics.totalDiscovered}
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 500 }}>
            Indexed
          </span>
          <span style={{ fontSize: '20px', fontWeight: 500, fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums', color: 'var(--text-primary)' }}>
            {libraryMetrics.tracksIndexed}
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 500 }}>
            Analysed
          </span>
          <span style={{ fontSize: '20px', fontWeight: 500, fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums', color: 'var(--text-primary)' }}>
            {libraryMetrics.tracksAnalysed}
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 500 }}>
            Cached Stems
          </span>
          <span style={{ fontSize: '20px', fontWeight: 500, fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums', color: 'var(--text-primary)' }}>
            {libraryMetrics.tracksWithStems}
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 500 }}>
            Awaiting deep
          </span>
          <span style={{ fontSize: '20px', fontWeight: 500, fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums', color: 'var(--text-secondary)' }}>
            {libraryMetrics.tracksAwaitingDeepAnalysis}
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 500 }}>
            Coverage
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '20px', fontWeight: 500, fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums', color: 'var(--accent-cyan)' }}>
              {libraryMetrics.libraryCoveragePercent}%
            </span>
            <div
              style={{
                flex: 1,
                height: '6px',
                borderRadius: '3px',
                backgroundColor: 'rgba(255, 255, 255, 0.1)',
                overflow: 'hidden'
              }}
            >
              <div
                style={{
                  height: '100%',
                  width: `${libraryMetrics.libraryCoveragePercent}%`,
                  backgroundColor: '#A78BFA'
                }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* 3. Session Configuration Drawer (Collapsible) */}
      {showConfigDrawer && (
        <section
          data-testid="autopilot-config-drawer"
          style={{
            background: 'rgba(18, 24, 38, 0.85)',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            borderRadius: '14px',
            padding: '18px 24px',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 700, color: '#F8FAFC' }}>
              AUTOPILOT SESSION CONFIGURATION
            </h3>
            <span style={{ fontSize: '12px', color: '#94A3B8' }}>Changes apply to next planned set</span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
            {/* Energy Arc Profile */}
            <div>
              <label style={{ fontSize: '12px', color: '#94A3B8', display: 'block', marginBottom: '8px' }}>
                Energy Progression Arc
              </label>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {(['warmup', 'building', 'steady', 'peak', 'continuous', 'winddown'] as AutopilotEnergyProfile[]).map(
                  (p) => (
                    <button
                      key={p}
                      onClick={() => handleEnergyProfileChange(p)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '8px',
                        border:
                          config.energyProfile === p
                            ? '1px solid var(--accent-cyan)'
                            : '1px solid rgba(255, 255, 255, 0.08)',
                        background:
                          config.energyProfile === p ? 'rgba(56, 189, 248, 0.15)' : 'rgba(255, 255, 255, 0.04)',
                        color: config.energyProfile === p ? 'var(--accent-cyan)' : 'var(--text-secondary)',
                        fontSize: '12px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        textTransform: 'capitalize'
                      }}
                    >
                      {p}
                    </button>
                  )
                )}
              </div>
            </div>

            {/* Vocal vs Instrumental Preference */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '12px' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Vocal Crossover Priority</span>
                <span style={{ color: 'var(--accent-cyan)', fontWeight: 600 }}>
                  {Math.round(config.vocalPreferenceRatio * 100)}%
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={Math.round(config.vocalPreferenceRatio * 100)}
                onChange={(e) => {
                  const val = Number(e.target.value) / 100;
                  const upd = { ...config, vocalPreferenceRatio: val };
                  setConfig(upd);
                  engine.updateConfig(upd);
                }}
                style={{ width: '100%', accentColor: 'var(--accent-cyan)' }}
              />
            </div>

            {/* Processing Quality Mode */}
            <div>
              <label style={{ fontSize: '12px', color: '#94A3B8', display: 'block', marginBottom: '8px' }}>
                Processing Quality / CPU Budget
              </label>
              <div style={{ display: 'flex', gap: '8px' }}>
                {(['low_resource', 'balanced', 'quality'] as ProcessingQuality[]).map((mode) => (
                  <button
                    key={mode}
                    onClick={() => {
                      const upd = { ...config, processingQuality: mode };
                      setConfig(upd);
                      engine.updateConfig(upd);
                    }}
                    style={{
                      flex: 1,
                      padding: '6px 10px',
                      borderRadius: '8px',
                      border:
                        config.processingQuality === mode
                          ? '1px solid #10B981'
                          : '1px solid rgba(255, 255, 255, 0.08)',
                      background:
                        config.processingQuality === mode
                          ? 'rgba(16, 185, 129, 0.15)'
                          : 'rgba(255, 255, 255, 0.04)',
                      color: config.processingQuality === mode ? '#10B981' : '#94A3B8',
                      fontSize: '11px',
                      fontWeight: 600,
                      cursor: 'pointer',
                      textTransform: 'capitalize'
                    }}
                  >
                    {mode.replace('_', ' ')}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 4. Live Performance View (Current Playing & Waveform) */}
      <section
        data-testid="autopilot-live-performance"
        className="hardware-panel"
        style={{
          display: 'grid',
          gridTemplateColumns: '1.2fr 1fr',
          gap: '20px',
          borderRadius: '12px',
          padding: '20px'
        }}
      >
        {/* Left: Now Playing Track + Scrolling Waveform */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '11px', fontWeight: 500, fontFamily: 'var(--font-mono)', color: 'var(--accent-cyan)' }}>
              Now playing · Deck {activeDeckId}
            </span>
            <div
              className="oled-well"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '2px 8px'
              }}
            >
              <span style={{ fontSize: '12px', fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums', color: 'var(--text-secondary)' }}>
                {Math.floor(currentTime / 60)}:{(Math.floor(currentTime) % 60).toString().padStart(2, '0')} /{' '}
                {Math.floor(duration / 60)}:{(Math.floor(duration) % 60).toString().padStart(2, '0')}
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            {currentTrack?.coverArtPath ? (
              <img
                src={`file:///${currentTrack.coverArtPath.replace(/\\/g, '/')}`}
                alt={currentTrack.title}
                style={{ width: '64px', height: '64px', borderRadius: '10px', objectFit: 'cover' }}
              />
            ) : (
              <div
                style={{
                  width: '64px',
                  height: '64px',
                  borderRadius: '10px',
                  backgroundColor: 'rgba(255, 255, 255, 0.06)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <Music size={28} color="#94A3B8" />
              </div>
            )}
            <div style={{ overflow: 'hidden' }}>
              <div
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: '18px',
                  fontWeight: 500,
                  whiteSpace: 'nowrap',
                  textOverflow: 'ellipsis',
                  overflow: 'hidden'
                }}
              >
                {currentTrack ? currentTrack.title : 'No Track Loaded'}
              </div>
              <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                {currentTrack ? currentTrack.artist : 'Waiting for Auto DJ start'}
              </div>
            </div>
          </div>

          {/* Scrolling Real-Time Waveform */}
          <div
            className="oled-well"
            style={{
              height: '80px',
              borderRadius: '8px',
              overflow: 'hidden'
            }}
          >
            <ScrollingWaveformCanvas
              deckA={deckAState}
              deckB={deckBState}
              waveformA={deckAState.currentTrack ? analysesMap.get(deckAState.currentTrack.id)?.waveformPeaks : null}
              waveformB={deckBState.currentTrack ? analysesMap.get(deckBState.currentTrack.id)?.waveformPeaks : null}
              beatGridA={deckAState.currentTrack ? analysesMap.get(deckAState.currentTrack.id)?.beatGrid : null}
              beatGridB={deckBState.currentTrack ? analysesMap.get(deckBState.currentTrack.id)?.beatGrid : null}
              height={80}
            />
          </div>

          {/* Live Transport Strip */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '4px' }}>
            <button
              onClick={handlePauseResume}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                background: 'rgba(255, 255, 255, 0.08)',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                borderRadius: '8px',
                padding: '8px 14px',
                color: '#FFF',
                cursor: 'pointer',
                fontSize: '13px',
                fontWeight: 600
              }}
            >
              {engineState === 'paused' ? <Play size={15} /> : <Pause size={15} />}
              <span>{engineState === 'paused' ? 'Resume' : 'Pause'}</span>
            </button>

            <button
              onClick={handleSkip}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                background: 'rgba(255, 255, 255, 0.08)',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                borderRadius: '8px',
                padding: '8px 14px',
                color: '#FFF',
                cursor: 'pointer',
                fontSize: '13px',
                fontWeight: 500
              }}
            >
              <SkipForward size={15} strokeWidth={1.5} />
              <span>Skip Track</span>
            </button>

            <button
              data-testid="autopilot-mix-now-btn"
              onClick={() => engine.executeAutonomousTransition()}
              disabled={engineState !== 'playing'}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                backgroundColor: engineState === 'playing' ? 'var(--accent-cyan)' : 'var(--bg-elevated)',
                border: '1px solid var(--border-default)',
                borderRadius: '8px',
                padding: '8px 14px',
                color: engineState === 'playing' ? '#080809' : 'var(--text-muted)',
                cursor: engineState === 'playing' ? 'pointer' : 'not-allowed',
                fontSize: '13px',
                fontWeight: 500
              }}
              title="Trigger an immediate beatmatched transition to the next track"
            >
              <Zap size={15} strokeWidth={1.5} />
              <span>{engineState === 'transitioning' ? 'Mixing...' : 'Mix now'}</span>
            </button>

            {/* User feedback buttons */}
            <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '11px', color: '#94A3B8', marginRight: '4px' }}>Mix Quality:</span>
              <button
                onClick={() => handleFeedback('good')}
                style={{
                  background: selectedFeedback === 'good' ? 'rgba(16, 185, 129, 0.25)' : 'rgba(255, 255, 255, 0.06)',
                  border: selectedFeedback === 'good' ? '1px solid #10B981' : '1px solid rgba(255, 255, 255, 0.1)',
                  borderRadius: '6px',
                  padding: '6px',
                  color: selectedFeedback === 'good' ? '#10B981' : '#94A3B8',
                  cursor: 'pointer'
                }}
                title="Good Mix"
              >
                <ThumbsUp size={14} />
              </button>
              <button
                onClick={() => handleFeedback('bad')}
                style={{
                  background: selectedFeedback === 'bad' ? 'rgba(239, 68, 68, 0.25)' : 'rgba(255, 255, 255, 0.06)',
                  border: selectedFeedback === 'bad' ? '1px solid #EF4444' : '1px solid rgba(255, 255, 255, 0.1)',
                  borderRadius: '6px',
                  padding: '6px',
                  color: selectedFeedback === 'bad' ? '#EF4444' : '#94A3B8',
                  cursor: 'pointer'
                }}
                title="Bad Mix"
              >
                <ThumbsDown size={14} />
              </button>
              <button
                onClick={() => handleFeedback('vocals_clashed')}
                style={{
                  background:
                    selectedFeedback === 'vocals_clashed' ? 'rgba(245, 158, 11, 0.25)' : 'rgba(255, 255, 255, 0.06)',
                  border:
                    selectedFeedback === 'vocals_clashed'
                      ? '1px solid #F59E0B'
                      : '1px solid rgba(255, 255, 255, 0.1)',
                  borderRadius: '6px',
                  padding: '6px 8px',
                  color: selectedFeedback === 'vocals_clashed' ? '#F59E0B' : '#94A3B8',
                  cursor: 'pointer',
                  fontSize: '11px',
                  fontWeight: 600
                }}
                title="Vocals Clashed"
              >
                Vocal Clash
              </button>
            </div>
          </div>
          {feedbackToast && (
            <div style={{ fontSize: '11px', color: '#10B981', textAlign: 'right' }}>{feedbackToast}</div>
          )}
        </div>

        {/* Right: Next Track Prepared & Transition Card */}
        <div
          style={{
            background: 'rgba(0, 0, 0, 0.25)',
            border: '1px solid rgba(255, 255, 255, 0.06)',
            borderRadius: '12px',
            padding: '16px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between'
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
              <span style={{ fontSize: '11px', fontWeight: 500, fontFamily: 'var(--font-mono)', color: 'var(--deck-b-primary)' }}>
                Next up · Deck {activeDeckId === 'A' ? 'B' : 'A'}
              </span>
              {nextUpcoming && (
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 500,
                    fontFamily: 'var(--font-mono)',
                    padding: '2px 8px',
                    borderRadius: '6px',
                    backgroundColor: 'var(--deck-b-bg)',
                    color: 'var(--deck-b-primary)',
                    border: '1px solid var(--deck-b-border)'
                  }}
                >
                  {nextUpcoming.plannedTransition?.family.replace('_', ' ') ?? 'Beatmix'}
                </span>
              )}
            </div>

            {nextUpcoming ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                {nextUpcoming.track.coverArtPath ? (
                  <img
                    src={`file:///${nextUpcoming.track.coverArtPath.replace(/\\/g, '/')}`}
                    alt={nextUpcoming.track.title}
                    style={{ width: '54px', height: '54px', borderRadius: '8px', objectFit: 'cover' }}
                  />
                ) : (
                  <div
                    style={{
                      width: '54px',
                      height: '54px',
                      borderRadius: '8px',
                      backgroundColor: 'rgba(255, 255, 255, 0.05)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    <Music size={22} color="#94A3B8" />
                  </div>
                )}
                <div style={{ overflow: 'hidden' }}>
                  <div
                    style={{
                      fontFamily: 'var(--font-display)',
                      fontSize: '16px',
                      fontWeight: 500,
                      whiteSpace: 'nowrap',
                      textOverflow: 'ellipsis',
                      overflow: 'hidden'
                    }}
                  >
                    {nextUpcoming.track.title}
                  </div>
                  <div style={{ fontSize: '12px', color: '#94A3B8', marginTop: '2px' }}>
                    {nextUpcoming.track.artist}
                  </div>
                </div>
              </div>
            ) : (
              <div style={{ color: '#94A3B8', fontSize: '13px' }}>No upcoming track in queue</div>
            )}
          </div>

          {/* Explanation Card */}
          {nextUpcoming?.plannedTransition && (
            <div
              style={{
                marginTop: '14px',
                background: 'rgba(236, 72, 153, 0.08)',
                border: '1px solid rgba(236, 72, 153, 0.2)',
                borderRadius: '8px',
                padding: '10px 12px',
                fontSize: '12px',
                color: '#F8FAFC',
                lineHeight: 1.4
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--accent-cyan)', fontWeight: 600 }}>
                <Zap size={14} />
                <span>Planned Transition</span>
              </div>
              <div style={{ marginTop: '4px', color: '#E2E8F0' }}>
                {nextUpcoming.plannedTransition.explanation}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 5. Upcoming Set (Queue Management & Locking) */}
      <section
        data-testid="upcoming-set-section"
        className="hardware-panel"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
          borderRadius: '12px',
          padding: '20px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '16px', fontWeight: 500 }}>
              Upcoming set ({upcomingQueue.length} tracks)
            </h2>
            <span style={{ fontSize: '12px', color: '#94A3B8' }}>
              Autonomous lookahead sequence • Pinned tracks are preserved upon regeneration
            </span>
          </div>

          <button
            data-testid="regenerate-set-btn"
            onClick={handleRegenerate}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              background: 'rgba(255, 255, 255, 0.06)',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              borderRadius: '8px',
              padding: '6px 14px',
              color: '#F8FAFC',
              cursor: 'pointer',
              fontSize: '12px',
              fontWeight: 600
            }}
          >
            <RefreshCw size={14} />
            <span>Regenerate Set</span>
          </button>
        </div>

        {upcomingQueue.length === 0 ? (
          <div
            style={{
              padding: '30px',
              textAlign: 'center',
              color: '#94A3B8',
              fontSize: '13px'
            }}
          >
            No tracks in upcoming set. Click Start DJ or add tracks to library.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {upcomingQueue.map((item, index) => {
              const analysis = analysesMap.get(item.track.id);
              return (
                <div
                  key={item.id}
                  data-testid={`set-item-${item.id}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    background: item.isLocked ? 'rgba(0, 242, 254, 0.05)' : 'rgba(255, 255, 255, 0.02)',
                    border: item.isLocked
                      ? '1px solid rgba(0, 242, 254, 0.3)'
                      : '1px solid rgba(255, 255, 255, 0.06)',
                    borderRadius: '10px',
                    padding: '10px 16px'
                  }}
                >
                  {/* Left: Position, Art, Track Info */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flex: 1, overflow: 'hidden' }}>
                    <span style={{ fontSize: '12px', fontWeight: 700, color: '#94A3B8', width: '20px' }}>
                      #{index + 1}
                    </span>

                    {item.track.coverArtPath ? (
                      <img
                        src={`file:///${item.track.coverArtPath.replace(/\\/g, '/')}`}
                        alt={item.track.title}
                        style={{ width: '40px', height: '40px', borderRadius: '6px', objectFit: 'cover' }}
                      />
                    ) : (
                      <div
                        style={{
                          width: '40px',
                          height: '40px',
                          borderRadius: '6px',
                          backgroundColor: 'rgba(255, 255, 255, 0.05)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                      >
                        <Music size={18} color="#94A3B8" />
                      </div>
                    )}

                    <div style={{ overflow: 'hidden', paddingRight: '12px' }}>
                      <div
                        style={{
                          fontSize: '14px',
                          fontWeight: 600,
                          whiteSpace: 'nowrap',
                          textOverflow: 'ellipsis',
                          overflow: 'hidden'
                        }}
                      >
                        {item.track.title}
                      </div>
                      <div style={{ fontSize: '12px', color: '#94A3B8' }}>{item.track.artist}</div>
                    </div>
                  </div>

                  {/* Middle: Badges (BPM, Key, Transition Family, Readiness) */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginRight: '16px' }}>
                    {analysis?.bpm && (
                      <span
                        style={{
                          fontSize: '11px',
                          fontWeight: 600,
                          padding: '2px 7px',
                          borderRadius: '6px',
                          backgroundColor: 'rgba(255, 255, 255, 0.06)',
                          color: '#F8FAFC'
                        }}
                      >
                        {Math.round(analysis.bpm)} BPM
                      </span>
                    )}

                    {analysis?.camelotCode && (
                      <span
                        style={{
                          fontSize: '11px',
                          fontWeight: 700,
                          padding: '2px 7px',
                          borderRadius: '6px',
                          backgroundColor: 'rgba(139, 92, 246, 0.15)',
                          color: '#A78BFA'
                        }}
                      >
                        {analysis.camelotCode}
                      </span>
                    )}

                    {item.plannedTransition && (
                      <span
                        style={{
                          fontSize: '11px',
                          fontWeight: 600,
                          padding: '2px 7px',
                          borderRadius: '6px',
                          backgroundColor: 'rgba(236, 72, 153, 0.15)',
                          color: '#EC4899'
                        }}
                      >
                        {item.plannedTransition.family.replace('_', ' ')}
                      </span>
                    )}

                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: 600,
                        padding: '2px 7px',
                        borderRadius: '6px',
                        backgroundColor:
                          item.readinessStatus === 'ready'
                            ? 'rgba(16, 185, 129, 0.15)'
                            : item.readinessStatus === 'fallback_ready'
                            ? 'rgba(56, 189, 248, 0.15)'
                            : 'rgba(245, 158, 11, 0.15)',
                        color:
                          item.readinessStatus === 'ready'
                            ? '#10B981'
                            : item.readinessStatus === 'fallback_ready'
                            ? '#38BDF8'
                            : '#F59E0B'
                      }}
                    >
                      {item.readinessStatus === 'ready'
                        ? 'Stems Ready'
                        : item.readinessStatus === 'fallback_ready'
                        ? 'Beatmix Ready'
                        : 'Analyzing'}
                    </span>
                  </div>

                  {/* Right: Actions (Lock Pin, Move Up/Down, Remove) */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <button
                      onClick={() => handleLockToggle(item.id, item.isLocked)}
                      style={{
                        background: item.isLocked ? 'rgba(56, 189, 248, 0.2)' : 'transparent',
                        border: 'none',
                        borderRadius: '6px',
                        padding: '6px',
                        color: item.isLocked ? 'var(--accent-cyan)' : 'var(--text-secondary)',
                        cursor: 'pointer'
                      }}
                      title={item.isLocked ? 'Unlock track' : 'Pin track position'}
                    >
                      {item.isLocked ? <Lock size={15} /> : <Unlock size={15} />}
                    </button>

                    <button
                      disabled={index === 0}
                      onClick={() => handleMoveQueue(index, index - 1)}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        padding: '6px',
                        color: index === 0 ? '#475569' : '#94A3B8',
                        cursor: index === 0 ? 'default' : 'pointer'
                      }}
                      title="Move up"
                    >
                      <ArrowUp size={15} />
                    </button>

                    <button
                      disabled={index === upcomingQueue.length - 1}
                      onClick={() => handleMoveQueue(index, index + 1)}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        padding: '6px',
                        color: index === upcomingQueue.length - 1 ? '#475569' : '#94A3B8',
                        cursor: index === upcomingQueue.length - 1 ? 'default' : 'pointer'
                      }}
                      title="Move down"
                    >
                      <ArrowDown size={15} />
                    </button>

                    <button
                      onClick={() => handleRemoveQueue(item.id)}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        padding: '6px',
                        color: '#EF4444',
                        cursor: 'pointer'
                      }}
                      title="Remove from set"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
