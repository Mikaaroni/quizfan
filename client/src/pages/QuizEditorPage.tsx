import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  DndContext,
  closestCenter,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ArrowLeft,
  Check,
  Copy,
  Eye,
  Globe,
  GripVertical,
  Image as ImageIcon,
  Play,
  Plus,
  Save,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import {
  OPTION_COLORS,
  QUIZ_CATEGORIES,
  TIMER_PRESETS,
  type QuestionDTO,
  type QuestionType,
} from '@quiz-platform/shared';
import { Navbar } from '../components/Navbar';
import { apiFetch, resolveMediaUrl } from '../lib/api';

interface QuizDetail {
  id: string;
  title: string;
  description: string;
  category: string;
  isPublished: boolean;
  questions: QuestionDTO[];
}

function SortableQuestionItem({
  q,
  idx,
  isSelected,
  onSelect,
  onDuplicate,
  onDelete,
}: {
  q: QuestionDTO;
  idx: number;
  isSelected: boolean;
  onSelect: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: q.id });
  const style = { transform: CSS.Transform.toString(transform), transition };

  return (
    <div
      ref={setNodeRef}
      style={style}
      onClick={onSelect}
      className={`group flex cursor-pointer items-center gap-2 rounded-xl border p-3 transition ${
        isSelected
          ? 'border-accent bg-accent-soft'
          : 'border-line bg-surface hover:border-line-strong'
      }`}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        onClick={(e) => e.stopPropagation()}
        className="touch-none cursor-grab p-1 text-ink-subtle hover:text-ink"
        title="Drag to reorder"
      >
        <GripVertical className="h-4 w-4" />
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-accent-ink uppercase">
          <span>Q{idx + 1}</span>
          <span>•</span>
          <span>{q.type.replace('_', ' ')}</span>
        </div>
        <div className="truncate text-xs font-semibold text-ink">{q.title}</div>
      </div>
      <div className="flex items-center gap-1 opacity-100 transition lg:opacity-0 lg:group-hover:opacity-100">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDuplicate();
          }}
          className="rounded-lg p-1 text-ink-muted hover:bg-surface-hover hover:text-ink"
          title="Duplicate"
        >
          <Copy className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          className="rounded-lg p-1 text-ink-muted hover:bg-danger-bg hover:text-danger-ink"
          title="Delete"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export function QuizEditorPage() {
  const { quizId } = useParams<{ quizId: string }>();
  const navigate = useNavigate();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 5 } })
  );

  const [quiz, setQuiz] = useState<QuizDetail | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<QuestionDTO | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [previewIdx, setPreviewIdx] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const updateDraft = (next: QuestionDTO) => {
    setDraft(next);
    setIsDirty(true);
    setErrorMsg(null);
  };

  const loadQuiz = async () => {
    try {
      const res = await apiFetch<{ quiz: QuizDetail }>(`/api/quizzes/${quizId}`);
      setQuiz(res.quiz);
      if (res.quiz.questions.length > 0 && !selectedId) {
        setSelectedId(res.quiz.questions[0].id);
        setDraft(structuredClone(res.quiz.questions[0]));
        setIsDirty(false);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load quiz');
    }
  };

  useEffect(() => {
    loadQuiz();
  }, [quizId]);

  const selectQuestion = (q: QuestionDTO, force = false) => {
    if (!force && isDirty && q.id !== selectedId) {
      if (!window.confirm('You have unsaved changes to this question. Discard them?')) {
        return;
      }
    }
    setSelectedId(q.id);
    setDraft(structuredClone(q));
    setIsDirty(false);
    setErrorMsg(null);
  };

  const handleSaveQuizMeta = async (patch?: Partial<QuizDetail>) => {
    if (!quiz) return;
    const payload = {
      title: patch?.title ?? quiz.title,
      description: patch?.description ?? quiz.description,
      category: patch?.category ?? quiz.category,
      isPublished: patch?.isPublished ?? quiz.isPublished,
    };
    try {
      setErrorMsg(null);
      await apiFetch(`/api/quizzes/${quiz.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setStatusMsg('Quiz details saved');
      setTimeout(() => setStatusMsg(null), 2000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save quiz details');
    }
  };

  const handleAddQuestion = async (type: QuestionType = 'MCQ_SINGLE') => {
    if (!quiz) return;
    if (isDirty && !window.confirm('Discard unsaved changes to the current question?')) {
      return;
    }
    const defaultOptions =
      type === 'TRUE_FALSE'
        ? [
            { orderIndex: 0, text: 'True', color: '#1368CE', isCorrect: true },
            { orderIndex: 1, text: 'False', color: '#E21B3C', isCorrect: false },
          ]
        : type === 'SHORT_ANSWER'
          ? []
          : [
              { orderIndex: 0, text: 'Option 1', color: OPTION_COLORS[0], isCorrect: true },
              { orderIndex: 1, text: 'Option 2', color: OPTION_COLORS[1], isCorrect: false },
              { orderIndex: 2, text: 'Option 3', color: OPTION_COLORS[2], isCorrect: false },
              { orderIndex: 3, text: 'Option 4', color: OPTION_COLORS[3], isCorrect: false },
            ];

    try {
      setErrorMsg(null);
      const res = await apiFetch<{ question: QuestionDTO }>(`/api/quizzes/${quiz.id}/questions`, {
        method: 'POST',
        body: JSON.stringify({
          type,
          title: 'New Question',
          mediaType: type === 'IMAGE' ? 'IMAGE' : type === 'VIDEO' ? 'VIDEO' : 'NONE',
          timeLimitSec: 20,
          points: 1000,
          acceptedAnswers: type === 'SHORT_ANSWER' ? ['Answer'] : [],
          options: defaultOptions,
        }),
      });

      setQuiz((prev) => (prev ? { ...prev, questions: [...prev.questions, res.question] } : prev));
      selectQuestion(res.question, true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to add question');
    }
  };

  const validateDraft = (q: QuestionDTO): string | null => {
    if (!q.title.trim()) return 'Question prompt cannot be empty.';
    if (q.type === 'SHORT_ANSWER') {
      if (q.acceptedAnswers.filter((a) => a.trim().length > 0).length === 0) {
        return 'Add at least one accepted answer for Short Answer questions.';
      }
    } else {
      if (q.options.length < 2) return 'Add at least 2 answer options.';
      if (q.options.some((o) => !o.text.trim())) return 'All answer options must have text.';
      if (!q.options.some((o) => o.isCorrect)) return 'Mark at least one option as correct.';
    }
    return null;
  };

  const handleSaveQuestion = async () => {
    if (!quiz || !draft) return;
    const validationError = validateDraft(draft);
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ question: QuestionDTO }>(
        `/api/quizzes/${quiz.id}/questions/${draft.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            type: draft.type,
            title: draft.title.trim(),
            mediaUrl: draft.mediaUrl,
            mediaType: draft.mediaType,
            timeLimitSec: draft.timeLimitSec,
            points: draft.points,
            explanation: draft.explanation,
            acceptedAnswers: draft.acceptedAnswers.map((a) => a.trim()).filter(Boolean),
            options: draft.options.map((o, idx) => ({
              orderIndex: idx,
              text: o.text.trim(),
              color: o.color,
              isCorrect: o.isCorrect,
            })),
          }),
        }
      );
      setQuiz((prev) =>
        prev
          ? {
              ...prev,
              questions: prev.questions.map((q) => (q.id === draft.id ? res.question : q)),
            }
          : prev
      );
      setDraft(structuredClone(res.question));
      setIsDirty(false);
      setStatusMsg('Question saved');
      setTimeout(() => setStatusMsg(null), 2000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save question');
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async (qId: string) => {
    if (!quiz) return;
    try {
      setErrorMsg(null);
      const res = await apiFetch<{ question: QuestionDTO }>(
        `/api/quizzes/${quiz.id}/questions/${qId}/duplicate`,
        { method: 'POST' }
      );
      setQuiz((prev) => (prev ? { ...prev, questions: [...prev.questions, res.question] } : prev));
      selectQuestion(res.question, true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to duplicate question');
    }
  };

  const handleDeleteQuestion = async (qId: string) => {
    if (!quiz) return;
    try {
      setErrorMsg(null);
      await apiFetch(`/api/quizzes/${quiz.id}/questions/${qId}`, { method: 'DELETE' });
      const remaining = quiz.questions.filter((q) => q.id !== qId);
      setQuiz({ ...quiz, questions: remaining });
      if (selectedId === qId) {
        if (remaining.length > 0) selectQuestion(remaining[0], true);
        else {
          setSelectedId(null);
          setDraft(null);
          setIsDirty(false);
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete question');
    }
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    if (!quiz) return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIdx = quiz.questions.findIndex((q) => q.id === active.id);
    const newIdx = quiz.questions.findIndex((q) => q.id === over.id);
    const reordered = arrayMove(quiz.questions, oldIdx, newIdx).map((q, i) => ({
      ...q,
      orderIndex: i,
    }));
    setQuiz({ ...quiz, questions: reordered });

    try {
      await apiFetch(`/api/quizzes/${quiz.id}/questions/reorder`, {
        method: 'PUT',
        body: JSON.stringify({ questionIds: reordered.map((q) => q.id) }),
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to reorder questions');
    }
  };

  const handleTypeChange = (nextType: QuestionType) => {
    if (!draft) return;
    let nextOptions = draft.options;
    if (nextType === 'TRUE_FALSE') {
      nextOptions = [
        { id: 'tf-1', orderIndex: 0, text: 'True', color: '#1368CE', isCorrect: true },
        { id: 'tf-2', orderIndex: 1, text: 'False', color: '#E21B3C', isCorrect: false },
      ];
    } else if (nextType === 'SHORT_ANSWER') {
      nextOptions = [];
    } else if (draft.options.length === 0) {
      nextOptions = [
        { id: 'o-1', orderIndex: 0, text: 'Option 1', color: OPTION_COLORS[0], isCorrect: true },
        { id: 'o-2', orderIndex: 1, text: 'Option 2', color: OPTION_COLORS[1], isCorrect: false },
      ];
    }

    updateDraft({
      ...draft,
      type: nextType,
      mediaType: nextType === 'IMAGE' ? 'IMAGE' : nextType === 'VIDEO' ? 'VIDEO' : draft.mediaType,
      acceptedAnswers:
        nextType === 'SHORT_ANSWER' && draft.acceptedAnswers.length === 0
          ? ['Answer']
          : draft.acceptedAnswers,
      options: nextOptions,
    });
  };

  const handleMediaUpload = async (file: File) => {
    if (!draft) return;
    setUploading(true);
    setErrorMsg(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await apiFetch<{ url: string; mediaType: 'IMAGE' | 'VIDEO' }>('/api/media/upload', {
        method: 'POST',
        body: formData,
      });
      updateDraft({ ...draft, mediaUrl: res.url, mediaType: res.mediaType });
      setStatusMsg('Media uploaded to Supabase Storage');
      setTimeout(() => setStatusMsg(null), 2500);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Media upload failed');
    } finally {
      setUploading(false);
    }
  };

  if (!quiz) {
    return (
      <div className="theme-transition min-h-screen bg-page text-ink">
        <Navbar />
        <div className="p-12 text-center text-ink-muted">
          {errorMsg ? <span className="text-danger-ink">{errorMsg}</span> : 'Loading quiz editor...'}
        </div>
      </div>
    );
  }

  return (
    <div className="theme-transition min-h-screen bg-page text-ink">
      <Navbar />

      {/* Editor Top Bar */}
      <div className="theme-transition border-b border-line bg-surface px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 sm:gap-3">
            <button
              onClick={() => navigate('/host')}
              className="shrink-0 rounded-xl border border-line-strong bg-surface-alt p-2 text-ink-muted hover:text-ink"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <input
              type="text"
              value={quiz.title}
              onChange={(e) => setQuiz({ ...quiz, title: e.target.value })}
              onBlur={() => handleSaveQuizMeta()}
              className="min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-2 py-1 text-base font-extrabold text-ink focus:border-accent focus:bg-surface-alt focus:outline-none sm:flex-initial sm:text-lg"
            />
            <select
              value={quiz.category}
              onChange={(e) => {
                const updated = { ...quiz, category: e.target.value };
                setQuiz(updated);
                handleSaveQuizMeta({ category: e.target.value });
              }}
              className="rounded-lg border border-line-strong bg-surface-alt px-2.5 py-1 text-xs font-semibold text-ink"
            >
              {QUIZ_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                const nextPub = !quiz.isPublished;
                setQuiz({ ...quiz, isPublished: nextPub });
                handleSaveQuizMeta({ isPublished: nextPub });
              }}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                quiz.isPublished
                  ? 'border-success-border bg-success-bg text-success-ink'
                  : 'border-line-strong bg-surface-alt text-ink-muted'
              }`}
              title="Toggle published status"
            >
              <Globe className="h-3.5 w-3.5" />
              {quiz.isPublished ? 'Published' : 'Draft'}
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            {statusMsg && (
              <span className="text-xs font-semibold text-success-ink">{statusMsg}</span>
            )}
            <button
              onClick={() => {
                setPreviewIdx(0);
                setShowPreview(true);
              }}
              disabled={quiz.questions.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-line-strong bg-surface-alt px-3.5 py-2 text-xs font-bold text-ink hover:bg-surface-hover disabled:opacity-40"
            >
              <Eye className="h-4 w-4" />
              Preview Quiz
            </button>
            <button
              onClick={() => navigate(`/host/quizzes/${quiz.id}/settings`)}
              disabled={quiz.questions.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-500 disabled:opacity-40 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
            >
              <Play className="h-4 w-4 fill-current" />
              Host Game
            </button>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="mx-auto mt-4 max-w-7xl px-4 sm:px-6">
          <div className="flex items-center justify-between rounded-xl border border-danger-border bg-danger-bg px-4 py-2.5 text-sm font-semibold text-danger-ink">
            <span>{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Split Layout */}
      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12">
        {/* Left Sidebar: Question List */}
        <aside className="space-y-3 lg:col-span-4 xl:col-span-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold tracking-wider text-ink-muted uppercase">
              Questions ({quiz.questions.length})
            </h2>
            <button
              onClick={() => handleAddQuestion('MCQ_SINGLE')}
              className="inline-flex items-center gap-1 rounded-lg bg-accent px-2.5 py-1.5 text-xs font-bold text-white hover:bg-accent-hover"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>

          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext
              items={quiz.questions.map((q) => q.id)}
              strategy={verticalListSortingStrategy}
            >
              <div className="space-y-2">
                {quiz.questions.map((q, idx) => (
                  <SortableQuestionItem
                    key={q.id}
                    q={q}
                    idx={idx}
                    isSelected={q.id === selectedId}
                    onSelect={() => selectQuestion(q)}
                    onDuplicate={() => handleDuplicate(q.id)}
                    onDelete={() => handleDeleteQuestion(q.id)}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        </aside>

        {/* Right Area: Question Editor */}
        <section className="lg:col-span-8 xl:col-span-9">
          {!draft ? (
            <div className="rounded-3xl border border-dashed border-line-strong bg-surface p-16 text-center">
              <p className="text-ink-muted">Select a question or add a new one to start editing.</p>
              <button
                onClick={() => handleAddQuestion('MCQ_SINGLE')}
                className="mt-4 rounded-xl bg-accent px-5 py-2.5 text-sm font-bold text-white hover:bg-accent-hover"
              >
                Add First Question
              </button>
            </div>
          ) : (
            <div className="card-shadow theme-transition space-y-6 rounded-3xl border border-line bg-surface p-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
                <div className="flex flex-wrap items-center gap-3">
                  <select
                    value={draft.type}
                    onChange={(e) => handleTypeChange(e.target.value as QuestionType)}
                    className="rounded-xl border border-line-strong bg-surface-alt px-3 py-2 text-xs font-bold text-ink"
                  >
                    <option value="MCQ_SINGLE">Multiple Choice (Single)</option>
                    <option value="MCQ_MULTI">Multiple Select</option>
                    <option value="TRUE_FALSE">True or False</option>
                    <option value="SHORT_ANSWER">Short Answer</option>
                    <option value="IMAGE">Image-Based Question</option>
                    <option value="VIDEO">Video-Based Question</option>
                  </select>

                  <select
                    value={draft.timeLimitSec ?? 20}
                    onChange={(e) => updateDraft({ ...draft, timeLimitSec: Number(e.target.value) })}
                    className="rounded-xl border border-line-strong bg-surface-alt px-3 py-2 text-xs font-bold text-ink"
                  >
                    <option value={0}>No Timer</option>
                    {TIMER_PRESETS.map((sec) => (
                      <option key={sec} value={sec}>
                        {sec} seconds
                      </option>
                    ))}
                  </select>

                  <input
                    type="number"
                    min={0}
                    max={10000}
                    step={100}
                    value={draft.points}
                    onChange={(e) => updateDraft({ ...draft, points: Number(e.target.value) })}
                    className="w-28 rounded-xl border border-line-strong bg-surface-alt px-3 py-2 text-xs font-bold text-ink"
                    title="Points"
                  />
                  <span className="text-xs text-ink-muted">pts</span>
                </div>

                <div className="flex items-center gap-2">
                  {isDirty && (
                    <span className="text-xs font-semibold text-warning-ink">Unsaved changes</span>
                  )}
                  <button
                    onClick={handleSaveQuestion}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-5 py-2.5 text-xs font-bold text-white hover:bg-accent-hover disabled:opacity-50"
                  >
                    <Save className="h-4 w-4" />
                    {saving ? 'Saving...' : 'Save Question'}
                  </button>
                </div>
              </div>

              {/* Question Title */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink-muted uppercase">
                  Question Prompt
                </label>
                <textarea
                  rows={2}
                  value={draft.title}
                  onChange={(e) => updateDraft({ ...draft, title: e.target.value })}
                  className="w-full rounded-2xl border border-line-strong bg-surface-alt px-4 py-3 text-base font-semibold text-ink focus:border-accent focus:outline-none"
                />
              </div>

              {/* Optional Media */}
              <div className="rounded-2xl border border-line bg-surface-alt p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-ink">
                    {draft.mediaType === 'VIDEO' ? (
                      <Video className="h-4 w-4 text-accent-ink" />
                    ) : (
                      <ImageIcon className="h-4 w-4 text-accent-ink" />
                    )}
                    Optional Image or Video
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:border-accent">
                    <Upload className="h-3.5 w-3.5" />
                    {uploading ? 'Uploading...' : 'Upload File'}
                    <input
                      type="file"
                      accept="image/*,video/mp4,video/webm"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleMediaUpload(f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
                <div className="mt-3 flex gap-2">
                  <input
                    type="text"
                    value={draft.mediaUrl ?? ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      const looksVideo = /\.(mp4|webm)(\?|$)/i.test(val);
                      updateDraft({
                        ...draft,
                        mediaUrl: val || null,
                        mediaType: val
                          ? looksVideo || draft.type === 'VIDEO'
                            ? 'VIDEO'
                            : 'IMAGE'
                          : 'NONE',
                      });
                    }}
                    placeholder="Paste image/video URL or upload above..."
                    className="flex-1 rounded-xl border border-line-strong bg-surface px-3 py-2 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                  />
                  {draft.mediaUrl && (
                    <button
                      type="button"
                      onClick={() => updateDraft({ ...draft, mediaUrl: null, mediaType: 'NONE' })}
                      className="rounded-xl border border-line-strong bg-surface px-3 text-xs text-ink-muted hover:text-ink"
                    >
                      Clear
                    </button>
                  )}
                </div>
                {draft.mediaUrl && draft.mediaType === 'IMAGE' && (
                  <img
                    src={resolveMediaUrl(draft.mediaUrl)}
                    alt="Question media"
                    className="mt-3 max-h-48 rounded-xl object-contain"
                  />
                )}
                {draft.mediaUrl && draft.mediaType === 'VIDEO' && (
                  <video
                    src={resolveMediaUrl(draft.mediaUrl)}
                    controls
                    playsInline
                    className="mt-3 max-h-56 w-full rounded-xl bg-black object-contain"
                  />
                )}
              </div>

              {/* Answer Configuration */}
              {draft.type === 'SHORT_ANSWER' ? (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-ink-muted uppercase">
                    Accepted Answers (comma-separated, case-insensitive)
                  </label>
                  <input
                    type="text"
                    value={draft.acceptedAnswers.join(', ')}
                    onChange={(e) =>
                      updateDraft({
                        ...draft,
                        acceptedAnswers: e.target.value
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    placeholder="e.g. Paris, paris"
                    className="w-full rounded-xl border border-line-strong bg-surface-alt px-4 py-3 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                  />
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-ink-muted uppercase">
                      Answer Options (click checkmark to mark correct)
                    </label>
                    {draft.type !== 'TRUE_FALSE' && draft.options.length < 6 && (
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft({
                            ...draft,
                            options: [
                              ...draft.options,
                              {
                                id: `new-${Date.now()}`,
                                orderIndex: draft.options.length,
                                text: `Option ${draft.options.length + 1}`,
                                color: OPTION_COLORS[draft.options.length % OPTION_COLORS.length],
                                isCorrect: false,
                              },
                            ],
                          })
                        }
                        className="text-xs font-bold text-accent-ink hover:underline"
                      >
                        + Add Option
                      </button>
                    )}
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    {draft.options.map((opt, idx) => (
                      <div
                        key={opt.id || idx}
                        className="flex items-center gap-2 rounded-2xl border border-line-strong bg-surface-alt p-3"
                        style={{ borderLeftWidth: 6, borderLeftColor: opt.color }}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            const updated = draft.options.map((o, i) => {
                              if (draft.type === 'MCQ_MULTI') {
                                return i === idx ? { ...o, isCorrect: !o.isCorrect } : o;
                              }
                              return { ...o, isCorrect: i === idx };
                            });
                            updateDraft({ ...draft, options: updated });
                          }}
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border transition ${
                            opt.isCorrect
                              ? 'border-emerald-500 bg-emerald-500 text-white dark:text-slate-950'
                              : 'border-line-strong bg-surface text-ink-subtle hover:border-ink-muted'
                          }`}
                          title="Toggle correct answer"
                        >
                          <Check className="h-4 w-4 stroke-[3]" />
                        </button>
                        <input
                          type="text"
                          value={opt.text}
                          disabled={draft.type === 'TRUE_FALSE'}
                          onChange={(e) => {
                            const updated = draft.options.map((o, i) =>
                              i === idx ? { ...o, text: e.target.value } : o
                            );
                            updateDraft({ ...draft, options: updated });
                          }}
                          className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-ink focus:outline-none"
                        />
                        {draft.type !== 'TRUE_FALSE' && draft.options.length > 2 && (
                          <button
                            type="button"
                            onClick={() =>
                              updateDraft({
                                ...draft,
                                options: draft.options.filter((_, i) => i !== idx),
                              })
                            }
                            className="text-ink-subtle hover:text-danger-ink"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Explanation */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink-muted uppercase">
                  Answer Explanation (Shown after reveal)
                </label>
                <input
                  type="text"
                  value={draft.explanation ?? ''}
                  onChange={(e) => updateDraft({ ...draft, explanation: e.target.value || null })}
                  placeholder="Optional explanation for participants..."
                  className="w-full rounded-xl border border-line-strong bg-surface-alt px-4 py-2.5 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                />
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Preview Modal */}
      {showPreview && quiz.questions[previewIdx] && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4 backdrop-blur-sm">
          <div className="card-shadow w-full max-w-2xl rounded-3xl border border-line bg-surface p-6">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-accent-ink uppercase">
                Preview • Question {previewIdx + 1} of {quiz.questions.length}
              </span>
              <button
                onClick={() => setShowPreview(false)}
                className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-hover hover:text-ink"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <h3 className="mt-4 text-2xl font-extrabold text-ink">
              {quiz.questions[previewIdx].title}
            </h3>
            {quiz.questions[previewIdx].mediaUrl &&
              quiz.questions[previewIdx].mediaType === 'IMAGE' && (
                <img
                  src={resolveMediaUrl(quiz.questions[previewIdx].mediaUrl)}
                  alt="Preview"
                  className="mt-4 max-h-56 rounded-2xl object-contain"
                />
              )}
            {quiz.questions[previewIdx].mediaUrl &&
              quiz.questions[previewIdx].mediaType === 'VIDEO' && (
                <video
                  src={resolveMediaUrl(quiz.questions[previewIdx].mediaUrl)}
                  controls
                  playsInline
                  className="mt-4 max-h-60 w-full rounded-2xl bg-black object-contain"
                />
              )}
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              {quiz.questions[previewIdx].options.map((o) => (
                <div
                  key={o.id}
                  className="rounded-2xl p-4 text-sm font-bold text-white shadow-sm"
                  style={{ backgroundColor: o.color }}
                >
                  {o.text}
                </div>
              ))}
            </div>
            <div className="mt-6 flex justify-between">
              <button
                disabled={previewIdx === 0}
                onClick={() => setPreviewIdx((i) => i - 1)}
                className="rounded-xl border border-line-strong bg-surface-alt px-4 py-2 text-xs font-bold text-ink disabled:opacity-40"
              >
                Previous
              </button>
              <button
                disabled={previewIdx + 1 >= quiz.questions.length}
                onClick={() => setPreviewIdx((i) => i + 1)}
                className="rounded-xl bg-accent px-4 py-2 text-xs font-bold text-white disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
