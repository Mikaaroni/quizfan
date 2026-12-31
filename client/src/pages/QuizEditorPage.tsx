import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  CheckCircle2,
  Copy,
  Eye,
  Globe,
  GripVertical,
  Image as ImageIcon,
  ListChecks,
  Loader2,
  Play,
  Plus,
  Save,
  ToggleLeft,
  Trash2,
  Type,
  Upload,
  Video,
  X,
} from 'lucide-react';
import {
  OPTION_COLORS,
  OPTION_LABELS,
  QUIZ_CATEGORIES,
  TIMER_PRESETS,
  type QuestionDTO,
  type QuestionType,
} from '@quiz-platform/shared';
import { Navbar } from '../components/Navbar';
import { ArcadeLoader } from '../components/ArcadeLoader';
import { ThemeSelect, type ThemeSelectOption } from '../components/ThemeSelect';
import { apiFetch, resolveMediaUrl } from '../lib/api';

interface QuizDetail {
  id: string;
  title: string;
  description: string;
  category: string;
  isPublished: boolean;
  questions: QuestionDTO[];
}

const QUESTION_TYPE_META: Record<
  QuestionType,
  { label: string; shortLabel: string; icon: typeof CheckCircle2 }
> = {
  MCQ_SINGLE: { label: 'Multiple Choice (Single)', shortLabel: 'Single', icon: CheckCircle2 },
  MCQ_MULTI: { label: 'Multiple Select', shortLabel: 'Multi', icon: ListChecks },
  TRUE_FALSE: { label: 'True or False', shortLabel: 'T/F', icon: ToggleLeft },
  SHORT_ANSWER: { label: 'Short Answer', shortLabel: 'Text', icon: Type },
  IMAGE: { label: 'Image Question', shortLabel: 'Image', icon: ImageIcon },
  VIDEO: { label: 'Video Question', shortLabel: 'Video', icon: Video },
};

const CATEGORY_OPTIONS: ThemeSelectOption[] = QUIZ_CATEGORIES.map((c) => ({
  value: c,
  label: c,
}));

const QUESTION_TYPE_OPTIONS: ThemeSelectOption[] = (
  Object.keys(QUESTION_TYPE_META) as QuestionType[]
).map((t) => ({
  value: t,
  label: QUESTION_TYPE_META[t].label,
}));

const TIMER_OPTIONS: ThemeSelectOption[] = [
  { value: '0', label: 'No Timer' },
  ...TIMER_PRESETS.map((sec) => ({ value: String(sec), label: `${sec} seconds` })),
];

function buildDefaultQuestion(type: QuestionType, orderIndex: number): QuestionDTO {
  const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const options =
    type === 'TRUE_FALSE'
      ? [
          { id: `${tempId}-o0`, orderIndex: 0, text: 'True', color: '#1D4ED8', isCorrect: true },
          { id: `${tempId}-o1`, orderIndex: 1, text: 'False', color: '#DC2626', isCorrect: false },
        ]
      : type === 'SHORT_ANSWER'
        ? []
        : [
            { id: `${tempId}-o0`, orderIndex: 0, text: 'Option 1', color: OPTION_COLORS[0], isCorrect: true },
            { id: `${tempId}-o1`, orderIndex: 1, text: 'Option 2', color: OPTION_COLORS[1], isCorrect: false },
            { id: `${tempId}-o2`, orderIndex: 2, text: 'Option 3', color: OPTION_COLORS[2], isCorrect: false },
            { id: `${tempId}-o3`, orderIndex: 3, text: 'Option 4', color: OPTION_COLORS[3], isCorrect: false },
          ];

  return {
    id: tempId,
    orderIndex,
    type,
    title: 'New Question',
    mediaUrl: null,
    mediaType: type === 'IMAGE' ? 'IMAGE' : type === 'VIDEO' ? 'VIDEO' : 'NONE',
    timeLimitSec: 20,
    points: 1000,
    explanation: null,
    acceptedAnswers: type === 'SHORT_ANSWER' ? ['Answer'] : [],
    options,
  };
}

const SortableQuestionItem = memo(function SortableQuestionItem({
  q,
  idx,
  isSelected,
  isSyncing,
  onSelect,
  onDuplicate,
  onDelete,
}: {
  q: QuestionDTO;
  idx: number;
  isSelected: boolean;
  isSyncing: boolean;
  onSelect: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: q.id });
  const style = { transform: CSS.Transform.toString(transform), transition };
  const TypeIcon = QUESTION_TYPE_META[q.type]?.icon ?? CheckCircle2;

  return (
    <div
      ref={setNodeRef}
      style={style}
      onClick={onSelect}
      className={`group flex cursor-pointer items-center gap-2 rounded-xl border-2 p-2.5 transition ${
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
        aria-label="Drag to reorder question"
      >
        <GripVertical className="h-4 w-4" />
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-accent-ink uppercase">
          <TypeIcon className="h-3 w-3 shrink-0" />
          <span className="tabular-nums">Q{idx + 1}</span>
          <span>•</span>
          <span>{QUESTION_TYPE_META[q.type]?.shortLabel ?? q.type}</span>
          {isSyncing && <Loader2 className="h-2.5 w-2.5 animate-spin text-ink-subtle" />}
        </div>
        <div className="mt-0.5 truncate text-xs font-semibold text-ink">{q.title}</div>
      </div>
      <div className="flex items-center gap-0.5 opacity-100 transition lg:opacity-0 lg:group-hover:opacity-100">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDuplicate();
          }}
          className="rounded-md p-1 text-ink-muted hover:bg-surface-hover hover:text-ink"
          title="Duplicate"
          aria-label="Duplicate question"
        >
          <Copy className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          className="rounded-md p-1 text-ink-muted hover:bg-danger-bg hover:text-danger-ink"
          title="Delete"
          aria-label="Delete question"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
});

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

  // Track in-flight optimistic creates & deletes so rapid clicks never race
  const pendingCreateRef = useRef<Map<string, Promise<QuestionDTO | null>>>(new Map());
  const deletedTempIdsRef = useRef<Set<string>>(new Set());
  const selectedIdRef = useRef<string | null>(null);
  const isDirtyRef = useRef(false);

  selectedIdRef.current = selectedId;
  isDirtyRef.current = isDirty;

  const flashStatus = useCallback((msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => {
      setStatusMsg((curr) => (curr === msg ? null : curr));
    }, 1800);
  }, []);

  // Update draft AND mirror title/type live into the sidebar list with zero lag
  const updateDraft = useCallback((next: QuestionDTO) => {
    setDraft(next);
    setIsDirty(true);
    setErrorMsg(null);
    setQuiz((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        questions: prev.questions.map((q) =>
          q.id === next.id ? { ...q, title: next.title, type: next.type } : q
        ),
      };
    });
  }, []);

  useEffect(() => {
    let active = true;
    apiFetch<{ quiz: QuizDetail }>(`/api/quizzes/${quizId}`)
      .then((res) => {
        if (!active) return;
        setQuiz(res.quiz);
        if (res.quiz.questions.length > 0) {
          setSelectedId(res.quiz.questions[0].id);
          setDraft(structuredClone(res.quiz.questions[0]));
          setIsDirty(false);
        }
      })
      .catch((err) => {
        if (active) setErrorMsg(err instanceof Error ? err.message : 'Failed to load quiz');
      });
    return () => {
      active = false;
    };
  }, [quizId]);

  const validateDraft = useCallback((q: QuestionDTO): string | null => {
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
  }, []);

  const persistQuestion = useCallback(
    async (targetQuizId: string, qToSave: QuestionDTO): Promise<boolean> => {
      const validationError = validateDraft(qToSave);
      if (validationError) {
        setErrorMsg(validationError);
        return false;
      }

      setSaving(true);
      setErrorMsg(null);
      try {
        // If user edited a newly added optimistic question before its POST finished, await its real ID
        let realId = qToSave.id;
        if (realId.startsWith('temp-')) {
          const inflight = pendingCreateRef.current.get(realId);
          if (inflight) {
            const created = await inflight;
            if (!created) throw new Error('Question creation did not complete');
            realId = created.id;
          }
        }

        const res = await apiFetch<{ question: QuestionDTO }>(
          `/api/quizzes/${targetQuizId}/questions/${realId}`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              type: qToSave.type,
              title: qToSave.title.trim(),
              mediaUrl: qToSave.mediaUrl,
              mediaType: qToSave.mediaType,
              timeLimitSec: qToSave.timeLimitSec,
              points: qToSave.points,
              explanation: qToSave.explanation,
              acceptedAnswers: qToSave.acceptedAnswers.map((a) => a.trim()).filter(Boolean),
              options: qToSave.options.map((o, idx) => ({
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
                questions: prev.questions.map((q) => (q.id === realId ? res.question : q)),
              }
            : prev
        );
        if (selectedIdRef.current === realId || selectedIdRef.current === qToSave.id) {
          setSelectedId(res.question.id);
          setDraft(structuredClone(res.question));
          setIsDirty(false);
        }
        flashStatus('Saved');
        return true;
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to save question');
        return false;
      } finally {
        setSaving(false);
      }
    },
    [validateDraft, flashStatus]
  );

  // Instant switch with automatic background save of valid dirty edits (no annoying confirm popup!)
  const selectQuestion = useCallback(
    (nextQ: QuestionDTO) => {
      if (nextQ.id === selectedIdRef.current) return;
      if (isDirtyRef.current && draft && quiz && !validateDraft(draft)) {
        const snapshot = structuredClone(draft);
        // Update local quiz copy immediately so switching back preserves edits right away
        setQuiz((prev) =>
          prev
            ? {
                ...prev,
                questions: prev.questions.map((item) =>
                  item.id === snapshot.id ? snapshot : item
                ),
              }
            : prev
        );
        void persistQuestion(quiz.id, snapshot);
      }
      setSelectedId(nextQ.id);
      setDraft(structuredClone(nextQ));
      setIsDirty(false);
      setErrorMsg(null);
    },
    [draft, quiz, validateDraft, persistQuestion]
  );

  // Ctrl/Cmd + S keyboard shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (quiz && draft) void persistQuestion(quiz.id, draft);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [quiz, draft, persistQuestion]);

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
      flashStatus('Quiz saved');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save quiz details');
    }
  };

  // INSTANT Optimistic Question Creation (0ms perceived latency)
  const handleAddQuestion = useCallback(
    (type: QuestionType = 'MCQ_SINGLE') => {
      if (!quiz) return;
      const targetQuizId = quiz.id;

      // Auto-save current dirty question in background if valid
      if (isDirtyRef.current && draft && !validateDraft(draft)) {
        const snapshot = structuredClone(draft);
        setQuiz((prev) =>
          prev
            ? {
                ...prev,
                questions: prev.questions.map((item) =>
                  item.id === snapshot.id ? snapshot : item
                ),
              }
            : prev
        );
        void persistQuestion(targetQuizId, snapshot);
      }

      const optimistic = buildDefaultQuestion(type, quiz.questions.length);
      const tempId = optimistic.id;

      // 1. Immediately add & select in UI
      setQuiz((prev) => (prev ? { ...prev, questions: [...prev.questions, optimistic] } : prev));
      setSelectedId(tempId);
      setDraft(structuredClone(optimistic));
      setIsDirty(false);
      setErrorMsg(null);

      // 2. Sync to Supabase in background
      const createPromise = apiFetch<{ question: QuestionDTO }>(
        `/api/quizzes/${targetQuizId}/questions`,
        {
          method: 'POST',
          body: JSON.stringify({
            type: optimistic.type,
            title: optimistic.title,
            mediaType: optimistic.mediaType,
            timeLimitSec: optimistic.timeLimitSec,
            points: optimistic.points,
            acceptedAnswers: optimistic.acceptedAnswers,
            options: optimistic.options.map((o, idx) => ({
              orderIndex: idx,
              text: o.text,
              color: o.color,
              isCorrect: o.isCorrect,
            })),
          }),
        }
      )
        .then((res) => {
          const realQ = res.question;
          pendingCreateRef.current.delete(tempId);

          // If user deleted the temp question before server responded, delete real record cleanly
          if (deletedTempIdsRef.current.has(tempId)) {
            deletedTempIdsRef.current.delete(tempId);
            void apiFetch(`/api/quizzes/${targetQuizId}/questions/${realQ.id}`, {
              method: 'DELETE',
            }).catch(() => {});
            return null;
          }

          setQuiz((prev) =>
            prev
              ? {
                  ...prev,
                  questions: prev.questions.map((q) => {
                    if (q.id !== tempId) return q;
                    // Preserve any title/type edits the user already typed while POST was in flight
                    if (selectedIdRef.current === tempId && isDirtyRef.current) {
                      return { ...realQ, title: q.title, type: q.type };
                    }
                    return realQ;
                  }),
                }
              : prev
          );

          if (selectedIdRef.current === tempId) {
            setSelectedId(realQ.id);
            setDraft((curr) => {
              if (!curr || curr.id !== tempId) return curr;
              if (isDirtyRef.current) {
                return { ...curr, id: realQ.id };
              }
              return structuredClone(realQ);
            });
          }

          return realQ;
        })
        .catch((err) => {
          pendingCreateRef.current.delete(tempId);
          setQuiz((prev) =>
            prev ? { ...prev, questions: prev.questions.filter((q) => q.id !== tempId) } : prev
          );
          if (selectedIdRef.current === tempId) {
            setSelectedId(null);
            setDraft(null);
          }
          setErrorMsg(err instanceof Error ? err.message : 'Failed to add question');
          return null;
        });

      pendingCreateRef.current.set(tempId, createPromise);
    },
    [quiz, draft, validateDraft, persistQuestion]
  );

  // INSTANT Optimistic Duplicate (0ms perceived latency)
  const handleDuplicate = useCallback(
    (qId: string) => {
      if (!quiz) return;
      const source = quiz.questions.find((q) => q.id === qId);
      if (!source) return;

      const tempId = `temp-dup-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const optimisticCopy: QuestionDTO = {
        ...structuredClone(source),
        id: tempId,
        orderIndex: quiz.questions.length,
        title: `${source.title} (Copy)`,
      };

      setQuiz((prev) =>
        prev ? { ...prev, questions: [...prev.questions, optimisticCopy] } : prev
      );
      setSelectedId(tempId);
      setDraft(structuredClone(optimisticCopy));
      setIsDirty(false);
      setErrorMsg(null);

      const targetQuizId = quiz.id;
      const dupPromise = (async () => {
        let sourceRealId = qId;
        if (sourceRealId.startsWith('temp-')) {
          const inflight = pendingCreateRef.current.get(sourceRealId);
          const created = inflight ? await inflight : null;
          if (!created) throw new Error('Wait for question creation to finish');
          sourceRealId = created.id;
        }
        const res = await apiFetch<{ question: QuestionDTO }>(
          `/api/quizzes/${targetQuizId}/questions/${sourceRealId}/duplicate`,
          { method: 'POST' }
        );
        return res.question;
      })()
        .then((realQ) => {
          pendingCreateRef.current.delete(tempId);
          if (deletedTempIdsRef.current.has(tempId)) {
            deletedTempIdsRef.current.delete(tempId);
            void apiFetch(`/api/quizzes/${targetQuizId}/questions/${realQ.id}`, {
              method: 'DELETE',
            }).catch(() => {});
            return null;
          }
          setQuiz((prev) =>
            prev
              ? {
                  ...prev,
                  questions: prev.questions.map((q) => (q.id === tempId ? realQ : q)),
                }
              : prev
          );
          if (selectedIdRef.current === tempId) {
            setSelectedId(realQ.id);
            setDraft((curr) =>
              curr && curr.id === tempId
                ? isDirtyRef.current
                  ? { ...curr, id: realQ.id }
                  : structuredClone(realQ)
                : curr
            );
          }
          return realQ;
        })
        .catch((err) => {
          pendingCreateRef.current.delete(tempId);
          setQuiz((prev) =>
            prev ? { ...prev, questions: prev.questions.filter((q) => q.id !== tempId) } : prev
          );
          setErrorMsg(err instanceof Error ? err.message : 'Failed to duplicate question');
          return null;
        });

      pendingCreateRef.current.set(tempId, dupPromise);
    },
    [quiz]
  );

  // INSTANT Optimistic Delete (0ms perceived latency)
  const handleDeleteQuestion = useCallback(
    (qId: string) => {
      if (!quiz) return;
      const targetQuizId = quiz.id;
      const prevQuestions = quiz.questions;
      const idx = prevQuestions.findIndex((q) => q.id === qId);
      if (idx === -1) return;

      const remaining = prevQuestions.filter((q) => q.id !== qId);

      // 1. Immediately remove from UI & select neighbor
      setQuiz({ ...quiz, questions: remaining });
      if (selectedIdRef.current === qId) {
        const nextSel = remaining[Math.min(idx, remaining.length - 1)] ?? null;
        setSelectedId(nextSel ? nextSel.id : null);
        setDraft(nextSel ? structuredClone(nextSel) : null);
        setIsDirty(false);
      }

      // 2. If temp ID still in flight, mark for deletion when POST resolves
      if (qId.startsWith('temp-')) {
        deletedTempIdsRef.current.add(qId);
        return;
      }

      // 3. Fire DELETE in background; rollback on failure
      apiFetch(`/api/quizzes/${targetQuizId}/questions/${qId}`, { method: 'DELETE' }).catch(
        (err) => {
          setQuiz((curr) => (curr ? { ...curr, questions: prevQuestions } : curr));
          setErrorMsg(err instanceof Error ? err.message : 'Failed to delete question');
        }
      );
    },
    [quiz]
  );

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

    // Only reorder persisted IDs
    const persistedIds = reordered.map((q) => q.id).filter((id) => !id.startsWith('temp-'));
    if (persistedIds.length === reordered.length) {
      try {
        await apiFetch(`/api/quizzes/${quiz.id}/questions/reorder`, {
          method: 'PUT',
          body: JSON.stringify({ questionIds: persistedIds }),
        });
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to reorder questions');
      }
    }
  };

  const handleTypeChange = (nextType: QuestionType) => {
    if (!draft) return;
    let nextOptions = draft.options;
    if (nextType === 'TRUE_FALSE') {
      nextOptions = [
        { id: 'tf-1', orderIndex: 0, text: 'True', color: '#1D4ED8', isCorrect: true },
        { id: 'tf-2', orderIndex: 1, text: 'False', color: '#DC2626', isCorrect: false },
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
      const res = await apiFetch<{ url: string; mediaType: 'IMAGE' | 'VIDEO' }>(
        '/api/media/upload',
        {
          method: 'POST',
          body: formData,
        }
      );
      updateDraft({ ...draft, mediaUrl: res.url, mediaType: res.mediaType });
      flashStatus('Media uploaded');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Media upload failed');
    } finally {
      setUploading(false);
    }
  };

  const questionIds = useMemo(() => quiz?.questions.map((q) => q.id) ?? [], [quiz?.questions]);

  if (!quiz) {
    return (
      <div className="theme-transition min-h-dvh bg-page text-ink">
        <Navbar />
        {errorMsg ? (
          <div className="p-12 text-center text-sm font-bold text-danger-ink">{errorMsg}</div>
        ) : (
          <ArcadeLoader
            title="Opening Quiz Studio..."
            subtitle="Loading your questions, media & answer choices"
          />
        )}
      </div>
    );
  }

  return (
    <div className="theme-transition pb-safe min-h-dvh bg-page text-ink">
      <Navbar />

      {/* Editor Studio Toolbar */}
      <div className="theme-transition border-b-2 border-line bg-surface px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <button
              onClick={() => navigate('/host')}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line-strong bg-surface-alt text-ink-muted hover:text-ink"
              aria-label="Back to Host Studio"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <input
              type="text"
              value={quiz.title}
              onChange={(e) => setQuiz({ ...quiz, title: e.target.value })}
              onBlur={() => handleSaveQuizMeta()}
              className="font-display min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-2 py-1 text-base font-extrabold text-ink focus:border-accent focus:bg-surface-alt focus:outline-none sm:max-w-xs sm:text-lg"
            />
            <ThemeSelect
              size="sm"
              ariaLabel="Quiz category"
              value={quiz.category}
              options={CATEGORY_OPTIONS}
              onChange={(nextCat) => {
                setQuiz({ ...quiz, category: nextCat });
                void handleSaveQuizMeta({ category: nextCat });
              }}
              className="w-44"
            />
            <button
              type="button"
              onClick={() => {
                const nextPub = !quiz.isPublished;
                setQuiz({ ...quiz, isPublished: nextPub });
                void handleSaveQuizMeta({ isPublished: nextPub });
              }}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-bold transition ${
                quiz.isPublished
                  ? 'border-success-border bg-success-bg text-success-ink'
                  : 'border-line-strong bg-surface-alt text-ink-muted'
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              {quiz.isPublished ? 'Published' : 'Draft'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {statusMsg && (
              <span className="text-xs font-bold text-success-ink">{statusMsg}</span>
            )}
            <button
              onClick={() => {
                setPreviewIdx(0);
                setShowPreview(true);
              }}
              disabled={quiz.questions.length === 0}
              className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border-2 border-line-strong bg-surface-alt px-3.5 py-2 text-xs font-bold text-ink hover:bg-surface-hover disabled:opacity-40 sm:flex-initial"
            >
              <Eye className="h-4 w-4" />
              Preview
            </button>
            <button
              onClick={() => navigate(`/host/quizzes/${quiz.id}/settings`)}
              disabled={quiz.questions.length === 0}
              className="btn-arcade inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border-2 border-black/15 bg-success-solid px-4 py-2 text-xs font-extrabold text-white hover:bg-success-solid-hover disabled:opacity-40 sm:flex-initial"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Host Live
            </button>
          </div>
        </div>
      </div>

      {/* Mobile & Portrait Tablet Compact Question Switcher Strip (< lg) */}
      <div className="border-b border-line bg-surface-alt px-4 py-2.5 lg:hidden">
        <div className="flex items-center gap-2">
          <div className="no-scrollbar flex flex-1 items-center gap-1.5 overflow-x-auto">
            {quiz.questions.map((q, idx) => (
              <button
                key={q.id}
                type="button"
                onClick={() => selectQuestion(q)}
                className={`tabular-nums shrink-0 rounded-lg border-2 px-3 py-1.5 text-xs font-bold transition ${
                  q.id === selectedId
                    ? 'border-accent bg-accent text-white'
                    : 'border-line bg-surface text-ink-muted'
                }`}
              >
                Q{idx + 1}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => handleAddQuestion('MCQ_SINGLE')}
            className="btn-arcade inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-accent px-2.5 text-xs font-extrabold text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            Add
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="mx-auto mt-4 max-w-7xl px-4 sm:px-6">
          <div className="flex items-center justify-between rounded-xl border-2 border-danger-border bg-danger-bg px-4 py-2.5 text-sm font-bold text-danger-ink">
            <span>{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg(null)} aria-label="Dismiss error">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Responsive Split Layout */}
      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-5 sm:px-6 lg:grid-cols-12">
        {/* Left Sidebar: Desktop & Landscape Tablet Question List + 1-Click Quick-Add */}
        <aside className="hidden space-y-3 lg:col-span-4 lg:block xl:col-span-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold tracking-wider text-ink-muted uppercase">
              Questions ({quiz.questions.length})
            </h2>
            <button
              onClick={() => handleAddQuestion('MCQ_SINGLE')}
              className="btn-arcade inline-flex items-center gap-1 rounded-lg border border-black/15 bg-accent px-2.5 py-1.5 text-xs font-extrabold text-white hover:bg-accent-hover"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>

          {/* 1-Click Question Type Quick-Add Bar */}
          <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-line bg-surface-alt p-2">
            {(Object.keys(QUESTION_TYPE_META) as QuestionType[]).map((type) => {
              const meta = QUESTION_TYPE_META[type];
              const Icon = meta.icon;
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => handleAddQuestion(type)}
                  className="flex items-center justify-center gap-1 rounded-lg border border-line bg-surface px-2 py-1.5 text-[11px] font-bold text-ink-muted transition hover:border-accent-border hover:bg-accent-soft hover:text-accent-ink"
                  title={`Add ${meta.label}`}
                >
                  <Icon className="h-3 w-3 shrink-0" />
                  <span>{meta.shortLabel}</span>
                </button>
              );
            })}
          </div>

          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={questionIds} strategy={verticalListSortingStrategy}>
              <div className="max-h-[calc(100dvh-260px)] space-y-2 overflow-y-auto pr-0.5">
                {quiz.questions.map((q, idx) => (
                  <SortableQuestionItem
                    key={q.id}
                    q={q}
                    idx={idx}
                    isSelected={q.id === selectedId}
                    isSyncing={q.id.startsWith('temp-')}
                    onSelect={() => selectQuestion(q)}
                    onDuplicate={() => handleDuplicate(q.id)}
                    onDelete={() => handleDeleteQuestion(q.id)}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        </aside>

        {/* Right Area: Question Editor Canvas */}
        <section className="lg:col-span-8 xl:col-span-9">
          {!draft ? (
            <div className="rounded-2xl border-2 border-dashed border-line-strong bg-surface p-12 text-center">
              <p className="text-sm font-medium text-ink-muted">
                Pick a question format below to start building your quiz.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {(Object.keys(QUESTION_TYPE_META) as QuestionType[]).map((type) => (
                  <button
                    key={type}
                    onClick={() => handleAddQuestion(type)}
                    className="btn-arcade rounded-xl border-2 border-black/15 bg-accent px-4 py-2 text-xs font-extrabold text-white hover:bg-accent-hover"
                  >
                    + {QUESTION_TYPE_META[type].label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="card-shadow theme-transition space-y-5 rounded-2xl border-2 border-line bg-surface p-4 sm:p-6">
              {/* Top Question Controls */}
              <div className="flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  <ThemeSelect
                    size="sm"
                    ariaLabel="Question type"
                    value={draft.type}
                    options={QUESTION_TYPE_OPTIONS}
                    onChange={(val) => handleTypeChange(val as QuestionType)}
                    className="w-48 sm:w-52"
                  />

                  <ThemeSelect
                    size="sm"
                    ariaLabel="Question timer"
                    value={String(draft.timeLimitSec ?? 20)}
                    options={TIMER_OPTIONS}
                    onChange={(val) => updateDraft({ ...draft, timeLimitSec: Number(val) })}
                    className="w-32"
                  />

                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      max={10000}
                      step={100}
                      value={draft.points}
                      onChange={(e) => updateDraft({ ...draft, points: Number(e.target.value) })}
                      className="font-mono-pin h-9 w-24 rounded-lg border border-line-strong bg-surface-alt px-3 text-xs font-bold text-ink focus:border-accent focus:outline-none"
                      title="Points"
                    />
                    <span className="text-xs font-semibold text-ink-muted">pts</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
                  <div className="flex items-center gap-1 lg:hidden">
                    <button
                      type="button"
                      onClick={() => handleDuplicate(draft.id)}
                      className="inline-flex h-9 items-center gap-1 rounded-lg border border-line-strong bg-surface-alt px-2.5 text-xs font-semibold text-ink"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteQuestion(draft.id)}
                      className="inline-flex h-9 items-center gap-1 rounded-lg border border-danger-border bg-danger-bg px-2.5 text-xs font-semibold text-danger-ink"
                      aria-label="Delete question"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    {isDirty && (
                      <span className="text-xs font-bold text-warning-ink">Unsaved</span>
                    )}
                    <button
                      onClick={() => quiz && draft && void persistQuestion(quiz.id, draft)}
                      disabled={saving}
                      className="btn-arcade inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border-2 border-black/15 bg-accent px-4 py-2 text-xs font-extrabold text-white hover:bg-accent-hover disabled:opacity-50"
                    >
                      {saving ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Save className="h-3.5 w-3.5" />
                      )}
                      {saving ? 'Saving...' : 'Save Question'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Question Prompt */}
              <div>
                <label className="mb-1.5 block text-xs font-bold text-ink-muted uppercase">
                  Question Prompt
                </label>
                <textarea
                  rows={2}
                  value={draft.title}
                  onChange={(e) => updateDraft({ ...draft, title: e.target.value })}
                  className="w-full rounded-xl border-2 border-line-strong bg-surface-alt px-3.5 py-3 text-base font-bold text-ink focus:border-accent focus:outline-none"
                />
              </div>

              {/* Optional Media */}
              <div className="rounded-xl border border-line bg-surface-alt p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-ink">
                    {draft.mediaType === 'VIDEO' ? (
                      <Video className="h-4 w-4 text-accent-ink" />
                    ) : (
                      <ImageIcon className="h-4 w-4 text-accent-ink" />
                    )}
                    Media Attachment (Image or Video)
                  </div>
                  <label className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-xs font-bold text-ink hover:border-accent">
                    <Upload className="h-3.5 w-3.5" />
                    {uploading ? 'Uploading...' : 'Upload File'}
                    <input
                      type="file"
                      accept="image/*,video/mp4,video/webm"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleMediaUpload(f);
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
                    className="flex-1 rounded-lg border border-line-strong bg-surface px-3 py-2 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                  />
                  {draft.mediaUrl && (
                    <button
                      type="button"
                      onClick={() => updateDraft({ ...draft, mediaUrl: null, mediaType: 'NONE' })}
                      className="rounded-lg border border-line-strong bg-surface px-3 text-xs font-bold text-ink-muted hover:text-ink"
                    >
                      Clear
                    </button>
                  )}
                </div>
                {draft.mediaUrl && draft.mediaType === 'IMAGE' && (
                  <img
                    src={resolveMediaUrl(draft.mediaUrl)}
                    alt="Question media"
                    className="mt-3 max-h-52 rounded-lg object-contain"
                  />
                )}
                {draft.mediaUrl && draft.mediaType === 'VIDEO' && (
                  <video
                    src={resolveMediaUrl(draft.mediaUrl)}
                    controls
                    playsInline
                    className="mt-3 max-h-56 w-full rounded-lg bg-black object-contain"
                  />
                )}
              </div>

              {/* Answer Configuration */}
              {draft.type === 'SHORT_ANSWER' ? (
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-ink-muted uppercase">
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
                    placeholder="e.g. Hypertext Transfer Protocol"
                    className="w-full rounded-xl border-2 border-line-strong bg-surface-alt px-3.5 py-2.5 text-sm font-medium text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                  />
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-ink-muted uppercase">
                      Answer Options (mark correct with check)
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
                        className="text-xs font-extrabold text-accent-ink hover:underline"
                      >
                        + Add Option
                      </button>
                    )}
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    {draft.options.map((opt, idx) => (
                      <div
                        key={opt.id || idx}
                        className="flex items-center gap-2.5 rounded-xl border-2 border-line-strong bg-surface-alt p-3"
                      >
                        <span
                          className="font-mono-pin flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white"
                          style={{ backgroundColor: opt.color }}
                        >
                          {OPTION_LABELS[idx] ?? idx + 1}
                        </span>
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
                          className="min-w-0 flex-1 bg-transparent text-sm font-bold text-ink focus:outline-none"
                        />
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
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 transition ${
                            opt.isCorrect
                              ? 'border-success-solid bg-success-solid text-white'
                              : 'border-line-strong bg-surface text-ink-subtle hover:border-ink-muted'
                          }`}
                          title="Toggle correct answer"
                          aria-label="Toggle correct answer"
                        >
                          <Check className="h-4 w-4 stroke-[2.5]" />
                        </button>
                        {draft.type !== 'TRUE_FALSE' && draft.options.length > 2 && (
                          <button
                            type="button"
                            onClick={() =>
                              updateDraft({
                                ...draft,
                                options: draft.options.filter((_, i) => i !== idx),
                              })
                            }
                            className="p-1 text-ink-subtle hover:text-danger-ink"
                            aria-label="Remove option"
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
                <label className="mb-1.5 block text-xs font-bold text-ink-muted uppercase">
                  Answer Explanation (Shown after reveal)
                </label>
                <input
                  type="text"
                  value={draft.explanation ?? ''}
                  onChange={(e) => updateDraft({ ...draft, explanation: e.target.value || null })}
                  placeholder="Optional explanation for participants..."
                  className="w-full rounded-xl border-2 border-line-strong bg-surface-alt px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                />
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Preview Modal */}
      {showPreview && quiz.questions[previewIdx] && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4 backdrop-blur-xs">
          <div className="card-pop w-full max-w-2xl rounded-2xl border-2 border-ink bg-surface p-5 sm:p-6 dark:border-line-strong">
            <div className="flex items-center justify-between">
              <span className="font-mono-pin text-xs font-bold text-accent-ink uppercase">
                Preview • Question {previewIdx + 1} / {quiz.questions.length}
              </span>
              <button
                onClick={() => setShowPreview(false)}
                className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-hover hover:text-ink"
                aria-label="Close preview"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <h3 className="font-display mt-4 text-xl font-extrabold text-ink sm:text-2xl">
              {quiz.questions[previewIdx].title}
            </h3>
            {quiz.questions[previewIdx].mediaUrl &&
              quiz.questions[previewIdx].mediaType === 'IMAGE' && (
                <img
                  src={resolveMediaUrl(quiz.questions[previewIdx].mediaUrl)}
                  alt="Preview"
                  className="mt-4 max-h-56 rounded-xl object-contain"
                />
              )}
            {quiz.questions[previewIdx].mediaUrl &&
              quiz.questions[previewIdx].mediaType === 'VIDEO' && (
                <video
                  src={resolveMediaUrl(quiz.questions[previewIdx].mediaUrl)}
                  controls
                  playsInline
                  className="mt-4 max-h-60 w-full rounded-xl bg-black object-contain"
                />
              )}
            <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
              {quiz.questions[previewIdx].options.map((o, idx) => (
                <div
                  key={o.id}
                  className="btn-arcade flex items-center gap-3 rounded-xl border-2 border-black/15 p-3.5 text-sm font-extrabold text-white"
                  style={{ backgroundColor: o.color }}
                >
                  <span className="font-mono-pin flex h-6 w-6 shrink-0 items-center justify-center rounded bg-black/25 text-xs">
                    {OPTION_LABELS[idx] ?? idx + 1}
                  </span>
                  <span>{o.text}</span>
                </div>
              ))}
            </div>
            <div className="mt-6 flex justify-between">
              <button
                disabled={previewIdx === 0}
                onClick={() => setPreviewIdx((i) => i - 1)}
                className="min-h-[38px] rounded-lg border-2 border-line-strong bg-surface-alt px-4 py-2 text-xs font-bold text-ink disabled:opacity-40"
              >
                Previous
              </button>
              <button
                disabled={previewIdx + 1 >= quiz.questions.length}
                onClick={() => setPreviewIdx((i) => i + 1)}
                className="btn-arcade min-h-[38px] rounded-lg border-2 border-black/15 bg-accent px-4 py-2 text-xs font-extrabold text-white disabled:opacity-40"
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
