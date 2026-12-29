import type { MediaType, QuestionDTO, QuestionType } from '@quiz-platform/shared';

export interface StoredOption {
  id: string;
  orderIndex: number;
  text: string;
  color: string;
  isCorrect: boolean;
}

export interface StoredQuestion {
  id: string;
  quizId: string;
  orderIndex: number;
  type: QuestionType;
  title: string;
  mediaUrl: string | null;
  mediaType: MediaType;
  timeLimitSec: number | null;
  points: number;
  explanation: string | null;
  acceptedAnswers: string[] | string;
  options: StoredOption[];
}

export function mapQuestionToDTO(q: StoredQuestion): QuestionDTO {
  let acceptedAnswers: string[] = [];
  if (Array.isArray(q.acceptedAnswers)) {
    acceptedAnswers = q.acceptedAnswers;
  } else if (typeof q.acceptedAnswers === 'string') {
    try {
      acceptedAnswers = JSON.parse(q.acceptedAnswers || '[]');
    } catch {
      acceptedAnswers = [];
    }
  }

  return {
    id: q.id,
    orderIndex: q.orderIndex,
    type: q.type,
    title: q.title,
    mediaUrl: q.mediaUrl ?? null,
    mediaType: q.mediaType,
    timeLimitSec: q.timeLimitSec ?? null,
    points: q.points,
    explanation: q.explanation ?? null,
    acceptedAnswers,
    options: [...(q.options || [])]
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map((o) => ({
        id: o.id,
        orderIndex: o.orderIndex,
        text: o.text,
        color: o.color,
        isCorrect: o.isCorrect,
      })),
  };
}
