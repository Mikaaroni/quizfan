import type { AnswerOption, Question } from '@prisma/client';
import type { MediaType, QuestionDTO, QuestionType } from '@quiz-platform/shared';

export function mapQuestionToDTO(
  q: Question & { options: AnswerOption[] }
): QuestionDTO {
  let acceptedAnswers: string[] = [];
  try {
    acceptedAnswers = JSON.parse(q.acceptedAnswers || '[]');
  } catch {
    acceptedAnswers = [];
  }

  return {
    id: q.id,
    orderIndex: q.orderIndex,
    type: q.type as QuestionType,
    title: q.title,
    mediaUrl: q.mediaUrl,
    mediaType: q.mediaType as MediaType,
    timeLimitSec: q.timeLimitSec,
    points: q.points,
    explanation: q.explanation,
    acceptedAnswers,
    options: [...q.options]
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
