import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  KeyRound,
  Lightbulb,
  ListChecks,
  Sparkles,
  X,
} from 'lucide-react';
import { buildTeacherStudySections } from '../data/curriculum';
import { TeacherMaterialConfig, TeacherStudySection } from '../types/game';

interface KunciMateriModalProps {
  learnedIds: number[];
  onSelectTopic: (materialId: number) => void;
  onClose: () => void;
  isFromGameplay?: boolean;
  teacherContent?: TeacherMaterialConfig;
  roomCode?: string;
}

function getSectionIcon(kind: TeacherStudySection['kind']) {
  if (kind === 'poin') return ListChecks;
  if (kind === 'contoh') return Lightbulb;
  if (kind === 'intisari') return Sparkles;
  return BookOpen;
}

export const KunciMateriModal: React.FC<KunciMateriModalProps> = ({
  learnedIds,
  onSelectTopic,
  onClose,
  isFromGameplay = false,
  teacherContent,
  roomCode,
}) => {
  const sections = useMemo(
    () => buildTeacherStudySections(teacherContent),
    [teacherContent]
  );

  const [activeId, setActiveId] = useState<number>(() => sections[0]?.id ?? 1);
  const onSelectTopicRef = useRef(onSelectTopic);
  onSelectTopicRef.current = onSelectTopic;
  const learnedIdsRef = useRef(learnedIds);
  learnedIdsRef.current = learnedIds;

  useEffect(() => {
    if (sections.length === 0) return;
    if (!sections.some((s) => s.id === activeId)) {
      setActiveId(sections[0].id);
    }
  }, [sections, activeId]);

  useEffect(() => {
    if (
      sections.length > 0 &&
      sections.some((s) => s.id === activeId) &&
      !learnedIdsRef.current.includes(activeId)
    ) {
      onSelectTopicRef.current(activeId);
    }
  }, [activeId, sections]);

  const current = sections.find((s) => s.id === activeId) || sections[0];
  const validLearnedCount = sections.filter((s) =>
    learnedIds.includes(s.id)
  ).length;

  const handleChoose = (id: number) => {
    setActiveId(id);
    onSelectTopic(id);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 sm:p-5">
      <div className="w-full max-w-4xl h-[88vh] flex flex-col rounded-2xl border border-white/15 bg-slate-900 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-sky-700 to-indigo-800 border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg sm:text-xl font-bold text-white truncate">
                KUNCI MATERI{' '}
                {teacherContent?.topicTitle
                  ? `· ${teacherContent.topicTitle.toUpperCase()}`
                  : 'PEMBELAJARAN'}
              </h2>
              <p className="text-xs text-sky-100 truncate">
                {sections.length > 0
                  ? `${sections.length} Bagian Materi Guru · ${validLearnedCount}/${sections.length} dipelajari${roomCode ? ` · Kode ${roomCode}` : ''}`
                  : 'Materi mengikuti pembelajaran yang dibuat oleh guru'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
            {isFromGameplay ? 'Lanjut Main' : 'Tutup'}
          </button>
        </div>

        {/* Empty State if Teacher Has Not Added / Student Has Not Joined Room */}
        {sections.length === 0 ? (
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="max-w-md text-center space-y-3 rounded-2xl bg-slate-800/70 border border-white/10 p-6">
              <div className="w-14 h-14 rounded-2xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center mx-auto">
                <KeyRound className="w-7 h-7 text-amber-300" />
              </div>
              <h3 className="font-display text-lg font-bold text-white">
                Belum Ada Materi Aktif dari Guru
              </h3>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Isi <strong>Kunci Materi</strong> selalu mengikuti materi yang
                dibuat oleh guru. Masukkan <strong>Kode Unik</strong> dari guru
                saat mulai bermain, atau guru dapat mengisi materi di{' '}
                <strong>Dashboard Guru</strong>.
              </p>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
            {/* Sidebar Dynamic Sections */}
            <div className="md:w-72 border-b md:border-b-0 md:border-r border-white/10 bg-slate-950/60 overflow-x-auto md:overflow-y-auto custom-scroll p-2.5 flex md:flex-col gap-1.5 shrink-0">
              {sections.map((item) => {
                const ItemIcon = getSectionIcon(item.kind);
                const active = item.id === current.id;
                const read = learnedIds.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleChoose(item.id)}
                    className={`shrink-0 md:shrink flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-sky-500 text-slate-950 font-bold'
                        : 'bg-slate-800/60 hover:bg-slate-800 text-slate-200'
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        active ? 'bg-slate-950/20' : 'bg-slate-900'
                      }`}
                    >
                      <ItemIcon className="w-4 h-4" />
                    </span>
                    <span className="text-xs sm:text-sm truncate flex-1">
                      {item.id}. {item.title}
                    </span>
                    {read && (
                      <CheckCircle2
                        className={`w-4 h-4 shrink-0 ${
                          active ? 'text-slate-900' : 'text-emerald-400'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Detail Panel */}
            {current && (
              <div className="flex-1 overflow-y-auto custom-scroll p-5 space-y-4">
                <div className="flex items-center gap-3">
                  <div
                    className="w-11 h-11 rounded-xl flex items-center justify-center text-white shrink-0"
                    style={{ backgroundColor: current.accentColor }}
                  >
                    {React.createElement(getSectionIcon(current.kind), {
                      className: 'w-6 h-6',
                    })}
                  </div>
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-sky-400">
                      Bagian #{current.id} · {current.badge}
                    </div>
                    <h3 className="font-display text-xl sm:text-2xl font-bold text-white">
                      {current.title}
                    </h3>
                  </div>
                </div>

                {current.summary && (
                  <div className="rounded-xl bg-slate-800/80 border border-white/10 p-4">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-sky-300 mb-1.5">
                      Materi Pembelajaran Guru
                    </h4>
                    <p className="text-sm sm:text-base text-slate-100 leading-relaxed whitespace-pre-line">
                      {current.summary}
                    </p>
                  </div>
                )}

                {current.points.length > 0 && (
                  <div className="rounded-xl bg-emerald-950/40 border border-emerald-500/25 p-4">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-300 mb-2">
                      Poin Penting &amp; Pemahaman Kunci
                    </h4>
                    <ul className="space-y-2 text-sm text-emerald-100">
                      {current.points.map((fact, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                          <span>{fact}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {current.example && (
                  <div className="rounded-xl bg-amber-950/40 border border-amber-400/25 p-4 text-sm text-amber-100">
                    <span className="font-bold text-amber-300">
                      Contoh Penerapan:{' '}
                    </span>
                    {current.example}
                  </div>
                )}

                <div className="rounded-xl bg-indigo-950/40 border border-indigo-400/25 p-3.5 text-xs text-indigo-200 flex items-center justify-between gap-2">
                  <span>
                    Soal Kuis Aktif dari Guru:{' '}
                    <strong className="text-white">
                      {teacherContent?.questions?.length || 0} Soal
                    </strong>{' '}
                    menyesuaikan materi ini.
                  </span>
                  <span className="text-emerald-300 font-bold">
                    ✓ Tercatat di Progres Belajar
                  </span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
