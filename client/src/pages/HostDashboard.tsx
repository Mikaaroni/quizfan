import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Edit3,
  FolderOpen,
  History,
  Play,
  Plus,
  Search,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { QUIZ_CATEGORIES } from '@quiz-platform/shared';
import { Navbar } from '../components/Navbar';
import { ArcadeCardSkeleton } from '../components/ArcadeLoader';
import { ThemeSelect } from '../components/ThemeSelect';
import { apiFetch } from '../lib/api';
import { SpotlightCard } from '../components/reactbits/SpotlightCard';
import { CountUp } from '../components/reactbits/CountUp';

interface QuizSummary {
  id: string;
  title: string;
  description: string;
  category: string;
  isPublished?: boolean;
  updatedAt: string;
  _count: { questions: number; sessions: number };
}

interface SessionSummary {
  id: string;
  gamePin: string;
  status: string;
  createdAt: string;
  quiz: { id: string; title: string };
  settings: { mode: string } | null;
  history: { totalParticipants: number; averageAccuracy: number } | null;
  _count: { participants: number };
}

export function HostDashboard() {
  const [quizzes, setQuizzes] = useState<QuizSummary[]>([]);
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<string>(QUIZ_CATEGORIES[0]);
  const [filterCat, setFilterCat] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [creating, setCreating] = useState(false);

  const navigate = useNavigate();

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [qRes, sRes] = await Promise.all([
        apiFetch<{ quizzes: QuizSummary[] }>('/api/quizzes'),
        apiFetch<{ sessions: SessionSummary[] }>('/api/sessions'),
      ]);
      setQuizzes(qRes.quizzes);
      setSessions(sRes.sessions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Host Studio');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setCreating(true);
    setError(null);
    try {
      const res = await apiFetch<{ quiz: { id: string } }>('/api/quizzes', {
        method: 'POST',
        body: JSON.stringify({ title: title.trim(), description: description.trim(), category }),
      });
      setShowCreateModal(false);
      setTitle('');
      setDescription('');
      navigate(`/host/quizzes/${res.quiz.id}/edit`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create quiz');
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteQuiz = async (id: string) => {
    if (!window.confirm('Delete this quiz and all associated sessions?')) return;
    try {
      await apiFetch(`/api/quizzes/${id}`, { method: 'DELETE' });
      setQuizzes((prev) => prev.filter((q) => q.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete quiz');
    }
  };

  const totalQuestions = useMemo(
    () => quizzes.reduce((acc, q) => acc + q._count.questions, 0),
    [quizzes]
  );

  const filteredQuizzes = useMemo(() => {
    const qLower = searchQuery.trim().toLowerCase();
    return quizzes.filter((quiz) => {
      const catOk = filterCat === 'ALL' || quiz.category === filterCat;
      const searchOk =
        !qLower ||
        quiz.title.toLowerCase().includes(qLower) ||
        quiz.description.toLowerCase().includes(qLower) ||
        quiz.category.toLowerCase().includes(qLower);
      return catOk && searchOk;
    });
  }, [quizzes, filterCat, searchQuery]);

  return (
    <div className="theme-transition min-h-dvh bg-page text-ink">
      <Navbar />

      <main className="mx-auto max-w-7xl px-4 pt-6 pb-[calc(env(safe-area-inset-bottom,0px)+2rem)] sm:px-6 sm:pt-8">
        {/* Workspace Header + Inline Telemetry */}
        <div className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
              Host Studio
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-ink-muted sm:text-sm">
              <span>
                <strong className="text-ink">
                  <CountUp to={quizzes.length} />
                </strong>{' '}
                quizzes
              </span>
              <span className="text-line-strong">/</span>
              <span>
                <strong className="text-ink">
                  <CountUp to={totalQuestions} />
                </strong>{' '}
                questions
              </span>
              <span className="text-line-strong">/</span>
              <span>
                <strong className="text-ink">
                  <CountUp to={sessions.length} />
                </strong>{' '}
                recent sessions
              </span>
            </div>
          </div>

          <button
            onClick={() => setShowCreateModal(true)}
            className="btn-arcade inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border-2 border-black/15 bg-accent px-5 py-2.5 text-sm font-extrabold text-white hover:bg-accent-hover"
          >
            <Plus className="h-4 w-4" />
            New Quiz
          </button>
        </div>

        {error && (
          <div className="mt-4 flex items-center justify-between rounded-lg border border-danger-border bg-danger-bg px-4 py-2.5 text-sm font-semibold text-danger-ink">
            <span>{error}</span>
            <button onClick={() => setError(null)} aria-label="Dismiss error">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Search + Horizontally Scrollable Category Filter */}
        <div className="mt-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter quizzes..."
              className="w-full rounded-lg border border-line-strong bg-surface py-2 pr-3 pl-9 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
            />
          </div>

          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
            {['ALL', ...QUIZ_CATEGORIES].map((cat) => (
              <button
                key={cat}
                onClick={() => setFilterCat(cat)}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  filterCat === cat
                    ? 'bg-accent text-white'
                    : 'border border-line bg-surface text-ink-muted hover:border-line-strong hover:text-ink'
                }`}
              >
                {cat === 'ALL' ? 'All Categories' : cat}
              </button>
            ))}
          </div>
        </div>

        {/* Quiz Grid */}
        {loading ? (
          <ArcadeCardSkeleton count={6} variant="grid" />
        ) : filteredQuizzes.length === 0 ? (
          <div className="mt-8 rounded-xl border border-dashed border-line-strong bg-surface p-10 text-center">
            <FolderOpen className="mx-auto h-9 w-9 text-ink-subtle" />
            <p className="mt-3 text-sm font-bold text-ink">
              {searchQuery || filterCat !== 'ALL'
                ? 'No quizzes match this filter'
                : 'No quizzes created yet'}
            </p>
            <button
              onClick={() => {
                if (searchQuery || filterCat !== 'ALL') {
                  setSearchQuery('');
                  setFilterCat('ALL');
                } else {
                  setShowCreateModal(true);
                }
              }}
              className="mt-4 rounded-lg bg-accent px-4 py-2 text-xs font-bold text-white hover:bg-accent-hover"
            >
              {searchQuery || filterCat !== 'ALL' ? 'Clear Filters' : 'Create Quiz'}
            </button>
          </div>
        ) : (
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredQuizzes.map((quiz) => (
              <SpotlightCard
                key={quiz.id}
                className="card-shadow theme-transition rounded-2xl border-2 border-line bg-surface p-5 hover:border-line-strong"
              >
                <div className="flex h-full flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-block rounded-lg bg-accent-soft px-2.5 py-0.5 text-[11px] font-bold text-accent-ink">
                        {quiz.category}
                      </span>
                      <span
                        className={`rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                          quiz.isPublished === false
                            ? 'bg-surface-alt text-ink-subtle'
                            : 'bg-success-bg text-success-ink'
                        }`}
                      >
                        {quiz.isPublished === false ? 'Draft' : 'Published'}
                      </span>
                    </div>
                    <h3 className="font-display mt-3 text-lg font-extrabold text-ink">
                      {quiz.title}
                    </h3>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-muted sm:text-sm">
                      {quiz.description || 'No description added.'}
                    </p>
                  </div>

                  <div className="mt-5 border-t border-line pt-4">
                    <div className="tabular-nums flex items-center justify-between text-xs font-semibold text-ink-muted">
                      <span>{quiz._count.questions} questions</span>
                      <span>{quiz._count.sessions} sessions</span>
                    </div>
                    <div className="mt-3 flex items-center gap-2">
                      <button
                        onClick={() => navigate(`/host/quizzes/${quiz.id}/settings`)}
                        disabled={quiz._count.questions === 0}
                        className="btn-arcade flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border-2 border-black/15 bg-success-solid py-2 text-xs font-extrabold text-white hover:bg-success-solid-hover disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                        Host Live
                      </button>
                      <button
                        onClick={() => navigate(`/host/quizzes/${quiz.id}/edit`)}
                        className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border-2 border-line-strong bg-surface-alt px-3.5 py-2 text-xs font-bold text-ink transition hover:bg-surface-hover"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      <button
                        onClick={() => handleDeleteQuiz(quiz.id)}
                        className="flex h-[40px] w-[40px] items-center justify-center rounded-xl border-2 border-line text-ink-muted transition hover:border-danger-border hover:bg-danger-bg hover:text-danger-ink"
                        title="Delete quiz"
                        aria-label="Delete quiz"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </SpotlightCard>
            ))}
          </div>
        )}

        {/* Recent Game Sessions */}
        <section className="mt-12">
          <div className="flex items-center gap-2">
            <History className="h-4.5 w-4.5 text-accent-ink" />
            <h2 className="text-lg font-bold text-ink">Recent Sessions</h2>
          </div>

          {/* Mobile & Portrait Tablet Card View */}
          <div className="mt-3 space-y-2.5 md:hidden">
            {sessions.length === 0 ? (
              <div className="rounded-xl border border-line bg-surface p-6 text-center text-sm text-ink-subtle">
                No sessions hosted yet.
              </div>
            ) : (
              sessions.map((s) => (
                <div
                  key={s.id}
                  className="card-shadow space-y-3 rounded-xl border border-line bg-surface p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate font-bold text-ink">{s.quiz.title}</div>
                      <div className="tabular-nums mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                        <span className="font-mono-pin font-semibold text-accent-ink">
                          PIN {s.gamePin}
                        </span>
                        <span>•</span>
                        <span>{s.settings?.mode ?? 'CLASSIC'}</span>
                        <span>•</span>
                        <span>{s._count.participants} players</span>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                        s.status === 'FINISHED'
                          ? 'bg-surface-alt text-ink-muted'
                          : 'bg-success-bg text-success-ink'
                      }`}
                    >
                      {s.status}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => navigate(`/host/session/${s.id}`)}
                      className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-surface-alt px-3 py-2 text-xs font-semibold text-ink transition hover:border-accent hover:bg-accent hover:text-white"
                    >
                      <Trophy className="h-3.5 w-3.5" />
                      {s.status === 'FINISHED' ? 'Podium' : 'Control'}
                    </button>
                    <button
                      onClick={() => navigate(`/host/session/${s.id}/report`)}
                      className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-success-border bg-success-bg px-3 py-2 text-xs font-bold text-success-ink transition hover:opacity-90"
                    >
                      Report &amp; CSV
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Tablet Landscape / Laptop / PC Table View */}
          <div className="card-shadow theme-transition mt-3 hidden overflow-x-auto rounded-xl border border-line bg-surface md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-surface-alt text-xs text-ink-muted uppercase">
                <tr>
                  <th className="px-4 py-3">Quiz</th>
                  <th className="px-4 py-3">PIN</th>
                  <th className="px-4 py-3">Mode</th>
                  <th className="px-4 py-3">Players</th>
                  <th className="px-4 py-3">Accuracy</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {sessions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-ink-subtle">
                      No sessions hosted yet.
                    </td>
                  </tr>
                ) : (
                  sessions.map((s) => (
                    <tr key={s.id} className="hover:bg-surface-alt/60">
                      <td className="px-4 py-3 font-semibold text-ink">{s.quiz.title}</td>
                      <td className="font-mono-pin px-4 py-3 font-semibold text-accent-ink">
                        {s.gamePin}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-ink-muted">
                        {s.settings?.mode ?? 'CLASSIC'}
                      </td>
                      <td className="tabular-nums px-4 py-3 text-ink-muted">
                        {s._count.participants}
                      </td>
                      <td className="tabular-nums px-4 py-3 text-ink-muted">
                        {s.history ? `${s.history.averageAccuracy}%` : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                            s.status === 'FINISHED'
                              ? 'bg-surface-alt text-ink-muted'
                              : 'bg-success-bg text-success-ink'
                          }`}
                        >
                          {s.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => navigate(`/host/session/${s.id}/report`)}
                            className="inline-flex items-center gap-1 rounded-lg border border-success-border bg-success-bg px-2.5 py-1.5 text-xs font-bold text-success-ink transition hover:opacity-90"
                          >
                            Report
                          </button>
                          <button
                            onClick={() => navigate(`/host/session/${s.id}`)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-surface-alt px-3 py-1.5 text-xs font-semibold text-ink transition hover:border-accent hover:bg-accent hover:text-white"
                          >
                            <Trophy className="h-3.5 w-3.5" />
                            {s.status === 'FINISHED' ? 'Podium' : 'Control'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {/* Create Quiz Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4 backdrop-blur-xs">
          <div className="card-shadow w-full max-w-md rounded-2xl border border-line bg-surface p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-ink">Create New Quiz</h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-alt hover:text-ink"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateQuiz} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink-muted uppercase">
                  Quiz Title
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. World Geography Round 1"
                  className="w-full rounded-lg border border-line-strong bg-surface-alt px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink-muted uppercase">
                  Category
                </label>
                <ThemeSelect
                  ariaLabel="Quiz category"
                  value={category}
                  onChange={setCategory}
                  options={QUIZ_CATEGORIES.map((c) => ({ value: c, label: c }))}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink-muted uppercase">
                  Description (Optional)
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Brief summary of topics covered..."
                  className="w-full rounded-lg border border-line-strong bg-surface-alt px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="min-h-[40px] rounded-lg border border-line-strong bg-surface px-4 py-2 text-sm font-semibold text-ink-muted hover:text-ink"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="min-h-[40px] rounded-lg bg-accent px-4 py-2 text-sm font-bold text-white hover:bg-accent-hover disabled:opacity-50"
                >
                  {creating ? 'Creating...' : 'Create & Add Questions'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
