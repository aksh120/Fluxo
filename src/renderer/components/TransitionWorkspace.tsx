/**
 * TransitionWorkspace.tsx
 * Signature visual component for Fluxo DJ Studio
 * Renders shared dual-track aligned timeline, phrase grids, vocal activity overlays,
 * bass/vocal handoff markers, transition family selector, and human-readable plan explanation.
 */

import React from 'react';
import {
  Zap,
  Mic,
  Sliders,
  Play,
  RotateCcw,
  Volume2,
  Disc,
  TrendingUp,
  Flame,
  Waves,
  Activity
} from 'lucide-react';
import { Button } from './Button';
import type { Track } from '../../shared/types';
import type { TransitionPlan, TransitionFamily } from '../audio/TransitionPlanner';

export interface TransitionWorkspaceProps {
  trackA: Track | null;
  trackB: Track | null;
  plan: TransitionPlan | null;
  progress: number; // 0.0 to 1.0
  isActive: boolean;
  isAnalyzing?: boolean;
  onTriggerTransition: () => void;
  onSelectFamily: (family: TransitionFamily) => void;
  onCancelTransition?: () => void;
  onPreviewTransition?: () => void;
}

const FAMILIES: { id: TransitionFamily; label: string; icon: React.ReactNode }[] = [
  { id: 'vocal_crossover', label: 'Vocal Crossover', icon: <Mic size={13} /> },
  { id: 'bass_swap', label: 'Bass Swap', icon: <Zap size={13} /> },
  { id: 'phrase_beatmix', label: 'Phrase Beatmix', icon: <Sliders size={13} /> },
  { id: 'instrumental_handoff', label: 'Inst. Handoff', icon: <Disc size={13} /> },
  { id: 'breakdown_build', label: 'Breakdown / Build', icon: <TrendingUp size={13} /> },
  { id: 'drop_transition', label: 'Drop Punch', icon: <Flame size={13} /> },
  { id: 'echo_out', label: 'Echo Out', icon: <Waves size={13} /> }
];

export const TransitionWorkspace: React.FC<TransitionWorkspaceProps> = ({
  trackA,
  trackB,
  plan,
  progress,
  isActive,
  isAnalyzing = false,
  onTriggerTransition,
  onSelectFamily,
  onCancelTransition,
  onPreviewTransition
}) => {
  const hasBothTracks = Boolean(trackA && trackB);

  // Confidence styling
  const confidencePct = plan ? Math.round(plan.confidence * 100) : 0;
  const confidenceColorHex =
    confidencePct >= 85 ? '#22C55E' : confidencePct >= 70 ? '#F59E0B' : '#FB7185';

  return (
    <div
      data-testid="transition-workspace"
      style={{
        width: '100%',
        backgroundColor: 'var(--bg-card, #19191C)',
        border: '1px solid var(--border-default, #26262B)',
        borderRadius: 'var(--radius-lg, 12px)',
        padding: '20px 24px',
        boxShadow: '0 8px 32px rgba(0, 0, 0, 0.45)',
        display: 'flex',
        flexDirection: 'column',
        gap: '16px',
        color: 'var(--text-primary, #F1F5F9)'
      }}
    >
      {/* Workspace Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: '1px solid var(--border-glass, rgba(255, 255, 255, 0.08))',
          paddingBottom: '14px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '8px',
              backgroundColor: 'rgba(56, 189, 248, 0.12)',
              border: '1px solid rgba(56, 189, 248, 0.3)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}
          >
            <Activity size={18} color="var(--deck-a-primary, #38BDF8)" />
          </div>
          <div>
            <h3
              style={{
                fontFamily: 'var(--font-display, "Rajdhani", sans-serif)',
                fontSize: '15px',
                fontWeight: 700,
                letterSpacing: '0.04em',
                color: 'var(--text-primary)',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                margin: 0
              }}
            >
              <span>Transition Workspace</span>
              {isActive && (
                <span
                  style={{
                    padding: '2px 8px',
                    fontSize: '10px',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.06em',
                    backgroundColor: 'rgba(56, 189, 248, 0.2)',
                    color: 'var(--deck-a-primary, #38BDF8)',
                    border: '1px solid var(--deck-a-primary, #38BDF8)',
                    borderRadius: '12px'
                  }}
                >
                  Mixing Live ({Math.round(progress * 100)}%)
                </span>
              )}
            </h3>
            <p style={{ margin: '3px 0 0 0', fontSize: '12px', color: 'var(--text-secondary)' }}>
              Harmonic phrase matching, vocal activity analysis & frequency management
            </p>
          </div>
        </div>

        {/* Confidence & Analysis Status */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {isAnalyzing && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '11px',
                fontWeight: 600,
                color: 'var(--deck-a-primary, #38BDF8)',
                backgroundColor: 'rgba(56, 189, 248, 0.1)',
                padding: '4px 12px',
                borderRadius: '16px',
                border: '1px solid rgba(56, 189, 248, 0.3)'
              }}
            >
              <span
                style={{
                  width: '6px',
                  height: '6px',
                  borderRadius: '50%',
                  backgroundColor: 'var(--deck-a-primary, #38BDF8)'
                }}
              />
              <span>Analyzing Stems & Phrasing...</span>
            </div>
          )}

          {plan && hasBothTracks && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '5px 12px',
                borderRadius: '6px',
                backgroundColor: 'var(--bg-surface, #111113)',
                border: '1px solid var(--border-default, #26262B)',
                fontSize: '12px'
              }}
            >
              <span style={{ color: 'var(--text-muted)' }}>Match Confidence:</span>
              <span style={{ fontWeight: 700, color: confidenceColorHex, fontFamily: 'var(--font-mono)' }}>
                {confidencePct}%
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Visual Dual Timeline Canvas */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          minHeight: '140px',
          backgroundColor: 'var(--bg-primary, #080809)',
          borderRadius: '10px',
          border: '1px solid var(--border-subtle, #1F1F24)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '14px 16px',
          boxSizing: 'border-box'
        }}
      >
        {hasBothTracks ? (
          <>
            {/* Track A Strip (Outgoing - Cyan) */}
            <div style={{ width: '100%', display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 800,
                  fontFamily: 'var(--font-mono)',
                  letterSpacing: '0.06em',
                  color: 'var(--deck-a-primary, #38BDF8)',
                  textTransform: 'uppercase',
                  width: '56px',
                  flexShrink: 0
                }}
              >
                Deck A
              </span>
              <div
                style={{
                  position: 'relative',
                  flex: 1,
                  height: '38px',
                  backgroundColor: 'var(--bg-surface, #111113)',
                  borderRadius: '6px',
                  overflow: 'hidden',
                  border: '1px solid var(--border-subtle, #1F1F24)'
                }}
              >
                {/* Simulated waveform peak blocks */}
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-around',
                    opacity: 0.35,
                    padding: '0 8px'
                  }}
                >
                  {Array.from({ length: 48 }).map((_, i) => (
                    <div
                      key={i}
                      style={{
                        width: '3px',
                        backgroundColor: 'var(--deck-a-primary, #38BDF8)',
                        borderRadius: '2px',
                        height: `${20 + ((i * 17) % 70)}%`
                      }}
                    />
                  ))}
                </div>

                {/* Vocal Region Overlay */}
                <div
                  style={{
                    position: 'absolute',
                    top: 0,
                    bottom: 0,
                    left: '20%',
                    width: '55%',
                    backgroundColor: 'rgba(168, 85, 247, 0.22)',
                    borderLeft: '1px solid rgba(168, 85, 247, 0.6)',
                    borderRight: '1px solid rgba(168, 85, 247, 0.6)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '10px',
                    fontWeight: 600,
                    color: '#F3E8FF',
                    gap: '4px'
                  }}
                >
                  <Mic size={12} color="#D8B4FE" />
                  <span>Active Vocal Phrase</span>
                </div>

                {/* Transition Out Region Bracket */}
                <div
                  style={{
                    position: 'absolute',
                    top: 0,
                    bottom: 0,
                    left: '60%',
                    width: '38%',
                    backgroundColor: 'rgba(56, 189, 248, 0.18)',
                    borderRight: '2px solid var(--deck-a-primary, #38BDF8)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'flex-end',
                    paddingRight: '10px',
                    fontSize: '10px',
                    fontWeight: 700,
                    color: 'var(--deck-a-primary, #38BDF8)'
                  }}
                >
                  Outgoing Mix
                </div>
              </div>
            </div>

            {/* Overlap & Handoff Indicators */}
            <div style={{ position: 'relative', width: '100%', height: '24px', display: 'flex', alignItems: 'center' }}>
              {/* Bass Swap Marker */}
              <div
                style={{
                  position: 'absolute',
                  left: '70%',
                  transform: 'translateX(-50%)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '2px 8px',
                  borderRadius: '12px',
                  backgroundColor: 'rgba(245, 158, 11, 0.18)',
                  border: '1px solid rgba(245, 158, 11, 0.5)',
                  fontSize: '10px',
                  fontWeight: 700,
                  color: '#FCD34D',
                  boxShadow: '0 2px 6px rgba(0, 0, 0, 0.3)',
                  zIndex: 2
                }}
              >
                <Zap size={11} color="#F59E0B" fill="#F59E0B" />
                <span>Bass Swap</span>
              </div>

              {/* Vocal Handoff Marker */}
              <div
                style={{
                  position: 'absolute',
                  left: '80%',
                  transform: 'translateX(-50%)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '2px 8px',
                  borderRadius: '12px',
                  backgroundColor: 'rgba(168, 85, 247, 0.18)',
                  border: '1px solid rgba(168, 85, 247, 0.5)',
                  fontSize: '10px',
                  fontWeight: 700,
                  color: '#F3E8FF',
                  boxShadow: '0 2px 6px rgba(0, 0, 0, 0.3)',
                  zIndex: 2
                }}
              >
                <Mic size={11} color="#C084FC" />
                <span>Vocal Handoff</span>
              </div>

              {/* Active playback crossfader cursor */}
              {isActive && (
                <div
                  style={{
                    position: 'absolute',
                    top: 0,
                    bottom: 0,
                    width: '2px',
                    backgroundColor: '#FFFFFF',
                    boxShadow: '0 0 10px #FFFFFF',
                    zIndex: 10,
                    left: `${60 + progress * 35}%`,
                    transition: 'left 75ms linear'
                  }}
                />
              )}
            </div>

            {/* Track B Strip (Incoming - Magenta/Coral) */}
            <div style={{ width: '100%', display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 800,
                  fontFamily: 'var(--font-mono)',
                  letterSpacing: '0.06em',
                  color: 'var(--deck-b-primary, #FB7185)',
                  textTransform: 'uppercase',
                  width: '56px',
                  flexShrink: 0
                }}
              >
                Deck B
              </span>
              <div
                style={{
                  position: 'relative',
                  flex: 1,
                  height: '38px',
                  backgroundColor: 'var(--bg-surface, #111113)',
                  borderRadius: '6px',
                  overflow: 'hidden',
                  border: '1px solid var(--border-subtle, #1F1F24)'
                }}
              >
                {/* Waveform peaks */}
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-around',
                    opacity: 0.35,
                    padding: '0 8px'
                  }}
                >
                  {Array.from({ length: 48 }).map((_, i) => (
                    <div
                      key={i}
                      style={{
                        width: '3px',
                        backgroundColor: 'var(--deck-b-primary, #FB7185)',
                        borderRadius: '2px',
                        height: `${20 + ((i * 23) % 75)}%`
                      }}
                    />
                  ))}
                </div>

                {/* Instrumental Intro Lead-in */}
                <div
                  style={{
                    position: 'absolute',
                    top: 0,
                    bottom: 0,
                    left: '0%',
                    width: '45%',
                    backgroundColor: 'rgba(56, 189, 248, 0.18)',
                    borderRight: '1px solid rgba(56, 189, 248, 0.5)',
                    display: 'flex',
                    alignItems: 'center',
                    paddingLeft: '10px',
                    fontSize: '10px',
                    fontWeight: 600,
                    color: 'var(--deck-a-primary, #38BDF8)'
                  }}
                >
                  Clean Instrumental
                </div>

                {/* Incoming Vocal Enter point */}
                <div
                  style={{
                    position: 'absolute',
                    top: 0,
                    bottom: 0,
                    left: '45%',
                    width: '50%',
                    backgroundColor: 'rgba(251, 113, 133, 0.22)',
                    borderLeft: '1px solid rgba(251, 113, 133, 0.6)',
                    borderRight: '1px solid rgba(251, 113, 133, 0.6)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '10px',
                    fontWeight: 600,
                    color: '#FFE4E6',
                    gap: '4px'
                  }}
                >
                  <Mic size={12} color="#FDA4AF" />
                  <span>Incoming Vocal Phrase</span>
                </div>
              </div>
            </div>
          </>
        ) : (
          <div
            style={{
              width: '100%',
              height: '130px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '10px',
              textAlign: 'center'
            }}
          >
            <div
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '50%',
                backgroundColor: 'rgba(255, 255, 255, 0.04)',
                border: '1px solid var(--border-default, #26262B)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <Sliders size={20} color="var(--text-muted, #64748B)" />
            </div>
            <div>
              <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                Awaiting Dual-Deck Tracks
              </div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '3px' }}>
                Load tracks into both Deck A and Deck B to plan transition
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Dynamic Explanation Card */}
      {plan && hasBothTracks && (
        <div
          data-testid="plan-explanation-card"
          style={{
            width: '100%',
            backgroundColor: 'rgba(0, 0, 0, 0.4)',
            border: '1px solid var(--border-default, #26262B)',
            borderRadius: '8px',
            padding: '12px 16px',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '12px',
            boxSizing: 'border-box'
          }}
        >
          <div
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '6px',
              backgroundColor: 'rgba(56, 189, 248, 0.12)',
              border: '1px solid rgba(56, 189, 248, 0.3)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              marginTop: '2px'
            }}
          >
            <Zap size={14} color="var(--deck-a-primary, #38BDF8)" />
          </div>
          <div style={{ flex: 1 }}>
            <div
              style={{
                fontSize: '11px',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                color: 'var(--deck-a-primary, #38BDF8)',
                marginBottom: '4px'
              }}
            >
              Plan Analysis • {plan.family.replace('_', ' ').toUpperCase()} ({plan.timing.durationBars} Bars)
            </div>
            <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)', lineHeight: '1.5' }}>
              {plan.explanation}
            </p>
          </div>
        </div>
      )}

      {/* Transition Family Picker Strip */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <span
          style={{
            fontSize: '10px',
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: '0.08em',
            color: 'var(--text-muted, #64748B)'
          }}
        >
          Transition Style Family
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {FAMILIES.map((fam) => {
            const isSelected = plan?.family === fam.id;
            return (
              <button
                key={fam.id}
                onClick={() => onSelectFamily(fam.id)}
                disabled={!hasBothTracks || isActive}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '7px 14px',
                  borderRadius: '6px',
                  fontSize: '12px',
                  fontWeight: 600,
                  whiteSpace: 'nowrap',
                  cursor: !hasBothTracks || isActive ? 'not-allowed' : 'pointer',
                  opacity: !hasBothTracks ? 0.35 : 1,
                  backgroundColor: isSelected ? 'rgba(56, 189, 248, 0.15)' : 'var(--bg-surface, #111113)',
                  border: isSelected
                    ? '1px solid var(--deck-a-primary, #38BDF8)'
                    : '1px solid var(--border-default, #26262B)',
                  color: isSelected ? 'var(--deck-a-primary, #38BDF8)' : 'var(--text-secondary, #94A3B8)',
                  boxShadow: isSelected ? '0 0 10px rgba(56, 189, 248, 0.2)' : 'none',
                  transition: 'all var(--transition-fast, 0.15s ease)'
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center' }}>{fam.icon}</span>
                <span>{fam.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom Transport Triggers */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingTop: '14px',
          borderTop: '1px solid var(--border-glass, rgba(255, 255, 255, 0.08))'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: 'var(--text-secondary)' }}>
          <span>Timing Window:</span>
          <span
            style={{
              fontFamily: 'var(--font-mono)',
              fontWeight: 600,
              color: 'var(--text-primary)',
              backgroundColor: 'var(--bg-surface, #111113)',
              border: '1px solid var(--border-default, #26262B)',
              padding: '3px 8px',
              borderRadius: '4px'
            }}
          >
            {plan ? `${Math.round(plan.timing.durationSeconds)}s (${plan.timing.durationBars} bars)` : '16 bars'}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {onPreviewTransition && (
            <Button
              variant="secondary"
              size="sm"
              onClick={onPreviewTransition}
              disabled={!hasBothTracks || isActive}
            >
              Audition Preview
            </Button>
          )}

          {isActive ? (
            <Button variant="danger" size="sm" onClick={onCancelTransition}>
              Cancel Transition
            </Button>
          ) : (
            <Button
              variant="primary"
              size="sm"
              onClick={onTriggerTransition}
              disabled={!hasBothTracks}
              leftIcon={<Zap size={14} />}
              style={{
                backgroundColor: hasBothTracks ? 'var(--deck-play, #22C55E)' : undefined,
                borderColor: hasBothTracks ? '#22C55E' : undefined
              }}
            >
              Execute DJ Transition
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};
