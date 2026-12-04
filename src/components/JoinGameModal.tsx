import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Loader2,
  Play,
  User,
  X,
} from 'lucide-react';
import {
  createOrSelectStudent,
  joinGameWithCode,
  loadAllStudents,
  lookupGameByCode,
  normalizeGameSettings,
  parseCodeAndToken,
  saveJoinedGame,
} from '../services/storage';
import { LaunchedGameSession, StudentProfile } from '../types/game';

interface JoinGameModalProps {
  initialCode?: string;
  initialToken?: string;
  currentStudent: StudentProfile;
  onRoomUnlocked?: (game: LaunchedGameSession) => void;
  onJoined: (game: LaunchedGameSession, updatedStudent: StudentProfile) => void;
  onClose: () => void;
}

export const JoinGameModal: React.FC<JoinGameModalProps> = ({
  initialCode = '',
  initialToken = '',
  currentStudent,
  onRoomUnlocked,
  onJoined,
  onClose,
}) => {
  const [codeInput, setCodeInput] = useState(initialCode);
  const [tokenInput, setTokenInput] = useState(initialToken);
  const [nameInput, setNameInput] = useState(
    currentStudent.profileConfirmed ? currentStudent.name : ''
  );
  const [kelasInput, setKelasInput] = useState(currentStudent.kelas || 'VII-A');

  const [previewGame, setPreviewGame] = useState<LaunchedGameSession | null>(
    null
  );
  const [showManualCodeForm, setShowManualCodeForm] = useState(
    !initialCode.trim() && !initialToken.trim()
  );
  const [checkingCode, setCheckingCode] = useState(false);
  const [joining, setJoining] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const onRoomUnlockedRef = useRef(onRoomUnlocked);
  onRoomUnlockedRef.current = onRoomUnlocked;

  const verifyCodeAndToken = useCallback(
    async (rawCodeOrUrl: string, explicitToken?: string) => {
      const parsed = parseCodeAndToken(rawCodeOrUrl, explicitToken);
      if (!parsed.code && !parsed.token) {
        setPreviewGame(null);
        return null;
      }
      setCheckingCode(true);
      setErrorMsg('');
      const res = await lookupGameByCode(parsed.code, parsed.token);
      setCheckingCode(false);
      if (res.valid && res.game) {
        setPreviewGame(res.game);
        setCodeInput(res.game.code);
        setShowManualCodeForm(false);
        if (res.game.shareToken || parsed.token) {
          setTokenInput(res.game.shareToken || parsed.token);
        }
        saveJoinedGame(res.game);
        onRoomUnlockedRef.current?.(res.game);
        setErrorMsg('');
        return res.game;
      } else {
        setPreviewGame(null);
        setShowManualCodeForm(true);
        setErrorMsg(
          res.error || 'Kode unik tidak valid atau sudah ditutup oleh guru.'
        );
        return null;
      }
    },
    []
  );

  // Auto-verify if URL had ?kode=XXXXXX
  useEffect(() => {
    if (!initialCode.trim() && !initialToken.trim()) return;
    verifyCodeAndToken(initialCode, initialToken);
  }, [initialCode, initialToken, verifyCodeAndToken]);

  const handleCodeChange = (val: string) => {
    if (val.includes('kode=') || val.includes('http')) {
      const parsed = parseCodeAndToken(val);
      setCodeInput(parsed.code);
      setTokenInput(parsed.token);
      setPreviewGame(null);
      if (parsed.code.length >= 4 || parsed.token) {
        verifyCodeAndToken(parsed.code, parsed.token);
      }
      return;
    }

    const cleaned = val.toUpperCase();
    setCodeInput(cleaned);
    setTokenInput('');
    setPreviewGame(null);

    const digitsOnly = cleaned.replace(/[^A-Z0-9]/g, '');
    if (digitsOnly.length === 6) {
      verifyCodeAndToken(digitsOnly, '');
    }
  };

  const handleSubmitJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const finalName = nameInput.trim() || currentStudent.name;
    const finalKelas = kelasInput.trim() || currentStudent.kelas || 'VII-A';

    if (previewGame) {
      setJoining(true);
      const updatedStudent = createOrSelectStudent(finalName, finalKelas, true);
      loadAllStudents();
      saveJoinedGame(previewGame);
      const res = await joinGameWithCode(
        previewGame.code,
        updatedStudent,
        previewGame.shareToken || tokenInput
      );
      setJoining(false);
      if (!res.ok) {
        setPreviewGame(null);
        setShowManualCodeForm(true);
        setErrorMsg(
          res.error ||
            'Kode unik tidak valid atau sesi telah ditutup oleh guru.'
        );
        return;
      }
      onJoined(res.game || previewGame, res.student || updatedStudent);
      return;
    }

    const parsed = parseCodeAndToken(codeInput, tokenInput);
    if (!parsed.code && !parsed.token) {
      setErrorMsg('Masukkan kode unik permainan dari guru.');
      return;
    }

    setJoining(true);
    const updatedStudent = createOrSelectStudent(finalName, finalKelas, true);
    loadAllStudents();

    const res = await joinGameWithCode(
      parsed.code,
      updatedStudent,
      parsed.token
    );
    setJoining(false);

    if (!res.ok || !res.game) {
      setPreviewGame(null);
      setShowManualCodeForm(true);
      setErrorMsg(
        res.error ||
          'Kode unik tidak valid atau sesi telah ditutup oleh guru.'
      );
      return;
    }

    onJoined(res.game, res.student || updatedStudent);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/88 p-3 sm:p-5">
      <div className="w-full max-w-md rounded-2xl border-2 border-amber-300/60 bg-slate-900 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-indigo-700 via-blue-700 to-sky-700 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-300/50 flex items-center justify-center">
              <KeyRound className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                MASUK PERMAINAN GURU
              </h2>
              <p className="text-[11px] text-sky-100">
                {previewGame
                  ? 'Kode unik terverifikasi — langsung main sekarang!'
                  : 'Masukkan Kode Unik 6 digit yang diberikan oleh guru'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmitJoin} className="p-5 space-y-4">
          {errorMsg && (
            <div className="px-3.5 py-2.5 rounded-xl bg-rose-950/80 border border-rose-400/50 text-rose-200 text-xs font-semibold flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {checkingCode && !previewGame && (
            <div className="px-4 py-4 rounded-xl bg-sky-950/60 border border-sky-400/40 text-sky-100 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2.5">
              <Loader2 className="w-5 h-5 animate-spin text-sky-300 shrink-0" />
              <span>Memeriksa Kode Unik permainan dari guru...</span>
            </div>
          )}

          {/* Verified Room Card */}
          {previewGame && !showManualCodeForm && (
            <div className="rounded-xl bg-emerald-950/60 border-2 border-emerald-400/60 p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                      Ruang Permainan Terbuka!
                    </div>
                    <div className="font-display text-base font-bold text-white leading-tight">
                      {previewGame.title}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowManualCodeForm(true)}
                  className="text-[11px] font-bold text-sky-300 hover:underline cursor-pointer shrink-0"
                >
                  Ganti Kode
                </button>
              </div>
              <div className="text-xs text-emerald-100/90 flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded-md bg-slate-950/70 font-mono-num font-bold text-amber-300">
                  Kode Unik: {previewGame.code}
                </span>
                {(() => {
                  const gs = normalizeGameSettings(
                    previewGame.gameSettings,
                    previewGame.questions.length || 5
                  );
                  return (
                    <span>
                      · {gs.questionCount} Soal Dimainkan · Jawab{' '}
                      {gs.questionTimeLimitSeconds}d
                      {gs.gameDurationSeconds > 0
                        ? ` · Total ${gs.gameDurationSeconds}d`
                        : ''}
                    </span>
                  );
                })()}
              </div>
            </div>
          )}

          {/* Unique Code Entry Form */}
          {(showManualCodeForm || (!previewGame && !checkingCode)) && (
            <div className="space-y-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-amber-300">
                1. Kode Unik Permainan dari Guru
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    autoFocus
                    value={codeInput}
                    onChange={(e) => handleCodeChange(e.target.value)}
                    placeholder="Ketik 6 digit kode unik (cth: 482915)"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-950 border border-white/20 text-white font-mono-num text-base font-bold tracking-widest focus:outline-none focus:border-amber-400"
                    required={!previewGame}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => verifyCodeAndToken(codeInput, tokenInput)}
                  disabled={checkingCode || (!codeInput.trim() && !tokenInput)}
                  className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 text-xs font-extrabold cursor-pointer shrink-0"
                >
                  {checkingCode ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    'Cek Kode'
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Student Name & Class */}
          <div className="space-y-2.5 pt-1 border-t border-white/10">
            <label className="block text-xs font-bold uppercase tracking-wider text-sky-300">
              {previewGame && !showManualCodeForm
                ? 'Identitas Pemain (Tercatat di Laporan Guru)'
                : '2. Nama & Kelas Pemain (Untuk Laporan Guru)'}
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder={`Nama Lengkap (kosongkan: ${currentStudent.name})`}
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-950 border border-white/15 text-sm text-white focus:outline-none focus:border-sky-400"
              />
            </div>
            <input
              type="text"
              value={kelasInput}
              onChange={(e) => setKelasInput(e.target.value)}
              placeholder="Kelas (cth: VII-A)"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/15 text-sm text-white focus:outline-none focus:border-sky-400"
            />
          </div>

          <button
            type="submit"
            disabled={joining || checkingCode}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-400 via-orange-400 to-orange-500 hover:brightness-105 disabled:opacity-60 text-slate-950 font-display font-bold text-base flex items-center justify-center gap-2 shadow-lg cursor-pointer"
          >
            {joining ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Membuka Permainan...
              </>
            ) : (
              <>
                <Play className="w-5 h-5 fill-slate-950" />
                Langsung Masuk &amp; Mulai Bermain
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
