import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Edit3, Play, Plus, Trash2, Trophy, History, FolderOpen } from 'lucide-react';
import { QUIZ_CATEGORIES } from '@quiz-platform/shared';
import { Navbar } from '../components/Navbar';
import { apiFetch } from '../lib/api';

interface QuizSummary {
  id: string;
  title: string;
  description: string;
  category: string;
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
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<string>(QUIZ_CATEGORIES[0]);
  const [filterCat, setFilterCat] = useState<string>('ALL');

  const navigate = useNavigate();

  const loadData = async () => {
    setLoading(true);
    try {
      const [qRes, sRes] = await Promise.all([
        apiFetch<{ quizzes: QuizSummary[] }>('/api/quizzes'),
        apiFetch<{ sessions: SessionSummary[] }>('/api/sessions'),
      ]);
      setQuizzes(qRes.quizzes);
      setSessions(sRes.sessions);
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
    const res = await apiFetch<{ quiz: { id: string } }>('/api/quizzes', {
      method: 'POST',
      body: JSON.stringify({ title: title.trim(), description: description.trim(), category }),
    });
    setShowCreateModal(false);
    setTitle('');
    setDescription('');
    navigate(`/host/quizzes/${res.quiz.id}/edit`);
  };

  const handleDeleteQuiz = async (id: string) => {
    if (!window.confirm('Delete this quiz and all its questions?')) return;
    await apiFetch(`/api/quizzes/${id}`, { method: 'DELETE' });
    setQuizzes((prev) => prev.filter((q) => q.id !== id));
  };

  const filteredQuizzes =
    filterCat === 'ALL' ? quizzes : quizzes.filter((q) => q.category === filterCat);

  return (
    <div className="theme-transition min-h-screen bg-page text-ink">
      <Navbar />

      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-ink">Host Studio</h1>
            <p className="mt-1 text-sm text-ink-muted">
              Create quizzes, configure game rules, and launch live interactive sessions.
            </p>
          </div>
          <button
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-3 text-sm font-bold text-white shadow-lg shadow-violet-600/20 transition hover:bg-accent-hover"
          >
            <Plus className="h-4 w-4" />
            New Quiz
          </button>
        </div>

        {/* Category Filter */}
        <div className="mt-6 flex flex-wrap gap-2">
          {['ALL', ...QUIZ_CATEGORIES].map((cat) => (
            <button
              key={cat}
              onClick={() => setFilterCat(cat)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                filterCat === cat
                  ? 'bg-accent text-white'
                  : 'border border-line bg-surface text-ink-muted hover:border-line-strong hover:text-ink'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Quiz Grid */}
        {loading ? (
          <div className="mt-10 text-center text-ink-muted">Loading your quizzes...</div>
        ) : filteredQuizzes.length === 0 ? (
          <div className="mt-10 rounded-3xl border border-dashed border-line-strong bg-surface p-12 text-center">
            <FolderOpen className="mx-auto h-10 w-10 text-ink-subtle" />
            <p className="mt-3 font-semibold text-ink">No quizzes in this category yet</p>
            <button
              onClick={() => setShowCreateModal(true)}
              className="mt-4 rounded-xl bg-accent px-4 py-2 text-sm font-bold text-white hover:bg-accent-hover"
            >
              Create Your First Quiz
            </button>
          </div>
        ) : (
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredQuizzes.map((quiz) => (
              <div
                key={quiz.id}
                className="card-shadow theme-transition flex flex-col justify-between rounded-2xl border border-line bg-surface p-6 hover:border-line-strong"
              >
                <div>
                  <span className="inline-block rounded-lg bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent-ink">
                    {quiz.category}
                  </span>
                  <h3 className="mt-3 text-lg font-bold text-ink">{quiz.title}</h3>
                  <p className="mt-1 line-clamp-2 text-sm text-ink-muted">
                    {quiz.description || 'No description provided.'}
                  </p>
                </div>

                <div className="mt-6">
                  <div className="flex items-center justify-between text-xs text-ink-muted">
                    <span>{quiz._count.questions} questions</span>
                    <span>{quiz._count.sessions} sessions hosted</span>
                  </div>
                  <div className="mt-4 flex items-center gap-2">
                    <button
                      onClick={() => navigate(`/host/quizzes/${quiz.id}/settings`)}
                      disabled={quiz._count.questions === 0}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-xs font-extrabold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      Host Live
                    </button>
                    <button
                      onClick={() => navigate(`/host/quizzes/${quiz.id}/edit`)}
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-line-strong bg-surface-alt px-3.5 py-2.5 text-xs font-semibold text-ink transition hover:bg-surface-hover"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    <button
                      onClick={() => handleDeleteQuiz(quiz.id)}
                      className="rounded-xl border border-line p-2.5 text-ink-muted transition hover:border-danger-border hover:bg-danger-bg hover:text-danger-ink"
                      title="Delete quiz"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Recent Sessions */}
        <section className="mt-14">
          <div className="flex items-center gap-2">
            <History className="h-5 w-5 text-accent-ink" />
            <h2 className="text-xl font-bold text-ink">Recent Game Sessions</h2>
          </div>
          <div className="mt-4 space-y-3 md:hidden">
            {sessions.length === 0 ? (
              <div className="rounded-2xl border border-line bg-surface p-6 text-center text-sm text-ink-subtle">
                No sessions hosted yet.
              </div>
            ) : (
              sessions.map((s) => (
                <div
                  key={s.id}
                  className="card-shadow rounded-2xl border border-line bg-surface p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate font-bold text-ink">{s.quiz.title}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                        <span className="font-mono-pin font-semibold text-accent-ink">PIN {s.gamePin}</span>
                        <span>•</span>
                        <span>{s.settings?.mode ?? 'CLASSIC'}</span>
                        <span>•</span>
                        <span>{s._count.participants} players</span>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        s.status === 'FINISHED'
                          ? 'bg-surface-alt text-ink-muted'
                          : 'bg-success-bg text-success-ink'
                      }`}
                    >
                      {s.status}
                    </span>
                  </div>
                  <button
                    onClick={() => navigate(`/host/session/${s.id}`)}
                    className="flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-surface-alt px-3 py-2 text-xs font-semibold text-ink transition hover:border-accent hover:bg-accent hover:text-white"
                  >
                    <Trophy className="h-3.5 w-3.5" />
                    {s.status === 'FINISHED' ? 'View Results' : 'Open Control'}
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="card-shadow theme-transition mt-4 hidden overflow-x-auto rounded-2xl border border-line bg-surface md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-surface-alt text-xs text-ink-muted uppercase">
                <tr>
                  <th className="px-5 py-3.5">Quiz</th>
                  <th className="px-5 py-3.5">PIN</th>
                  <th className="px-5 py-3.5">Mode</th>
                  <th className="px-5 py-3.5">Players</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {sessions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-ink-subtle">
                      No sessions hosted yet.
                    </td>
                  </tr>
                ) : (
                  sessions.map((s) => (
                    <tr key={s.id} className="hover:bg-surface-alt/60">
                      <td className="px-5 py-3.5 font-semibold text-ink">{s.quiz.title}</td>
                      <td className="font-mono-pin px-5 py-3.5 font-semibold text-accent-ink">{s.gamePin}</td>
                      <td className="px-5 py-3.5 text-ink-muted">{s.settings?.mode ?? 'CLASSIC'}</td>
                      <td className="px-5 py-3.5 text-ink-muted">{s._count.participants}</td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            s.status === 'FINISHED'
                              ? 'bg-surface-alt text-ink-muted'
                              : 'bg-success-bg text-success-ink'
                          }`}
                        >
                          {s.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          onClick={() => navigate(`/host/session/${s.id}`)}
                          className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface-alt px-3 py-1.5 text-xs font-semibold text-ink transition hover:border-accent hover:bg-accent hover:text-white"
                        >
                          <Trophy className="h-3.5 w-3.5" />
                          {s.status === 'FINISHED' ? 'View Results' : 'Open Control'}
                        </button>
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4 backdrop-blur-sm">
          <div className="card-shadow w-full max-w-md rounded-3xl border border-line bg-surface p-6">
            <h2 className="text-xl font-bold text-ink">Create New Quiz</h2>
            <form onSubmit={handleCreateQuiz} className="mt-5 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-ink-muted uppercase">
                  Quiz Title
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. World Geography Championship"
                  className="w-full rounded-xl border border-line-strong bg-surface-alt px-4 py-3 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-ink-muted uppercase">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-xl border border-line-strong bg-surface-alt px-4 py-3 text-sm text-ink focus:border-accent focus:outline-none"
                >
                  {QUIZ_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-ink-muted uppercase">
                  Description (Optional)
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Short summary of what this quiz covers..."
                  className="w-full rounded-xl border border-line-strong bg-surface-alt px-4 py-3 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-xl border border-line-strong bg-surface px-4 py-2.5 text-sm font-semibold text-ink-muted hover:text-ink"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-accent px-5 py-2.5 text-sm font-bold text-white hover:bg-accent-hover"
                >
                  Create &amp; Add Questions
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
