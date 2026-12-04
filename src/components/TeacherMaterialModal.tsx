import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  Plus,
  Rocket,
  RotateCcw,
  Save,
  Sliders,
  Sparkles,
  Trash2,
  Unlock,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import {
  buildGameShareUrl,
  DEFAULT_GAME_SETTINGS,
  getDefaultTeacherContent,
  launchTeacherGameServer,
  normalizeGameSettings,
  resetTeacherContent,
  syncTeacherContentToServer,
  toggleTeacherGameStatusServer,
  updateTeacherGameServer,
} from '../services/storage';
import {
  getEffectiveCorrectIndices,
  getEssayAcceptedAnswers,
  getQuestionType,
  QUESTION_TYPE_META,
} from '../services/quizEval';
import {
  GameSettings,
  LaunchedGameSession,
  QuestionDifficulty,
  QuestionType,
  QuizQuestion,
  TeacherAccountInfo,
  TeacherMaterialConfig,
} from '../types/game';

interface TeacherMaterialModalProps {
  teacherSession: TeacherAccountInfo;
  initialContent: TeacherMaterialConfig;
  onContentSaved: (updated: TeacherMaterialConfig) => void;
  launchedGames?: LaunchedGameSession[];
  onGameLaunched?: (game: LaunchedGameSession) => void;
  onGamesUpdated?: (games: LaunchedGameSession[]) => void;
  initialEditGameCode?: string | null;
  onEditCodeHandled?: () => void;
  onClose?: () => void;
  embedded?: boolean;
}

const SAMPLE_TEMPLATES = [
  {
    label: 'IPA: Ekosistem & Rantai Makanan',
    topicTitle: 'Ekosistem dan Rantai Makanan',
    materialText:
      'Ekosistem adalah interaksi antara makhluk hidup (komponen biotik seperti tumbuhan, hewan, dan pengurai) dengan lingkungan tak hidup (komponen abiotik seperti cahaya matahari, air, tanah, dan udara). Dalam rantai makanan, tumbuhan berperan sebagai produsen yang membuat makanan lewat fotosintesis, herbivora sebagai konsumen tingkat I, karnivora sebagai konsumen tingkat II, dan bakteri/jamur sebagai pengurai (dekomposer).',
  },
  {
    label: 'IPS: Lembaga Keuangan Bank',
    topicTitle: 'Lembaga Keuangan Bank',
    materialText:
      'Bank adalah badan usaha yang menghimpun dana dari masyarakat dalam bentuk simpanan (tabungan, deposito, giro) dan menyalurkannya kembali sebagai kredit. Fungsi bank terdiri dari Agent of Trust, Agent of Development, dan Agent of Services. Bank Indonesia berperan sebagai Bank Sentral untuk menjaga kestabilan nilai Rupiah, sedangkan OJK mengawasi jasa keuangan dan LPS menjamin simpanan nasabah hingga Rp2 miliar.',
  },
];

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export const TeacherMaterialModal: React.FC<TeacherMaterialModalProps> = ({
  teacherSession,
  initialContent,
  onContentSaved,
  launchedGames = [],
  onGameLaunched,
  onGamesUpdated,
  initialEditGameCode,
  onEditCodeHandled,
  onClose,
  embedded = false,
}) => {
  const [draft, setDraft] = useState<TeacherMaterialConfig>(initialContent);
  const [modeTab, setModeTab] = useState<'ai' | 'manual'>('ai');
  const questionListSectionRef = useRef<HTMLDivElement>(null);

  // AI generator controls
  const [aiCount, setAiCount] = useState<number>(5);
  const [aiDifficulty, setAiDifficulty] = useState<
    'campuran' | QuestionDifficulty
  >('campuran');
  const [aiQuestionTypes, setAiQuestionTypes] = useState<QuestionType[]>([
    'multiple_choice',
    'true_false',
    'essay',
    'multiple_select',
  ]);
  const [appendMode, setAppendMode] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isLaunching, setIsLaunching] = useState(false);
  const [isSavingGameEdit, setIsSavingGameEdit] = useState(false);
  const [editingGameCode, setEditingGameCode] = useState<string | null>(null);
  const [togglingCode, setTogglingCode] = useState<string | null>(null);
  const [selectedGameCode, setSelectedGameCode] = useState<string>('');
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  // Sync when server content arrives after teacher login (only when not actively editing a specific game code)
  useEffect(() => {
    if (editingGameCode || initialEditGameCode) return;
    setDraft(initialContent);
  }, [initialContent, editingGameCode, initialEditGameCode]);

  // Manual new-question form state
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(
    null
  );
  const [qType, setQType] = useState<QuestionType>('multiple_choice');
  const [qText, setQText] = useState('');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [optD, setOptD] = useState('');
  const [correctIdx, setCorrectIdx] = useState<0 | 1 | 2 | 3>(0);
  const [correctIndices, setCorrectIndices] = useState<number[]>([0, 1]);
  const [tfCorrect, setTfCorrect] = useState<0 | 1>(0);
  const [essayKeyText, setEssayKeyText] = useState('');
  const [qExplanation, setQExplanation] = useState('');
  const [qDiff, setQDiff] = useState<QuestionDifficulty>('mudah');

  // Inline card editor state (for editing existing questions directly inside the list)
  const [inlineEditId, setInlineEditId] = useState<string | null>(null);
  const [inlineType, setInlineType] = useState<QuestionType>('multiple_choice');
  const [inlineText, setInlineText] = useState('');
  const [inlineOptA, setInlineOptA] = useState('');
  const [inlineOptB, setInlineOptB] = useState('');
  const [inlineOptC, setInlineOptC] = useState('');
  const [inlineOptD, setInlineOptD] = useState('');
  const [inlineCorrectIdx, setInlineCorrectIdx] = useState<0 | 1 | 2 | 3>(0);
  const [inlineCorrectIndices, setInlineCorrectIndices] = useState<number[]>([
    0, 1,
  ]);
  const [inlineTfCorrect, setInlineTfCorrect] = useState<0 | 1>(0);
  const [inlineEssayKeyText, setInlineEssayKeyText] = useState('');
  const [inlineExplanation, setInlineExplanation] = useState('');
  const [inlineDiff, setInlineDiff] = useState<QuestionDifficulty>('mudah');
  const [isSavingInline, setIsSavingInline] = useState(false);

  const activeLobbyGame =
    launchedGames.find((g) => g.code === selectedGameCode) ||
    launchedGames.find((g) => g.active) ||
    launchedGames[0] ||
    null;

  const currentSettings: GameSettings = normalizeGameSettings(
    draft.gameSettings,
    draft.questions.length > 0 ? draft.questions.length : 5
  );

  const updateGameSetting = (patch: Partial<GameSettings>) => {
    setDraft((prev) => {
      const merged = {
        ...normalizeGameSettings(
          prev.gameSettings,
          prev.questions.length > 0 ? prev.questions.length : 5
        ),
        ...patch,
      };
      if (merged.gateIntervalMaxSeconds < merged.gateIntervalMinSeconds) {
        merged.gateIntervalMaxSeconds = merged.gateIntervalMinSeconds;
      }
      return {
        ...prev,
        gameSettings: merged,
      };
    });
  };

  const clearManualForm = () => {
    setEditingQuestionId(null);
    setQType('multiple_choice');
    setQText('');
    setOptA('');
    setOptB('');
    setOptC('');
    setOptD('');
    setCorrectIdx(0);
    setCorrectIndices([0, 1]);
    setTfCorrect(0);
    setEssayKeyText('');
    setQExplanation('');
    setQDiff('mudah');
  };

  const toggleAiQuestionType = (targetType: QuestionType) => {
    setAiQuestionTypes((prev) => {
      if (prev.includes(targetType)) {
        if (prev.length <= 1) return prev;
        return prev.filter((item) => item !== targetType);
      }
      return [...prev, targetType];
    });
  };

  const toggleMultiCorrectIdx = (idx: number) => {
    setCorrectIndices((prev) => {
      if (prev.includes(idx)) {
        if (prev.length <= 1) return prev;
        return prev.filter((i) => i !== idx);
      }
      return [...prev, idx].sort((a, b) => a - b);
    });
  };

  const handleCopy = async (text: string, type: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      window.setTimeout(() => setCopiedType(null), 2000);
    } catch {
      setStatusMsg(`Salin manual: ${text}`);
    }
  };

  const handleGenerateWithAI = async () => {
    setErrorMsg('');
    setStatusMsg('');

    if (!draft.topicTitle.trim() && !draft.materialText.trim()) {
      setErrorMsg(
        'Isi Judul Topik atau Teks Materi terlebih dahulu sebelum membuat soal AI.'
      );
      return;
    }

    setIsGenerating(true);
    try {
      const resp = await fetch('/api/teacher/generate-quiz', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-teacher-email': teacherSession.email,
          'x-teacher-token': teacherSession.token,
        },
        body: JSON.stringify({
          topicTitle: draft.topicTitle,
          materialText: draft.materialText,
          questionCount: aiCount,
          difficulty: aiDifficulty,
          questionTypes: aiQuestionTypes,
        }),
      });

      const rawText = await resp.text();
      let data: {
        error?: string;
        topicTitle?: string;
        summary?: string;
        keyFacts?: string[];
        example?: string;
        questions?: QuizQuestion[];
      } = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        data = {};
      }
      if (!resp.ok) {
        throw new Error(data?.error || 'Gagal membuat soal dengan AI.');
      }

      const incomingQuestions: QuizQuestion[] = Array.isArray(data.questions)
        ? data.questions
        : [];
      if (incomingQuestions.length === 0) {
        throw new Error('AI tidak menghasilkan soal. Coba ulangi lagi.');
      }

      const nextQuestions = appendMode
        ? [...draft.questions, ...incomingQuestions]
        : incomingQuestions;

      const updatedDraft: TeacherMaterialConfig = {
        ...draft,
        enabled: true,
        topicTitle: draft.topicTitle.trim() || data.topicTitle || 'Materi Guru',
        summary: data.summary || draft.summary,
        keyFacts:
          Array.isArray(data.keyFacts) && data.keyFacts.length > 0
            ? data.keyFacts
            : draft.keyFacts,
        example: data.example || draft.example,
        questions: nextQuestions,
        gameSettings: normalizeGameSettings(
          {
            ...currentSettings,
            questionCount: appendMode
              ? currentSettings.questionCount
              : nextQuestions.length,
          },
          nextQuestions.length
        ),
      };

      setDraft(updatedDraft);
      const saved = await syncTeacherContentToServer(updatedDraft, teacherSession);
      onContentSaved(saved);
      setStatusMsg(
        editingGameCode
          ? `Berhasil membuat ${incomingQuestions.length} soal AI! Klik "Simpan Perubahan ke Kode ${editingGameCode}" untuk memperbarui sesi.`
          : `Berhasil membuat ${incomingQuestions.length} soal otomatis ala Quizizz! Klik "Luncurkan Permainan" untuk mendapatkan Kode Unik.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Terjadi gangguan koneksi ke layanan AI.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const persistUpdatedDraft = async (
    nextDraft: TeacherMaterialConfig,
    successMessage: string
  ) => {
    const normalizedNext: TeacherMaterialConfig = {
      ...nextDraft,
      enabled: nextDraft.questions.length > 0 ? true : nextDraft.enabled,
      topicTitle: nextDraft.topicTitle.trim() || 'Materi Guru',
      summary: nextDraft.summary.trim() || nextDraft.materialText.trim(),
      gameSettings: normalizeGameSettings(
        nextDraft.gameSettings,
        nextDraft.questions.length > 0 ? nextDraft.questions.length : 5
      ),
    };

    if (editingGameCode && normalizedNext.questions.length > 0) {
      const res = await updateTeacherGameServer(
        editingGameCode,
        normalizedNext,
        teacherSession
      );
      if (!res.ok || !res.game) {
        setErrorMsg(
          res.error ||
            'Perubahan lokal berhasil, namun gagal menyinkronkan ke server.'
        );
        return;
      }
      if (res.games) {
        onGamesUpdated?.(res.games);
      } else {
        onGameLaunched?.(res.game);
      }
      if (res.teacherContent) {
        onContentSaved(res.teacherContent);
      }
      setStatusMsg(`${successMessage} (Tersimpan ke Kode ${editingGameCode})`);
      return;
    }

    const saved = await syncTeacherContentToServer(normalizedNext, teacherSession);
    onContentSaved(saved);
    setStatusMsg(successMessage);
  };

  const handleAddOrUpdateManualQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');

    if (!qText.trim()) {
      setErrorMsg('Teks pertanyaan soal wajib diisi.');
      return;
    }

    const topic = draft.topicTitle.trim() || 'Materi Guru';
    let builtQuestion: QuizQuestion;

    if (qType === 'true_false') {
      builtQuestion = {
        id: editingQuestionId || `manual_${Date.now()}`,
        topicTitle: topic,
        type: 'true_false',
        question: qText.trim(),
        options: ['Benar', 'Salah'],
        correctIndex: tfCorrect,
        explanation:
          qExplanation.trim() ||
          `Pernyataan tersebut bernilai ${tfCorrect === 0 ? 'Benar' : 'Salah'} sesuai materi "${topic}".`,
        difficulty: qDiff,
      };
    } else if (qType === 'essay') {
      const parsedAnswers = essayKeyText
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 10);
      if (parsedAnswers.length === 0) {
        setErrorMsg(
          'Minimal 1 kunci jawaban essai wajib diisi (pisahkan variasi dengan koma atau baris baru).'
        );
        return;
      }
      builtQuestion = {
        id: editingQuestionId || `manual_${Date.now()}`,
        topicTitle: topic,
        type: 'essay',
        question: qText.trim(),
        options: [],
        correctIndex: 0,
        acceptedAnswers: parsedAnswers,
        explanation:
          qExplanation.trim() ||
          `Jawaban kunci sesuai materi "${topic}": ${parsedAnswers[0]}.`,
        difficulty: qDiff,
      };
    } else {
      if (!optA.trim() || !optB.trim() || !optC.trim() || !optD.trim()) {
        setErrorMsg('Keempat pilihan A, B, C, D wajib diisi.');
        return;
      }
      const opts = [optA.trim(), optB.trim(), optC.trim(), optD.trim()];
      if (qType === 'multiple_select') {
        const sortedIndices = Array.from(new Set(correctIndices)).sort(
          (a, b) => a - b
        );
        if (sortedIndices.length === 0) {
          setErrorMsg('Pilih minimal 1 kunci jawaban yang benar.');
          return;
        }
        builtQuestion = {
          id: editingQuestionId || `manual_${Date.now()}`,
          topicTitle: topic,
          type: 'multiple_select',
          question: qText.trim(),
          options: opts,
          correctIndex: sortedIndices[0],
          correctIndices: sortedIndices,
          explanation:
            qExplanation.trim() ||
            `Jawaban benar: ${sortedIndices.map((i) => OPTION_LETTERS[i]).join(', ')}.`,
          difficulty: qDiff,
        };
      } else {
        builtQuestion = {
          id: editingQuestionId || `manual_${Date.now()}`,
          topicTitle: topic,
          type: 'multiple_choice',
          question: qText.trim(),
          options: opts,
          correctIndex: correctIdx,
          explanation:
            qExplanation.trim() ||
            `Jawaban benar sesuai materi "${topic}" adalah opsi ${OPTION_LETTERS[correctIdx]}.`,
          difficulty: qDiff,
        };
      }
    }

    const nextQuestions = editingQuestionId
      ? draft.questions.map((q) =>
          q.id === editingQuestionId ? builtQuestion : q
        )
      : [...draft.questions, builtQuestion];

    const updatedDraft: TeacherMaterialConfig = {
      ...draft,
      enabled: true,
      topicTitle: topic,
      summary: draft.summary || draft.materialText.trim(),
      questions: nextQuestions,
    };

    setDraft(updatedDraft);
    const wasEditing = Boolean(editingQuestionId);
    clearManualForm();
    await persistUpdatedDraft(
      updatedDraft,
      wasEditing
        ? 'Soal berhasil diperbarui dan disimpan!'
        : 'Soal baru berhasil ditambahkan dan disimpan!'
    );
  };

  const handleStartEditQuestion = (q: QuizQuestion) => {
    const resolvedType = getQuestionType(q);
    setErrorMsg('');
    setInlineEditId(q.id);
    setInlineType(resolvedType);
    setInlineText(q.question);
    setInlineOptA(q.options?.[0] || '');
    setInlineOptB(q.options?.[1] || '');
    setInlineOptC(q.options?.[2] || '');
    setInlineOptD(q.options?.[3] || '');
    setInlineCorrectIdx(
      ([0, 1, 2, 3].includes(q.correctIndex) ? q.correctIndex : 0) as
        | 0
        | 1
        | 2
        | 3
    );
    setInlineCorrectIndices(getEffectiveCorrectIndices(q));
    setInlineTfCorrect(q.correctIndex === 1 ? 1 : 0);
    setInlineEssayKeyText(getEssayAcceptedAnswers(q).join(', '));
    setInlineExplanation(q.explanation || '');
    setInlineDiff(q.difficulty || 'mudah');
  };

  const cancelInlineEdit = () => {
    setInlineEditId(null);
  };

  const toggleInlineMultiIdx = (idx: number) => {
    setInlineCorrectIndices((prev) => {
      if (prev.includes(idx)) {
        if (prev.length <= 1) return prev;
        return prev.filter((i) => i !== idx);
      }
      return [...prev, idx].sort((a, b) => a - b);
    });
  };

  const handleSaveInlineQuestion = async (questionId: string) => {
    setErrorMsg('');
    setStatusMsg('');

    if (!inlineText.trim()) {
      setErrorMsg('Teks pertanyaan soal tidak boleh kosong.');
      return;
    }

    const topic = draft.topicTitle.trim() || 'Materi Guru';
    let updatedQ: QuizQuestion;

    if (inlineType === 'true_false') {
      updatedQ = {
        id: questionId,
        topicTitle: topic,
        type: 'true_false',
        question: inlineText.trim(),
        options: ['Benar', 'Salah'],
        correctIndex: inlineTfCorrect,
        explanation:
          inlineExplanation.trim() ||
          `Pernyataan tersebut bernilai ${inlineTfCorrect === 0 ? 'Benar' : 'Salah'} sesuai materi "${topic}".`,
        difficulty: inlineDiff,
      };
    } else if (inlineType === 'essay') {
      const parsedAnswers = inlineEssayKeyText
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 10);
      if (parsedAnswers.length === 0) {
        setErrorMsg(
          'Minimal 1 kunci jawaban essai wajib diisi (pisahkan variasi dengan koma atau baris baru).'
        );
        return;
      }
      updatedQ = {
        id: questionId,
        topicTitle: topic,
        type: 'essay',
        question: inlineText.trim(),
        options: [],
        correctIndex: 0,
        acceptedAnswers: parsedAnswers,
        explanation:
          inlineExplanation.trim() ||
          `Jawaban kunci sesuai materi "${topic}": ${parsedAnswers[0]}.`,
        difficulty: inlineDiff,
      };
    } else {
      if (
        !inlineOptA.trim() ||
        !inlineOptB.trim() ||
        !inlineOptC.trim() ||
        !inlineOptD.trim()
      ) {
        setErrorMsg('Keempat pilihan A, B, C, D wajib diisi.');
        return;
      }
      const opts = [
        inlineOptA.trim(),
        inlineOptB.trim(),
        inlineOptC.trim(),
        inlineOptD.trim(),
      ];
      if (inlineType === 'multiple_select') {
        const sortedIndices = Array.from(new Set(inlineCorrectIndices)).sort(
          (a, b) => a - b
        );
        if (sortedIndices.length === 0) {
          setErrorMsg('Pilih minimal 1 kunci jawaban yang benar.');
          return;
        }
        updatedQ = {
          id: questionId,
          topicTitle: topic,
          type: 'multiple_select',
          question: inlineText.trim(),
          options: opts,
          correctIndex: sortedIndices[0],
          correctIndices: sortedIndices,
          explanation:
            inlineExplanation.trim() ||
            `Jawaban benar: ${sortedIndices.map((i) => OPTION_LETTERS[i]).join(', ')}.`,
          difficulty: inlineDiff,
        };
      } else {
        updatedQ = {
          id: questionId,
          topicTitle: topic,
          type: 'multiple_choice',
          question: inlineText.trim(),
          options: opts,
          correctIndex: inlineCorrectIdx,
          explanation:
            inlineExplanation.trim() ||
            `Jawaban benar sesuai materi "${topic}" adalah opsi ${OPTION_LETTERS[inlineCorrectIdx]}.`,
          difficulty: inlineDiff,
        };
      }
    }

    const nextQuestions = draft.questions.map((q) =>
      q.id === questionId ? updatedQ : q
    );
    const updatedDraft: TeacherMaterialConfig = {
      ...draft,
      enabled: true,
      topicTitle: topic,
      summary: draft.summary || draft.materialText.trim(),
      questions: nextQuestions,
    };

    setIsSavingInline(true);
    setDraft(updatedDraft);
    setInlineEditId(null);
    await persistUpdatedDraft(updatedDraft, 'Perubahan soal berhasil disimpan!');
    setIsSavingInline(false);
  };

  const handleDeleteQuestion = async (id: string) => {
    const nextQuestions = draft.questions.filter((q) => q.id !== id);
    const updatedDraft: TeacherMaterialConfig = {
      ...draft,
      questions: nextQuestions,
      enabled: nextQuestions.length > 0 ? draft.enabled : false,
    };
    setDraft(updatedDraft);
    if (editingQuestionId === id) {
      clearManualForm();
    }
    if (inlineEditId === id) {
      setInlineEditId(null);
    }
    if (nextQuestions.length > 0) {
      await persistUpdatedDraft(updatedDraft, 'Soal dihapus dan daftar diperbarui.');
    } else {
      setStatusMsg(
        'Soal dihapus. Tambahkan minimal 1 soal sebelum menyimpan ke kode permainan.'
      );
    }
  };

  const normalizeDraft = (): TeacherMaterialConfig => {
    const cleanFacts = (Array.isArray(draft.keyFacts) ? draft.keyFacts : [])
      .map((x) => String(x || '').trim())
      .filter(Boolean)
      .slice(0, 12);
    const cleanQuestions = draft.questions.map((q) => ({
      ...q,
      topicTitle: draft.topicTitle.trim() || q.topicTitle || 'Materi Guru',
    }));
    return {
      ...draft,
      enabled: cleanQuestions.length > 0 ? true : draft.enabled,
      topicTitle: draft.topicTitle.trim() || 'Materi Guru',
      summary: draft.summary.trim() || draft.materialText.trim(),
      keyFacts: cleanFacts,
      example: draft.example.trim(),
      questions: cleanQuestions,
      gameSettings: normalizeGameSettings(
        draft.gameSettings,
        cleanQuestions.length > 0 ? cleanQuestions.length : 5
      ),
    };
  };

  const handleLoadGameForEditing = (game: LaunchedGameSession) => {
    setErrorMsg('');
    setEditingGameCode(game.code);
    setSelectedGameCode(game.code);
    setInlineEditId(null);
    clearManualForm();
    const gs = normalizeGameSettings(
      game.gameSettings,
      game.questions.length > 0 ? game.questions.length : 5
    );
    setDraft({
      enabled: true,
      topicTitle: game.title || '',
      materialText: game.materialText || game.summary || '',
      summary: game.summary || game.materialText || '',
      keyFacts: Array.isArray(game.keyFacts) ? game.keyFacts : [],
      example: game.example || '',
      questions: Array.isArray(game.questions) ? game.questions : [],
      gameSettings: gs,
      updatedAt: game.createdAt || new Date().toISOString(),
    });
    setStatusMsg(
      `Mode Edit Kode ${game.code}: Klik tombol "Edit" pada soal mana saja di bagian Daftar Soal untuk mengubahnya, atau ubah materi & waktu lalu simpan.`
    );
  };

  useEffect(() => {
    if (!initialEditGameCode) return;
    const target = launchedGames.find(
      (g) => g.code.toUpperCase() === initialEditGameCode.toUpperCase()
    );
    if (target) {
      handleLoadGameForEditing(target);
      onEditCodeHandled?.();
      window.setTimeout(() => {
        questionListSectionRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }, 100);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialEditGameCode, launchedGames]);

  const handleSaveLaunchedGameChanges = async () => {
    if (!editingGameCode) return;
    setErrorMsg('');
    setStatusMsg('');

    if (draft.questions.length === 0) {
      setErrorMsg(
        'Minimal harus ada 1 soal dalam permainan sebelum menyimpan perubahan.'
      );
      return;
    }

    setIsSavingGameEdit(true);
    const normalized = normalizeDraft();
    const res = await updateTeacherGameServer(
      editingGameCode,
      normalized,
      teacherSession
    );
    setIsSavingGameEdit(false);

    if (!res.ok || !res.game) {
      setErrorMsg(res.error || 'Gagal menyimpan perubahan ke kode permainan.');
      return;
    }

    if (res.games) {
      onGamesUpdated?.(res.games);
    } else {
      onGameLaunched?.(res.game);
    }
    if (res.teacherContent) {
      setDraft(res.teacherContent);
      onContentSaved(res.teacherContent);
    }
    setSelectedGameCode(res.game.code);
    setStatusMsg(
      `Perubahan materi, soal, dan waktu pada Kode Unik ${res.game.code} berhasil disimpan! Siswa yang bermain dengan kode ini akan langsung memakai versi terbaru.`
    );
  };

  const handleSaveAndApply = async () => {
    setErrorMsg('');
    if (draft.enabled && draft.questions.length === 0) {
      setErrorMsg(
        'Tambahkan minimal 1 soal (manual atau AI) sebelum menyimpan materi guru.'
      );
      return;
    }

    const normalized = normalizeDraft();
    const saved = await syncTeacherContentToServer(normalized, teacherSession);
    setDraft(saved);
    onContentSaved(saved);
    setStatusMsg(
      saved.questions.length > 0
        ? `Draf materi "${saved.topicTitle}" (${saved.questions.length} soal) tersimpan! Klik "Luncurkan Permainan" untuk membagikan Kode Unik ke siswa.`
        : 'Draf materi tersimpan.'
    );
  };

  const handleLaunchGame = async () => {
    setErrorMsg('');
    setStatusMsg('');

    if (draft.questions.length === 0) {
      setErrorMsg(
        'Buat minimal 1 soal terlebih dahulu (pakai AI atau Manual) sebelum meluncurkan permainan.'
      );
      return;
    }

    setIsLaunching(true);
    const normalized = normalizeDraft();
    const res = await launchTeacherGameServer(normalized, teacherSession);
    setIsLaunching(false);

    if (!res.ok || !res.game) {
      setErrorMsg(res.error || 'Gagal meluncurkan permainan.');
      return;
    }

    if (res.teacherContent) {
      setDraft(res.teacherContent);
      onContentSaved(res.teacherContent);
    }
    setEditingGameCode(null);
    setSelectedGameCode(res.game.code);
    onGameLaunched?.(res.game);
    setStatusMsg(
      `Permainan berhasil diluncurkan! Bagikan Kode Unik ${res.game.code} kepada siswa untuk masuk bermain.`
    );
  };

  const handleToggleGameStatus = async (code: string, currentlyActive: boolean) => {
    setTogglingCode(code);
    const updatedGames = await toggleTeacherGameStatusServer(
      code,
      currentlyActive ? 'close' : 'reopen',
      teacherSession
    );
    setTogglingCode(null);
    if (updatedGames.length > 0) {
      onGamesUpdated?.(updatedGames);
    }
  };

  const handleResetDefault = async () => {
    setEditingGameCode(null);
    resetTeacherContent();
    const fresh = await syncTeacherContentToServer(
      getDefaultTeacherContent(),
      teacherSession
    );
    setDraft(fresh);
    onContentSaved(fresh);
    clearManualForm();
    setErrorMsg('');
    setStatusMsg(
      'Materi & soal kustom direset. Silakan buat materi baru atau luncurkan sesi.'
    );
  };

  const joinUrlForLobby = activeLobbyGame
    ? buildGameShareUrl(activeLobbyGame)
    : '';

  const bodyContent = (
    <div className="space-y-4">
      {/* Quizizz-style Active Game Launch Lobby (Unique Code Only) */}
      {activeLobbyGame && (
        <div className="rounded-2xl bg-gradient-to-br from-indigo-950/90 via-slate-900 to-blue-950/90 border-2 border-amber-400/60 p-4 sm:p-5 shadow-xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-300/50 flex items-center justify-center">
                <KeyRound className="w-5 h-5 text-amber-300" />
              </div>
              <div>
                <div className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                  Kode Unik Permainan Diluncurkan (ala Quizizz)
                </div>
                <div className="text-sm font-bold text-white">
                  {activeLobbyGame.title} ·{' '}
                  {activeLobbyGame.gameSettings?.questionCount ??
                    activeLobbyGame.questions.length}{' '}
                  Soal Dimainkan ({activeLobbyGame.questions.length} Bank Soal)
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-3 py-1 rounded-full text-xs font-extrabold flex items-center gap-1.5 ${
                  activeLobbyGame.active
                    ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-300'
                    : 'bg-rose-500/20 border border-rose-400/50 text-rose-300'
                }`}
              >
                {activeLobbyGame.active ? (
                  <>
                    <Unlock className="w-3.5 h-3.5" />
                    Aktif (Terbuka untuk Siswa)
                  </>
                ) : (
                  <>
                    <Lock className="w-3.5 h-3.5" />
                    Ditutup
                  </>
                )}
              </span>

              <button
                type="button"
                onClick={() => handleLoadGameForEditing(activeLobbyGame)}
                className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                  editingGameCode === activeLobbyGame.code
                    ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                    : 'bg-sky-500/20 hover:bg-sky-500/35 border-sky-400/50 text-sky-200'
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" />
                {editingGameCode === activeLobbyGame.code
                  ? `Sedang Mengedit Soal Kode ${activeLobbyGame.code}`
                  : 'Edit Soal, Materi & Waktu Sesi Ini'}
              </button>

              <button
                type="button"
                disabled={togglingCode === activeLobbyGame.code}
                onClick={() =>
                  handleToggleGameStatus(
                    activeLobbyGame.code,
                    activeLobbyGame.active
                  )
                }
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer border ${
                  activeLobbyGame.active
                    ? 'bg-rose-500/20 hover:bg-rose-500/35 border-rose-400/50 text-rose-200'
                    : 'bg-emerald-500/20 hover:bg-emerald-500/35 border-emerald-400/50 text-emerald-200'
                }`}
              >
                {togglingCode === activeLobbyGame.code
                  ? 'Memproses...'
                  : activeLobbyGame.active
                    ? 'Tutup Sesi'
                    : 'Aktifkan Kembali'}
              </button>
            </div>
          </div>

          <div className="space-y-3">
            <div className="rounded-xl bg-slate-950/85 border border-white/15 p-4 text-center sm:text-left">
              <div className="text-[11px] uppercase tracking-wider text-slate-400 font-bold">
                Bagikan Kode Unik Ini Kepada Siswa
              </div>
              <div className="flex flex-wrap items-center justify-center sm:justify-between gap-3 mt-1.5">
                <div className="font-mono-num text-4xl sm:text-5xl font-extrabold tracking-[0.25em] text-amber-300">
                  {activeLobbyGame.code}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopy(activeLobbyGame.code, 'code')}
                    className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs sm:text-sm font-extrabold flex items-center gap-1.5 cursor-pointer shadow"
                  >
                    {copiedType === 'code' ? (
                      <Check className="w-4 h-4" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                    {copiedType === 'code' ? 'Kode Disalin!' : 'Salin Kode Unik'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopy(joinUrlForLobby, 'link')}
                    className="px-3.5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedType === 'link' ? (
                      <Check className="w-4 h-4" />
                    ) : (
                      <Link2 className="w-4 h-4" />
                    )}
                    {copiedType === 'link' ? 'Link Disalin!' : 'Salin Link Langsung'}
                  </button>
                </div>
              </div>
              <div className="text-[11px] text-slate-400 mt-2 truncate">
                Link langsung dengan kode:{' '}
                <span className="text-sky-300">{joinUrlForLobby}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
              <div className="px-3 py-1.5 rounded-xl bg-slate-950/60 border border-white/10 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-sky-400" />
                <span>
                  <strong className="text-white">
                    {activeLobbyGame.joinedStudentIds.length}
                  </strong>{' '}
                  siswa bergabung
                </span>
              </div>
              {(() => {
                const lgs = normalizeGameSettings(
                  activeLobbyGame.gameSettings,
                  activeLobbyGame.questions.length || 5
                );
                return (
                  <div className="px-3 py-1.5 rounded-xl bg-slate-950/60 border border-white/10 flex flex-wrap items-center gap-2 text-[11px] text-sky-200">
                    <Clock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    <span>
                      <strong>{lgs.questionCount}</strong> soal · Jarak{' '}
                      <strong>
                        {lgs.gateIntervalMinSeconds}–{lgs.gateIntervalMaxSeconds}d
                      </strong>{' '}
                      · Jawab <strong>{lgs.questionTimeLimitSeconds}d</strong> ·
                      Waktu Main{' '}
                      <strong>
                        {lgs.gameDurationSeconds > 0
                          ? `${lgs.gameDurationSeconds}d`
                          : 'Bebas'}
                      </strong>
                    </span>
                  </div>
                );
              })()}
            </div>

            {launchedGames.length > 1 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Riwayat Kode Unik yang Pernah Diluncurkan:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {launchedGames.slice(0, 8).map((g) => {
                    const isSel = g.code === activeLobbyGame.code;
                    return (
                      <button
                        key={g.code}
                        type="button"
                        onClick={() => setSelectedGameCode(g.code)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-mono-num font-bold border cursor-pointer flex items-center gap-1.5 ${
                          isSel
                            ? 'bg-amber-400 text-slate-950 border-amber-200'
                            : 'bg-slate-950/70 text-slate-300 border-white/10 hover:bg-slate-800'
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            g.active ? 'bg-emerald-400' : 'bg-rose-400'
                          }`}
                        />
                        {g.code}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Teacher Lock Notice */}
      <div className="rounded-xl bg-slate-800/80 border border-white/10 p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-3 h-3 rounded-full ${
              draft.questions.length > 0
                ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                : 'bg-slate-500'
            }`}
          />
          <div>
            <div className="text-sm font-bold text-white">
              Editor Khusus Akun Guru: {teacherSession.email} ({draft.questions.length} Soal)
            </div>
            <div className="text-xs text-slate-400">
              Materi &amp; soal tersimpan pribadi di akun email Anda. Hanya Anda yang dapat mengedit dan meluncurkan Kode Unik permainan.
            </div>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 cursor-pointer select-none px-3 py-1.5 rounded-xl bg-slate-950 border border-white/15">
          <input
            type="checkbox"
            checked={draft.enabled}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, enabled: e.target.checked }))
            }
            className="w-4 h-4 accent-emerald-400 cursor-pointer"
          />
          <span className="text-xs font-bold text-slate-100">
            Aktifkan Materi Guru
          </span>
        </label>
      </div>

      {/* Editing Existing Game Banner */}
      {editingGameCode && (
        <div className="rounded-xl bg-sky-950/75 border-2 border-sky-400/60 p-3.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="text-xs sm:text-sm text-sky-100">
            <span className="font-extrabold text-amber-300">
              MODE EDIT KODE {editingGameCode}:
            </span>{' '}
            Anda sedang mengubah materi, soal, jumlah soal, dan waktu pada kode
            permainan yang sudah diluncurkan.
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingGameCode(null);
              setStatusMsg('Keluar dari mode edit kode game.');
            }}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/15 text-xs font-bold text-white cursor-pointer"
          >
            Batal Edit Kode
          </button>
        </div>
      )}

      {/* Alerts */}
      {errorMsg && (
        <div className="px-4 py-2.5 rounded-xl bg-rose-950/80 border border-rose-400/50 text-rose-200 text-xs sm:text-sm font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {statusMsg && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-950/80 border border-emerald-400/50 text-emerald-200 text-xs sm:text-sm font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Top Section: Teacher Topic & Material Input */}
      <div className="rounded-2xl bg-slate-800/60 border border-white/10 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
            <BookOpen className="w-4 h-4" />
            1. Masukkan Materi Pembelajaran
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-slate-400">Contoh cepat:</span>
            {SAMPLE_TEMPLATES.map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    topicTitle: tpl.topicTitle,
                    materialText: tpl.materialText,
                  }))
                }
                className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-700 border border-white/10 text-[11px] font-semibold text-sky-200 cursor-pointer"
              >
                {tpl.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2.5">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Judul Topik / Materi
            </label>
            <input
              type="text"
              value={draft.topicTitle}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  topicTitle: e.target.value,
                }))
              }
              placeholder="Contoh: Ekosistem IPA, Pecahan Matematika, Sejarah Kemerdekaan, atau Topik Pelajaran Anda..."
              className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-white/15 text-sm text-white focus:outline-none focus:border-sky-400"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Isi Teks Materi Lengkap (tampil di Kunci Materi siswa)
            </label>
            <textarea
              rows={4}
              value={draft.materialText}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  materialText: e.target.value,
                }))
              }
              placeholder="Tempel atau ketik materi pembelajaran di sini. AI akan membuat soal pilihan ganda tepat sesuai isi materi ini..."
              className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-white/15 text-sm text-white focus:outline-none focus:border-sky-400 resize-y"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Ringkasan Singkat (opsional, bisa diedit)
              </label>
              <textarea
                rows={2}
                value={draft.summary}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    summary: e.target.value,
                  }))
                }
                placeholder="Ringkasan inti materi untuk Kunci Materi..."
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs sm:text-sm text-white focus:outline-none focus:border-sky-400 resize-y"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Contoh Penerapan Nyata (opsional, bisa diedit)
              </label>
              <textarea
                rows={2}
                value={draft.example}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    example: e.target.value,
                  }))
                }
                placeholder="Contoh dalam kehidupan sehari-hari siswa..."
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs sm:text-sm text-white focus:outline-none focus:border-sky-400 resize-y"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Poin Penting / Key Facts (pisahkan dengan baris baru, bisa diedit)
            </label>
            <textarea
              rows={2}
              value={(draft.keyFacts || []).join('\n')}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  keyFacts: e.target.value.split('\n'),
                }))
              }
              placeholder="Poin penting 1&#10;Poin penting 2&#10;Poin penting 3"
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs sm:text-sm text-white focus:outline-none focus:border-sky-400 resize-y"
            />
          </div>
        </div>
      </div>

      {/* Section 2: Configurable Question Count & Timing Settings */}
      <div className="rounded-2xl bg-slate-800/60 border border-sky-400/25 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
            <Sliders className="w-4 h-4" />
            2. Pengaturan Jumlah Soal &amp; Waktu Permainan
          </div>
          <button
            type="button"
            onClick={() =>
              updateGameSetting({
                ...DEFAULT_GAME_SETTINGS,
                questionCount:
                  draft.questions.length > 0 ? draft.questions.length : 5,
              })
            }
            className="text-[11px] font-semibold text-sky-300 hover:underline cursor-pointer"
          >
            Kembalikan Pengaturan Default
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Question Count */}
          <div className="rounded-xl bg-slate-950/70 border border-white/10 p-3 space-y-1.5">
            <label className="block text-[11px] font-bold text-sky-300">
              Jumlah Soal Diberikan (1–30)
            </label>
            <input
              type="number"
              min={1}
              max={30}
              value={currentSettings.questionCount}
              onChange={(e) =>
                updateGameSetting({
                  questionCount: Math.min(
                    30,
                    Math.max(1, Number(e.target.value) || 1)
                  ),
                })
              }
              className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-white/15 text-sm font-mono-num font-bold text-white"
            />
            {draft.questions.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  updateGameSetting({ questionCount: draft.questions.length })
                }
                className="text-[10px] text-amber-300 hover:underline cursor-pointer"
              >
                Samakan dg bank soal ({draft.questions.length} soal)
              </button>
            )}
          </div>

          {/* Gate Spacing Min & Max */}
          <div className="rounded-xl bg-slate-950/70 border border-white/10 p-3 space-y-1.5">
            <label className="block text-[11px] font-bold text-emerald-300">
              Jarak Waktu Antar Soal (Detik)
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <span className="block text-[10px] text-slate-400">Min</span>
                <input
                  type="number"
                  min={5}
                  max={180}
                  value={currentSettings.gateIntervalMinSeconds}
                  onChange={(e) => {
                    const nextMin = Math.min(
                      180,
                      Math.max(5, Number(e.target.value) || 5)
                    );
                    updateGameSetting({
                      gateIntervalMinSeconds: nextMin,
                      gateIntervalMaxSeconds: Math.max(
                        nextMin,
                        currentSettings.gateIntervalMaxSeconds
                      ),
                    });
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/15 text-sm font-mono-num font-bold text-white"
                />
              </div>
              <div>
                <span className="block text-[10px] text-slate-400">Maks</span>
                <input
                  type="number"
                  min={currentSettings.gateIntervalMinSeconds}
                  max={180}
                  value={currentSettings.gateIntervalMaxSeconds}
                  onChange={(e) => {
                    const nextMax = Math.min(
                      180,
                      Math.max(
                        currentSettings.gateIntervalMinSeconds,
                        Number(e.target.value) ||
                          currentSettings.gateIntervalMinSeconds
                      )
                    );
                    updateGameSetting({ gateIntervalMaxSeconds: nextMax });
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/15 text-sm font-mono-num font-bold text-white"
                />
              </div>
            </div>
            <div className="text-[10px] text-slate-400">
              Gerbang soal muncul acak {currentSettings.gateIntervalMinSeconds}–
              {currentSettings.gateIntervalMaxSeconds} detik.
            </div>
          </div>

          {/* Question Answer Time Limit */}
          <div className="rounded-xl bg-slate-950/70 border border-white/10 p-3 space-y-1.5">
            <label className="block text-[11px] font-bold text-amber-300">
              Waktu Jawab Per Soal (Detik)
            </label>
            <input
              type="number"
              min={5}
              max={300}
              value={currentSettings.questionTimeLimitSeconds}
              onChange={(e) =>
                updateGameSetting({
                  questionTimeLimitSeconds: Math.min(
                    300,
                    Math.max(5, Number(e.target.value) || 5)
                  ),
                })
              }
              className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-white/15 text-sm font-mono-num font-bold text-white"
            />
            <div className="text-[10px] text-slate-400">
              Batas waktu siswa menjawab tiap soal (5–300 detik).
            </div>
          </div>

          {/* Total Game Duration */}
          <div className="rounded-xl bg-slate-950/70 border border-white/10 p-3 space-y-1.5">
            <label className="block text-[11px] font-bold text-violet-300">
              Waktu Permainan Total (Detik)
            </label>
            <input
              type="number"
              min={0}
              max={3600}
              value={currentSettings.gameDurationSeconds}
              onChange={(e) =>
                updateGameSetting({
                  gameDurationSeconds: Math.min(
                    3600,
                    Math.max(0, Number(e.target.value) || 0)
                  ),
                })
              }
              className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-white/15 text-sm font-mono-num font-bold text-white"
            />
            <div className="flex flex-wrap gap-1">
              {[
                { label: 'Bebas', val: 0 },
                { label: '3m', val: 180 },
                { label: '5m', val: 300 },
                { label: '10m', val: 600 },
              ].map((preset) => (
                <button
                  key={preset.val}
                  type="button"
                  onClick={() =>
                    updateGameSetting({ gameDurationSeconds: preset.val })
                  }
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                    currentSettings.gameDurationSeconds === preset.val
                      ? 'bg-violet-500 text-white'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Mode Selector Tabs: Otomatis AI vs Manual */}
      <div className="rounded-2xl bg-slate-800/60 border border-white/10 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
            3. Cara Pembuatan &amp; Edit Soal Kuis
          </div>
          <div className="inline-flex rounded-xl bg-slate-950 p-1 border border-white/10">
            <button
              type="button"
              onClick={() => setModeTab('ai')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                modeTab === 'ai'
                  ? 'bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white shadow'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Otomatis Pakai AI (ala Quizizz)
            </button>
            <button
              type="button"
              onClick={() => setModeTab('manual')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                modeTab === 'manual'
                  ? 'bg-sky-500 text-slate-950 shadow'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Edit3 className="w-3.5 h-3.5" />
              Tambah / Edit Manual
            </button>
          </div>
        </div>

        {modeTab === 'ai' ? (
          <div className="rounded-xl bg-gradient-to-br from-violet-950/60 to-indigo-950/60 border border-violet-400/30 p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-violet-200 mb-1">
                  Jumlah Soal Dibuat AI (1–25)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={25}
                    value={aiCount}
                    onChange={(e) =>
                      setAiCount(
                        Math.min(25, Math.max(1, Number(e.target.value) || 1))
                      )
                    }
                    className="w-20 px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-sm font-mono-num font-bold text-white"
                  />
                  <div className="flex flex-wrap gap-1">
                    {[3, 5, 10, 15, 20].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setAiCount(n)}
                        className={`px-2 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                          aiCount === n
                            ? 'bg-violet-500 text-white'
                            : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-violet-200 mb-1">
                  Tingkat Kesulitan
                </label>
                <select
                  value={aiDifficulty}
                  onChange={(e) =>
                    setAiDifficulty(
                      e.target.value as 'campuran' | QuestionDifficulty
                    )
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-sm text-white"
                >
                  <option value="campuran">Campuran (Mudah–Analisis)</option>
                  <option value="mudah">Mudah (Pemahaman Dasar)</option>
                  <option value="sedang">Sedang (Aplikasi Konsep)</option>
                  <option value="analisis">Analisis (Studi Kasus)</option>
                </select>
              </div>

              <div className="flex flex-col justify-end">
                <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer mb-2">
                  <input
                    type="checkbox"
                    checked={appendMode}
                    onChange={(e) => setAppendMode(e.target.checked)}
                    className="accent-violet-400"
                  />
                  Tambahkan ke daftar soal yang ada
                </label>
              </div>
            </div>

            {/* Question Type Selection for AI */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-violet-200">
                  Bentuk Soal yang Diinginkan (Bisa pilih lebih dari satu)
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setAiQuestionTypes([
                      'multiple_choice',
                      'true_false',
                      'essay',
                      'multiple_select',
                    ])
                  }
                  className="text-[11px] font-bold text-amber-300 hover:text-amber-200 cursor-pointer"
                >
                  Pilih Semua (Campuran Lengkap)
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    'multiple_choice',
                    'true_false',
                    'essay',
                    'multiple_select',
                  ] as QuestionType[]
                ).map((t) => {
                  const active = aiQuestionTypes.includes(t);
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => toggleAiQuestionType(t)}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                        active
                          ? 'bg-violet-500/80 border-violet-300 text-white shadow'
                          : 'bg-slate-950/70 border-white/15 text-slate-300 hover:bg-slate-900'
                      }`}
                    >
                      <span
                        className={`w-3.5 h-3.5 rounded flex items-center justify-center border ${
                          active
                            ? 'bg-white text-violet-700 border-white'
                            : 'border-white/30 text-transparent'
                        }`}
                      >
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </span>
                      {QUESTION_TYPE_META[t].label}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              disabled={isGenerating}
              onClick={handleGenerateWithAI}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-violet-500 via-fuchsia-500 to-amber-500 hover:brightness-110 disabled:opacity-60 text-white font-display font-bold text-sm sm:text-base flex items-center justify-center gap-2 shadow-lg cursor-pointer"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  AI Sedang Meracik Soal dari Materi Guru...
                </>
              ) : (
                <>
                  <Sparkles className="w-5 h-5" />
                  Buat Soal Otomatis Pakai AI
                </>
              )}
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleAddOrUpdateManualQuestion}
            className="rounded-xl bg-slate-900/90 border border-sky-400/30 p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-sky-300">
                {editingQuestionId
                  ? 'Sedang Mengedit Soal'
                  : 'Form Tambah Soal Manual (Pilih Tipe Soal)'}
              </div>
              {editingQuestionId && (
                <button
                  type="button"
                  onClick={clearManualForm}
                  className="text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  Batal Edit
                </button>
              )}
            </div>

            {/* Question Type Selector */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {(
                [
                  'multiple_choice',
                  'true_false',
                  'essay',
                  'multiple_select',
                ] as QuestionType[]
              ).map((t) => {
                const active = qType === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setQType(t)}
                    className={`px-2.5 py-2 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                      active
                        ? 'bg-sky-500 text-slate-950 border-sky-300 shadow'
                        : 'bg-slate-950 border-white/15 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {QUESTION_TYPE_META[t].label}
                  </button>
                );
              })}
            </div>

            <textarea
              rows={2}
              value={qText}
              onChange={(e) => setQText(e.target.value)}
              placeholder={
                qType === 'true_false'
                  ? 'Tulis pernyataan Benar/Salah di sini (contoh: Bank Indonesia bertugas menjaga kestabilan nilai Rupiah)...'
                  : qType === 'essay'
                    ? 'Tulis pertanyaan essai/isian singkat di sini...'
                    : 'Tulis pertanyaan soal di sini...'
              }
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-sm text-white"
              required
            />

            {/* Type-Specific Answer Input */}
            {(qType === 'multiple_choice' || qType === 'multiple_select') && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(
                    [
                      { idx: 0, val: optA, set: setOptA },
                      { idx: 1, val: optB, set: setOptB },
                      { idx: 2, val: optC, set: setOptC },
                      { idx: 3, val: optD, set: setOptD },
                    ] as const
                  ).map((item) => {
                    const active =
                      qType === 'multiple_select'
                        ? correctIndices.includes(item.idx)
                        : correctIdx === item.idx;
                    return (
                      <div
                        key={item.idx}
                        className={`flex items-center gap-2 p-2 rounded-xl border ${
                          active
                            ? 'bg-emerald-950/50 border-emerald-400/60'
                            : 'bg-slate-950 border-white/10'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            qType === 'multiple_select'
                              ? toggleMultiCorrectIdx(item.idx)
                              : setCorrectIdx(item.idx)
                          }
                          title={
                            qType === 'multiple_select'
                              ? 'Klik untuk mencentang/menghapus jawaban benar'
                              : 'Klik untuk menandai sebagai jawaban benar'
                          }
                          className={`w-7 h-7 rounded-lg font-mono-num text-xs font-extrabold shrink-0 cursor-pointer ${
                            active
                              ? 'bg-emerald-400 text-slate-950'
                              : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                          }`}
                        >
                          {OPTION_LETTERS[item.idx]}
                        </button>
                        <input
                          type="text"
                          value={item.val}
                          onChange={(e) => item.set(e.target.value)}
                          placeholder={`Pilihan ${OPTION_LETTERS[item.idx]}...`}
                          className="flex-1 bg-transparent text-xs sm:text-sm text-white focus:outline-none"
                          required
                        />
                      </div>
                    );
                  })}
                </div>
                <p className="text-[11px] text-emerald-300">
                  {qType === 'multiple_select' ? (
                    <>
                      Klik beberapa huruf A / B / C / D untuk memilih semua
                      jawaban benar (saat ini:{' '}
                      <strong>
                        {correctIndices
                          .map((i) => OPTION_LETTERS[i])
                          .join(', ')}
                      </strong>
                      ).
                    </>
                  ) : (
                    <>
                      Klik huruf A / B / C / D di sebelah kiri input untuk
                      memilih kunci jawaban yang benar (saat ini:{' '}
                      <strong>{OPTION_LETTERS[correctIdx]}</strong>).
                    </>
                  )}
                </p>
              </>
            )}

            {qType === 'true_false' && (
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-emerald-300">
                  Pilih Kunci Jawaban Pernyataan:
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { idx: 0 as const, label: 'Benar' },
                    { idx: 1 as const, label: 'Salah' },
                  ].map((item) => {
                    const active = tfCorrect === item.idx;
                    return (
                      <button
                        key={item.idx}
                        type="button"
                        onClick={() => setTfCorrect(item.idx)}
                        className={`py-2.5 px-4 rounded-xl border text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                          active
                            ? 'bg-emerald-500 text-slate-950 border-emerald-300 shadow'
                            : 'bg-slate-950 text-slate-300 border-white/15 hover:bg-slate-800'
                        }`}
                      >
                        {active && <CheckCircle2 className="w-4 h-4" />}
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {qType === 'essay' && (
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-amber-300">
                  Kunci Jawaban Essai / Kata Kunci Diterima
                </label>
                <textarea
                  rows={2}
                  value={essayKeyText}
                  onChange={(e) => setEssayKeyText(e.target.value)}
                  placeholder="Contoh: Bank Sentral, Bank Indonesia, BI"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-amber-400/35 text-sm text-white"
                  required
                />
                <p className="text-[11px] text-slate-400">
                  Tulis kunci utama di awal. Jika ada variasi jawaban atau
                  singkatan yang juga dianggap benar, pisahkan dengan koma (,)
                  atau baris baru.
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-2">
                <input
                  type="text"
                  value={qExplanation}
                  onChange={(e) => setQExplanation(e.target.value)}
                  placeholder="Pembahasan singkat saat siswa menjawab (opsional)"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs sm:text-sm text-white"
                />
              </div>
              <select
                value={qDiff}
                onChange={(e) =>
                  setQDiff(e.target.value as QuestionDifficulty)
                }
                className="px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs sm:text-sm text-white"
              >
                <option value="mudah">Kesulitan: Mudah</option>
                <option value="sedang">Kesulitan: Sedang</option>
                <option value="analisis">Kesulitan: Analisis</option>
              </select>
            </div>

            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {editingQuestionId ? 'Simpan Perubahan Soal' : 'Tambah Soal'}
            </button>
          </form>
        )}
      </div>

      {/* Question List Preview & Inline Editor */}
      <div
        ref={questionListSectionRef}
        className="rounded-2xl bg-slate-800/60 border border-white/10 p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold uppercase tracking-wider text-emerald-300">
            4. Daftar Soal Materi Guru ({draft.questions.length} Soal Tersedia ·{' '}
            {currentSettings.questionCount} Soal Diberikan ke Siswa)
          </div>
          {draft.questions.length > 0 &&
            draft.questions.length < currentSettings.questionCount && (
              <span className="text-[11px] text-amber-300 font-semibold">
                Bank soal ({draft.questions.length}) lebih sedikit dari target (
                {currentSettings.questionCount}) — beberapa soal akan diulang
                otomatis.
              </span>
            )}
          {draft.questions.length > currentSettings.questionCount && (
            <span className="text-[11px] text-sky-300 font-semibold">
              Sistem akan mengacak {currentSettings.questionCount} dari{' '}
              {draft.questions.length} soal per sesi siswa.
            </span>
          )}
        </div>

        {draft.questions.length === 0 ? (
          <div className="rounded-xl bg-slate-950/70 border border-dashed border-white/15 p-6 text-center text-xs sm:text-sm text-slate-400">
            Belum ada soal guru. Gunakan tombol{' '}
            <strong className="text-violet-300">
              Buat Soal Otomatis Pakai AI
            </strong>{' '}
            atau tab <strong className="text-sky-300">Tambah Manual</strong> di
            atas.
          </div>
        ) : (
          <div className="space-y-3 max-h-[42rem] overflow-y-auto custom-scroll pr-1">
            {draft.questions.map((q, idx) => {
              const itemType = getQuestionType(q);
              const meta = QUESTION_TYPE_META[itemType];
              const multiAnsSet = new Set(getEffectiveCorrectIndices(q));
              const essayAnswers = getEssayAcceptedAnswers(q);
              const isEditingThisCard = inlineEditId === q.id;

              if (isEditingThisCard) {
                return (
                  <div
                    key={q.id}
                    className="rounded-xl bg-slate-900 border-2 border-sky-400/80 p-3.5 space-y-3 shadow-lg"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-extrabold text-sky-300 flex items-center gap-1.5">
                        <Edit3 className="w-3.5 h-3.5" />
                        Mengedit Soal #{idx + 1}
                      </div>
                      <button
                        type="button"
                        onClick={cancelInlineEdit}
                        className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 cursor-pointer"
                      >
                        Batal
                      </button>
                    </div>

                    {/* Inline Type Switcher */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {(
                        [
                          'multiple_choice',
                          'true_false',
                          'essay',
                          'multiple_select',
                        ] as QuestionType[]
                      ).map((t) => {
                        const active = inlineType === t;
                        return (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setInlineType(t)}
                            className={`px-2 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                              active
                                ? 'bg-sky-500 text-slate-950 border-sky-300'
                                : 'bg-slate-950 border-white/15 text-slate-300 hover:bg-slate-800'
                            }`}
                          >
                            {QUESTION_TYPE_META[t].label}
                          </button>
                        );
                      })}
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                        Pertanyaan Soal
                      </label>
                      <textarea
                        rows={2}
                        value={inlineText}
                        onChange={(e) => setInlineText(e.target.value)}
                        placeholder="Tulis teks pertanyaan..."
                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs sm:text-sm text-white focus:outline-none focus:border-sky-400"
                      />
                    </div>

                    {(inlineType === 'multiple_choice' ||
                      inlineType === 'multiple_select') && (
                      <div className="space-y-1.5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {(
                            [
                              { idx: 0, val: inlineOptA, set: setInlineOptA },
                              { idx: 1, val: inlineOptB, set: setInlineOptB },
                              { idx: 2, val: inlineOptC, set: setInlineOptC },
                              { idx: 3, val: inlineOptD, set: setInlineOptD },
                            ] as const
                          ).map((item) => {
                            const active =
                              inlineType === 'multiple_select'
                                ? inlineCorrectIndices.includes(item.idx)
                                : inlineCorrectIdx === item.idx;
                            return (
                              <div
                                key={item.idx}
                                className={`flex items-center gap-2 p-2 rounded-xl border ${
                                  active
                                    ? 'bg-emerald-950/50 border-emerald-400/60'
                                    : 'bg-slate-950 border-white/10'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    inlineType === 'multiple_select'
                                      ? toggleInlineMultiIdx(item.idx)
                                      : setInlineCorrectIdx(item.idx)
                                  }
                                  title="Klik untuk menandai jawaban benar"
                                  className={`w-7 h-7 rounded-lg font-mono-num text-xs font-extrabold shrink-0 cursor-pointer ${
                                    active
                                      ? 'bg-emerald-400 text-slate-950'
                                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                                  }`}
                                >
                                  {OPTION_LETTERS[item.idx]}
                                </button>
                                <input
                                  type="text"
                                  value={item.val}
                                  onChange={(e) => item.set(e.target.value)}
                                  placeholder={`Pilihan ${OPTION_LETTERS[item.idx]}...`}
                                  className="flex-1 bg-transparent text-xs sm:text-sm text-white focus:outline-none"
                                />
                              </div>
                            );
                          })}
                        </div>
                        <p className="text-[11px] text-emerald-300">
                          {inlineType === 'multiple_select'
                            ? `Klik huruf A–D untuk memilih semua kunci benar (aktif: ${inlineCorrectIndices.map((i) => OPTION_LETTERS[i]).join(', ')}).`
                            : `Klik huruf A–D untuk memilih kunci jawaban benar (aktif: ${OPTION_LETTERS[inlineCorrectIdx]}).`}
                        </p>
                      </div>
                    )}

                    {inlineType === 'true_false' && (
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { idx: 0 as const, label: 'Benar' },
                          { idx: 1 as const, label: 'Salah' },
                        ].map((item) => {
                          const active = inlineTfCorrect === item.idx;
                          return (
                            <button
                              key={item.idx}
                              type="button"
                              onClick={() => setInlineTfCorrect(item.idx)}
                              className={`py-2 px-3 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer ${
                                active
                                  ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                                  : 'bg-slate-950 text-slate-300 border-white/15 hover:bg-slate-800'
                              }`}
                            >
                              {active && <CheckCircle2 className="w-3.5 h-3.5" />}
                              {item.label}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {inlineType === 'essay' && (
                      <div className="space-y-1">
                        <label className="block text-[11px] font-semibold text-amber-300">
                          Kunci Jawaban Essai (pisahkan variasi dengan koma)
                        </label>
                        <textarea
                          rows={2}
                          value={inlineEssayKeyText}
                          onChange={(e) =>
                            setInlineEssayKeyText(e.target.value)
                          }
                          placeholder="Contoh: Bank Sentral, Bank Indonesia, BI"
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-amber-400/35 text-xs sm:text-sm text-white focus:outline-none"
                        />
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={inlineExplanation}
                        onChange={(e) => setInlineExplanation(e.target.value)}
                        placeholder="Pembahasan singkat (opsional)"
                        className="sm:col-span-2 px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs text-white focus:outline-none"
                      />
                      <select
                        value={inlineDiff}
                        onChange={(e) =>
                          setInlineDiff(e.target.value as QuestionDifficulty)
                        }
                        className="px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs text-white"
                      >
                        <option value="mudah">Mudah</option>
                        <option value="sedang">Sedang</option>
                        <option value="analisis">Analisis</option>
                      </select>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={cancelInlineEdit}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        disabled={isSavingInline}
                        onClick={() => handleSaveInlineQuestion(q.id)}
                        className="px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                      >
                        {isSavingInline ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Save className="w-3.5 h-3.5" />
                        )}
                        Simpan Perubahan Soal
                      </button>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={q.id}
                  className="rounded-xl bg-slate-950/85 border border-white/10 p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-xs sm:text-sm font-bold text-white flex-1">
                      <span className="text-sky-400 font-mono-num mr-1.5">
                        #{idx + 1}
                      </span>
                      <span
                        className={`inline-block px-1.5 py-0.5 mr-1.5 rounded border text-[10px] font-bold align-middle ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      <span>{q.question}</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleStartEditQuestion(q)}
                        className="px-2.5 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-sky-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        title="Edit soal ini"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteQuestion(q.id)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/25 text-slate-300 hover:text-rose-300 cursor-pointer"
                        title="Hapus soal"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {itemType === 'essay' ? (
                    <div className="px-2.5 py-1.5 rounded-lg border bg-emerald-950/60 border-emerald-500/50 text-emerald-200 text-xs">
                      <span className="font-bold">Kunci Jawaban:</span>{' '}
                      {essayAnswers.join(' / ') || '-'}
                    </div>
                  ) : itemType === 'true_false' ? (
                    <div className="grid grid-cols-2 gap-1.5 text-xs">
                      {[0, 1].map((optIdx) => {
                        const isAns = optIdx === q.correctIndex;
                        const label =
                          q.options?.[optIdx] ||
                          (optIdx === 0 ? 'Benar' : 'Salah');
                        return (
                          <div
                            key={optIdx}
                            className={`px-2.5 py-1.5 rounded-lg border text-center ${
                              isAns
                                ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-200 font-semibold'
                                : 'bg-slate-900 border-white/5 text-slate-400'
                            }`}
                          >
                            {label}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                      {(q.options || []).slice(0, 4).map((opt, optIdx) => {
                        const isAns =
                          itemType === 'multiple_select'
                            ? multiAnsSet.has(optIdx)
                            : optIdx === q.correctIndex;
                        return (
                          <div
                            key={optIdx}
                            className={`px-2.5 py-1.5 rounded-lg border ${
                              isAns
                                ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-200 font-semibold'
                                : 'bg-slate-900 border-white/5 text-slate-300'
                            }`}
                          >
                            <span className="font-mono-num font-bold mr-1.5">
                              {OPTION_LETTERS[optIdx]}.
                            </span>
                            {opt}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {q.explanation && (
                    <div className="text-[11px] text-slate-400">
                      Pembahasan: {q.explanation}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="pt-2 flex flex-wrap items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={handleResetDefault}
          className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
          Reset Draf
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {!embedded && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
            >
              Tutup
            </button>
          )}
          <button
            type="button"
            onClick={handleSaveAndApply}
            className="px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            Simpan Draf
          </button>

          {editingGameCode ? (
            <button
              type="button"
              disabled={isSavingGameEdit || draft.questions.length === 0}
              onClick={handleSaveLaunchedGameChanges}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 via-teal-400 to-sky-400 hover:brightness-110 disabled:opacity-50 text-slate-950 text-xs sm:text-sm font-extrabold flex items-center gap-1.5 cursor-pointer shadow-lg"
            >
              {isSavingGameEdit ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Menyimpan Perubahan...
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  Simpan Perubahan ke Kode {editingGameCode}
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              disabled={isLaunching || draft.questions.length === 0}
              onClick={handleLaunchGame}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 via-orange-400 to-orange-500 hover:brightness-110 disabled:opacity-50 text-slate-950 text-xs sm:text-sm font-extrabold flex items-center gap-1.5 cursor-pointer shadow-lg"
            >
              {isLaunching ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Meluncurkan...
                </>
              ) : (
                <>
                  <Rocket className="w-4 h-4" />
                  Luncurkan Permainan (Buat Kode Unik)
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );

  if (embedded) {
    return bodyContent;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-2.5 sm:p-5">
      <div className="w-full max-w-5xl max-h-[92vh] flex flex-col rounded-2xl border border-white/15 bg-slate-900 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 bg-gradient-to-r from-violet-700 via-indigo-700 to-sky-700 border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-300/20 border border-amber-300/40 flex items-center justify-center shrink-0">
              <Wand2 className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                STUDIO MATERI &amp; SOAL GURU (MANUAL / AI ALA QUIZIZZ)
              </h2>
              <p className="text-xs text-sky-100">
                Masukkan materi pelajaran secara manual atau buat soal otomatis
                dengan AI lalu luncurkan Kode Unik permainan!
              </p>
            </div>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
        <div className="flex-1 overflow-y-auto custom-scroll p-4 sm:p-5">
          {bodyContent}
        </div>
      </div>
    </div>
  );
};
