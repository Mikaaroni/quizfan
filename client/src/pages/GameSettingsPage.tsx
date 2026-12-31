import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Layers, Play, Shield, Sliders, Users } from 'lucide-react';
import { TIMER_PRESETS, type GameMode, type GameSettingsDTO } from '@quiz-platform/shared';
import { Navbar } from '../components/Navbar';
import { apiFetch } from '../lib/api';
import { SpotlightCard } from '../components/reactbits/SpotlightCard';

const MODES: Array<{ id: GameMode; title: string; desc: string }> = [
  {
    id: 'CLASSIC',
    title: 'Classic',
    desc: 'Individual competition with speed-weighted scoring and live standings.',
  },
  {
    id: 'TEAM',
    title: 'Team',
    desc: 'Players join squads and contribute points to collective team totals.',
  },
  {
    id: 'PRACTICE',
    title: 'Practice',
    desc: 'Ungraded walkthrough without public rankings or competitive pressure.',
  },
  {
    id: 'HOST_CONTROLLED',
    title: 'Host-Controlled',
    desc: 'Manual pacing at every step with automatic question transitions disabled.',
  },
];

const RULE_GROUPS: Array<{
  heading: string;
  items: Array<[keyof GameSettingsDTO, string, string]>;
}> = [
  {
    heading: 'Scoring & Order',
    items: [
      ['speedScoring', 'Speed-Based Scoring', 'Faster correct responses earn up to 50% speed bonus'],
      ['randomizeQuestions', 'Randomize Question Order', 'Shuffle sequence when session starts'],
      ['randomizeOptions', 'Randomize Answer Choices', 'Shuffle option positions per question'],
      ['showLeaderboardEachQ', 'Leaderboard Between Questions', 'Show standings after each reveal'],
    ],
  },
  {
    heading: 'Access & Moderation',
    items: [
      ['allowLateJoin', 'Allow Late Joining', 'Participants can enter after question 1 begins'],
      ['requireApproval', 'Host Approval Queue', 'Hold incoming players until approved manually'],
      ['showNicknames', 'Display Nicknames', 'Show participant names on public leaderboards'],
    ],
  },
  {
    heading: 'Pacing & Audio',
    items: [
      ['autoAdvance', 'Auto-Reveal on Timeout', 'Reveal answers automatically when clock hits zero'],
      ['allowAnswerReview', 'Answer Explanations', 'Display explanations to participants on reveal'],
      ['musicEnabled', 'Background Music', 'Enable subtle lobby and active-round synthesizer'],
      ['sfxEnabled', 'Sound Effects', 'Play submission and answer reveal chimes'],
    ],
  },
];

export function GameSettingsPage() {
  const { quizId } = useParams<{ quizId: string }>();
  const navigate = useNavigate();

  const [settings, setSettings] = useState<GameSettingsDTO>({
    mode: 'CLASSIC',
    maxParticipants: 50,
    defaultDurationSec: 20,
    defaultPoints: 1000,
    speedScoring: true,
    randomizeQuestions: false,
    randomizeOptions: false,
    showLeaderboardEachQ: true,
    allowLateJoin: true,
    requireApproval: false,
    musicEnabled: true,
    sfxEnabled: true,
    showNicknames: true,
    autoAdvance: false,
    allowAnswerReview: true,
    teamCount: 2,
  });
  const [launching, setLaunching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLaunch = async () => {
    setLaunching(true);
    setError(null);
    try {
      const res = await apiFetch<{ session: { id: string } }>('/api/sessions', {
        method: 'POST',
        body: JSON.stringify({ quizId, settings }),
      });
      navigate(`/host/session/${res.session.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create session');
      setLaunching(false);
    }
  };

  const toggle = (key: keyof GameSettingsDTO) => {
    setSettings((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="theme-transition min-h-dvh bg-page pb-24 text-ink sm:pb-12">
      <Navbar />
      <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate('/host')}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-line-strong bg-surface text-ink-muted hover:text-ink"
              aria-label="Back to Host Studio"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl">
                Session Configuration
              </h1>
              <p className="text-xs text-ink-muted sm:text-sm">
                Configure rules before generating your 6-digit Game PIN.
              </p>
            </div>
          </div>

          <button
            onClick={handleLaunch}
            disabled={launching}
            className="btn-arcade hidden min-h-[44px] items-center gap-2 rounded-xl border-2 border-black/15 bg-success-solid px-5 py-2.5 text-sm font-extrabold text-white hover:bg-success-solid-hover disabled:opacity-50 sm:inline-flex"
          >
            <Play className="h-4 w-4 fill-current" />
            {launching ? 'Creating Lobby...' : 'Generate Game PIN'}
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-danger-border bg-danger-bg p-3 text-sm font-semibold text-danger-ink">
            {error}
          </div>
        )}

        {/* Mode Selection */}
        <section className="mt-6">
          <h2 className="flex items-center gap-2 text-xs font-bold tracking-wider text-ink-muted uppercase">
            <Layers className="h-4 w-4 text-accent-ink" />
            Session Mode
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {MODES.map((m) => (
              <SpotlightCard
                key={m.id}
                className={`card-shadow theme-transition rounded-2xl border-2 ${
                  settings.mode === m.id
                    ? 'border-accent bg-accent-soft ring-2 ring-accent/25'
                    : 'border-line bg-surface hover:border-line-strong'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSettings({ ...settings, mode: m.id })}
                  className="h-full w-full p-4 text-left"
                >
                  <div className="font-display text-base font-extrabold text-ink">{m.title}</div>
                  <div className="mt-1 text-xs leading-relaxed text-ink-muted">{m.desc}</div>
                </button>
              </SpotlightCard>
            ))}
          </div>
        </section>

        {/* Numeric & Timer Settings */}
        <section className="card-shadow theme-transition mt-6 rounded-xl border border-line bg-surface p-5 sm:p-6">
          <h2 className="flex items-center gap-2 text-xs font-bold tracking-wider text-ink-muted uppercase">
            <Sliders className="h-4 w-4 text-accent-ink" />
            Timer, Points &amp; Capacity
          </h2>

          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink-muted">
                Default Question Timer
              </label>
              <select
                value={settings.defaultDurationSec}
                onChange={(e) =>
                  setSettings({ ...settings, defaultDurationSec: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-line-strong bg-surface-alt px-3 py-2.5 text-sm font-semibold text-ink focus:border-accent focus:outline-none"
              >
                <option value={0}>Timer Disabled</option>
                {TIMER_PRESETS.map((s) => (
                  <option key={s} value={s}>
                    {s} seconds
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink-muted">
                Default Points
              </label>
              <input
                type="number"
                min={0}
                max={10000}
                step={100}
                value={settings.defaultPoints}
                onChange={(e) =>
                  setSettings({ ...settings, defaultPoints: Number(e.target.value) })
                }
                className="font-mono-pin w-full rounded-lg border border-line-strong bg-surface-alt px-3 py-2.5 text-sm font-semibold text-ink focus:border-accent focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink-muted">
                Max Participants
              </label>
              <input
                type="number"
                min={2}
                max={500}
                value={settings.maxParticipants}
                onChange={(e) =>
                  setSettings({ ...settings, maxParticipants: Number(e.target.value) })
                }
                className="font-mono-pin w-full rounded-lg border border-line-strong bg-surface-alt px-3 py-2.5 text-sm font-semibold text-ink focus:border-accent focus:outline-none"
              />
            </div>
          </div>

          {settings.mode === 'TEAM' && (
            <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-line pt-4">
              <Users className="h-4.5 w-4.5 text-accent-ink" />
              <span className="text-sm font-semibold text-ink">Number of Teams:</span>
              <div className="flex gap-2">
                {[2, 3, 4].map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => setSettings({ ...settings, teamCount: count })}
                    className={`min-h-[36px] rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                      settings.teamCount === count
                        ? 'bg-accent text-white'
                        : 'border border-line-strong bg-surface-alt text-ink-muted hover:text-ink'
                    }`}
                  >
                    {count} Teams
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Grouped Gameplay Rules with Custom Accessible Switches */}
        <section className="card-shadow theme-transition mt-6 space-y-6 rounded-xl border border-line bg-surface p-5 sm:p-6">
          <h2 className="flex items-center gap-2 text-xs font-bold tracking-wider text-ink-muted uppercase">
            <Shield className="h-4 w-4 text-accent-ink" />
            Gameplay &amp; Moderation Rules
          </h2>

          {RULE_GROUPS.map((group) => (
            <div key={group.heading} className="space-y-2.5">
              <h3 className="text-xs font-bold text-ink-subtle uppercase">{group.heading}</h3>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {group.items.map(([key, label, desc]) => {
                  const checked = Boolean(settings[key]);
                  return (
                    <button
                      key={key}
                      type="button"
                      role="switch"
                      aria-checked={checked}
                      onClick={() => toggle(key)}
                      className="theme-transition flex items-center justify-between gap-3 rounded-xl border border-line bg-surface-alt p-3.5 text-left hover:border-line-strong"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-ink">{label}</div>
                        <div className="mt-0.5 text-xs text-ink-muted">{desc}</div>
                      </div>
                      <span
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                          checked ? 'bg-accent' : 'bg-line-strong'
                        }`}
                      >
                        <span
                          className={`inline-block h-4.5 w-4.5 rounded-full bg-white shadow-xs transition-transform ${
                            checked ? 'translate-x-5.5' : 'translate-x-1'
                          }`}
                        />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </section>
      </main>

      {/* Mobile Sticky Launch Footer */}
      <div className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-header px-4 py-3 backdrop-blur-md sm:hidden">
        <button
          onClick={handleLaunch}
          disabled={launching}
          className="btn-arcade flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border-2 border-black/15 bg-success-solid py-3 text-sm font-extrabold text-white hover:bg-success-solid-hover disabled:opacity-50"
        >
          <Play className="h-4 w-4 fill-current" />
          {launching ? 'Creating Lobby...' : 'Generate Game PIN'}
        </button>
      </div>
    </div>
  );
}
