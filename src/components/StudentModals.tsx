import React from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Coins,
  Download,
  Gamepad2,
  Magnet,
  Smartphone,
  Sparkles,
  Timer,
  Trophy,
  UserCheck,
  X,
  Zap,
} from 'lucide-react';
import { CHARACTER_SKINS } from '../data/characters';
import { buildTeacherStudySections } from '../data/curriculum';
import {
  calculateQuizGrade,
  calculateSessionGrade,
  formatPlayTime,
  getSessionTotalQuestions,
} from '../services/storage';
import {
  CharacterSkin,
  StudentProfile,
  TeacherMaterialConfig,
} from '../types/game';

/* 1. PETUNJUK PERMAINAN */
export const PetunjukModal: React.FC<{ onClose: () => void }> = ({
  onClose,
}) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 sm:p-5">
    <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl border border-white/15 bg-slate-900 shadow-2xl overflow-hidden">
      <div className="px-5 py-4 bg-gradient-to-r from-emerald-600 to-teal-700 flex items-center justify-between border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <Gamepad2 className="w-6 h-6 text-amber-300" />
          <h2 className="font-display text-xl font-bold text-white">
            PETUNJUK PERMAINAN
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto custom-scroll p-5 space-y-4 text-sm text-slate-200">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="rounded-xl bg-slate-800/80 border border-white/10 p-4 space-y-2">
            <div className="font-bold text-sky-300 flex items-center gap-2">
              <Gamepad2 className="w-4 h-4" />
              Kontrol Laptop / Komputer
            </div>
            <ul className="space-y-1.5 text-xs sm:text-sm">
              <li>
                <span className="font-bold text-white">Panah Kiri / A:</span>{' '}
                Pindah ke jalur kiri
              </li>
              <li>
                <span className="font-bold text-white">Panah Kanan / D:</span>{' '}
                Pindah ke jalur kanan
              </li>
              <li>
                <span className="font-bold text-white">Panah Atas / W:</span>{' '}
                Melompat melewati penghalang
              </li>
              <li>
                <span className="font-bold text-white">Panah Bawah / S:</span>{' '}
                Meluncur di bawah pagar tinggi
              </li>
              <li>
                <span className="font-bold text-white">Tombol 1 / 2 / 3 / 4:</span>{' '}
                Jawab cepat pilihan A / B / C / D saat soal muncul
              </li>
              <li>
                <span className="font-bold text-white">Tahan Spasi (Saat Lari):</span>{' '}
                Mempercepat lari (Ngebut +60%) ·{' '}
                <span className="font-bold text-white">P / Esc:</span> Jeda
              </li>
            </ul>
          </div>

          <div className="rounded-xl bg-slate-800/80 border border-white/10 p-4 space-y-2">
            <div className="font-bold text-emerald-300 flex items-center gap-2">
              <Smartphone className="w-4 h-4" />
              Kontrol HP / Layar Sentuh
            </div>
            <ul className="space-y-1.5 text-xs sm:text-sm">
              <li>
                <span className="font-bold text-white">Geser ke Kiri:</span>{' '}
                Pindah jalur kiri
              </li>
              <li>
                <span className="font-bold text-white">Geser ke Kanan:</span>{' '}
                Pindah jalur kanan
              </li>
              <li>
                <span className="font-bold text-white">Geser ke Atas:</span>{' '}
                Melompat
              </li>
              <li>
                <span className="font-bold text-white">Geser ke Bawah:</span>{' '}
                Meluncur cepat
              </li>
              <li>
                <span className="font-bold text-white">Tekan &amp; Tahan Layar / Tombol Ngebut:</span>{' '}
                Mempercepat lari karakter
              </li>
              <li>
                <span className="font-bold text-white">Ketuk A / B / C / D:</span>{' '}
                Menjawab soal langsung saat melewati gerbang
              </li>
            </ul>
          </div>
        </div>

        <div className="rounded-xl bg-rose-950/45 border border-rose-500/35 p-4 space-y-1.5">
          <div className="font-bold text-rose-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" />
            Aturan Gerbang Soal, Guru Pengejar &amp; 3 Nyawa
          </div>
          <p className="text-xs sm:text-sm leading-relaxed text-rose-100">
            Sebelum bermain, kamu wajib memasukkan{' '}
            <strong>Kode Unik Permainan dari Guru</strong>. Saat berlari, ada{' '}
            <strong>guru membawa tongkat kayu yang terus mengejarmu</strong> dari
            belakang! Kamu memiliki <strong>3 nyawa (hati)</strong>: setiap
            menabrak rintangan, nyawamu berkurang 1 dan guru semakin dekat.{' '}
            <strong>
              Apabila 3 nyawa habis, guru menangkapmu dan kamu dinyatakan mati
              lalu otomatis kembali ke Start!
            </strong>{' '}
            Saat melewati gerbang soal, permainan otomatis jeda sesuai batas
            waktu jawab yang diatur guru.
          </p>
        </div>

        <div className="rounded-xl bg-slate-800/80 border border-white/10 p-4 space-y-2.5">
          <div className="font-bold text-amber-300">
            Power-Up Sepanjang Lintasan
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-slate-900 border border-rose-500/30 flex items-start gap-2.5">
              <Magnet className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-white">Magnet Koin</div>
                Menarik semua koin di 3 jalur selama 8,5 detik.
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-900 border border-purple-500/30 flex items-start gap-2.5">
              <Zap className="w-5 h-5 text-purple-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-white">Pengganda 2x</div>
                Menggandakan skor &amp; nilai koin selama 10 detik.
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
);

/* 2. PROGRES & PROGRAM BELAJAR (DINAMIS SESUAI MATERI GURU) */
export const ProgresBelajarModal: React.FC<{
  student: StudentProfile;
  teacherContent?: TeacherMaterialConfig;
  roomCode?: string;
  onClose: () => void;
}> = ({ student, teacherContent, roomCode, onClose }) => {
  const sections = buildTeacherStudySections(teacherContent);
  const totalCount = sections.length;
  const learnedCount = sections.filter((s) =>
    student.learnedMaterialIds.includes(s.id)
  ).length;
  const progressPct =
    totalCount > 0 ? Math.round((learnedCount / totalCount) * 100) : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 sm:p-5">
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl border border-white/15 bg-slate-900 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 bg-gradient-to-r from-indigo-600 to-violet-700 flex items-center justify-between border-b border-white/10">
          <div>
            <h2 className="font-display text-xl font-bold text-white">
              PROGRAM &amp; PROGRES BELAJAR
              {teacherContent?.topicTitle
                ? ` · ${teacherContent.topicTitle.toUpperCase()}`
                : ''}
            </h2>
            <p className="text-xs text-indigo-100">
              {student.name} ({student.kelas}) · {student.completedRuns}x Lari
              Tuntas ·{' '}
              {totalCount > 0
                ? `${learnedCount}/${totalCount} Bagian Materi Guru Dipelajari`
                : 'Menunggu Materi Guru'}
              {roomCode ? ` · Kode ${roomCode}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto custom-scroll p-5 space-y-5">
          {totalCount === 0 ? (
            <div className="rounded-xl bg-slate-800/70 border border-white/10 p-6 text-center space-y-2">
              <div className="text-sm font-bold text-white">
                Belum Ada Program Belajar Aktif dari Guru
              </div>
              <p className="text-xs text-slate-300 max-w-md mx-auto leading-relaxed">
                Program &amp; Progres Belajar otomatis mengikuti materi yang
                dibuat guru. Masukkan <strong>Kode Unik</strong> dari guru untuk
                memuat materi dan daftar kuis, atau guru dapat mengisi materi di{' '}
                <strong>Dashboard Guru</strong>.
              </p>
            </div>
          ) : (
            <>
              <div className="rounded-xl bg-slate-800/80 border border-white/10 p-4">
                <div className="flex items-center justify-between text-xs font-bold mb-2">
                  <span className="text-slate-300">
                    Program Belajar: {teacherContent?.topicTitle || 'Materi Guru'}{' '}
                    ({learnedCount}/{totalCount} Bagian)
                  </span>
                  <span className="font-mono-num text-emerald-400">
                    {progressPct}%
                  </span>
                </div>
                <div className="w-full h-3 rounded-full bg-slate-950 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-400 to-sky-400 transition-all"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              <div className="rounded-xl bg-slate-800/70 border border-white/10 p-4">
                <div className="text-xs font-bold uppercase tracking-wider text-sky-300 mb-3">
                  Daftar Program Belajar Materi Guru ({totalCount} Bagian ·{' '}
                  {teacherContent?.questions?.length || 0} Soal Kuis)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {sections.map((sec) => {
                    const done = student.learnedMaterialIds.includes(sec.id);
                    return (
                      <div
                        key={sec.id}
                        className={`p-3 rounded-xl border text-xs sm:text-sm flex items-start gap-2.5 ${
                          done
                            ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-100'
                            : 'bg-slate-900 border-white/10 text-slate-400'
                        }`}
                      >
                        <CheckCircle2
                          className={`w-4 h-4 shrink-0 mt-0.5 ${
                            done ? 'text-emerald-400' : 'text-slate-600'
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="font-semibold truncate">
                            {sec.id}. {sec.title}
                          </div>
                          <div className="text-[11px] opacity-80">
                            {sec.badge}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

/* 3. NILAI SAYA */
export const NilaiSayaModal: React.FC<{
  student: StudentProfile;
  onClose: () => void;
}> = ({ student, onClose }) => {
  const grade = calculateQuizGrade(student);

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(student, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Progres_${student.name.replace(/\s+/g, '_')}_${student.kelas}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 sm:p-5">
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl border border-white/15 bg-slate-900 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 bg-gradient-to-r from-amber-500 to-orange-600 flex items-center justify-between border-b border-white/10">
          <div className="flex items-center gap-2.5 text-slate-950">
            <Trophy className="w-6 h-6" />
            <div>
              <h2 className="font-display text-xl font-bold">
                NILAI &amp; RAPOR BELAJAR SAYA
              </h2>
              <p className="text-xs font-semibold opacity-80">
                {student.name} · Kelas {student.kelas}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-950/20 hover:bg-slate-950/30 text-slate-950 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto custom-scroll p-5 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl bg-slate-800 border border-amber-400/30 p-3.5 text-center">
              <div className="text-xs text-slate-400">Nilai Kuis</div>
              <div className="font-mono-num text-3xl font-bold text-amber-400 mt-1">
                {grade}
              </div>
              <div className="text-[11px] text-slate-400">Skala 0–100</div>
            </div>
            <div className="rounded-xl bg-slate-800 border border-white/10 p-3.5 text-center">
              <div className="text-xs text-slate-400">Skor Terbaik</div>
              <div className="font-mono-num text-2xl font-bold text-sky-400 mt-1">
                {student.bestScore}
              </div>
              <div className="text-[11px] text-slate-400">
                Total: {student.totalScore}
              </div>
            </div>
            <div className="rounded-xl bg-slate-800 border border-white/10 p-3.5 text-center">
              <div className="text-xs text-slate-400">Jawaban Kuis</div>
              <div className="font-mono-num text-xl font-bold text-emerald-400 mt-1">
                {student.totalCorrect} Benar
              </div>
              <div className="text-[11px] text-rose-300">
                {student.totalWrong} Salah
              </div>
            </div>
            <div className="rounded-xl bg-slate-800 border border-white/10 p-3.5 text-center">
              <div className="text-xs text-slate-400">Waktu Bermain</div>
              <div className="font-mono-num text-xl font-bold text-white mt-1 flex items-center justify-center gap-1">
                <Timer className="w-4 h-4 text-sky-400" />
                {formatPlayTime(student.totalPlayTimeSeconds)}
              </div>
              <div className="text-[11px] text-slate-400">
                Tuntas: {student.completedRuns}x
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-slate-800/80 border border-white/10 p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Award className="w-4 h-4 text-amber-400" />
                Riwayat Sesi Lari &amp; Kuis
              </h3>
              <button
                type="button"
                onClick={handleDownloadJson}
                className="px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Unduh File Progres (.json)
              </button>
            </div>

            {student.sessions.length === 0 ? (
              <p className="text-sm text-slate-400 py-4 text-center">
                Belum ada riwayat lari. Mulai bermain untuk mendapatkan nilai!
              </p>
            ) : (
              <div className="space-y-2">
                {student.sessions.slice(0, 10).map((ses) => {
                  const sesTotal = getSessionTotalQuestions(ses);
                  const sesGrade = calculateSessionGrade(ses);
                  const isCompleted =
                    !ses.crashedToStart && ses.questionsAnswered >= sesTotal;
                  return (
                    <div
                      key={ses.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-900 border border-white/5 text-xs sm:text-sm"
                    >
                      <div>
                        <span className="font-bold text-sky-300">
                          Level {ses.level}
                        </span>{' '}
                        <span className="text-slate-300">
                          ·{' '}
                          {ses.crashedToStart
                            ? 'Nabrak Rintangan'
                            : isCompleted
                              ? `Tuntas ${sesTotal} Soal`
                              : `Selesai (${ses.questionsAnswered}/${sesTotal} Soal)`}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 font-mono-num">
                        <span className="text-emerald-400">
                          {ses.correctAnswers}/{sesTotal} benar
                        </span>
                        <span className="px-2 py-0.5 rounded bg-amber-400/15 text-amber-300 font-bold text-xs">
                          Nilai {sesGrade}
                        </span>
                        <span className="text-slate-300 font-bold text-xs">
                          {ses.score} pts
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/* 4. PILIH KARAKTER */
export const PilihKarakterModal: React.FC<{
  student: StudentProfile;
  onSelectOrUnlock: (skin: CharacterSkin) => void;
  onClose: () => void;
}> = ({ student, onSelectOrUnlock, onClose }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 sm:p-5">
    <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl border border-white/15 bg-slate-900 shadow-2xl overflow-hidden">
      <div className="px-5 py-4 bg-gradient-to-r from-fuchsia-600 to-indigo-700 flex items-center justify-between border-b border-white/10">
        <div>
          <h2 className="font-display text-xl font-bold text-white">
            PILIH KARAKTER STUDENT RUNNER 3D
          </h2>
          <p className="text-xs text-fuchsia-100">
            Kumpulkan koin di lintasan &amp; dari kuis untuk membuka karakter
            baru!
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="px-3 py-1.5 rounded-xl bg-slate-950/50 border border-amber-400/40 flex items-center gap-1.5 font-mono-num text-sm font-bold text-amber-300">
            <Coins className="w-4 h-4" />
            {student.totalCoins}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto custom-scroll p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
        {CHARACTER_SKINS.map((skin) => {
          const unlocked = student.unlockedCharacterIds.includes(skin.id);
          const equipped = student.selectedCharacterId === skin.id;
          const canAfford = student.totalCoins >= skin.cost;

          return (
            <div
              key={skin.id}
              className={`rounded-2xl border-2 p-4 flex flex-col justify-between gap-3 transition-colors ${
                equipped
                  ? 'bg-sky-950/50 border-sky-400'
                  : 'bg-slate-800/80 border-white/10'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-center gap-3">
                  <div
                    className="w-14 h-14 rounded-2xl border-2 border-white/25 flex items-center justify-center relative shrink-0"
                    style={{ backgroundColor: skin.jacketColor }}
                  >
                    <div
                      className="w-6 h-6 rounded-full border-2 border-white/70"
                      style={{ backgroundColor: skin.skinColor }}
                    />
                    <div
                      className="w-4 h-4 rounded-md absolute -top-1 -right-1 border border-slate-900"
                      style={{ backgroundColor: skin.headgearColor }}
                    />
                  </div>
                  <div>
                    <h3 className="font-display text-lg font-bold text-white">
                      {skin.name}
                    </h3>
                    <div className="text-xs font-semibold text-sky-300">
                      {skin.role}
                    </div>
                  </div>
                </div>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  {skin.description}
                </p>
              </div>

              <button
                type="button"
                disabled={!unlocked && !canAfford}
                onClick={() => onSelectOrUnlock(skin)}
                className={`w-full py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-colors ${
                  equipped
                    ? 'bg-emerald-500 text-slate-950 cursor-default'
                    : unlocked
                      ? 'bg-sky-500 hover:bg-sky-400 text-slate-950 cursor-pointer'
                      : canAfford
                        ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
                        : 'bg-slate-700 text-slate-400 cursor-not-allowed'
                }`}
              >
                {equipped ? (
                  <>
                    <UserCheck className="w-4 h-4" />
                    Sedang Dipakai
                  </>
                ) : unlocked ? (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Pilih Karakter Ini
                  </>
                ) : (
                  <>
                    <Coins className="w-4 h-4" />
                    Buka ({skin.cost} Koin)
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  </div>
);
