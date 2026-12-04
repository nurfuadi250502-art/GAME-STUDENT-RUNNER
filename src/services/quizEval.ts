import { QuestionType, QuizQuestion } from '../types/game';

export const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export interface SubmittedAnswerPayload {
  selectedOption?: number | null;
  selectedIndices?: number[];
  textAnswer?: string;
}

export const QUESTION_TYPE_META: Record<
  QuestionType,
  {
    label: string;
    shortLabel: string;
    badgeClass: string;
    hint: string;
  }
> = {
  multiple_choice: {
    label: 'Pilihan Ganda',
    shortLabel: 'PG',
    badgeClass: 'bg-sky-500/20 border-sky-400/50 text-sky-300',
    hint: 'Pilih 1 jawaban benar',
  },
  true_false: {
    label: 'Benar / Salah',
    shortLabel: 'B/S',
    badgeClass: 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300',
    hint: 'Tentukan pernyataan Benar atau Salah',
  },
  essay: {
    label: 'Essai / Isian',
    shortLabel: 'Essai',
    badgeClass: 'bg-amber-500/20 border-amber-400/50 text-amber-300',
    hint: 'Ketik jawaban singkat dengan tepat',
  },
  multiple_select: {
    label: 'Banyak Jawaban',
    shortLabel: 'Multi',
    badgeClass: 'bg-fuchsia-500/20 border-fuchsia-400/50 text-fuchsia-300',
    hint: 'Centang semua jawaban yang benar lalu kirim',
  },
};

export function getQuestionType(
  q?: Pick<QuizQuestion, 'type'> | null
): QuestionType {
  if (
    q?.type === 'true_false' ||
    q?.type === 'essay' ||
    q?.type === 'multiple_select'
  ) {
    return q.type;
  }
  return 'multiple_choice';
}

export function getEffectiveCorrectIndices(q: QuizQuestion): number[] {
  const raw = Array.isArray(q.correctIndices) ? q.correctIndices : [];
  const maxIdx = Math.max(0, (q.options?.length || 4) - 1);
  const cleaned = Array.from(
    new Set(
      raw
        .map((n) => Number(n))
        .filter((n) => Number.isInteger(n) && n >= 0 && n <= maxIdx)
    )
  ).sort((a, b) => a - b);
  if (cleaned.length > 0) return cleaned;
  const fallback =
    Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex <= maxIdx
      ? q.correctIndex
      : 0;
  return [fallback];
}

export function getEssayAcceptedAnswers(q: QuizQuestion): string[] {
  const raw = Array.isArray(q.acceptedAnswers) ? q.acceptedAnswers : [];
  const cleaned = raw
    .map((item) => String(item || '').trim())
    .filter(Boolean);
  if (cleaned.length > 0) return cleaned;
  const optFallback = String(q.options?.[0] || '').trim();
  return optFallback ? [optFallback] : [];
}

const INDONESIAN_STOPWORDS = new Set([
  'yang',
  'dan',
  'di',
  'ke',
  'dari',
  'untuk',
  'pada',
  'dengan',
  'atau',
  'itu',
  'ini',
  'adalah',
  'ialah',
  'merupakan',
  'yaitu',
  'yakni',
  'sebagai',
  'oleh',
  'karena',
  'agar',
  'supaya',
  'dalam',
  'serta',
  'juga',
  'bisa',
  'dapat',
  'akan',
  'sudah',
  'telah',
  'sedang',
  'tentang',
  'suatu',
  'sebuah',
  'para',
  'lebih',
  'sangat',
]);

export function normalizeEssayText(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeSignificant(normText: string): {
  numbers: string[];
  words: string[];
  allTokens: string[];
} {
  const allTokens = normText.split(' ').filter(Boolean);
  const numbers = allTokens.filter((t) => /^\d+$/.test(t));
  const words = allTokens.filter(
    (t) => !/^\d+$/.test(t) && t.length >= 2 && !INDONESIAN_STOPWORDS.has(t)
  );
  return { numbers, words, allTokens };
}

export function evaluateQuestionAnswer(
  question: QuizQuestion,
  payload: SubmittedAnswerPayload
): boolean {
  const qType = getQuestionType(question);

  if (qType === 'multiple_choice' || qType === 'true_false') {
    if (payload.selectedOption === null || payload.selectedOption === undefined) {
      return false;
    }
    return payload.selectedOption === Number(question.correctIndex);
  }

  if (qType === 'multiple_select') {
    const selected = Array.from(
      new Set((payload.selectedIndices || []).map(Number))
    ).sort((a, b) => a - b);
    const expected = getEffectiveCorrectIndices(question);
    if (selected.length === 0 || selected.length !== expected.length) {
      return false;
    }
    return selected.every((val, i) => val === expected[i]);
  }

  // Essay / short answer grading
  const normInput = normalizeEssayText(payload.textAnswer || '');
  if (!normInput) return false;

  const accepted = getEssayAcceptedAnswers(question);
  if (accepted.length === 0) return false;

  const inputTokens = tokenizeSignificant(normInput);
  const inputWordSet = new Set(inputTokens.allTokens);

  for (const candidate of accepted) {
    const normCand = normalizeEssayText(candidate);
    if (!normCand) continue;

    if (normInput === normCand) {
      return true;
    }

    // Whole phrase containment check when candidate is meaningful
    if (
      normCand.length >= 3 &&
      (` ${normInput} `.includes(` ${normCand} `) ||
        (normCand.length >= 5 && normInput.includes(normCand)))
    ) {
      return true;
    }

    const candTokens = tokenizeSignificant(normCand);
    // All numeric tokens in candidate must exist in student's answer
    if (candTokens.numbers.length > 0) {
      const allNumsMatch = candTokens.numbers.every((num) =>
        inputWordSet.has(num)
      );
      if (!allNumsMatch) continue;
      if (candTokens.words.length === 0) {
        return true;
      }
    }

    if (candTokens.words.length === 1) {
      const targetWord = candTokens.words[0];
      if (
        inputWordSet.has(targetWord) ||
        (targetWord.length >= 5 && normInput.includes(targetWord))
      ) {
        return true;
      }
    } else if (candTokens.words.length >= 2) {
      let matched = 0;
      for (const w of candTokens.words) {
        if (inputWordSet.has(w) || (w.length >= 5 && normInput.includes(w))) {
          matched += 1;
        }
      }
      const ratio = matched / candTokens.words.length;
      if (ratio >= 0.7 && matched >= 2) {
        return true;
      }
    }
  }

  return false;
}

export function formatCorrectAnswerDisplay(question: QuizQuestion): string {
  const qType = getQuestionType(question);
  if (qType === 'essay') {
    const accepted = getEssayAcceptedAnswers(question);
    return accepted[0] || '-';
  }
  if (qType === 'true_false') {
    const idx = question.correctIndex === 1 ? 1 : 0;
    return question.options?.[idx] || (idx === 0 ? 'Benar' : 'Salah');
  }
  if (qType === 'multiple_select') {
    const indices = getEffectiveCorrectIndices(question);
    return indices
      .map((i) => {
        const letter = OPTION_LETTERS[i] || String(i + 1);
        const optText = question.options?.[i] || '';
        return optText ? `${letter}. ${optText}` : letter;
      })
      .join(' & ');
  }
  const idx = Number(question.correctIndex) || 0;
  const letter = OPTION_LETTERS[idx] || 'A';
  const text = question.options?.[idx] || '';
  return text ? `${letter}. ${text}` : letter;
}
