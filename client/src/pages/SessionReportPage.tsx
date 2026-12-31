import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Check,
  CheckCircle2,
  Clock,
  Download,
  Target,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { OPTION_LABELS, type SessionReportDTO } from '@quiz-platform/shared';
import { apiFetch } from '../lib/api';
import { Navbar } from '../components/Navbar';
import { ArcadeLoader } from '../components/ArcadeLoader';
import { PlayerAvatar } from '../components/PlayerAvatar';

function csvEscape(val: string | number | null | undefined): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function SessionReportPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();

  const [report, setReport] = useState<SessionReportDTO | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'players' | 'questions'>('players');

  useEffect(() => {
    if (!sessionId) return;
    apiFetch<{ report: SessionReportDTO }>(`/api/sessions/${sessionId}/report`)
      .then((res) => setReport(res.report))
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load report'));
  }, [sessionId]);

  const exportCsv = () => {
    if (!report) return;
    const headers = [
      'Rank',
      'Nickname',
      'Team',
      'Score',
      'Correct',
      'Answered',
      'Accuracy (%)',
      'Avg Time (s)',
      ...report.questions.map((q) => `Q${q.orderIndex + 1}: ${q.title.slice(0, 40)}`),
    ];

    const rows = report.players.map((p) => [
      p.rank,
      p.nickname,
      p.teamName ?? '',
      p.score,
      p.correctCount,
      p.answeredCount,
      p.accuracyPct,
      (p.avgResponseTimeMs / 1000).toFixed(2),
      ...report.questions.map((q) => {
        const ans = p.answersByQuestionId[q.questionId];
        if (!ans) return 'No Answer';
        return ans.isCorrect ? `Correct (+${ans.pointsAwarded})` : 'Incorrect (0)';
      }),
    ]);

    const csv = [headers, ...rows].map((row) => row.map(csvEscape).join(',')).join('\r\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `quizfan-report-${report.gamePin}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (error) {
    return (
      <div className="theme-transition min-h-dvh bg-page text-ink">
        <Navbar />
        <div className="mx-auto max-w-xl p-10 text-center">
          <p className="text-sm font-bold text-danger-ink">{error}</p>
          <button
            onClick={() => navigate('/host')}
            className="btn-arcade mt-4 rounded-xl border-2 border-black/15 bg-accent px-5 py-2.5 text-sm font-extrabold text-white"
          >
            Back to Host Studio
          </button>
        </div>
      </div>
    );
  }

  if (!report) {
    return (
      <div className="theme-transition min-h-dvh bg-page text-ink">
        <Navbar />
        <ArcadeLoader
          title="Compiling Session Analytics..."
          subtitle="Crunching player accuracy, response times & question stats"
        />
      </div>
    );
  }

  return (
    <div className="theme-transition min-h-dvh bg-page pb-14 text-ink">
      <Navbar />
      <main className="mx-auto max-w-7xl space-y-6 px-4 pt-6 sm:px-6 sm:pt-8">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate('/host')}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-line-strong bg-surface text-ink-muted hover:text-ink"
              aria-label="Back to Host Studio"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-xl font-black text-ink sm:text-2xl">
                  {report.quizTitle}
                </h1>
                <span className="font-mono-pin rounded-md bg-accent-soft px-2 py-0.5 text-xs font-extrabold text-accent-ink">
                  PIN {report.gamePin}
                </span>
                <span className="rounded-md border border-line bg-surface-alt px-2 py-0.5 text-[11px] font-bold text-ink-muted">
                  {report.mode}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-ink-muted">
                Post-Game Analytics Report • {report.summary.totalQuestions} Questions •{' '}
                {report.summary.totalParticipants} Players
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={exportCsv}
            className="btn-arcade inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-black/15 bg-success-solid px-5 py-2.5 text-sm font-extrabold text-white hover:bg-success-solid-hover"
          >
            <Download className="h-4 w-4" />
            Export CSV (Excel / Sheets)
          </button>
        </div>

        {/* Summary KPI Cards */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="card-shadow rounded-2xl border border-line bg-surface p-4">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-ink-muted uppercase">
              <Target className="h-3.5 w-3.5 text-success-solid" />
              Class Accuracy
            </div>
            <div className="font-mono-pin mt-2 text-3xl font-black text-success-ink">
              {report.summary.overallAccuracyPct}%
            </div>
          </div>

          <div className="card-shadow rounded-2xl border border-line bg-surface p-4">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-ink-muted uppercase">
              <Users className="h-3.5 w-3.5 text-accent-ink" />
              Participants
            </div>
            <div className="font-mono-pin mt-2 text-3xl font-black text-ink">
              {report.summary.totalParticipants}
            </div>
          </div>

          <div className="card-shadow rounded-2xl border border-line bg-surface p-4">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-ink-muted uppercase">
              <Clock className="h-3.5 w-3.5 text-warning-solid" />
              Avg Response Time
            </div>
            <div className="font-mono-pin mt-2 text-3xl font-black text-ink">
              {(report.summary.avgResponseTimeMs / 1000).toFixed(1)}s
            </div>
          </div>

          <div className="card-shadow rounded-2xl border border-line bg-surface p-4">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-ink-muted uppercase">
              <CheckCircle2 className="h-3.5 w-3.5 text-accent-ink" />
              Completion Rate
            </div>
            <div className="font-mono-pin mt-2 text-3xl font-black text-ink">
              {report.summary.completionRatePct}%
            </div>
          </div>
        </section>

        {/* Hardest & Easiest Question Callouts */}
        {(report.summary.hardestQuestion || report.summary.easiestQuestion) && (
          <section className="grid gap-3 sm:grid-cols-2">
            {report.summary.hardestQuestion && (
              <div className="flex items-start gap-3 rounded-2xl border-2 border-danger-border bg-danger-bg p-4">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-danger-ink" />
                <div className="min-w-0">
                  <div className="text-[11px] font-black tracking-wider text-danger-ink uppercase">
                    Toughest Question (Q{report.summary.hardestQuestion.index} •{' '}
                    {report.summary.hardestQuestion.accuracyPct}% Accuracy)
                  </div>
                  <p className="mt-1 truncate text-sm font-extrabold text-ink">
                    {report.summary.hardestQuestion.title}
                  </p>
                </div>
              </div>
            )}
            {report.summary.easiestQuestion && (
              <div className="flex items-start gap-3 rounded-2xl border-2 border-success-border bg-success-bg p-4">
                <Trophy className="mt-0.5 h-5 w-5 shrink-0 text-success-ink" />
                <div className="min-w-0">
                  <div className="text-[11px] font-black tracking-wider text-success-ink uppercase">
                    Highest Accuracy (Q{report.summary.easiestQuestion.index} •{' '}
                    {report.summary.easiestQuestion.accuracyPct}% Accuracy)
                  </div>
                  <p className="mt-1 truncate text-sm font-extrabold text-ink">
                    {report.summary.easiestQuestion.title}
                  </p>
                </div>
              </div>
            )}
          </section>
        )}

        {/* Tab Switcher */}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('players')}
            className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
              tab === 'players'
                ? 'bg-accent text-white shadow'
                : 'border border-line bg-surface text-ink-muted hover:text-ink'
            }`}
          >
            <Users className="h-4 w-4" />
            Players &amp; Answer Matrix ({report.players.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('questions')}
            className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
              tab === 'questions'
                ? 'bg-accent text-white shadow'
                : 'border border-line bg-surface text-ink-muted hover:text-ink'
            }`}
          >
            <BarChart3 className="h-4 w-4" />
            Question Breakdown ({report.questions.length})
          </button>
        </div>

        {/* TAB 1: PLAYERS & PER-QUESTION ACCURACY MATRIX */}
        {tab === 'players' ? (
          <section className="card-shadow overflow-hidden rounded-2xl border border-line bg-surface">
            {report.players.length === 0 ? (
              <p className="p-10 text-center text-sm text-ink-muted">
                No participants recorded in this session.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-sm">
                  <thead className="border-b border-line bg-surface-alt text-[11px] font-extrabold text-ink-muted uppercase">
                    <tr>
                      <th className="px-4 py-3">Rank</th>
                      <th className="px-4 py-3">Player</th>
                      <th className="px-4 py-3 text-right">Score</th>
                      <th className="px-4 py-3 text-right">Accuracy</th>
                      <th className="px-4 py-3 text-right">Avg Time</th>
                      {report.questions.map((q) => (
                        <th key={q.questionId} className="px-2 py-3 text-center" title={q.title}>
                          Q{q.orderIndex + 1}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {report.players.map((p) => (
                      <tr key={p.participantId} className="hover:bg-surface-alt/50">
                        <td className="font-mono-pin px-4 py-3 font-black text-ink-muted">
                          #{p.rank}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <PlayerAvatar avatarId={p.avatar} size="xs" />
                            <div>
                              <div className="font-extrabold text-ink">{p.nickname}</div>
                              {p.teamName && (
                                <div className="text-[10px] font-semibold text-ink-muted">
                                  {p.teamName}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="font-mono-pin px-4 py-3 text-right font-black text-success-ink">
                          {p.score.toLocaleString()}
                        </td>
                        <td className="font-mono-pin px-4 py-3 text-right font-bold text-ink">
                          {p.accuracyPct}%{' '}
                          <span className="text-[11px] text-ink-muted">
                            ({p.correctCount}/{p.answeredCount})
                          </span>
                        </td>
                        <td className="font-mono-pin px-4 py-3 text-right text-xs font-semibold text-ink-muted">
                          {(p.avgResponseTimeMs / 1000).toFixed(1)}s
                        </td>
                        {report.questions.map((q) => {
                          const cell = p.answersByQuestionId[q.questionId];
                          return (
                            <td key={q.questionId} className="px-2 py-3 text-center">
                              {!cell ? (
                                <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-surface-alt text-[10px] font-bold text-ink-subtle">
                                  -
                                </span>
                              ) : cell.isCorrect ? (
                                <span
                                  title={`+${cell.pointsAwarded} pts (${(cell.responseTimeMs / 1000).toFixed(1)}s)`}
                                  className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-success-bg text-success-ink"
                                >
                                  <Check className="h-3.5 w-3.5 stroke-[3]" />
                                </span>
                              ) : (
                                <span
                                  title={`Incorrect (${(cell.responseTimeMs / 1000).toFixed(1)}s)`}
                                  className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-danger-bg text-danger-ink"
                                >
                                  <X className="h-3.5 w-3.5 stroke-[3]" />
                                </span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ) : (
          /* TAB 2: QUESTION-BY-QUESTION BREAKDOWN */
          <section className="space-y-4">
            {report.questions.map((q) => (
              <div
                key={q.questionId}
                className="card-shadow rounded-2xl border border-line bg-surface p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-pin rounded-md bg-accent-soft px-2 py-0.5 text-xs font-extrabold text-accent-ink">
                        Q{q.orderIndex + 1}
                      </span>
                      <span className="font-mono-pin text-xs font-semibold text-ink-muted">
                        {q.type.replace('_', ' ')} • {q.points} pts • Avg{' '}
                        {(q.avgResponseTimeMs / 1000).toFixed(1)}s
                      </span>
                    </div>
                    <h3 className="mt-2 text-base font-extrabold text-ink sm:text-lg">
                      {q.title}
                    </h3>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`font-mono-pin rounded-xl px-3 py-1.5 text-sm font-black ${
                        q.accuracyPct >= 70
                          ? 'bg-success-bg text-success-ink'
                          : q.accuracyPct >= 40
                            ? 'bg-warning-bg text-warning-ink'
                            : 'bg-danger-bg text-danger-ink'
                      }`}
                    >
                      {q.accuracyPct}% Accuracy
                    </span>
                  </div>
                </div>

                {q.distribution.length > 0 && (
                  <div className="mt-4 grid gap-2 sm:grid-cols-2">
                    {q.distribution.map((d, idx) => (
                      <div
                        key={d.optionId}
                        className={`rounded-xl border p-3 ${
                          d.isCorrect
                            ? 'border-success-border bg-success-bg/60'
                            : 'border-line bg-surface-alt'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs font-bold">
                          <span className="flex min-w-0 items-center gap-2 text-ink">
                            <span
                              className="font-mono-pin flex h-5 w-5 shrink-0 items-center justify-center rounded text-[10px] font-black text-white"
                              style={{ backgroundColor: d.color }}
                            >
                              {OPTION_LABELS[idx] ?? idx + 1}
                            </span>
                            <span className="truncate">{d.text}</span>
                            {d.isCorrect && (
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-success-ink" />
                            )}
                          </span>
                          <span className="font-mono-pin shrink-0 text-ink-muted">
                            {d.count} ({d.percentage}%)
                          </span>
                        </div>
                        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-surface">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${d.percentage}%`, backgroundColor: d.color }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </section>
        )}
      </main>
    </div>
  );
}
