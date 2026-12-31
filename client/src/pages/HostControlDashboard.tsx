import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Ban,
  BarChart3,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  Flag,
  Lock,
  Minus,
  Music,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sliders,
  Trophy,
  Unlock,
  UserCheck,
  UserX,
  Users,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import {
  OPTION_LABELS,
  REALTIME_CHANNEL_PREFIX,
  REALTIME_EVENT_NAME,
  type GameStateSyncPayload,
  type RealtimeSessionEvent,
} from '@quiz-platform/shared';
import { apiFetch, getAuthToken, resolveMediaUrl } from '../lib/api';
import { getSupabaseClient } from '../lib/supabase';
import { soundEngine } from '../lib/sound';
import { useSyncedTimer } from '../hooks/useSyncedTimer';
import { ThemeSelector } from '../components/ThemeSelector';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { ArcadePodium } from '../components/ArcadePodium';
import { DecryptedText } from '../components/reactbits/DecryptedText';
import { CountUp } from '../components/reactbits/CountUp';
import { ConfettiBurst } from '../components/reactbits/ConfettiBurst';

export function HostControlDashboard() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();

  const [state, setState] = useState<GameStateSyncPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [customSec, setCustomSec] = useState('30');
  const [selectedParticipantId, setSelectedParticipantId] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<'controls' | 'stage' | 'players'>('stage');
  const [isConnected, setIsConnected] = useState(true);
  const [onlineIds, setOnlineIds] = useState<Set<string>>(new Set());

  const { seconds, progress } = useSyncedTimer(state?.timer);
  const reconcileTimerRef = useRef<number | null>(null);

  const fetchHostState = useCallback(async () => {
    if (!sessionId) return;
    try {
      const res = await apiFetch<{ state: GameStateSyncPayload }>(
        `/api/sessions/${sessionId}/host-state`
      );
      setState(res.state);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Host session');
    }
  }, [sessionId]);

  const sendHostAction = useCallback(
    async (action: string, body: Record<string, unknown> = {}) => {
      if (!sessionId) return;
      try {
        setActionError(null);
        const res = await apiFetch<{ state: GameStateSyncPayload }>(
          `/api/sessions/${sessionId}/host/${action}`,
          {
            method: 'POST',
            body: JSON.stringify(body),
          }
        );
        setState(res.state);
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Host action failed');
      }
    },
    [sessionId]
  );

  // Initial load + Supabase Realtime subscription (Broadcast + Presence)
  useEffect(() => {
    const token = getAuthToken();
    if (!token || !sessionId) {
      navigate('/auth');
      return;
    }

    fetchHostState();

    const supabase = getSupabaseClient();
    if (!supabase) {
      const pollId = window.setInterval(fetchHostState, 2000);
      return () => {
        soundEngine.setLobbyMusic(false);
        window.clearInterval(pollId);
      };
    }

    const channel = supabase.channel(`${REALTIME_CHANNEL_PREFIX}${sessionId}`, {
      config: {
        presence: { key: `host:${sessionId}` },
      },
    });

    channel
      .on('broadcast', { event: REALTIME_EVENT_NAME }, ({ payload }) => {
        const evt = payload as RealtimeSessionEvent;
        if (!evt) return;
        if (evt.type === 'timer_sync') {
          setState((prev) => (prev ? { ...prev, timer: evt.timer } : prev));
        } else if (evt.type === 'audio_state') {
          setState((prev) =>
            prev ? { ...prev, settings: { ...prev.settings, ...evt.audio } } : prev
          );
        } else {
          fetchHostState();
        }
      })
      .on('presence', { event: 'sync' }, () => {
        const presenceState = channel.presenceState<{ participantId?: string }>();
        const active = new Set<string>();
        for (const entries of Object.values(presenceState)) {
          for (const entry of entries) {
            if (entry.participantId) active.add(entry.participantId);
          }
        }
        setOnlineIds(active);
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setIsConnected(true);
          channel.track({ role: 'host' });
          fetchHostState();
        } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setIsConnected(false);
        }
      });

    const fallbackPoll = window.setInterval(fetchHostState, 10000);

    return () => {
      soundEngine.setLobbyMusic(false);
      window.clearInterval(fallbackPoll);
      supabase.removeChannel(channel);
    };
  }, [sessionId, navigate, fetchHostState]);

  // Auto-reconcile COUNTDOWN -> QUESTION_ACTIVE and QUESTION_ACTIVE -> QUESTION_ENDED
  useEffect(() => {
    if (reconcileTimerRef.current) {
      window.clearTimeout(reconcileTimerRef.current);
      reconcileTimerRef.current = null;
    }
    if (!state) return;

    const offset = state.timer.serverNow - Date.now();
    if (state.phase === 'COUNTDOWN' && state.timer.countdownEndsAt) {
      const delay = Math.max(50, state.timer.countdownEndsAt - (Date.now() + offset) + 80);
      reconcileTimerRef.current = window.setTimeout(fetchHostState, delay);
    } else if (
      state.phase === 'QUESTION_ACTIVE' &&
      state.timer.enabled &&
      state.timer.isRunning &&
      !state.timer.isPaused &&
      state.timer.endsAt
    ) {
      const delay = Math.max(50, state.timer.endsAt - (Date.now() + offset) + 120);
      reconcileTimerRef.current = window.setTimeout(fetchHostState, delay);
    }

    return () => {
      if (reconcileTimerRef.current) {
        window.clearTimeout(reconcileTimerRef.current);
        reconcileTimerRef.current = null;
      }
    };
  }, [
    state?.phase,
    state?.timer.countdownEndsAt,
    state?.timer.endsAt,
    state?.timer.isRunning,
    state?.timer.isPaused,
    state?.timer.enabled,
    state?.timer.serverNow,
    fetchHostState,
  ]);

  useEffect(() => {
    if (!state) return;
    const shouldPlayMusic =
      state.settings.musicEnabled &&
      (state.phase === 'LOBBY' || state.phase === 'QUESTION_ACTIVE');
    soundEngine.setLobbyMusic(shouldPlayMusic);
  }, [state?.settings.musicEnabled, state?.phase]);

  const copyJoinLink = () => {
    if (!state) return;
    const url = `${window.location.origin}/join?pin=${state.gamePin}`;
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  if (error) {
    return (
      <div className="theme-transition flex min-h-dvh flex-col items-center justify-center bg-page p-6 text-ink">
        <p className="text-sm font-semibold text-danger-ink">{error}</p>
        <button
          onClick={() => navigate('/host')}
          className="mt-4 rounded-lg bg-accent px-5 py-2.5 text-sm font-bold text-white"
        >
          Back to Host Studio
        </button>
      </div>
    );
  }

  if (!state) {
    return (
      <div className="theme-transition flex min-h-dvh items-center justify-center bg-page text-sm text-ink-muted">
        Connecting to QUIZFAN Control Room...
      </div>
    );
  }

  const participants = state.participants ?? [];
  const pendingPlayers = participants.filter((p) => p.approvalStatus === 'PENDING');
  const activePlayers = participants.filter((p) => p.approvalStatus === 'APPROVED' && !p.isBlocked);
  const selectedParticipant =
    participants.find((p) => p.id === selectedParticipantId) ?? null;
  const stats = state.answerStats;
  const q = state.hostQuestion;

  const timerBarColor =
    seconds <= 3 ? 'bg-danger-solid' : seconds <= 5 ? 'bg-warning-solid' : 'bg-accent';

  return (
    <div className="theme-transition pb-safe min-h-dvh bg-page text-ink">
      <ConfettiBurst active={state.phase === 'FINISHED'} />
      {/* Top Broadcast Command Bar */}
      <header className="theme-transition pt-safe sticky top-0 z-30 border-b border-line bg-header px-3 py-2.5 backdrop-blur-md sm:px-5 sm:py-3">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2.5 sm:gap-4">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <button
              onClick={() => navigate('/host')}
              className="min-h-[38px] shrink-0 rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-xs font-bold text-ink-muted hover:text-ink"
            >
              Exit
            </button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <h1 className="truncate text-sm font-extrabold text-ink sm:text-base">
                  {state.quizTitle}
                </h1>
                <span className="rounded-md bg-accent-soft px-2 py-0.5 text-[10px] font-bold text-accent-ink uppercase sm:text-[11px]">
                  {state.phase.replace('_', ' ')}
                </span>
                <span className="hidden rounded-md border border-line bg-surface-alt px-2 py-0.5 text-[11px] font-semibold text-ink-muted sm:inline-block">
                  {state.settings.mode}
                </span>
              </div>
            </div>
          </div>

          {/* Game PIN & Copy Link */}
          <div className="flex w-full items-center justify-between gap-2 rounded-xl border border-accent-border bg-accent-soft px-3 py-1.5 sm:w-auto sm:justify-start sm:gap-3 sm:px-4">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-accent-ink uppercase">PIN</span>
              <span className="font-mono-pin text-lg font-extrabold tracking-widest text-ink sm:text-2xl">
                <DecryptedText text={state.gamePin} speed={30} />
              </span>
            </div>
            <button
              onClick={copyJoinLink}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-accent px-3 py-1.5 text-xs font-bold text-white hover:bg-accent-hover"
            >
              {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedLink ? 'Copied' : 'Copy Link'}
            </button>
          </div>

          {/* Global Controls */}
          <div className="flex w-full flex-wrap items-center justify-between gap-2 sm:w-auto sm:justify-end">
            <ThemeSelector variant="compact" />
            <div className="flex items-center gap-1.5">
              <button
                onClick={() =>
                  sendHostAction('update_audio', { musicEnabled: !state.settings.musicEnabled })
                }
                className={`flex h-9 w-9 items-center justify-center rounded-lg border transition ${
                  state.settings.musicEnabled
                    ? 'border-accent-border bg-accent-soft text-accent-ink'
                    : 'border-line bg-surface text-ink-subtle'
                }`}
                title="Toggle Music"
                aria-label="Toggle Music"
              >
                <Music className="h-4 w-4" />
              </button>
              <button
                onClick={() =>
                  sendHostAction('update_audio', { sfxEnabled: !state.settings.sfxEnabled })
                }
                className={`flex h-9 w-9 items-center justify-center rounded-lg border transition ${
                  state.settings.sfxEnabled
                    ? 'border-accent-border bg-accent-soft text-accent-ink'
                    : 'border-line bg-surface text-ink-subtle'
                }`}
                title="Toggle Sound Effects"
                aria-label="Toggle Sound Effects"
              >
                {state.settings.sfxEnabled ? (
                  <Volume2 className="h-4 w-4" />
                ) : (
                  <VolumeX className="h-4 w-4" />
                )}
              </button>
              <button
                onClick={() =>
                  sendHostAction('toggle_lobby_lock', { locked: !state.isLobbyLocked })
                }
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-bold transition ${
                  state.isLobbyLocked
                    ? 'border-warning-border bg-warning-bg text-warning-ink'
                    : 'border-line-strong bg-surface text-ink-muted hover:text-ink'
                }`}
              >
                {state.isLobbyLocked ? (
                  <Lock className="h-3.5 w-3.5" />
                ) : (
                  <Unlock className="h-3.5 w-3.5" />
                )}
                <span className="hidden sm:inline">
                  {state.isLobbyLocked ? 'Locked' : 'Lock Lobby'}
                </span>
              </button>
              <button
                onClick={() => {
                  if (window.confirm('End this session and publish final standings?')) {
                    sendHostAction('end_game');
                  }
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-danger-solid px-3 text-xs font-bold text-white hover:bg-danger-solid-hover"
              >
                <Flag className="h-3.5 w-3.5" />
                End
              </button>
            </div>
          </div>
        </div>

        {/* Mobile & Portrait Tablet Tab Switcher (< lg) */}
        <div className="mt-2.5 grid grid-cols-3 gap-1.5 lg:hidden">
          {[
            { id: 'stage', label: 'Live Stage' },
            { id: 'controls', label: state.timer.enabled ? `Controls (${seconds}s)` : 'Controls' },
            {
              id: 'players',
              label:
                pendingPlayers.length > 0
                  ? `Players (${activePlayers.length} +${pendingPlayers.length})`
                  : `Players (${activePlayers.length})`,
            },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setMobileTab(t.id as typeof mobileTab)}
              className={`min-h-[40px] rounded-lg px-2 py-2 text-xs font-bold transition ${
                mobileTab === t.id
                  ? 'bg-accent text-white'
                  : 'border border-line bg-surface text-ink-muted'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </header>

      {!isConnected && (
        <div className="flex items-center justify-center gap-2 border-b border-warning-border bg-warning-bg px-4 py-2 text-xs font-bold text-warning-ink">
          <WifiOff className="h-3.5 w-3.5" />
          Realtime reconnecting — syncing via fallback polling...
        </div>
      )}

      {actionError && (
        <div className="flex items-center justify-between border-b border-danger-border bg-danger-bg px-4 py-2 text-xs font-bold text-danger-ink">
          <span>{actionError}</span>
          <button onClick={() => setActionError(null)} aria-label="Dismiss error">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* 3-Column Broadcast Control Center */}
      <div className="mx-auto grid max-w-[1600px] gap-4 p-3 sm:p-5 lg:grid-cols-12">
        {/* LEFT COLUMN: Game Flow & Timer */}
        <aside
          className={`space-y-4 lg:col-span-3 lg:block ${mobileTab === 'controls' ? 'block' : 'hidden'}`}
        >
          <div className="card-shadow theme-transition rounded-xl border border-line bg-surface p-4">
            <h2 className="text-xs font-bold tracking-wider text-ink-muted uppercase">
              Session Flow
            </h2>

            <div className="mt-3 grid grid-cols-2 gap-2">
              {state.phase === 'LOBBY' ? (
                <button
                  onClick={() => sendHostAction('start_game')}
                  className="btn-arcade col-span-2 flex min-h-[46px] items-center justify-center gap-2 rounded-xl border-2 border-black/15 bg-success-solid py-2.5 text-sm font-extrabold text-white hover:bg-success-solid-hover"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Start Session
                </button>
              ) : state.phase === 'PAUSED' ? (
                <button
                  onClick={() => sendHostAction('resume_game')}
                  className="btn-arcade col-span-2 flex min-h-[46px] items-center justify-center gap-2 rounded-xl border-2 border-black/15 bg-success-solid py-2.5 text-sm font-extrabold text-white hover:bg-success-solid-hover"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Resume Session
                </button>
              ) : (
                <button
                  onClick={() => sendHostAction('pause_game')}
                  disabled={state.phase !== 'QUESTION_ACTIVE'}
                  className="btn-arcade col-span-2 flex min-h-[42px] items-center justify-center gap-2 rounded-xl border-2 border-black/15 bg-warning-solid py-2 text-xs font-extrabold text-white hover:bg-warning-solid-hover disabled:opacity-40"
                >
                  <Pause className="h-4 w-4" />
                  Pause Session
                </button>
              )}

              <button
                onClick={() => sendHostAction('prev_question', { rerun: false })}
                disabled={state.currentQuestionIndex === 0 || state.phase === 'LOBBY'}
                className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-surface-alt py-2 text-xs font-bold text-ink hover:bg-surface-hover disabled:opacity-40"
              >
                <SkipBack className="h-3.5 w-3.5" />
                Review Prev
              </button>

              <button
                onClick={() => sendHostAction('next_question')}
                disabled={state.phase === 'LOBBY' || state.phase === 'FINISHED'}
                className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-accent py-2 text-xs font-bold text-white hover:bg-accent-hover disabled:opacity-40"
              >
                Next
                <SkipForward className="h-3.5 w-3.5" />
              </button>

              <button
                onClick={() => {
                  if (window.confirm('Roll back previous question scores and re-run it?')) {
                    sendHostAction('prev_question', { rerun: true });
                  }
                }}
                disabled={state.currentQuestionIndex === 0 || state.phase === 'LOBBY'}
                className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-surface-alt py-2 text-xs font-bold text-ink hover:bg-surface-hover disabled:opacity-40"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Re-run Prev
              </button>

              <button
                onClick={() => sendHostAction('restart_question')}
                disabled={state.phase === 'LOBBY' || state.phase === 'FINISHED'}
                className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-surface-alt py-2 text-xs font-bold text-ink hover:bg-surface-hover disabled:opacity-40"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restart Q
              </button>

              <button
                onClick={() => sendHostAction('skip_question')}
                disabled={state.phase === 'LOBBY' || state.phase === 'FINISHED'}
                className="col-span-2 flex min-h-[36px] items-center justify-center rounded-lg border border-line-strong bg-surface-alt py-2 text-xs font-bold text-ink hover:bg-surface-hover disabled:opacity-40"
              >
                Skip Question
              </button>

              <button
                onClick={() => sendHostAction('reveal_answer')}
                disabled={state.phase === 'LOBBY' || state.phase === 'FINISHED'}
                className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-success-border bg-success-bg py-2 text-xs font-bold text-success-ink hover:opacity-90 disabled:opacity-40"
              >
                <Eye className="h-3.5 w-3.5" />
                Reveal
              </button>

              <button
                onClick={() => sendHostAction('show_leaderboard')}
                disabled={state.phase === 'LOBBY' || state.phase === 'FINISHED'}
                className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-warning-border bg-warning-bg py-2 text-xs font-bold text-warning-ink hover:opacity-90 disabled:opacity-40"
              >
                <Trophy className="h-3.5 w-3.5" />
                Standings
              </button>
            </div>
          </div>

          {/* Timer Controls Pod */}
          <div className="card-shadow theme-transition rounded-xl border border-line bg-surface p-4">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-xs font-bold tracking-wider text-ink-muted uppercase">
                <Clock className="h-3.5 w-3.5 text-accent-ink" />
                Question Clock
              </h2>
              <span className="font-mono-pin text-xl font-extrabold text-ink">
                {state.timer.enabled ? `${seconds}s` : 'OFF'}
              </span>
            </div>

            {state.timer.enabled && (
              <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-surface-alt">
                <div
                  className={`h-full transition-all duration-100 ${timerBarColor}`}
                  style={{ width: `${progress * 100}%` }}
                />
              </div>
            )}

            <div className="mt-3 grid grid-cols-3 gap-1.5">
              {[5, 10, 15].map((sec) => (
                <button
                  key={sec}
                  onClick={() => sendHostAction('timer_add', { seconds: sec })}
                  className="font-mono-pin min-h-[34px] rounded-lg border border-success-border bg-success-bg py-1.5 text-xs font-bold text-success-ink hover:opacity-90"
                >
                  +{sec}s
                </button>
              ))}
              <button
                onClick={() => sendHostAction('timer_reduce', { seconds: 5 })}
                className="font-mono-pin min-h-[34px] rounded-lg border border-warning-border bg-warning-bg py-1.5 text-xs font-bold text-warning-ink hover:opacity-90"
              >
                -5s
              </button>
              <button
                onClick={() =>
                  sendHostAction(state.timer.isPaused ? 'timer_resume' : 'timer_pause')
                }
                className="min-h-[34px] rounded-lg border border-line-strong bg-surface-alt py-1.5 text-xs font-bold text-ink hover:bg-surface-hover"
              >
                {state.timer.isPaused ? 'Resume' : 'Pause'}
              </button>
              <button
                onClick={() => sendHostAction('timer_end_now')}
                className="min-h-[34px] rounded-lg border border-danger-border bg-danger-bg py-1.5 text-xs font-bold text-danger-ink hover:opacity-90"
              >
                End Now
              </button>
            </div>

            <div className="mt-2.5 flex gap-1.5">
              <input
                type="number"
                min={1}
                max={600}
                value={customSec}
                onChange={(e) => setCustomSec(e.target.value)}
                className="font-mono-pin w-20 rounded-lg border border-line-strong bg-surface-alt px-2.5 py-1.5 text-xs font-bold text-ink"
              />
              <button
                onClick={() =>
                  sendHostAction('timer_set', { seconds: Number(customSec) || 20 })
                }
                className="flex-1 rounded-lg border border-line-strong bg-surface-alt py-1.5 text-xs font-bold text-ink hover:bg-surface-hover"
              >
                Set
              </button>
              <button
                onClick={() => sendHostAction('timer_disable')}
                className="rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-ink-muted hover:text-ink"
              >
                Disable
              </button>
            </div>
          </div>
        </aside>

        {/* CENTER STAGE: Projection-Ready Live Question + Answer Analytics */}
        <main
          className={`space-y-4 lg:col-span-5 lg:block ${mobileTab === 'stage' ? 'block' : 'hidden'}`}
        >
          {state.phase === 'LOBBY' ? (
            <div className="card-shadow theme-transition rounded-xl border border-line bg-surface p-6 text-center sm:p-8">
              <p className="font-mono-pin text-xs font-bold tracking-widest text-accent-ink uppercase">
                Waiting Lobby
              </p>
              <h2 className="tabular-nums mt-2 text-2xl font-extrabold text-ink sm:text-3xl 2xl:text-4xl">
                {activePlayers.length} {activePlayers.length === 1 ? 'Participant' : 'Participants'}{' '}
                Ready
              </h2>
              <p className="mt-2 text-sm text-ink-muted">
                Share PIN{' '}
                <span className="font-mono-pin font-bold text-ink">{state.gamePin}</span> or use
                Copy Link above.
              </p>
              {state.settings.mode === 'TEAM' && (
                <div className="mt-6 grid gap-3 sm:grid-cols-2">
                  {state.teams.map((t) => (
                    <div
                      key={t.id}
                      className="rounded-xl border border-line bg-surface-alt p-3.5 text-left"
                      style={{ borderLeftWidth: 4, borderLeftColor: t.color }}
                    >
                      <div className="font-bold text-ink">{t.name}</div>
                      <div className="tabular-nums text-xs text-ink-muted">
                        {t.memberCount} members
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : state.phase === 'LEADERBOARD' || state.phase === 'FINISHED' ? (
            <div className="card-shadow theme-transition rounded-xl border border-line bg-surface p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-lg font-extrabold text-ink sm:text-xl">
                  <Trophy className="h-5 w-5 text-warning-solid" />
                  {state.phase === 'FINISHED' ? 'Final Standings' : 'Current Standings'}
                </h2>
                <span className="font-mono-pin text-xs text-ink-muted">
                  Q{state.currentQuestionIndex + 1} / {state.totalQuestions}
                </span>
              </div>

              {state.settings.mode === 'TEAM' && state.teamLeaderboard && (
                <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                  {state.teamLeaderboard.map((t, i) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between rounded-xl border border-line bg-surface-alt p-3.5"
                      style={{ borderLeftWidth: 5, borderLeftColor: t.color }}
                    >
                      <div>
                        <div className="font-mono-pin text-[11px] font-semibold text-ink-muted">
                          #{i + 1} Team
                        </div>
                        <div className="font-bold text-ink">{t.name}</div>
                      </div>
                      <div className="font-mono-pin text-lg font-extrabold text-ink">
                        {t.totalScore}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {state.leaderboard && state.leaderboard.length > 0 && (
                <div className="mt-4 border-b border-line pb-4">
                  <ArcadePodium entries={state.leaderboard} />
                </div>
              )}

              <div className="mt-4 space-y-2">
                {(state.leaderboard ?? []).slice(3, 10).map((entry) => (
                  <div
                    key={entry.participantId}
                    className="flex items-center justify-between rounded-xl border border-line bg-surface-alt px-3.5 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="font-mono-pin w-6 shrink-0 text-sm font-bold text-ink-muted">
                        #{entry.rank}
                      </span>
                      <PlayerAvatar avatarId={entry.avatar} size="sm" />
                      <span className="truncate font-bold text-ink">{entry.nickname}</span>
                    </div>
                    <div className="font-mono-pin shrink-0 font-extrabold text-success-ink">
                      <CountUp to={entry.score} suffix=" pts" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            q && (
              <>
                <div className="card-shadow theme-transition rounded-xl border border-line bg-surface p-5 sm:p-6">
                  <div className="font-mono-pin flex items-center justify-between text-xs font-bold text-accent-ink uppercase">
                    <span>
                      Question {state.currentQuestionIndex + 1} / {state.totalQuestions}
                    </span>
                    <span>
                      {q.type.replace('_', ' ')} • {q.points} pts
                    </span>
                  </div>
                  <h2 className="mt-3 text-lg font-extrabold text-ink sm:text-xl 2xl:text-2xl">
                    {q.title}
                  </h2>
                  {q.mediaUrl && q.mediaType === 'IMAGE' && (
                    <img
                      src={resolveMediaUrl(q.mediaUrl)}
                      alt="Question"
                      className="mt-4 max-h-52 rounded-xl object-contain"
                    />
                  )}
                  {q.mediaUrl && q.mediaType === 'VIDEO' && (
                    <video
                      src={resolveMediaUrl(q.mediaUrl)}
                      controls
                      playsInline
                      className="mt-4 max-h-56 w-full rounded-xl bg-black object-contain"
                    />
                  )}
                  <div className="mt-4 grid gap-2 sm:grid-cols-2">
                    {q.options.map((opt, idx) => (
                      <div
                        key={opt.id}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-sm font-bold ${
                          opt.isCorrect
                            ? 'border-success-border bg-success-bg text-success-ink'
                            : 'border-line bg-surface-alt text-ink-muted'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="font-mono-pin flex h-5 w-5 shrink-0 items-center justify-center rounded text-[11px] font-bold text-white"
                            style={{ backgroundColor: opt.color }}
                          >
                            {OPTION_LABELS[idx] ?? idx + 1}
                          </span>
                          <span className="truncate">{opt.text}</span>
                        </div>
                        {opt.isCorrect && (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-success-ink" />
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Live Answer Distribution */}
                {stats && (
                  <div className="card-shadow theme-transition rounded-xl border border-line bg-surface p-5 sm:p-6">
                    <div className="flex items-center justify-between">
                      <h3 className="flex items-center gap-2 text-xs font-bold tracking-wider text-ink uppercase">
                        <BarChart3 className="h-4 w-4 text-accent-ink" />
                        Live Responses
                      </h3>
                      <span className="font-mono-pin text-xs font-semibold text-ink-muted">
                        {stats.answeredCount} / {stats.totalParticipants} submitted
                      </span>
                    </div>

                    <div className="mt-3.5 grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
                      <div className="rounded-lg border border-line bg-surface-alt p-2.5">
                        <div className="font-mono-pin text-lg font-extrabold text-ink">
                          {stats.answeredCount}
                        </div>
                        <div className="text-[11px] text-ink-muted">Answered</div>
                      </div>
                      <div className="rounded-lg border border-line bg-surface-alt p-2.5">
                        <div className="font-mono-pin text-lg font-extrabold text-ink-muted">
                          {stats.unansweredCount}
                        </div>
                        <div className="text-[11px] text-ink-muted">Waiting</div>
                      </div>
                      <div className="rounded-lg border border-success-border bg-success-bg p-2.5">
                        <div className="font-mono-pin text-lg font-extrabold text-success-ink">
                          {stats.correctCount}
                        </div>
                        <div className="text-[11px] text-success-ink">Correct</div>
                      </div>
                      <div className="rounded-lg border border-danger-border bg-danger-bg p-2.5">
                        <div className="font-mono-pin text-lg font-extrabold text-danger-ink">
                          {stats.incorrectCount}
                        </div>
                        <div className="text-[11px] text-danger-ink">Incorrect</div>
                      </div>
                    </div>

                    {stats.distribution.length > 0 && (
                      <div className="mt-4 space-y-2.5">
                        {stats.distribution.map((d, idx) => (
                          <div key={d.optionId}>
                            <div className="mb-1 flex items-center justify-between gap-2 text-xs font-semibold">
                              <span className="inline-flex min-w-0 items-center gap-1.5 text-ink">
                                <span className="font-mono-pin text-ink-subtle">
                                  {OPTION_LABELS[idx] ?? idx + 1}.
                                </span>
                                <span className="truncate">{d.text}</span>
                                {d.isCorrect && (
                                  <Check className="h-3.5 w-3.5 shrink-0 text-success-ink" />
                                )}
                              </span>
                              <span className="font-mono-pin shrink-0 text-ink-muted">
                                {d.count} ({d.percentage}%)
                              </span>
                            </div>
                            <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-alt">
                              <div
                                className="h-full rounded-full transition-all duration-300"
                                style={{
                                  width: `${d.percentage}%`,
                                  backgroundColor: d.color,
                                }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {stats.shortAnswers.length > 0 && (
                      <div className="mt-4 space-y-2">
                        <p className="text-xs font-bold text-ink-muted uppercase">
                          Text Responses (Click status to override)
                        </p>
                        {stats.shortAnswers.map((sa) => (
                          <div
                            key={sa.participantId}
                            className="flex items-center justify-between gap-2 rounded-lg border border-line bg-surface-alt px-3 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <span className="font-bold text-ink">{sa.nickname}: </span>
                              <span className="text-ink-muted">{sa.textAnswer}</span>
                            </div>
                            <button
                              onClick={() =>
                                sendHostAction('override_answer', {
                                  participantId: sa.participantId,
                                  questionId: q.id,
                                  isCorrect: !sa.isCorrect,
                                })
                              }
                              className={`shrink-0 rounded-md px-2.5 py-1 font-bold ${
                                sa.isCorrect
                                  ? 'bg-success-bg text-success-ink'
                                  : 'bg-danger-bg text-danger-ink'
                              }`}
                            >
                              {sa.isCorrect ? 'Correct' : 'Incorrect'}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </>
            )
          )}
        </main>

        {/* RIGHT COLUMN: Participant Roster & Moderation */}
        <aside
          className={`space-y-4 lg:col-span-4 lg:block ${mobileTab === 'players' ? 'block' : 'hidden'}`}
        >
          {pendingPlayers.length > 0 && (
            <div className="rounded-xl border border-warning-border bg-warning-bg p-4">
              <h2 className="text-xs font-bold tracking-wider text-warning-ink uppercase">
                Approval Queue ({pendingPlayers.length})
              </h2>
              <div className="mt-3 space-y-2">
                {pendingPlayers.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-lg border border-line bg-surface px-3 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2.5 text-sm font-bold text-ink">
                      <PlayerAvatar avatarId={p.avatar} size="xs" />
                      <span className="truncate">{p.nickname}</span>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        onClick={() =>
                          sendHostAction('approve_participant', {
                            participantId: p.id,
                            approved: true,
                          })
                        }
                        className="rounded-md bg-success-solid p-1.5 text-white hover:bg-success-solid-hover"
                        title="Approve"
                        aria-label={`Approve ${p.nickname}`}
                      >
                        <UserCheck className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() =>
                          sendHostAction('approve_participant', {
                            participantId: p.id,
                            approved: false,
                          })
                        }
                        className="rounded-md bg-danger-solid p-1.5 text-white hover:bg-danger-solid-hover"
                        title="Reject"
                        aria-label={`Reject ${p.nickname}`}
                      >
                        <UserX className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="card-shadow theme-transition rounded-xl border border-line bg-surface p-4">
            <h2 className="flex items-center gap-2 text-xs font-bold tracking-wider text-ink-muted uppercase">
              <Users className="h-4 w-4 text-accent-ink" />
              Participants ({activePlayers.length})
            </h2>

            <div className="mt-3 max-h-[520px] space-y-2 overflow-y-auto pr-1">
              {activePlayers.length === 0 ? (
                <p className="py-8 text-center text-xs text-ink-subtle">
                  Waiting for participants to join...
                </p>
              ) : (
                activePlayers.map((p) => {
                  const isOnline =
                    onlineIds.size > 0
                      ? onlineIds.has(p.id)
                      : p.connectionStatus === 'CONNECTED';
                  return (
                    <div
                      key={p.id}
                      onClick={() => setSelectedParticipantId(p.id)}
                      className={`flex cursor-pointer items-center justify-between rounded-lg border p-2.5 transition ${
                        selectedParticipant?.id === p.id
                          ? 'border-accent bg-accent-soft'
                          : 'border-line bg-surface-alt hover:border-line-strong'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="font-mono-pin w-5 shrink-0 text-xs font-bold text-ink-subtle">
                          #{p.rank || '-'}
                        </span>
                        <PlayerAvatar avatarId={p.avatar} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-bold text-ink">
                              {p.nickname}
                            </span>
                            <span
                              className={`h-2 w-2 shrink-0 rounded-full ${
                                isOnline ? 'bg-success-solid' : 'bg-ink-subtle/40'
                              }`}
                              title={isOnline ? 'Connected' : 'Offline'}
                            />
                            {p.isDisqualified && (
                              <span className="rounded bg-danger-bg px-1.5 text-[10px] font-bold text-danger-ink">
                                DQ
                              </span>
                            )}
                            {p.isMuted && (
                              <span className="rounded bg-surface px-1.5 text-[10px] font-bold text-ink-muted">
                                Muted
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-ink-muted">
                            {p.hasAnsweredCurrent ? 'Submitted' : 'Waiting'}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <span className="font-mono-pin text-sm font-extrabold text-success-ink">
                          {p.score}
                        </span>
                        <Sliders className="h-3.5 w-3.5 text-ink-subtle" />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {selectedParticipant && (
            <div className="card-shadow rounded-xl border border-accent-border bg-surface p-4">
              <div className="flex items-center justify-between">
                <div className="flex min-w-0 items-center gap-2 font-bold text-ink">
                  <PlayerAvatar avatarId={selectedParticipant.avatar} size="xs" />
                  <span className="truncate">{selectedParticipant.nickname}</span>
                  <span className="font-mono-pin shrink-0 text-xs text-success-ink">
                    ({selectedParticipant.score} pts)
                  </span>
                </div>
                <button
                  onClick={() => setSelectedParticipantId(null)}
                  className="text-ink-muted hover:text-ink"
                  aria-label="Close moderation drawer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-3 grid grid-cols-4 gap-1.5">
                <button
                  onClick={() =>
                    sendHostAction('adjust_score', {
                      participantId: selectedParticipant.id,
                      delta: 100,
                    })
                  }
                  className="font-mono-pin flex min-h-[34px] items-center justify-center gap-0.5 rounded-lg bg-success-bg py-1.5 text-xs font-bold text-success-ink hover:opacity-90"
                >
                  <Plus className="h-3 w-3" />
                  100
                </button>
                <button
                  onClick={() =>
                    sendHostAction('adjust_score', {
                      participantId: selectedParticipant.id,
                      delta: 500,
                    })
                  }
                  className="font-mono-pin flex min-h-[34px] items-center justify-center gap-0.5 rounded-lg bg-success-bg py-1.5 text-xs font-bold text-success-ink hover:opacity-90"
                >
                  <Plus className="h-3 w-3" />
                  500
                </button>
                <button
                  onClick={() =>
                    sendHostAction('adjust_score', {
                      participantId: selectedParticipant.id,
                      delta: -100,
                    })
                  }
                  className="font-mono-pin flex min-h-[34px] items-center justify-center gap-0.5 rounded-lg bg-warning-bg py-1.5 text-xs font-bold text-warning-ink hover:opacity-90"
                >
                  <Minus className="h-3 w-3" />
                  100
                </button>
                <button
                  onClick={() =>
                    sendHostAction('reset_score', { participantId: selectedParticipant.id })
                  }
                  className="min-h-[34px] rounded-lg border border-line-strong bg-surface-alt py-1.5 text-xs font-bold text-ink hover:bg-surface-hover"
                >
                  Reset
                </button>
              </div>

              {state.settings.mode === 'TEAM' && state.teams.length > 0 && (
                <div className="mt-3">
                  <label className="mb-1 block text-[11px] font-bold text-ink-muted uppercase">
                    Assign Team
                  </label>
                  <select
                    value={selectedParticipant.teamId ?? ''}
                    onChange={(e) =>
                      sendHostAction('assign_team', {
                        participantId: selectedParticipant.id,
                        teamId: e.target.value,
                      })
                    }
                    className="w-full rounded-lg border border-line-strong bg-surface-alt px-2.5 py-1.5 text-xs font-bold text-ink"
                  >
                    {state.teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <button
                  onClick={() =>
                    sendHostAction('mute_participant', {
                      participantId: selectedParticipant.id,
                      muted: !selectedParticipant.isMuted,
                    })
                  }
                  className="min-h-[36px] rounded-lg border border-line-strong bg-surface-alt py-1.5 text-xs font-semibold text-ink hover:bg-surface-hover"
                >
                  {selectedParticipant.isMuted ? 'Unmute Audio' : 'Mute Audio'}
                </button>
                <button
                  onClick={() =>
                    sendHostAction('disqualify_participant', {
                      participantId: selectedParticipant.id,
                      disqualified: !selectedParticipant.isDisqualified,
                    })
                  }
                  className="min-h-[36px] rounded-lg border border-warning-border bg-warning-bg py-1.5 text-xs font-semibold text-warning-ink hover:opacity-90"
                >
                  {selectedParticipant.isDisqualified ? 'Requalify' : 'Disqualify'}
                </button>
                <button
                  onClick={() => {
                    sendHostAction('remove_participant', {
                      participantId: selectedParticipant.id,
                      block: false,
                    });
                    setSelectedParticipantId(null);
                  }}
                  className="min-h-[36px] rounded-lg border border-danger-border bg-danger-bg py-1.5 text-xs font-semibold text-danger-ink hover:opacity-90"
                >
                  Remove
                </button>
                <button
                  onClick={() => {
                    sendHostAction('remove_participant', {
                      participantId: selectedParticipant.id,
                      block: true,
                    });
                    setSelectedParticipantId(null);
                  }}
                  className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg bg-danger-solid py-1.5 text-xs font-bold text-white hover:bg-danger-solid-hover"
                >
                  <Ban className="h-3 w-3" />
                  Block
                </button>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
