import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  HelpCircle,
  Send,
  XCircle,
} from 'lucide-react';
import { QuizQuestion } from '../types/game';
import {
  formatCorrectAnswerDisplay,
  getEffectiveCorrectIndices,
  getQuestionType,
  OPTION_LETTERS,
  QUESTION_TYPE_META,
  SubmittedAnswerPayload,
} from '../services/quizEval';

interface LiveQuizOverlayProps {
  question: QuizQuestion;
  questionIndex: number;
  totalQuestions: number;
  timeLeft: number;
  timeLimitSeconds: number;
  answerSubmission: {
    payload: SubmittedAnswerPayload;
    isCorrect: boolean;
  } | null;
  timedOut: boolean;
  onAnswer: (payload: SubmittedAnswerPayload) => void;
}

export const LiveQuizOverlay: React.FC<LiveQuizOverlayProps> = ({
  question,
  questionIndex,
  totalQuestions,
  timeLeft,
  timeLimitSeconds,
  answerSubmission,
  timedOut,
  onAnswer,
}) => {
  const qType = getQuestionType(question);
  const typeMeta = QUESTION_TYPE_META[qType];
  const locked = answerSubmission !== null || timedOut;

  const [multiSelected, setMultiSelected] = useState<number[]>([]);
  const [essayInput, setEssayInput] = useState('');
  const essayInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setMultiSelected([]);
    setEssayInput('');
    if (getQuestionType(question) === 'essay') {
      window.setTimeout(() => essayInputRef.current?.focus(), 40);
    }
  }, [question, questionIndex]);

  const safeLimit = Math.max(1, timeLimitSeconds || 30);
  const pct = Math.max(0, Math.min(100, (timeLeft / safeLimit) * 100));

  const toggleMultiOption = (idx: number) => {
    if (locked) return;
    setMultiSelected((prev) =>
      prev.includes(idx) ? prev.filter((item) => item !== idx) : [...prev, idx]
    );
  };

  const handleSubmitMulti = () => {
    if (locked || multiSelected.length === 0) return;
    onAnswer({ selectedIndices: [...multiSelected].sort((a, b) => a - b) });
  };

  const handleSubmitEssay = (e: React.FormEvent) => {
    e.preventDefault();
    if (locked || !essayInput.trim()) return;
    onAnswer({ textAnswer: essayInput.trim() });
  };

  const correctIndicesSet = new Set(getEffectiveCorrectIndices(question));
  const submittedMultiSet = new Set(
    answerSubmission?.payload.selectedIndices ?? multiSelected
  );

  return (
    <div className="pointer-events-auto mx-auto w-full max-w-2xl rounded-2xl bg-slate-950/92 border border-white/20 shadow-2xl overflow-hidden">
      {/* Top Bar: Question Index + Type Badge + Timer */}
      <div className="px-3.5 py-2 bg-slate-900 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-500 text-slate-950">
            <HelpCircle className="w-3.5 h-3.5" />
            Soal {questionIndex + 1}/{totalQuestions}
          </span>
          <span
            className={`px-2 py-0.5 rounded-md border text-[11px] ${typeMeta.badgeClass}`}
          >
            {typeMeta.label}
          </span>
          <span className="text-sky-300 hidden sm:inline truncate max-w-[160px]">
            {question.topicTitle}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="w-20 sm:w-32 h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                timeLeft <= 5
                  ? 'bg-rose-500'
                  : timeLeft <= 10
                    ? 'bg-amber-400'
                    : 'bg-emerald-400'
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
          <span
            className={`font-mono-num text-xs sm:text-sm font-extrabold flex items-center gap-1 ${
              timeLeft <= 5
                ? 'text-rose-400'
                : timeLeft <= 10
                  ? 'text-amber-300'
                  : 'text-emerald-300'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            {Math.ceil(timeLeft)}d
          </span>
        </div>
      </div>

      {/* Question Body */}
      <div className="p-3 sm:p-3.5 space-y-2.5">
        <div className="space-y-1">
          <p className="text-xs sm:text-sm font-bold text-white leading-snug">
            {question.question}
          </p>
          {!locked && (
            <p className="text-[11px] text-slate-400">{typeMeta.hint}</p>
          )}
        </div>

        {/* 1. Multiple Choice (4 options) */}
        {qType === 'multiple_choice' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 sm:gap-2">
            {question.options.slice(0, 4).map((opt, idx) => {
              const isSelected =
                answerSubmission?.payload.selectedOption === idx;
              const isCorrect = idx === question.correctIndex;

              let btnStyle =
                'bg-slate-800/95 hover:bg-slate-700 border-white/15 text-slate-100';
              if (locked && isCorrect) {
                btnStyle = 'bg-emerald-600/80 border-emerald-400 text-white';
              } else if (isSelected && !isCorrect) {
                btnStyle = 'bg-rose-600/80 border-rose-400 text-white';
              }

              return (
                <button
                  key={idx}
                  type="button"
                  disabled={locked}
                  onClick={() => onAnswer({ selectedOption: idx })}
                  className={`px-2.5 py-1.5 sm:py-2 rounded-xl border text-left flex items-center gap-2 transition-colors cursor-pointer ${btnStyle}`}
                >
                  <span className="w-6 h-6 rounded-md bg-slate-950/75 border border-white/15 flex items-center justify-center font-mono-num text-[11px] font-bold shrink-0">
                    {OPTION_LETTERS[idx] || idx + 1}
                  </span>
                  <span className="text-xs font-medium leading-tight flex-1">
                    {opt}
                  </span>
                  <span className="hidden lg:inline text-[10px] font-mono-num opacity-55 shrink-0">
                    [{idx + 1}]
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* 2. True / False */}
        {qType === 'true_false' && (
          <div className="grid grid-cols-2 gap-2.5">
            {[0, 1].map((idx) => {
              const label =
                question.options?.[idx] || (idx === 0 ? 'Benar' : 'Salah');
              const isSelected =
                answerSubmission?.payload.selectedOption === idx;
              const isCorrect = idx === question.correctIndex;

              let btnStyle =
                idx === 0
                  ? 'bg-emerald-950/60 hover:bg-emerald-900/70 border-emerald-400/35 text-emerald-100'
                  : 'bg-rose-950/60 hover:bg-rose-900/70 border-rose-400/35 text-rose-100';
              if (locked && isCorrect) {
                btnStyle = 'bg-emerald-600/85 border-emerald-300 text-white';
              } else if (isSelected && !isCorrect) {
                btnStyle = 'bg-rose-600/85 border-rose-300 text-white';
              }

              return (
                <button
                  key={idx}
                  type="button"
                  disabled={locked}
                  onClick={() => onAnswer({ selectedOption: idx })}
                  className={`px-3.5 py-3 rounded-xl border font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer ${btnStyle}`}
                >
                  {idx === 0 ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{label}</span>
                  <span className="hidden lg:inline text-[10px] font-mono-num opacity-65">
                    [{idx + 1}]
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* 3. Multiple Select (Banyak Jawaban) */}
        {qType === 'multiple_select' && (
          <div className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 sm:gap-2">
              {question.options.slice(0, 4).map((opt, idx) => {
                const isPicked = submittedMultiSet.has(idx);
                const isRight = correctIndicesSet.has(idx);

                let btnStyle = isPicked
                  ? 'bg-fuchsia-900/70 border-fuchsia-400 text-white'
                  : 'bg-slate-800/95 hover:bg-slate-700 border-white/15 text-slate-100';

                if (locked) {
                  if (isRight && isPicked) {
                    btnStyle = 'bg-emerald-600/85 border-emerald-300 text-white';
                  } else if (isRight && !isPicked) {
                    btnStyle =
                      'bg-emerald-950/80 border-emerald-400/80 text-emerald-200';
                  } else if (!isRight && isPicked) {
                    btnStyle = 'bg-rose-600/85 border-rose-300 text-white';
                  }
                }

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={locked}
                    onClick={() => toggleMultiOption(idx)}
                    className={`px-2.5 py-1.5 sm:py-2 rounded-xl border text-left flex items-center gap-2 transition-colors cursor-pointer ${btnStyle}`}
                  >
                    <span
                      className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                        isPicked
                          ? 'bg-white text-slate-950 border-white'
                          : 'bg-slate-950/75 border-white/25 text-transparent'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </span>
                    <span className="font-mono-num text-[11px] font-bold opacity-80 shrink-0">
                      {OPTION_LETTERS[idx]}.
                    </span>
                    <span className="text-xs font-medium leading-tight flex-1">
                      {opt}
                    </span>
                  </button>
                );
              })}
            </div>
            {!locked && (
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={multiSelected.length === 0}
                  onClick={handleSubmitMulti}
                  className="px-4 py-1.5 rounded-xl bg-fuchsia-500 hover:bg-fuchsia-400 disabled:opacity-45 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow"
                >
                  <Send className="w-3.5 h-3.5" />
                  Kirim Jawaban ({multiSelected.length} dipilih)
                </button>
              </div>
            )}
          </div>
        )}

        {/* 4. Essay / Isian Singkat */}
        {qType === 'essay' && (
          <form onSubmit={handleSubmitEssay} className="space-y-2">
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                ref={essayInputRef}
                type="text"
                disabled={locked}
                value={
                  locked && answerSubmission?.payload.textAnswer !== undefined
                    ? answerSubmission.payload.textAnswer
                    : essayInput
                }
                onChange={(e) => setEssayInput(e.target.value)}
                placeholder="Ketik jawaban singkat / essai kamu lalu tekan Enter..."
                className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-amber-400/40 focus:border-amber-300 focus:outline-none text-xs sm:text-sm text-white disabled:opacity-75"
              />
              {!locked && (
                <button
                  type="submit"
                  disabled={!essayInput.trim()}
                  className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-slate-950 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  Kirim
                </button>
              )}
            </div>
          </form>
        )}

        {/* Instant Feedback Strip */}
        {locked && (
          <div
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 ${
              answerSubmission?.isCorrect
                ? 'bg-emerald-950/90 border border-emerald-400/50 text-emerald-200'
                : 'bg-rose-950/90 border border-rose-400/50 text-rose-200'
            }`}
          >
            {answerSubmission?.isCorrect ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  Benar! +10 Poin &amp; +10 Koin. {question.explanation}
                </span>
              </>
            ) : (
              <>
                <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>
                  {timedOut
                    ? `Waktu ${safeLimit} detik habis! `
                    : 'Kurang tepat! '}
                  Jawaban benar: {formatCorrectAnswerDisplay(question)}
                  {question.explanation ? ` — ${question.explanation}` : ''}
                </span>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
