import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Clock,
  Gamepad2,
  Layers,
  Radio,
  ShieldCheck,
  Ticket,
  Trophy,
} from 'lucide-react';
import { APP_FULL_TITLE, APP_NAME, APP_SUBTITLE, OPTION_COLORS, OPTION_LABELS } from '@quiz-platform/shared';
import { Navbar } from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import { Squares } from '../components/reactbits/Squares';
import { SplitText } from '../components/reactbits/SplitText';
import { Magnet } from '../components/reactbits/Magnet';
import { TiltedCard } from '../components/reactbits/TiltedCard';
import { SpotlightCard } from '../components/reactbits/SpotlightCard';
import { DecryptedText } from '../components/reactbits/DecryptedText';

const MINI_DEMO_OPTIONS = ['Fast Sync', 'Team Mode', 'Live Charts', 'Zero Cheats'];

export function LandingPage() {
  const [pin, setPin] = useState('');
  const [tappedDemo, setTappedDemo] = useState<number | null>(null);
  const navigate = useNavigate();
  const { user } = useAuth();

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pin.replace(/\D/g, '').slice(0, 6);
    if (!cleaned) return;
    navigate(`/join?pin=${encodeURIComponent(cleaned)}`);
  };

  return (
    <div className="theme-transition relative flex min-h-dvh flex-col overflow-hidden bg-page text-ink">
      <Navbar />

      {/* Hero Stage with Interactive React Bits Squares Canvas */}
      <section className="relative overflow-hidden border-b-2 border-line">
        <Squares
          direction="diagonal"
          speed={0.32}
          squareSize={48}
          borderColor="rgba(120, 113, 108, 0.14)"
          hoverFillColor="rgba(255, 77, 45, 0.18)"
        />

        <main className="relative z-10 mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-16 lg:py-20">
          <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Left: Expressive Arcade Display + Tactile CTAs */}
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-lg border-2 border-ink/15 bg-surface px-3 py-1.5 text-xs font-extrabold tracking-wider text-ink uppercase shadow-xs dark:border-line-strong">
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-accent" />
                <DecryptedText text={APP_FULL_TITLE} speed={26} />
              </div>

              <h1 className="font-display mt-5 text-4xl font-extrabold tracking-tight text-ink sm:text-5xl lg:text-6xl lg:leading-[1.04]">
                <SplitText text="Turn any room into a" />{' '}
                <span className="inline-block -rotate-1 rounded-xl border-2 border-ink/20 bg-accent px-3 py-0.5 text-white dark:border-white/20">
                  live quiz show.
                </span>
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-ink-muted sm:text-lg">
                Real-time multiplayer rounds for classrooms, friends, and events. Launch a 6-digit
                PIN, buzz in on any phone or tablet, and track every score live on the big screen.
              </p>

              <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                <Magnet>
                  <button
                    onClick={() => navigate(user ? '/host' : '/auth')}
                    className="btn-arcade inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl border-2 border-ink/15 bg-accent px-6 py-3 text-sm font-extrabold text-white hover:bg-accent-hover sm:w-auto sm:text-base dark:border-white/15"
                  >
                    {user ? 'Open Host Studio' : 'Host a Quiz'}
                    <ArrowRight className="h-4.5 w-4.5" />
                  </button>
                </Magnet>

                <Magnet strength={0.16}>
                  <button
                    onClick={() => navigate('/join')}
                    className="btn-arcade theme-transition inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl border-2 border-line-strong bg-surface px-6 py-3 text-sm font-extrabold text-ink hover:bg-surface-alt sm:w-auto sm:text-base"
                  >
                    <Gamepad2 className="h-4.5 w-4.5 text-accent-ink" />
                    Play with PIN
                  </button>
                </Magnet>
              </div>

              {/* Playable Tactile Mini-Buzzer Strip */}
              <div className="mt-8 max-w-lg">
                <p className="font-mono-pin mb-2 text-[11px] font-bold tracking-wider text-ink-subtle uppercase">
                  Tap a buzzer to feel the arcade tiles
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {MINI_DEMO_OPTIONS.map((label, idx) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => setTappedDemo(idx)}
                      className={`btn-arcade flex items-center gap-2 rounded-xl border-2 border-black/15 px-3 py-2.5 text-left text-xs font-extrabold text-white ${
                        tappedDemo === idx ? 'ring-2 ring-ink ring-offset-2 ring-offset-page' : ''
                      }`}
                      style={{ backgroundColor: OPTION_COLORS[idx] }}
                    >
                      <span className="font-mono-pin flex h-5 w-5 shrink-0 items-center justify-center rounded bg-black/25 text-[10px]">
                        {OPTION_LABELS[idx]}
                      </span>
                      <span className="truncate">{label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Right: Interactive 3D Tilted Game PIN Ticket Card */}
            <div className="lg:col-span-5">
              <TiltedCard maxTilt={5}>
                <div className="card-pop theme-transition rounded-2xl border-2 border-ink bg-surface p-6 sm:p-7 dark:border-line-strong">
                  <div className="flex items-center justify-between border-b-2 border-dashed border-line-strong pb-4">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400/20 text-amber-600 dark:text-amber-300">
                        <Ticket className="h-5 w-5" />
                      </span>
                      <div>
                        <h2 className="font-display text-lg font-extrabold text-ink">
                          Player Entry Pass
                        </h2>
                        <p className="text-xs text-ink-muted">No account needed to play</p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-success-border bg-success-bg px-2.5 py-1 text-[11px] font-bold text-success-ink">
                      <Radio className="h-3 w-3 animate-pulse" />
                      LIVE
                    </span>
                  </div>

                  <form onSubmit={handleJoinSubmit} className="mt-5 space-y-4">
                    <div>
                      <label
                        htmlFor="landing-pin"
                        className="mb-1.5 block text-xs font-bold tracking-wider text-ink-muted uppercase"
                      >
                        6-Digit Game PIN
                      </label>
                      <input
                        id="landing-pin"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        value={pin}
                        onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="000000"
                        className="font-mono-pin theme-transition w-full rounded-xl border-2 border-line-strong bg-surface-alt px-4 py-4 text-center text-3xl font-extrabold tracking-[0.32em] text-ink placeholder:tracking-[0.32em] placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={pin.length < 4}
                      className="btn-arcade min-h-[52px] w-full rounded-xl border-2 border-black/15 bg-success-solid py-3.5 text-base font-extrabold text-white hover:bg-success-solid-hover disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      Jump Into Lobby
                    </button>
                  </form>
                </div>
              </TiltedCard>
            </div>
          </div>
        </main>
      </section>

      {/* Spotlight Feature Showcase */}
      <section className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-mono-pin text-xs font-bold tracking-widest text-accent-ink uppercase">
              Built for Live Energy
            </p>
            <h2 className="font-display mt-1 text-2xl font-extrabold text-ink sm:text-3xl">
              Everything a host needs on stage.
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-bold text-ink-muted">
            <Trophy className="h-3.5 w-3.5 text-amber-500" />
            PC • Laptop • iPad • Mobile
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Clock,
              title: 'Live Clock Control',
              desc: 'Pause mid-round, drop +5/+10/+15s bonus time, or end the clock early with zero drift.',
              badgeBg: 'bg-accent-soft text-accent-ink',
              spot: 'rgba(255, 77, 45, 0.14)',
            },
            {
              icon: Layers,
              title: '4 Playable Modes',
              desc: 'Switch between Classic, Team Squads, Practice walkthroughs, and manual Host-Controlled pacing.',
              badgeBg: 'bg-teal-500/12 text-teal-700 dark:text-teal-300',
              spot: 'rgba(13, 148, 136, 0.14)',
            },
            {
              icon: Radio,
              title: 'Real-Time Bar Charts',
              desc: 'Watch answer splits animate as players lock in, plus instant Top-3 podium reveals.',
              badgeBg: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
              spot: 'rgba(245, 158, 11, 0.16)',
            },
            {
              icon: ShieldCheck,
              title: 'Fair & Verified',
              desc: 'Answer keys stay locked on the server until reveal. Duplicate and expired answers are blocked.',
              badgeBg: 'bg-blue-500/12 text-blue-700 dark:text-blue-300',
              spot: 'rgba(37, 99, 235, 0.14)',
            },
          ].map((item) => (
            <SpotlightCard
              key={item.title}
              spotlightColor={item.spot}
              className="card-shadow theme-transition rounded-2xl border-2 border-line bg-surface p-5 hover:border-line-strong"
            >
              <div
                className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${item.badgeBg}`}
              >
                <item.icon className="h-5 w-5" />
              </div>
              <h3 className="font-display mt-4 text-base font-extrabold text-ink">{item.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-muted sm:text-sm">
                {item.desc}
              </p>
            </SpotlightCard>
          ))}
        </div>
      </section>

      <footer className="mt-auto border-t border-line px-4 pt-5 pb-[calc(env(safe-area-inset-bottom,0px)+1.25rem)] text-center text-xs text-ink-subtle sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 sm:flex-row">
          <span className="font-bold text-ink-muted">
            {APP_NAME} — {APP_SUBTITLE}
          </span>
          <span>Adaptive Live Quiz System • Desktop, iPad &amp; Mobile</span>
        </div>
      </footer>
    </div>
  );
}
