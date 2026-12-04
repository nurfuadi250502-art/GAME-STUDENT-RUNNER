import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Award,
  BarChart3,
  BookOpen,
  Coins,
  Crown,
  Flag,
  GraduationCap,
  Heart,
  HelpCircle,
  KeyRound,
  Lock,
  Magnet,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Star,
  Timer,
  Trash2,
  Trophy,
  User,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import './firebase';
import { soundEngine } from './audio/soundEngine';
import { JoinGameModal } from './components/JoinGameModal';
import { KunciMateriModal } from './components/KunciMateriModal';
import { LiveQuizOverlay } from './components/LiveQuizOverlay';
import {
  NilaiSayaModal,
  PetunjukModal,
  PilihKarakterModal,
  ProgresBelajarModal,
} from './components/StudentModals';
import { TeacherDashboardModal } from './components/TeacherDashboardModal';
import { StudentRunnerLogo } from './components/TopicIllustration';
import { CHARACTER_SKINS, LEVEL_CONFIGS } from './data/characters';
import { pickRunQuestions } from './data/curriculum';
import { RunnerEngine } from './game/RunnerEngine';
import {
  evaluateQuestionAnswer,
  getQuestionType,
  SubmittedAnswerPayload,
} from './services/quizEval';
import {
  calculateQuizGrade,
  clearJoinedGame,
  createOrSelectStudent,
  deleteStudentById,
  getActiveStudent,
  joinGameWithCode,
  loadAllStudents,
  loadSavedJoinedGame,
  loadTeacherContent,
  lookupGameByCode,
  markMaterialLearned,
  normalizeGameSettings,
  resetTeacherContent,
  saveJoinedGame,
  setActiveStudentById,
  syncSessionToServer,
  updateStudentProfile,
  upsertRunSession,
} from './services/storage';
import {
  CharacterSkin,
  GameScreen,
  HudSnapshot,
  LaunchedGameSession,
  ModalView,
  QuizQuestion,
  StudentProfile,
  TeacherMaterialConfig,
} from './types/game';

const DEFAULT_QUESTION_DURATION_SECONDS = 30;

function formatGateCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.ceil(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const INITIAL_HUD: HudSnapshot = {
  score: 0,
  runCoins: 0,
  level: 1,
  distanceMeters: 0,
  nextGateNumber: 1,
  totalGates: 5,
  secondsToNextGate: 12,
  powerUps: {
    magnetTime: 0,
    doubleScoreTime: 0,
  },
  comboCoins: 0,
  boosting: false,
  lives: 3,
  maxLives: 3,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<RunnerEngine | null>(null);

  const [student, setStudent] = useState<StudentProfile>(() =>
    getActiveStudent()
  );
  const [allStudents, setAllStudents] = useState<StudentProfile[]>(() =>
    loadAllStudents()
  );
  const [teacherContent, setTeacherContent] = useState<TeacherMaterialConfig>(
    () => loadTeacherContent()
  );

  const [screen, setScreen] = useState<GameScreen>('menu');
  const [modal, setModal] = useState<ModalView>('none');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [selectedLevel, setSelectedLevel] = useState<1 | 2 | 3>(() =>
    getActiveStudent().lastLevel
  );
  const [muted, setMuted] = useState<boolean>(() => soundEngine.isMuted());
  const [hitAlert, setHitAlert] = useState<{
    message: string;
    fatal: boolean;
  } | null>(null);
  const [crashNotice, setCrashNotice] = useState(false);

  // Quizizz-style Game Code / Barcode Join Gate state
  const [joinedGame, setJoinedGame] = useState<LaunchedGameSession | null>(() =>
    loadSavedJoinedGame()
  );
  const [initialJoinCode, setInitialJoinCode] = useState<string>(() => {
    try {
      return new URLSearchParams(window.location.search).get('kode') || '';
    } catch {
      return '';
    }
  });
  const [initialJoinToken, setInitialJoinToken] = useState<string>(() => {
    try {
      return new URLSearchParams(window.location.search).get('t') || '';
    } catch {
      return '';
    }
  });
  const [showJoinModal, setShowJoinModal] = useState<boolean>(() => {
    try {
      const p = new URLSearchParams(window.location.search);
      return Boolean(p.get('kode') || p.get('t'));
    } catch {
      return false;
    }
  });
  const [joinGateNotice, setJoinGateNotice] = useState<string>('');

  // Live quiz state while running (strictly from teacher's launched game room & settings)
  const [runQuestions, setRunQuestions] = useState<QuizQuestion[]>(() => {
    const saved = loadSavedJoinedGame();
    const gs = normalizeGameSettings(
      saved?.gameSettings,
      saved?.questions?.length || 5
    );
    return pickRunQuestions(
      saved?.questions?.length ? saved.questions : null,
      gs.questionCount
    );
  });
  const [qIndex, setQIndex] = useState(0);
  const [questionActive, setQuestionActive] = useState(false);
  const [runQuestionTimeLimit, setRunQuestionTimeLimit] = useState(
    DEFAULT_QUESTION_DURATION_SECONDS
  );
  const [timeLeft, setTimeLeft] = useState(DEFAULT_QUESTION_DURATION_SECONDS);
  const [gameTimeLeft, setGameTimeLeft] = useState<number | null>(null);
  const [runEndedByTimer, setRunEndedByTimer] = useState(false);
  const [answerSubmission, setAnswerSubmission] = useState<{
    payload: SubmittedAnswerPayload;
    isCorrect: boolean;
  } | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [runCorrect, setRunCorrect] = useState(0);
  const [runWrong, setRunWrong] = useState(0);

  // Student quick-login / profile edit
  const [editingProfile, setEditingProfile] = useState(false);
  const [nameInput, setNameInput] = useState(() =>
    getActiveStudent().profileConfirmed ? getActiveStudent().name : ''
  );
  const [kelasInput, setKelasInput] = useState(() => getActiveStudent().kelas);
  const [pendingStartLevel, setPendingStartLevel] = useState<1 | 2 | 3>(1);

  // Refs for fresh closures
  const runSessionIdRef = useRef<string>(`run_${Date.now()}`);
  const runStartTimeRef = useRef<number>(0);
  const runCorrectRef = useRef<number>(0);
  const runWrongRef = useRef<number>(0);
  const runAnsweredRef = useRef<number>(0);
  const runQuestionTimeLimitRef = useRef<number>(
    DEFAULT_QUESTION_DURATION_SECONDS
  );
  const screenRef = useRef<GameScreen>(screen);
  const modalRef = useRef<ModalView>(modal);
  const showJoinModalRef = useRef<boolean>(showJoinModal);
  const joinedGameRef = useRef<LaunchedGameSession | null>(joinedGame);
  const studentRef = useRef<StudentProfile>(student);
  const hudRef = useRef<HudSnapshot>(hud);
  const qIndexRef = useRef<number>(qIndex);
  const questionActiveRef = useRef<boolean>(questionActive);
  const runQuestionsRef = useRef<QuizQuestion[]>(runQuestions);
  const advanceTimerRef = useRef<number | null>(null);

  useEffect(() => {
    screenRef.current = screen;
  }, [screen]);
  useEffect(() => {
    modalRef.current = modal;
  }, [modal]);
  useEffect(() => {
    showJoinModalRef.current = showJoinModal;
  }, [showJoinModal]);
  useEffect(() => {
    joinedGameRef.current = joinedGame;
  }, [joinedGame]);
  useEffect(() => {
    studentRef.current = student;
  }, [student]);
  useEffect(() => {
    hudRef.current = hud;
  }, [hud]);
  useEffect(() => {
    qIndexRef.current = qIndex;
  }, [qIndex]);
  useEffect(() => {
    questionActiveRef.current = questionActive;
  }, [questionActive]);
  useEffect(() => {
    runQuestionsRef.current = runQuestions;
  }, [runQuestions]);

  const refreshStudentsList = useCallback(() => {
    setAllStudents(loadAllStudents());
    setStudent(getActiveStudent());
  }, []);

  // Sync canonical & OpenGraph URLs dynamically to current public origin
  useEffect(() => {
    try {
      const origin = window.location.origin.startsWith('https://ais-dev-')
        ? window.location.origin.replace(/^https:\/\/ais-dev-/, 'https://ais-pre-')
        : window.location.origin;
      const canonicalUrl = `${origin}${window.location.pathname}`;
      const ogImageUrl = `${origin}/og-student-runner.jpg`;

      const canonicalEl = document.querySelector('link[rel="canonical"]');
      if (canonicalEl) canonicalEl.setAttribute('href', canonicalUrl);

      const ogUrlEl = document.querySelector('meta[property="og:url"]');
      if (ogUrlEl) ogUrlEl.setAttribute('content', canonicalUrl);

      const ogImgEl = document.querySelector('meta[property="og:image"]');
      if (ogImgEl) ogImgEl.setAttribute('content', ogImageUrl);

      const twImgEl = document.querySelector('meta[name="twitter:image"]');
      if (twImgEl) twImgEl.setAttribute('content', ogImageUrl);
    } catch {
      // ignore DOM errors
    }
  }, []);

  // Verify saved joined game on mount (or open Join Modal if ?kode= / ?t= is in URL)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlCode = params.get('kode') || '';
    const urlToken = params.get('t') || '';
    if (urlCode || urlToken) {
      setInitialJoinCode(urlCode);
      setInitialJoinToken(urlToken);
      setShowJoinModal(true);
      return;
    }

    const saved = loadSavedJoinedGame();
    if (saved) {
      lookupGameByCode(saved.code, saved.shareToken).then((res) => {
        if (!res.valid || !res.game) {
          clearJoinedGame();
          setJoinedGame(null);
        } else {
          saveJoinedGame(res.game);
          setJoinedGame(res.game);
        }
      });
    }
  }, []);

  const finalizeRunSession = useCallback(
    (finalHud: HudSnapshot, crashedToStart: boolean) => {
      const durationSeconds = Math.max(
        1,
        Math.round((performance.now() - runStartTimeRef.current) / 1000)
      );
      const activeGame = joinedGameRef.current;

      const session = {
        id: runSessionIdRef.current,
        date: new Date().toISOString(),
        level: finalHud.level,
        score: finalHud.score,
        coinsEarned: finalHud.runCoins,
        questionsAnswered: runAnsweredRef.current,
        totalQuestions: Math.max(1, runQuestionsRef.current.length),
        correctAnswers: runCorrectRef.current,
        wrongAnswers: runWrongRef.current,
        crashedToStart,
        durationSeconds,
        topicTitle: activeGame?.title || 'Materi Guru',
        roomCode: activeGame?.code,
        teacherId: activeGame?.teacherId,
      };
      const updated = upsertRunSession(studentRef.current, session);
      setStudent(updated);
      setAllStudents(loadAllStudents());
      syncSessionToServer(updated, session);
    },
    []
  );

  // Mount Three.js engine once
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const initialSkin =
      CHARACTER_SKINS.find(
        (c) => c.id === studentRef.current.selectedCharacterId
      ) || CHARACTER_SKINS[0];

    const engine = new RunnerEngine(mount, initialSkin, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onGatePassed: (gateNumber) => {
        if (advanceTimerRef.current) {
          clearTimeout(advanceTimerRef.current);
          advanceTimerRef.current = null;
        }
        engine.pause();
        soundEngine.pauseMusic();
        const idx = Math.min(
          Math.max(gateNumber - 1, 0),
          runQuestionsRef.current.length - 1
        );
        setQIndex(idx);
        setTimeLeft(runQuestionTimeLimitRef.current);
        setAnswerSubmission(null);
        setTimedOut(false);
        setQuestionActive(true);
      },
      onCrashToStart: (finalHud) => {
        if (advanceTimerRef.current) {
          clearTimeout(advanceTimerRef.current);
          advanceTimerRef.current = null;
        }
        soundEngine.stopMusic();
        setQuestionActive(false);
        setGameTimeLeft(null);
        setRunEndedByTimer(false);
        finalizeRunSession(finalHud, true);
        engine.setModeMenu();
        setHud(INITIAL_HUD);
        setScreen('menu');
        setCrashNotice(true);
        window.setTimeout(() => setCrashNotice(false), 4500);
      },
      onPlayerHitFeedback: (livesLeft, fatal) => {
        setHitAlert({
          message: fatal
            ? '3 Nyawa Habis! Tertangkap Guru — Kembali ke Start...'
            : `Menabrak Rintangan! Sisa ${livesLeft} Nyawa — Awas Dikejar Guru!`,
          fatal,
        });
        window.setTimeout(() => setHitAlert(null), fatal ? 900 : 1200);
      },
    });

    engineRef.current = engine;
    return () => {
      if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
      soundEngine.stopMusic();
      engine.dispose();
      engineRef.current = null;
    };
  }, [finalizeRunSession]);

  // Start upbeat Subway Surfers-style BGM on first user gesture in Menu Utama
  useEffect(() => {
    const unlockAudio = () => {
      if (
        (screenRef.current === 'menu' || screenRef.current === 'playing') &&
        !soundEngine.isMuted()
      ) {
        soundEngine.ensureMusicPlaying();
      }
    };
    window.addEventListener('pointerdown', unlockAudio);
    window.addEventListener('keydown', unlockAudio);
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, []);

  // Sync 3D character skin whenever student skin changes
  useEffect(() => {
    const skin =
      CHARACTER_SKINS.find((c) => c.id === student.selectedCharacterId) ||
      CHARACTER_SKINS[0];
    engineRef.current?.setSkin(skin);
  }, [student.selectedCharacterId]);

  const beginRunNow = useCallback(
    (
      lvlOverride?: 1 | 2 | 3,
      gameOverride?: LaunchedGameSession,
      studentOverride?: StudentProfile
    ) => {
      const activeGame = gameOverride ?? joinedGameRef.current;
      if (!activeGame) {
        setShowJoinModal(true);
        return;
      }
      if (studentOverride) {
        studentRef.current = studentOverride;
      }
      if (advanceTimerRef.current) {
        clearTimeout(advanceTimerRef.current);
        advanceTimerRef.current = null;
      }
      const lvl = lvlOverride ?? selectedLevel;
      const gs = normalizeGameSettings(
        activeGame.gameSettings,
        activeGame.questions.length || 5
      );
      const freshQuestions = pickRunQuestions(
        activeGame.questions.length > 0 ? activeGame.questions : null,
        gs.questionCount
      );

      runSessionIdRef.current = `run_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      runStartTimeRef.current = performance.now();
      runCorrectRef.current = 0;
      runWrongRef.current = 0;
      runAnsweredRef.current = 0;
      runQuestionTimeLimitRef.current = gs.questionTimeLimitSeconds;

      setCrashNotice(false);
      setJoinGateNotice('');
      setShowJoinModal(false);
      setRunQuestions(freshQuestions);
      setQIndex(0);
      setQuestionActive(false);
      setRunQuestionTimeLimit(gs.questionTimeLimitSeconds);
      setTimeLeft(gs.questionTimeLimitSeconds);
      setGameTimeLeft(gs.gameDurationSeconds > 0 ? gs.gameDurationSeconds : null);
      setRunEndedByTimer(false);
      setAnswerSubmission(null);
      setTimedOut(false);
      setRunCorrect(0);
      setRunWrong(0);
      setModal('none');
      setScreen('playing');
      soundEngine.startMusic();
      engineRef.current?.startRun(lvl, {
        totalGates: freshQuestions.length,
        gateIntervalMinSeconds: gs.gateIntervalMinSeconds,
        gateIntervalMaxSeconds: gs.gateIntervalMaxSeconds,
      });
    },
    [selectedLevel]
  );

  const startGame = useCallback(
    async (lvlOverride?: 1 | 2 | 3) => {
      const lvl = lvlOverride ?? selectedLevel;
      const currentRoom = joinedGameRef.current;
      if (!currentRoom) {
        setPendingStartLevel(lvl);
        setShowJoinModal(true);
        return;
      }

      const check = await lookupGameByCode(
        currentRoom.code,
        currentRoom.shareToken
      );
      if (!check.valid || !check.game) {
        clearJoinedGame();
        setJoinedGame(null);
        setJoinGateNotice(
          check.error ||
            'Sesi permainan telah ditutup guru. Masukkan kode unik baru.'
        );
        setPendingStartLevel(lvl);
        setShowJoinModal(true);
        return;
      }

      let syncedGame = check.game;
      let activeStu = studentRef.current;
      if (!syncedGame.joinedStudentIds?.includes(activeStu.id)) {
        const joinedRes = await joinGameWithCode(
          syncedGame.code,
          activeStu,
          syncedGame.shareToken
        );
        if (joinedRes.ok && joinedRes.game) {
          syncedGame = joinedRes.game;
        }
        if (joinedRes.student) {
          activeStu = joinedRes.student;
          setStudent(activeStu);
        }
      }

      saveJoinedGame(syncedGame);
      setJoinedGame(syncedGame);
      joinedGameRef.current = syncedGame;
      beginRunNow(lvl, syncedGame, activeStu);
    },
    [beginRunNow, selectedLevel]
  );

  const scheduleQuestionCloseOrVictory = useCallback(() => {
    if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    advanceTimerRef.current = window.setTimeout(() => {
      advanceTimerRef.current = null;
      if (screenRef.current !== 'playing') return;

      setQuestionActive(false);
      setAnswerSubmission(null);
      setTimedOut(false);

      const isFinalQuestion =
        qIndexRef.current + 1 >= runQuestionsRef.current.length;
      if (isFinalQuestion) {
        soundEngine.stopMusic();
        engineRef.current?.finishVictory();
        finalizeRunSession(hudRef.current, false);
        setScreen('victory');
      } else {
        engineRef.current?.resume();
        soundEngine.resumeMusic();
      }
    }, 1450);
  }, [finalizeRunSession]);

  const handleAnswerQuestion = useCallback(
    (payload: SubmittedAnswerPayload) => {
      if (screenRef.current !== 'playing' || !questionActiveRef.current) return;
      if (answerSubmission !== null || timedOut) return;

      const currentQ = runQuestionsRef.current[qIndexRef.current];
      if (!currentQ) return;

      const isCorrect = evaluateQuestionAnswer(currentQ, payload);
      setAnswerSubmission({ payload, isCorrect });
      runAnsweredRef.current += 1;

      if (isCorrect) {
        soundEngine.playCorrect();
        runCorrectRef.current += 1;
        setRunCorrect(runCorrectRef.current);
        engineRef.current?.celebrateCorrectAnswer();
      } else {
        soundEngine.playWrong();
        runWrongRef.current += 1;
        setRunWrong(runWrongRef.current);
      }

      // Immediately sync progress so any answered question is recorded in Laporan Guru
      finalizeRunSession(hudRef.current, false);
      scheduleQuestionCloseOrVictory();
    },
    [answerSubmission, finalizeRunSession, scheduleQuestionCloseOrVictory, timedOut]
  );

  // Countdown timer per gate question while running
  useEffect(() => {
    if (
      screen !== 'playing' ||
      !questionActive ||
      answerSubmission !== null ||
      timedOut
    ) {
      return;
    }

    const interval = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 0.1) {
          window.clearInterval(interval);
          setTimedOut(true);
          runAnsweredRef.current += 1;
          runWrongRef.current += 1;
          setRunWrong(runWrongRef.current);
          soundEngine.playWrong();
          finalizeRunSession(hudRef.current, false);
          scheduleQuestionCloseOrVictory();
          return 0;
        }
        return Math.max(0, Number((prev - 0.1).toFixed(1)));
      });
    }, 100);

    return () => window.clearInterval(interval);
  }, [
    screen,
    questionActive,
    qIndex,
    answerSubmission,
    timedOut,
    finalizeRunSession,
    scheduleQuestionCloseOrVictory,
  ]);

  // Optional total game duration countdown (pauses while answering a question or paused)
  useEffect(() => {
    if (
      screen !== 'playing' ||
      questionActive ||
      gameTimeLeft === null ||
      gameTimeLeft <= 0
    ) {
      return;
    }

    const timer = window.setInterval(() => {
      setGameTimeLeft((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          window.clearInterval(timer);
          soundEngine.stopMusic();
          engineRef.current?.finishVictory();
          finalizeRunSession(hudRef.current, false);
          setRunEndedByTimer(true);
          setScreen('victory');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [screen, questionActive, gameTimeLeft, finalizeRunSession]);

  const handlePause = useCallback(() => {
    if (screenRef.current === 'playing') {
      engineRef.current?.pause();
      soundEngine.pauseMusic();
      setScreen('paused');
    }
  }, []);

  const handleResume = useCallback(() => {
    if (screenRef.current === 'paused') {
      if (!questionActiveRef.current) {
        engineRef.current?.resume();
        soundEngine.resumeMusic();
      }
      setScreen('playing');
    }
  }, []);

  const handleReturnToMenu = useCallback(() => {
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    setQuestionActive(false);
    setGameTimeLeft(null);
    setRunEndedByTimer(false);
    if (screenRef.current === 'playing' || screenRef.current === 'paused') {
      finalizeRunSession(hudRef.current, false);
    }
    engineRef.current?.setModeMenu();
    setModal('none');
    setScreen('menu');
    soundEngine.resumeMusic();
  }, [finalizeRunSession]);

  const handleOpenKunciMateri = useCallback(() => {
    if (screenRef.current === 'playing') {
      engineRef.current?.pause();
      soundEngine.pauseMusic();
      setScreen('paused');
    }
    setModal('kunci_materi');
  }, []);

  const handleCloseKunciMateri = useCallback(() => {
    setModal('none');
    if (screenRef.current === 'paused') {
      if (!questionActiveRef.current) {
        engineRef.current?.resume();
        soundEngine.resumeMusic();
      }
      setScreen('playing');
    }
  }, []);

  const handleSelectOrUnlockCharacter = useCallback((skin: CharacterSkin) => {
    const stu = studentRef.current;
    if (stu.unlockedCharacterIds.includes(skin.id)) {
      const updated = updateStudentProfile({
        ...stu,
        selectedCharacterId: skin.id,
      });
      studentRef.current = updated;
      setStudent(updated);
      soundEngine.playPowerUp();
      void syncSessionToServer(updated);
    } else if (stu.totalCoins >= skin.cost) {
      const updated = updateStudentProfile({
        ...stu,
        totalCoins: stu.totalCoins - skin.cost,
        unlockedCharacterIds: [...stu.unlockedCharacterIds, skin.id],
        selectedCharacterId: skin.id,
      });
      studentRef.current = updated;
      setStudent(updated);
      soundEngine.playGateOpen();
      void syncSessionToServer(updated);
    }
  }, []);

  const handleTeacherLoggedOut = useCallback(() => {
    setTeacherContent(resetTeacherContent());
  }, []);

  const handleRoomUnlocked = useCallback((game: LaunchedGameSession) => {
    setJoinedGame(game);
    joinedGameRef.current = game;
    setJoinGateNotice('');
  }, []);

  const handleSelectTopicLearned = useCallback((id: number) => {
    const updated = markMaterialLearned(studentRef.current, id);
    studentRef.current = updated;
    setStudent(updated);
    void syncSessionToServer(updated);
  }, []);

  const activeTeacherMaterial: TeacherMaterialConfig | undefined = useMemo(() => {
    if (joinedGame) {
      return {
        enabled: true,
        topicTitle: joinedGame.title,
        materialText: joinedGame.materialText,
        summary: joinedGame.summary,
        keyFacts: joinedGame.keyFacts,
        example: joinedGame.example,
        questions: joinedGame.questions,
        gameSettings: joinedGame.gameSettings,
        updatedAt: joinedGame.createdAt,
      };
    }
    if (
      teacherContent.enabled ||
      teacherContent.questions.length > 0 ||
      Boolean(teacherContent.materialText.trim()) ||
      Boolean(teacherContent.topicTitle.trim())
    ) {
      return teacherContent;
    }
    return undefined;
  }, [joinedGame, teacherContent]);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim()) return;
    const stu = createOrSelectStudent(nameInput, kelasInput, true);
    studentRef.current = stu;
    setStudent(stu);
    setAllStudents(loadAllStudents());
    setEditingProfile(false);
    void syncSessionToServer(stu);
  };

  const handleSwitchExistingStudent = (id: string) => {
    const stu = setActiveStudentById(id);
    studentRef.current = stu;
    setStudent(stu);
    setNameInput(stu.profileConfirmed ? stu.name : '');
    setKelasInput(stu.kelas);
    setSelectedLevel(stu.lastLevel);
    setEditingProfile(false);
  };

  const handleDeleteStudentProfile = (id: string) => {
    const remaining = deleteStudentById(id);
    const active = getActiveStudent();
    studentRef.current = active;
    setStudent(active);
    setAllStudents(remaining);
    setNameInput(active.profileConfirmed ? active.name : '');
    setKelasInput(active.kelas);
    setSelectedLevel(active.lastLevel);
  };

  const handleToggleMute = () => {
    const m = soundEngine.toggleMute();
    setMuted(m);
    if (!m && (screenRef.current === 'menu' || screenRef.current === 'playing')) {
      soundEngine.ensureMusicPlaying();
    }
  };

  // Global keyboard controls (Arrows/WASD movement, Hold Space to Sprint, 1/2/3/4 answer)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (showJoinModalRef.current) {
        if (e.key === 'Escape') {
          setShowJoinModal(false);
        }
        return;
      }

      if (modalRef.current !== 'none') {
        if (e.key === 'Escape' && modalRef.current === 'kunci_materi') {
          handleCloseKunciMateri();
        }
        return;
      }

      if (screenRef.current === 'menu') {
        if (e.code === 'Space' || e.key === 'Enter') {
          e.preventDefault();
          startGame();
        }
        return;
      }

      if (screenRef.current === 'playing') {
        if (!questionActiveRef.current) {
          if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
            e.preventDefault();
            engineRef.current?.moveLeft();
          } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
            e.preventDefault();
            engineRef.current?.moveRight();
          } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
            e.preventDefault();
            engineRef.current?.triggerJump();
          } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
            e.preventDefault();
            engineRef.current?.triggerSlide();
          } else if (e.code === 'Space') {
            e.preventDefault();
            engineRef.current?.setBoost(true);
          }
        }
        if (questionActiveRef.current) {
          const activeQ = runQuestionsRef.current[qIndexRef.current];
          const qType = getQuestionType(activeQ);
          if (qType === 'multiple_choice') {
            if (e.key === '1') {
              handleAnswerQuestion({ selectedOption: 0 });
            } else if (e.key === '2') {
              handleAnswerQuestion({ selectedOption: 1 });
            } else if (e.key === '3') {
              handleAnswerQuestion({ selectedOption: 2 });
            } else if (e.key === '4') {
              handleAnswerQuestion({ selectedOption: 3 });
            }
          } else if (qType === 'true_false') {
            if (e.key === '1') {
              handleAnswerQuestion({ selectedOption: 0 });
            } else if (e.key === '2') {
              handleAnswerQuestion({ selectedOption: 1 });
            }
          }
        }
        if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
          e.preventDefault();
          handlePause();
        }
        return;
      }

      if (screenRef.current === 'paused') {
        if (
          e.key === 'Escape' ||
          e.key === 'p' ||
          e.key === 'P' ||
          e.code === 'Space'
        ) {
          e.preventDefault();
          handleResume();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        engineRef.current?.setBoost(false);
      }
    };

    const onBlur = () => {
      engineRef.current?.setBoost(false);
      if (screenRef.current === 'playing') {
        handlePause();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [
    handleAnswerQuestion,
    handleCloseKunciMateri,
    handlePause,
    handleResume,
    startGame,
  ]);

  const currentQuestion = runQuestions[qIndex] || runQuestions[0];

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-slate-950">
      {/* Isolated WebGL 3D Viewport */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {/* Obstacle Crash / 3-Lives Vignette Flash */}
      {hitAlert && (
        <div
          className={`pointer-events-none absolute inset-0 z-20 border-8 flex items-center justify-center ${
            hitAlert.fatal
              ? 'border-rose-500/90 bg-rose-500/25'
              : 'border-amber-400/90 bg-amber-500/20'
          }`}
        >
          <div
            className={`px-6 py-3 rounded-2xl bg-slate-950/90 border-2 font-display text-lg sm:text-2xl font-bold shadow-2xl text-center ${
              hitAlert.fatal
                ? 'border-rose-400 text-rose-200'
                : 'border-amber-400 text-amber-200'
            }`}
          >
            {hitAlert.message}
          </div>
        </div>
      )}

      {/* ==================== MENU UTAMA (ANIMATED ARCADE STYLE) ==================== */}
      {screen === 'menu' && (
        <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-3 sm:p-5">
          {/* Foreground Swaying Green Leaves Framing Bottom Corners */}
          <svg
            viewBox="0 0 180 140"
            className="pointer-events-none fixed bottom-0 left-0 w-28 sm:w-44 h-auto z-20 animate-br-leaf-left opacity-95"
            aria-hidden="true"
          >
            <path d="M-10,145 C10,75 65,45 120,65 C75,95 45,120 15,145 Z" fill="#16a34a" />
            <path d="M-5,145 C25,95 85,82 145,108 C92,122 50,136 25,145 Z" fill="#22c55e" />
            <path d="M-15,120 C5,45 45,10 88,22 C52,55 28,90 5,130 Z" fill="#4ade80" />
          </svg>
          <svg
            viewBox="0 0 180 140"
            className="pointer-events-none fixed bottom-0 right-0 w-28 sm:w-44 h-auto z-20 animate-br-leaf-right opacity-95"
            aria-hidden="true"
          >
            <path d="M190,145 C170,75 115,45 60,65 C105,95 135,120 165,145 Z" fill="#16a34a" />
            <path d="M185,145 C155,95 95,82 35,108 C88,122 130,136 155,145 Z" fill="#22c55e" />
            <path d="M195,120 C175,45 135,10 92,22 C128,55 152,90 175,130 Z" fill="#4ade80" />
          </svg>

          {/* Top Row: Animated Emblem Left + Glossy Profile & Controls Right */}
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="pointer-events-auto max-w-[300px] sm:max-w-[430px] animate-br-float">
              <StudentRunnerLogo className="w-full h-auto drop-shadow-2xl" />
            </div>

            <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-2 sm:gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setEditingProfile((v) => !v)}
                className="px-3.5 py-1.5 rounded-full bg-gradient-to-b from-sky-500 via-blue-600 to-blue-800 border-2 border-sky-300/85 text-left flex items-center gap-2.5 cursor-pointer shadow-[0_4px_0_#1e3a8a,0_8px_18px_rgba(15,23,42,0.4)] hover:scale-[1.03] active:translate-y-0.5 transition-transform"
              >
                <div className="w-8 h-8 rounded-full bg-gradient-to-b from-sky-300 to-blue-700 border-2 border-white/80 flex items-center justify-center shrink-0">
                  <User className="w-4 h-4 text-white" />
                </div>
                <div>
                  <div className="text-xs font-extrabold text-white leading-tight drop-shadow">
                    {student.name}
                  </div>
                  <div className="text-[11px] text-sky-100 font-bold">
                    Kelas {student.kelas} · {student.totalCoins} Koin
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setModal('guru')}
                className="px-4 py-2 rounded-full bg-gradient-to-b from-yellow-300 via-amber-400 to-orange-500 border-2 border-yellow-100 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-[0_4px_0_#b45309,0_8px_18px_rgba(15,23,42,0.35)] hover:scale-[1.03] active:translate-y-0.5 transition-transform"
              >
                <Users className="w-4 h-4" />
                <span className="hidden sm:inline">Dashboard Guru</span>
              </button>

              <button
                type="button"
                onClick={handleToggleMute}
                aria-label="Toggle Audio"
                className="w-10 h-10 rounded-full bg-gradient-to-b from-sky-400 via-blue-600 to-blue-800 border-2 border-sky-200 text-white flex items-center justify-center cursor-pointer shadow-[0_4px_0_#1e3a8a,0_8px_18px_rgba(15,23,42,0.35)] hover:scale-105 active:translate-y-0.5 transition-transform"
              >
                {muted ? (
                  <VolumeX className="w-4 h-4 text-rose-200" />
                ) : (
                  <Volume2 className="w-4 h-4 text-white" />
                )}
              </button>
            </div>
          </div>

          {/* Crash-to-start Alert Banner */}
          {crashNotice && (
            <div className="mx-auto px-5 py-2.5 rounded-full bg-rose-950/95 border-2 border-rose-400 text-rose-100 text-xs sm:text-sm font-bold flex items-center gap-2 shadow-2xl">
              <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
              <span>
                3 Nyawa habis dan kamu tertangkap guru! Posisi dikembalikan ke
                Start. Tekan Spasi atau Mulai Bermain untuk mencoba lagi!
              </span>
            </div>
          )}

          {/* Student Profile Editor Popover */}
          {editingProfile && (
            <div className="pointer-events-auto self-end w-full max-w-sm rounded-2xl bg-slate-900/95 border-2 border-sky-400/50 p-4 shadow-2xl space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">
                  Identitas Pemain (Siswa)
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingProfile(false)}
                  className="text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  Tutup
                </button>
              </div>
              <form onSubmit={handleSaveProfile} className="space-y-2">
                <input
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="Nama Lengkap Siswa"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-sm text-white"
                  required
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={kelasInput}
                    onChange={(e) => setKelasInput(e.target.value)}
                    placeholder="Kelas (cth: VII-A)"
                    className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-sm text-white"
                    required
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold cursor-pointer"
                  >
                    Simpan / Buat
                  </button>
                </div>
              </form>
              {allStudents.length > 0 && (
                <div className="pt-2 border-t border-white/10">
                  <div className="text-[11px] text-slate-400 mb-1.5 flex items-center justify-between">
                    <span>Daftar nama siswa tersimpan:</span>
                    <span className="text-[10px] text-slate-500">
                      Klik ikon sampah untuk hapus
                    </span>
                  </div>
                  <div className="max-h-32 overflow-y-auto custom-scroll space-y-1">
                    {allStudents.map((s) => (
                      <div
                        key={s.id}
                        className={`flex items-center gap-1.5 rounded-lg pr-1 ${
                          s.id === student.id
                            ? 'bg-sky-500/25 text-sky-200 font-bold'
                            : 'bg-slate-800/70 hover:bg-slate-800 text-slate-300'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSwitchExistingStudent(s.id)}
                          className="flex-1 text-left px-2.5 py-1.5 text-xs flex justify-between items-center cursor-pointer min-w-0"
                        >
                          <span className="truncate">
                            {s.name} ({s.kelas})
                          </span>
                          <span className="font-mono-num text-[11px] shrink-0 ml-2">
                            {s.completedRuns}x tuntas
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteStudentProfile(s.id);
                          }}
                          title={`Hapus nama ${s.name}`}
                          aria-label={`Hapus nama ${s.name}`}
                          className="p-1.5 rounded-md hover:bg-rose-500/25 text-slate-400 hover:text-rose-400 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Bottom Glossy Arcade Menu Dock (Matching Reference Illustration) */}
          <div className="pointer-events-auto mx-auto w-full max-w-4xl space-y-2 relative z-30">
            {/* Quizizz-style Join Gate Status Pill (Locked Until Teacher Unique Code Verified) */}
            {joinGateNotice && (
              <div className="mx-auto w-fit max-w-full px-4 py-1.5 rounded-full bg-rose-950/90 border border-rose-400/70 text-rose-100 text-xs font-bold flex items-center gap-2 shadow-lg">
                <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                <span>{joinGateNotice}</span>
              </div>
            )}

            {joinedGame ? (
              <div className="mx-auto w-fit max-w-full px-4 py-1.5 rounded-full bg-slate-950/85 border border-emerald-400/60 text-white text-xs font-bold flex flex-wrap items-center justify-center gap-2 shadow-lg">
                <KeyRound className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="truncate">
                  Ruang Aktif:{' '}
                  <strong className="text-amber-300">{joinedGame.title}</strong>{' '}
                  · Kode Unik{' '}
                  <strong className="font-mono-num text-emerald-300">
                    {joinedGame.code}
                  </strong>{' '}
                  (
                  {
                    normalizeGameSettings(
                      joinedGame.gameSettings,
                      joinedGame.questions.length || 5
                    ).questionCount
                  }{' '}
                  Soal)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setInitialJoinCode('');
                    setShowJoinModal(true);
                  }}
                  className="px-2.5 py-0.5 rounded-full bg-sky-500/25 hover:bg-sky-500/40 border border-sky-300/50 text-sky-200 text-[11px] font-extrabold cursor-pointer"
                >
                  Ganti Kode
                </button>
              </div>
            ) : (
              <div className="mx-auto w-fit max-w-full px-4 py-1.5 rounded-full bg-slate-950/85 border border-amber-400/70 text-amber-100 text-xs font-bold flex flex-wrap items-center justify-center gap-2 shadow-lg">
                <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>
                  Terkunci: Wajib masukkan Kode Unik dari Guru untuk Bermain
                </span>
                <button
                  type="button"
                  onClick={() => setShowJoinModal(true)}
                  className="px-3 py-0.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-extrabold cursor-pointer"
                >
                  Masukkan Kode Unik
                </button>
              </div>
            )}

            {/* Level Selector Tabs with Crown on Active Level */}
            <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-2.5">
              {([1, 2, 3] as const).map((lvl) => {
                const cfg = LEVEL_CONFIGS[lvl];
                const selected = selectedLevel === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setSelectedLevel(lvl)}
                    className={`relative px-4 py-1.5 rounded-full border-2 font-display text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer transition-transform hover:scale-105 active:translate-y-0.5 ${
                      selected
                        ? 'bg-gradient-to-b from-yellow-200 via-amber-400 to-orange-500 border-yellow-100 text-slate-950 shadow-[0_4px_0_#b45309,0_6px_14px_rgba(0,0,0,0.3)]'
                        : 'bg-gradient-to-b from-blue-500 via-blue-700 to-blue-900 border-sky-300/80 text-white shadow-[0_4px_0_#172554,0_6px_14px_rgba(0,0,0,0.28)]'
                    }`}
                  >
                    {selected && (
                      <Crown className="w-4 h-4 text-amber-500 fill-yellow-300 -mt-5 -ml-2 rotate-[-15deg] drop-shadow" />
                    )}
                    {selected ? (
                      <Trophy className="w-3.5 h-3.5 text-slate-950" />
                    ) : (
                      <ShieldCheck className="w-3.5 h-3.5 text-sky-200" />
                    )}
                    <span>{cfg.name}</span>
                  </button>
                );
              })}
            </div>

            {/* Main Glossy Blue-Gold Frame */}
            <div className="relative">
              {/* Decorative Twinkling Stars on Frame Edges */}
              <Star className="hidden sm:block w-6 h-6 text-yellow-300 fill-yellow-300 absolute -right-2.5 top-1/2 -translate-y-1/2 z-20 animate-br-twinkle drop-shadow-md pointer-events-none" />
              <Star className="hidden sm:block w-5 h-5 text-amber-300 fill-amber-300 absolute -left-2.5 top-1/2 -translate-y-1/2 z-20 animate-br-twinkle drop-shadow-md pointer-events-none" />

              <div className="rounded-[28px] bg-gradient-to-b from-blue-500 via-blue-700 to-blue-950 border-[3px] border-amber-300 p-2.5 sm:p-3 shadow-[0_8px_0_#172554,0_16px_32px_rgba(15,23,42,0.5)] space-y-2.5">
                {/* Primary Row: MULAI BERMAIN + KUNCI MATERI */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => startGame()}
                    className="sm:flex-[2.2] relative overflow-hidden py-2.5 sm:py-3 px-5 rounded-full bg-gradient-to-b from-yellow-300 via-amber-400 to-orange-500 border-2 border-yellow-100 text-slate-950 font-display font-bold text-lg sm:text-xl flex flex-wrap items-center justify-center gap-2.5 shadow-[0_5px_0_#b45309] hover:brightness-105 active:translate-y-1 transition-all cursor-pointer"
                  >
                    <span className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-white/35 animate-br-shine" />
                    <span className="w-8 h-8 rounded-full bg-white border-2 border-amber-600 flex items-center justify-center shadow-sm">
                      <Play className="w-4 h-4 fill-orange-500 text-orange-500 ml-0.5" />
                    </span>
                    <span className="tracking-wide">MULAI BERMAIN</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setModal('kunci_materi')}
                    className="sm:flex-1 relative py-2.5 sm:py-3 px-5 rounded-full bg-gradient-to-b from-sky-300 via-sky-500 to-blue-700 border-2 border-sky-100 text-white font-display font-bold text-base sm:text-lg flex items-center justify-center gap-2 shadow-[0_5px_0_#1e3a8a] hover:brightness-105 active:translate-y-1 transition-all cursor-pointer"
                  >
                    {/* Cute Red Bookmark Ribbon Accent */}
                    <span className="pointer-events-none absolute -top-1 right-6 w-3.5 h-5 bg-rose-500 rounded-b-sm border border-rose-200 shadow" />
                    <BookOpen className="w-5 h-5 text-white drop-shadow" />
                    <span className="drop-shadow">KUNCI MATERI</span>
                  </button>
                </div>

                {/* Secondary Row: 4 Glossy Feature Pills */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => setModal('petunjuk')}
                    className="py-2 px-3 rounded-full bg-gradient-to-b from-blue-500 via-blue-600 to-blue-800 border-2 border-sky-300/80 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-[0_4px_0_#172554] hover:-translate-y-0.5 hover:brightness-110 active:translate-y-0.5 transition-all cursor-pointer"
                  >
                    <span className="w-6 h-6 rounded-full bg-cyan-400 text-slate-950 flex items-center justify-center shrink-0">
                      <HelpCircle className="w-4 h-4" />
                    </span>
                    <span className="truncate">PETUNJUK PERMAINAN</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setModal('progres')}
                    className="py-2 px-3 rounded-full bg-gradient-to-b from-blue-500 via-blue-600 to-blue-800 border-2 border-sky-300/80 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-[0_4px_0_#172554] hover:-translate-y-0.5 hover:brightness-110 active:translate-y-0.5 transition-all cursor-pointer"
                  >
                    <span className="w-6 h-6 rounded-full bg-sky-300 text-slate-950 flex items-center justify-center shrink-0">
                      <BarChart3 className="w-4 h-4" />
                    </span>
                    <span className="truncate">PROGRAM BELAJAR</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setModal('nilai')}
                    className="py-2 px-3 rounded-full bg-gradient-to-b from-blue-500 via-blue-600 to-blue-800 border-2 border-sky-300/80 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-[0_4px_0_#172554] hover:-translate-y-0.5 hover:brightness-110 active:translate-y-0.5 transition-all cursor-pointer"
                  >
                    <span className="w-6 h-6 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shrink-0">
                      <Trophy className="w-3.5 h-3.5" />
                    </span>
                    <span className="truncate">
                      NILAI SAYA ({calculateQuizGrade(student)})
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setModal('karakter')}
                    className="py-2 px-3 rounded-full bg-gradient-to-b from-blue-500 via-blue-600 to-blue-800 border-2 border-sky-300/80 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-[0_4px_0_#172554] hover:-translate-y-0.5 hover:brightness-110 active:translate-y-0.5 transition-all cursor-pointer"
                  >
                    <span className="w-6 h-6 rounded-full bg-fuchsia-400 text-slate-950 flex items-center justify-center shrink-0">
                      <Sparkles className="w-3.5 h-3.5" />
                    </span>
                    <span className="truncate">PILIH KARAKTER</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Bottom Control Hint Capsule */}
            <div className="text-center text-[11px] sm:text-xs font-bold text-white bg-gradient-to-b from-blue-800 to-slate-950 rounded-full py-1.5 px-4 w-fit mx-auto border border-sky-300/60 shadow-lg">
              ← → : Pindah Jalur · ↑ : Lompat · ↓ : Meluncur · Tahan Spasi /
              Layar : Ngebut · 1-4 : Jawab Soal
            </div>
          </div>
        </div>
      )}

      {/* ==================== GAMEPLAY HUD & LIVE 5-QUESTION QUIZ ==================== */}
      {(screen === 'playing' || screen === 'paused') && (
        <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-2.5 sm:p-4">
          {/* Top Row: Stats Left + Controls Right */}
          <div className="space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2.5 bg-slate-950/88 border border-white/15 rounded-xl px-3 py-1.5 shadow-lg">
                  <div className="pr-2 border-r border-white/15">
                    <div className="text-[10px] uppercase text-slate-400 leading-none">
                      Skor
                    </div>
                    <div className="font-mono-num text-sm sm:text-base font-bold text-white">
                      {hud.score}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 pr-2 border-r border-white/15">
                    <Coins className="w-4 h-4 text-amber-400" />
                    <span className="font-mono-num text-sm sm:text-base font-bold text-amber-300">
                      {hud.runCoins}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 pr-2 border-r border-white/15">
                    {Array.from({ length: hud.maxLives }).map((_, idx) => {
                      const alive = idx < hud.lives;
                      return (
                        <Heart
                          key={idx}
                          className={`w-4 h-4 transition-transform ${
                            alive
                              ? 'text-rose-500 fill-rose-500 drop-shadow'
                              : 'text-slate-600'
                          }`}
                        />
                      );
                    })}
                  </div>
                  <div className="text-xs font-bold text-emerald-300 font-mono-num">
                    {runCorrect}/{runQuestions.length} Benar
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {hud.boosting && (
                    <div className="px-2.5 py-1 rounded-lg bg-amber-400 text-slate-950 text-xs font-extrabold flex items-center gap-1 shadow">
                      <Zap className="w-3.5 h-3.5 fill-slate-950" />
                      NGEBUT! +60%
                    </div>
                  )}
                  {hud.powerUps.magnetTime > 0 && (
                    <div className="px-2.5 py-1 rounded-lg bg-rose-950/90 border border-rose-400/50 text-rose-200 text-xs font-bold flex items-center gap-1 font-mono-num">
                      <Magnet className="w-3.5 h-3.5 text-rose-400" />
                      {hud.powerUps.magnetTime}d
                    </div>
                  )}
                  {hud.powerUps.doubleScoreTime > 0 && (
                    <div className="px-2.5 py-1 rounded-lg bg-purple-950/90 border border-purple-400/50 text-purple-200 text-xs font-bold flex items-center gap-1 font-mono-num">
                      <Zap className="w-3.5 h-3.5 text-purple-400" />
                      2x · {hud.powerUps.doubleScoreTime}d
                    </div>
                  )}
                </div>
              </div>

              {/* Gate Spacing & Total Time Countdown Pills */}
              <div className="hidden md:flex items-center gap-2">
                <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-950/88 border border-sky-400/40 shadow-lg text-xs font-bold text-sky-200">
                  <Flag className="w-4 h-4 text-amber-400" />
                  {hud.nextGateNumber <= hud.totalGates ? (
                    <span>
                      Gerbang {hud.nextGateNumber}/{hud.totalGates} dalam{' '}
                      <span className="font-mono-num text-amber-300">
                        {formatGateCountdown(hud.secondsToNextGate)}
                      </span>
                    </span>
                  ) : (
                    <span className="text-emerald-300">
                      Semua Gerbang ({hud.totalGates}/{hud.totalGates}) Terlewati!
                    </span>
                  )}
                </div>

                {gameTimeLeft !== null && (
                  <div
                    className={`flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-950/88 border shadow-lg text-xs font-bold ${
                      gameTimeLeft <= 15
                        ? 'border-rose-400/70 text-rose-300'
                        : 'border-amber-400/50 text-amber-200'
                    }`}
                  >
                    <Timer className="w-4 h-4" />
                    <span>Sisa Main:</span>
                    <span className="font-mono-num">
                      {formatGateCountdown(gameTimeLeft)}
                    </span>
                  </div>
                )}
              </div>

              <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={handleOpenKunciMateri}
                  className="px-3 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 shadow-lg cursor-pointer"
                >
                  <BookOpen className="w-4 h-4" />
                  <span className="hidden sm:inline">KUNCI MATERI</span>
                </button>

                <button
                  type="button"
                  onClick={handlePause}
                  aria-label="Pause"
                  className="p-2 rounded-xl bg-slate-950/85 hover:bg-slate-900 border border-white/20 text-white shadow-lg cursor-pointer"
                >
                  <Pause className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={handleToggleMute}
                  aria-label="Mute"
                  className="p-2 rounded-xl bg-slate-950/85 hover:bg-slate-900 border border-white/20 text-white shadow-lg cursor-pointer"
                >
                  {muted ? (
                    <VolumeX className="w-4 h-4 text-rose-400" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-emerald-400" />
                  )}
                </button>
              </div>
            </div>

            {/* Mobile Gate & Timer Countdown Pills */}
            <div className="md:hidden flex flex-wrap justify-center gap-1.5">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-950/85 border border-sky-400/40 text-[11px] font-bold text-sky-200">
                <Timer className="w-3.5 h-3.5 text-amber-400" />
                {hud.nextGateNumber <= hud.totalGates ? (
                  <span>
                    Gerbang {hud.nextGateNumber}/{hud.totalGates}:{' '}
                    <span className="font-mono-num text-amber-300">
                      {formatGateCountdown(hud.secondsToNextGate)}
                    </span>
                  </span>
                ) : (
                  <span className="text-emerald-300">
                    Gerbang {hud.totalGates}/{hud.totalGates} Terlewati!
                  </span>
                )}
              </div>
              {gameTimeLeft !== null && (
                <div
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-950/85 border text-[11px] font-bold ${
                    gameTimeLeft <= 15
                      ? 'border-rose-400/70 text-rose-300'
                      : 'border-amber-400/50 text-amber-200'
                  }`}
                >
                  <Timer className="w-3.5 h-3.5" />
                  <span className="font-mono-num">
                    {formatGateCountdown(gameTimeLeft)}
                  </span>
                </div>
              )}
            </div>

            {/* Live Running Question Card (Triggered Only When Passing Each Gate!) */}
            {screen === 'playing' && questionActive && currentQuestion && (
              <LiveQuizOverlay
                question={currentQuestion}
                questionIndex={qIndex}
                totalQuestions={runQuestions.length}
                timeLeft={timeLeft}
                timeLimitSeconds={runQuestionTimeLimit}
                answerSubmission={answerSubmission}
                timedOut={timedOut}
                onAnswer={handleAnswerQuestion}
              />
            )}
          </div>

          {/* Mobile Touch Controls + Desktop Boost Hint */}
          {screen === 'playing' && !questionActive && (
            <>
              <div className="hidden md:flex justify-center pb-1">
                <div className="px-3.5 py-1 rounded-full bg-slate-950/70 border border-white/15 text-[11px] font-bold text-slate-200">
                  Tahan <span className="text-amber-300">SPASI</span> untuk
                  Ngebut · <span className="text-sky-300">← → ↑ ↓</span> untuk
                  Menghindar
                </div>
              </div>
              <div className="md:hidden pointer-events-auto flex items-end justify-between gap-2 pb-1">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.moveLeft()}
                    className="w-12 h-12 rounded-xl bg-slate-950/75 border border-white/20 flex items-center justify-center text-white active:bg-sky-500"
                  >
                    <ArrowLeft className="w-6 h-6" />
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.moveRight()}
                    className="w-12 h-12 rounded-xl bg-slate-950/75 border border-white/20 flex items-center justify-center text-white active:bg-sky-500"
                  >
                    <ArrowRight className="w-6 h-6" />
                  </button>
                </div>

                <button
                  type="button"
                  onPointerDown={() => engineRef.current?.setBoost(true)}
                  onPointerUp={() => engineRef.current?.setBoost(false)}
                  onPointerLeave={() => engineRef.current?.setBoost(false)}
                  onPointerCancel={() => engineRef.current?.setBoost(false)}
                  className={`px-3.5 h-12 rounded-xl border-2 font-extrabold text-xs flex items-center gap-1 select-none touch-none transition-colors ${
                    hud.boosting
                      ? 'bg-amber-400 border-yellow-100 text-slate-950'
                      : 'bg-slate-950/80 border-amber-400/60 text-amber-300'
                  }`}
                >
                  <Zap className="w-4 h-4" />
                  TAHAN NGEBUT
                </button>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.triggerSlide()}
                    className="w-12 h-12 rounded-xl bg-slate-950/75 border border-white/20 flex items-center justify-center text-white active:bg-amber-500"
                  >
                    <ArrowDown className="w-6 h-6" />
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.triggerJump()}
                    className="w-12 h-12 rounded-xl bg-slate-950/75 border border-white/20 flex items-center justify-center text-white active:bg-emerald-500"
                  >
                    <ArrowUp className="w-6 h-6" />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ==================== PAUSE MODAL ==================== */}
      {screen === 'paused' && modal === 'none' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-slate-900 p-6 text-center space-y-4 shadow-2xl">
            <div className="w-14 h-14 rounded-2xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center mx-auto">
              <Pause className="w-7 h-7 text-amber-300" />
            </div>
            <div>
              <h2 className="font-display text-2xl font-bold text-white">
                PERMAINAN DIJEDA
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Nyawa: {hud.lives}/{hud.maxLives} · Skor: {hud.score} · Koin:{' '}
                {hud.runCoins} · Gerbang:{' '}
                {Math.min(hud.totalGates, hud.nextGateNumber - 1)}/{hud.totalGates}
              </p>
            </div>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleResume}
                className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-slate-950" />
                Lanjutkan Bermain
              </button>
              <button
                type="button"
                onClick={handleOpenKunciMateri}
                className="w-full py-2.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <BookOpen className="w-4 h-4" />
                Buka Kunci Materi
              </button>
              <button
                type="button"
                onClick={() => startGame(hud.level)}
                className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Ulangi dari Start
              </button>
              <button
                type="button"
                onClick={handleReturnToMenu}
                className="w-full py-2.5 rounded-xl bg-slate-800/60 hover:bg-slate-800 text-slate-300 font-semibold text-sm cursor-pointer"
              >
                Kembali ke Menu Utama
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== VICTORY MODAL ==================== */}
      {screen === 'victory' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/85 p-4">
          <div className="w-full max-w-md rounded-2xl border border-amber-400/50 bg-slate-900 p-6 text-center space-y-5 shadow-2xl">
            <div className="w-20 h-20 rounded-2xl bg-amber-400/20 border-2 border-amber-400 flex items-center justify-center mx-auto">
              <GraduationCap className="w-10 h-10 text-amber-300" />
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-widest text-emerald-400">
                {runEndedByTimer
                  ? 'Waktu Permainan Telah Habis!'
                  : `${runQuestions.length} Soal Selesai Tanpa Menabrak!`}
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">
                {runEndedByTimer ? 'SESI SELESAI!' : 'TANTANGAN TUNTAS!'}
              </h2>
              <p className="text-sm text-slate-300 mt-1">
                {runEndedByTimer
                  ? `Bagus, ${student.name}! Nilai dihitung dari ${runCorrect} jawaban benar terhadap total ${runQuestions.length} soal pada sesi ini.`
                  : `Hebat, ${student.name}! Kamu berhasil menjawab ${runQuestions.length} soal sambil berlari menghindari rintangan.`}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-xl bg-slate-800 border border-white/10 p-3">
                <div className="text-xs text-slate-400">Jawaban Benar</div>
                <div className="font-mono-num text-xl font-bold text-emerald-400">
                  {runCorrect}/{runQuestions.length}
                </div>
              </div>
              <div className="rounded-xl bg-slate-800 border border-white/10 p-3">
                <div className="text-xs text-slate-400">Skor Lari</div>
                <div className="font-mono-num text-xl font-bold text-white">
                  {hud.score}
                </div>
              </div>
              <div className="rounded-xl bg-slate-800 border border-white/10 p-3">
                <div className="text-xs text-slate-400">Koin Sesi</div>
                <div className="font-mono-num text-xl font-bold text-amber-400">
                  +{hud.runCoins}
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-slate-800/70 border border-white/10 p-3 text-xs text-slate-300">
              Nilai Sesi Ini (Benar / Semua Soal):{' '}
              <span className="font-mono-num font-bold text-amber-300 text-sm">
                {Math.round(
                  (runCorrect / Math.max(1, runQuestions.length)) * 100
                )}
              </span>{' '}
              · Salah/Habis Waktu:{' '}
              <span className="font-mono-num font-bold text-rose-400">
                {runWrong}
              </span>
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => {
                  engineRef.current?.setModeMenu();
                  setScreen('menu');
                  setModal('nilai');
                }}
                className="flex-1 py-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Award className="w-4 h-4" />
                Nilai Saya
              </button>
              <button
                type="button"
                onClick={() => startGame(hud.level)}
                className="flex-1 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Main Lagi
              </button>
            </div>
            <button
              type="button"
              onClick={handleReturnToMenu}
              className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-sm cursor-pointer"
            >
              Kembali ke Menu Utama
            </button>
          </div>
        </div>
      )}

      {/* ==================== SECONDARY MODALS ==================== */}
      {modal === 'kunci_materi' && (
        <KunciMateriModal
          learnedIds={student.learnedMaterialIds}
          onSelectTopic={handleSelectTopicLearned}
          onClose={handleCloseKunciMateri}
          isFromGameplay={screen === 'paused'}
          teacherContent={activeTeacherMaterial}
          roomCode={joinedGame?.code}
        />
      )}

      {modal === 'petunjuk' && (
        <PetunjukModal onClose={() => setModal('none')} />
      )}

      {modal === 'progres' && (
        <ProgresBelajarModal
          student={student}
          teacherContent={activeTeacherMaterial}
          roomCode={joinedGame?.code}
          onClose={() => setModal('none')}
        />
      )}

      {modal === 'nilai' && (
        <NilaiSayaModal student={student} onClose={() => setModal('none')} />
      )}

      {modal === 'karakter' && (
        <PilihKarakterModal
          student={student}
          onSelectOrUnlock={handleSelectOrUnlockCharacter}
          onClose={() => setModal('none')}
        />
      )}

      {modal === 'guru' && (
        <TeacherDashboardModal
          onClose={() => setModal('none')}
          onStudentsUpdated={refreshStudentsList}
          teacherContent={teacherContent}
          onTeacherContentSaved={setTeacherContent}
          onTeacherLoggedOut={handleTeacherLoggedOut}
          onGameUpdated={(updatedGame) => {
            if (joinedGame?.code === updatedGame.code) {
              setJoinedGame(updatedGame);
            }
          }}
        />
      )}

      {/* Quizizz-style Join Gate Modal (Requires Teacher Game Code) */}
      {showJoinModal && (
        <JoinGameModal
          initialCode={initialJoinCode}
          initialToken={initialJoinToken}
          currentStudent={student}
          onRoomUnlocked={handleRoomUnlocked}
          onJoined={(game, updatedStudent) => {
            setJoinedGame(game);
            joinedGameRef.current = game;
            studentRef.current = updatedStudent;
            setStudent(updatedStudent);
            setAllStudents(loadAllStudents());
            setNameInput(updatedStudent.name);
            setKelasInput(updatedStudent.kelas);
            setShowJoinModal(false);
            setJoinGateNotice('');
            if (
              window.location.search.includes('kode=') ||
              window.location.search.includes('t=')
            ) {
              window.history.replaceState({}, '', window.location.pathname);
            }
            beginRunNow(pendingStartLevel, game, updatedStudent);
          }}
          onClose={() => setShowJoinModal(false)}
        />
      )}
    </div>
  );
}
