import type { MediaType, QuestionDTO, QuestionType } from '@quiz-platform/shared';

export interface DbOptionRow {
  id: string;
  question_id?: string;
  order_index: number;
  text: string;
  color: string;
  is_correct: boolean;
}

export interface DbQuestionRow {
  id: string;
  quiz_id: string;
  order_index: number;
  type: string;
  title: string;
  media_url: string | null;
  media_type: string;
  time_limit_sec: number | null;
  points: number;
  explanation: string | null;
  accepted_answers: unknown;
  answer_options?: DbOptionRow[];
}

export function mapQuestionToDTO(q: DbQuestionRow): QuestionDTO {
  let acceptedAnswers: string[] = [];
  if (Array.isArray(q.accepted_answers)) {
    acceptedAnswers = q.accepted_answers.map((v) => String(v));
  } else if (typeof q.accepted_answers === 'string') {
    try {
      const parsed = JSON.parse(q.accepted_answers || '[]');
      if (Array.isArray(parsed)) acceptedAnswers = parsed.map((v) => String(v));
    } catch {
      acceptedAnswers = [];
    }
  }

  return {
    id: q.id,
    orderIndex: q.order_index,
    type: q.type as QuestionType,
    title: q.title,
    mediaUrl: q.media_url ?? null,
    mediaType: (q.media_type as MediaType) || 'NONE',
    timeLimitSec: q.time_limit_sec ?? null,
    points: q.points,
    explanation: q.explanation ?? null,
    acceptedAnswers,
    options: [...(q.answer_options || [])]
      .sort((a, b) => a.order_index - b.order_index)
      .map((o) => ({
        id: o.id,
        orderIndex: o.order_index,
        text: o.text,
        color: o.color,
        isCorrect: o.is_correct,
      })),
  };
}
