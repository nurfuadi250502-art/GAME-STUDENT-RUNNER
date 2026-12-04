import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  Folder,
  FolderOpen,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Play,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Unlock,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  Wand2,
  X,
  XCircle,
} from 'lucide-react';
import {
  MaterialFolderExportRow,
  calculateSessionGrade,
  deleteServerReport,
  deleteTeacherReportFolderServer,
  exportMaterialFolderCSV,
  exportMaterialFolderExcel,
  exportStudentsCSV,
  exportStudentsExcel,
  fetchReportPermissionsServer,
  fetchServerReports,
  fetchTeacherContentServer,
  fetchTeacherGamesServer,
  formatPlayTime,
  getSessionTotalQuestions,
  grantReportPermissionServer,
  importStudentsJson,
  loadSavedJoinedGame,
  loadTeacherSession,
  loginTeacherAccountServer,
  logoutTeacherAccountServer,
  registerTeacherAccountServer,
  requestReportAccessServer,
  saveJoinedGame,
  toggleTeacherGameStatusServer,
  updateReportPermissionStatusServer,
  updateTeacherPasswordServer,
  verifyTeacherSessionServer,
  viewReportsWithPermissionServer,
} from '../services/storage';
import {
  LaunchedGameSession,
  ReportPermissionItem,
  RunSessionRecord,
  StudentProfile,
  TeacherAccountInfo,
  TeacherMaterialConfig,
} from '../types/game';
import { TeacherMaterialModal } from './TeacherMaterialModal';

interface TeacherDashboardModalProps {
  onClose: () => void;
  onStudentsUpdated: () => void;
  teacherContent: TeacherMaterialConfig;
  onTeacherContentSaved: (updated: TeacherMaterialConfig) => void;
  onTeacherLoggedOut?: () => void;
  onGameUpdated?: (game: LaunchedGameSession) => void;
}

type AuthScreenMode = 'login' | 'register' | 'viewer';

interface AuthorizedViewerState {
  teacherName: string;
  teacherEmail: string;
  viewerName: string;
  students: StudentProfile[];
  launchedGames: LaunchedGameSession[];
}

interface FolderStudentSummary extends MaterialFolderExportRow {
  student: StudentProfile;
}

interface FolderSubmissionRow {
  studentId: string;
  name: string;
  kelas: string;
  sessionId: string;
  date: string;
  level: 1 | 2 | 3;
  questionsAnswered: number;
  totalQuestions: number;
  correctAnswers: number;
  wrongAnswers: number;
  score: number;
  grade: number;
  crashedToStart: boolean;
}

interface MaterialReportFolder {
  key: string;
  code: string;
  title: string;
  createdAt: string;
  active: boolean;
  hasGame: boolean;
  questionCount: number;
  pesertaCount: number;
  classes: string[];
  avgGrade: number;
  completedRunsCount: number;
  bestScore: number;
  studentSummaries: FolderStudentSummary[];
  submissions: FolderSubmissionRow[];
}

export const TeacherDashboardModal: React.FC<TeacherDashboardModalProps> = ({
  onClose,
  onStudentsUpdated,
  teacherContent,
  onTeacherContentSaved,
  onTeacherLoggedOut,
  onGameUpdated,
}) => {
  const [teacherSession, setTeacherSession] =
    useState<TeacherAccountInfo | null>(null);
  const [isRestoringSession, setIsRestoringSession] = useState(true);
  const [authMode, setAuthMode] = useState<AuthScreenMode>('login');
  const [activeTab, setActiveTab] = useState<'laporan' | 'materi'>('laporan');

  // Teacher Login & Register form state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [isSubmittingAuth, setIsSubmittingAuth] = useState(false);

  // Authorized External Viewer (Permission-gated read-only report mode)
  const [viewerAccessState, setViewerAccessState] =
    useState<AuthorizedViewerState | null>(null);
  const [viewTeacherEmail, setViewTeacherEmail] = useState('');
  const [viewMyEmail, setViewMyEmail] = useState('');
  const [viewAccessCode, setViewAccessCode] = useState('');
  const [reqTeacherEmail, setReqTeacherEmail] = useState('');
  const [reqName, setReqName] = useState('');
  const [reqEmail, setReqEmail] = useState('');
  const [reqNote, setReqNote] = useState('');
  const [viewerNotice, setViewerNotice] = useState('');
  const [viewerError, setViewerError] = useState('');
  const [isViewerBusy, setIsViewerBusy] = useState(false);

  // Teacher workspace state
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [launchedGames, setLaunchedGames] = useState<LaunchedGameSession[]>([]);
  const [permissions, setPermissions] = useState<ReportPermissionItem[]>([]);
  const [isSyncingReports, setIsSyncingReports] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('');
  const [search, setSearch] = useState('');
  const [selectedStudent, setSelectedStudent] =
    useState<StudentProfile | null>(null);
  const [statusMsg, setStatusMsg] = useState('');

  // Wayground-style Hasil Folder Reports state
  const [selectedFolderKey, setSelectedFolderKey] = useState<string | null>(
    null
  );
  const [folderStatusFilter, setFolderStatusFilter] = useState<
    'all' | 'active' | 'ended'
  >('all');
  const [folderClassFilter, setFolderClassFilter] = useState<string>('all');
  const [folderDateFilter, setFolderDateFilter] = useState<
    'all' | 'today' | '7d' | '30d'
  >('all');
  const [folderSearch, setFolderSearch] = useState('');
  const [editingCodeFromReport, setEditingCodeFromReport] = useState<
    string | null
  >(null);
  const [togglingFolderCode, setTogglingFolderCode] = useState<string | null>(
    null
  );
  const [confirmDeleteFolderKey, setConfirmDeleteFolderKey] = useState<
    string | null
  >(null);
  const [deletingFolderKey, setDeletingFolderKey] = useState<string | null>(
    null
  );

  // Report Permission Management (Grant / Approve / Revoke)
  const [grantName, setGrantName] = useState('');
  const [grantEmail, setGrantEmail] = useState('');
  const [grantNote, setGrantNote] = useState('');
  const [isGrantingPerm, setIsGrantingPerm] = useState(false);
  const [latestIssuedCode, setLatestIssuedCode] = useState<{
    viewerEmail: string;
    teacherEmail: string;
    code: string;
  } | null>(null);
  const [copiedAccessCode, setCopiedAccessCode] = useState(false);
  const [permActionId, setPermActionId] = useState<string | null>(null);

  // Change Password / PIN state
  const [currentPasswordInput, setCurrentPasswordInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const onTeacherContentSavedRef = useRef(onTeacherContentSaved);
  onTeacherContentSavedRef.current = onTeacherContentSaved;
  const didRestoreRef = useRef(false);

  const loadTeacherDataFromServer = useCallback(
    async (session: TeacherAccountInfo) => {
      setIsSyncingReports(true);
      try {
        const [mergedReports, serverContent, serverGames, serverPerms] =
          await Promise.all([
            fetchServerReports(session),
            fetchTeacherContentServer(session),
            fetchTeacherGamesServer(session),
            fetchReportPermissionsServer(session),
          ]);
        setStudents(mergedReports);
        if (serverContent) {
          onTeacherContentSavedRef.current(serverContent);
        }
        setLaunchedGames(serverGames);
        setPermissions(serverPerms);
        setLastSyncedAt(new Date().toLocaleTimeString('id-ID'));
      } catch {
        setStatusMsg('Gagal menyinkronkan data dari server.');
      } finally {
        setIsSyncingReports(false);
      }
    },
    []
  );

  // Sync once on open only if an authenticated teacher session already exists
  useEffect(() => {
    if (didRestoreRef.current) return;
    didRestoreRef.current = true;
    let active = true;
    const restore = async () => {
      try {
        const saved = loadTeacherSession();
        if (!saved) {
          if (active) setIsRestoringSession(false);
          return;
        }
        const check = await verifyTeacherSessionServer(saved);
        if (!active) return;
        if (check.valid && check.teacher) {
          const restored: TeacherAccountInfo = {
            ...check.teacher,
            token: saved.token,
          };
          setTeacherSession(restored);
          await loadTeacherDataFromServer(restored);
        } else {
          await logoutTeacherAccountServer(null);
        }
      } catch {
        // ensure spinner stops even if network fails
      } finally {
        if (active) setIsRestoringSession(false);
      }
    };
    void restore();
    return () => {
      active = false;
    };
  }, [loadTeacherDataFromServer]);

  const handleTeacherLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (!loginEmail.trim() || !loginPassword.trim()) {
      setAuthError('Masukkan Email Guru dan Sandi/PIN Anda.');
      return;
    }
    setIsSubmittingAuth(true);
    const res = await loginTeacherAccountServer({
      email: loginEmail.trim(),
      password: loginPassword,
    });
    setIsSubmittingAuth(false);

    if (!res.ok || !res.teacher) {
      setAuthError(res.error || 'Email atau Sandi/PIN guru salah.');
      return;
    }

    setTeacherSession(res.teacher);
    setLoginPassword('');
    await loadTeacherDataFromServer(res.teacher);
  };

  const handleTeacherRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (regName.trim().length < 2) {
      setAuthError('Nama lengkap guru minimal 2 karakter.');
      return;
    }
    if (!regEmail.trim()) {
      setAuthError('Email guru wajib diisi.');
      return;
    }
    if (regPassword.trim().length < 4) {
      setAuthError('Buat Sandi / PIN guru minimal 4 karakter.');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setAuthError('Konfirmasi Sandi / PIN tidak cocok.');
      return;
    }

    setIsSubmittingAuth(true);
    const res = await registerTeacherAccountServer({
      name: regName.trim(),
      email: regEmail.trim(),
      password: regPassword,
    });
    setIsSubmittingAuth(false);

    if (!res.ok || !res.teacher) {
      setAuthError(res.error || 'Gagal mendaftarkan akun guru.');
      return;
    }

    setTeacherSession(res.teacher);
    setRegPassword('');
    setRegConfirmPassword('');
    await loadTeacherDataFromServer(res.teacher);
  };

  const handleTeacherLogout = async () => {
    const current = teacherSession;
    setTeacherSession(null);
    setStudents([]);
    setLaunchedGames([]);
    setPermissions([]);
    setSelectedStudent(null);
    setSelectedFolderKey(null);
    setConfirmDeleteFolderKey(null);
    setDeletingFolderKey(null);
    setEditingCodeFromReport(null);
    setLatestIssuedCode(null);
    setStatusMsg('');
    await logoutTeacherAccountServer(current);
    onTeacherLoggedOut?.();
  };

  const handleRequestReportAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    setViewerError('');
    setViewerNotice('');
    setIsViewerBusy(true);
    const res = await requestReportAccessServer({
      teacherEmail: reqTeacherEmail.trim(),
      requesterName: reqName.trim(),
      requesterEmail: reqEmail.trim(),
      note: reqNote.trim(),
    });
    setIsViewerBusy(false);

    if (!res.ok) {
      setViewerError(res.error || 'Gagal mengirim permohonan izin.');
      return;
    }

    setViewerNotice(
      `Permohonan izin melihat laporan telah dikirim ke akun guru ${reqTeacherEmail.trim()}. Hubungi guru tersebut untuk mendapatkan Kode Izin setelah disetujui.`
    );
    setReqNote('');
  };

  const handleOpenAuthorizedReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setViewerError('');
    setViewerNotice('');
    setIsViewerBusy(true);
    const res = await viewReportsWithPermissionServer({
      teacherEmail: viewTeacherEmail.trim(),
      viewerEmail: viewMyEmail.trim(),
      accessCode: viewAccessCode.trim(),
    });
    setIsViewerBusy(false);

    if (!res.ok || !res.students) {
      setViewerError(
        res.error || 'Izin ditolak atau Kode Izin Laporan tidak valid.'
      );
      return;
    }

    setViewerAccessState({
      teacherName: res.teacherName || 'Guru',
      teacherEmail: res.teacherEmail || viewTeacherEmail.trim(),
      viewerName: res.viewerName || viewMyEmail.trim(),
      students: res.students,
      launchedGames: res.launchedGames || [],
    });
    setSelectedFolderKey(null);
  };

  const handleDelete = async (id: string) => {
    if (!teacherSession) return;
    const updated = await deleteServerReport(id, teacherSession);
    setStudents(updated);
    if (selectedStudent?.id === id) setSelectedStudent(null);
    onStudentsUpdated();
  };

  const handleImportFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    let totalImported = 0;
    for (let i = 0; i < files.length; i++) {
      try {
        const text = await files[i].text();
        const res = importStudentsJson(text);
        totalImported += res.importedCount;
        setStudents(res.students);
      } catch {
        // skip invalid file
      }
    }
    setStatusMsg(`Berhasil mengimpor ${totalImported} data siswa.`);
    onStudentsUpdated();
    e.target.value = '';
  };

  const handleExportAllJson = (sourceStudents: StudentProfile[]) => {
    const blob = new Blob([JSON.stringify(sourceStudents, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Database_Kelas_Student_Runner_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleGrantDirectPermission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teacherSession) return;
    setStatusMsg('');
    setIsGrantingPerm(true);
    const res = await grantReportPermissionServer(teacherSession, {
      viewerName: grantName.trim(),
      viewerEmail: grantEmail.trim(),
      note: grantNote.trim(),
    });
    setIsGrantingPerm(false);

    if (!res.ok || !res.permission) {
      setStatusMsg(res.error || 'Gagal memberikan izin akses.');
      return;
    }

    setPermissions((prev) => [
      res.permission!,
      ...prev.filter((p) => p.id !== res.permission!.id),
    ]);
    if (res.accessCode) {
      setLatestIssuedCode({
        viewerEmail: res.permission.requesterEmail,
        teacherEmail: teacherSession.email,
        code: res.accessCode,
      });
    }
    setGrantName('');
    setGrantEmail('');
    setGrantNote('');
    setStatusMsg(
      `Izin melihat laporan diberikan kepada ${res.permission.requesterEmail}. Bagikan Kode Izin kepada penerima.`
    );
  };

  const handleUpdatePermissionStatus = async (
    permId: string,
    action: 'approve' | 'revoke'
  ) => {
    if (!teacherSession) return;
    setPermActionId(permId);
    const res = await updateReportPermissionStatusServer(
      teacherSession,
      permId,
      action
    );
    setPermActionId(null);

    if (!res.ok || !res.permission) {
      setStatusMsg(res.error || 'Gagal memperbarui izin.');
      return;
    }

    setPermissions((prev) =>
      prev.map((p) => (p.id === permId ? res.permission! : p))
    );
    if (action === 'approve' && res.accessCode) {
      setLatestIssuedCode({
        viewerEmail: res.permission.requesterEmail,
        teacherEmail: teacherSession.email,
        code: res.accessCode,
      });
      setStatusMsg(
        `Permohonan ${res.permission.requesterEmail} disetujui! Bagikan Kode Izin: ${res.accessCode}`
      );
    } else {
      setStatusMsg(
        `Izin akses laporan untuk ${res.permission.requesterEmail} telah dicabut.`
      );
    }
  };

  const handleCopyAccessCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedAccessCode(true);
      window.setTimeout(() => setCopiedAccessCode(false), 2000);
    } catch {
      // ignore clipboard error
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teacherSession) return;
    if (newPasswordInput.trim().length < 4) {
      setStatusMsg('Sandi / PIN baru minimal 4 karakter.');
      return;
    }
    setIsUpdatingPassword(true);
    const res = await updateTeacherPasswordServer(
      teacherSession,
      currentPasswordInput,
      newPasswordInput
    );
    setIsUpdatingPassword(false);

    if (!res.ok) {
      setStatusMsg(res.error || 'Gagal memperbarui Sandi / PIN.');
      return;
    }
    setCurrentPasswordInput('');
    setNewPasswordInput('');
    setStatusMsg('Sandi / PIN akun guru berhasil diperbarui.');
  };

  const activeReportStudents = viewerAccessState
    ? viewerAccessState.students
    : students;
  const activeLaunchedGames = useMemo(
    () =>
      viewerAccessState ? viewerAccessState.launchedGames : launchedGames,
    [viewerAccessState, launchedGames]
  );
  const isReadOnlyViewer = Boolean(viewerAccessState && !teacherSession);

  const handleToggleFolderStatus = async (
    code: string,
    currentlyActive: boolean
  ) => {
    if (!teacherSession) return;
    setTogglingFolderCode(code);
    const updated = await toggleTeacherGameStatusServer(
      code,
      currentlyActive ? 'close' : 'reopen',
      teacherSession
    );
    setTogglingFolderCode(null);
    if (updated.length > 0) {
      setLaunchedGames(updated);
      setStatusMsg(
        currentlyActive
          ? `Sesi permainan kode ${code} telah ditandai selesai/ditutup.`
          : `Sesi permainan kode ${code} telah dibuka kembali untuk siswa.`
      );
    }
  };

  const handleEditQuestionsFromFolder = (code: string) => {
    setEditingCodeFromReport(code);
    setActiveTab('materi');
  };

  const handleDeleteFolder = async (folder: MaterialReportFolder) => {
    if (!teacherSession || isReadOnlyViewer) return;
    setDeletingFolderKey(folder.key);
    const res = await deleteTeacherReportFolderServer(
      {
        code: folder.code,
        topicTitle: folder.title,
      },
      teacherSession
    );
    setDeletingFolderKey(null);
    setConfirmDeleteFolderKey(null);

    if (!res.ok) {
      setStatusMsg(res.error || 'Gagal menghapus folder laporan.');
      return;
    }

    if (res.students) setStudents(res.students);
    if (res.games) setLaunchedGames(res.games);
    if (selectedFolderKey === folder.key) {
      setSelectedFolderKey(null);
      setSelectedStudent(null);
      setSearch('');
    }
    setStatusMsg(`Folder laporan "${folder.title}" berhasil dihapus.`);
    onStudentsUpdated();
  };

  // Group all game sessions & student runs into separated per-material folders
  const materialFolders = useMemo<MaterialReportFolder[]>(() => {
    interface FolderBucket {
      key: string;
      code: string;
      title: string;
      createdAt: string;
      active: boolean;
      hasGame: boolean;
      questionCount: number;
      joinedIds: Set<string>;
      studentSessions: Map<
        string,
        { student: StudentProfile; sessions: RunSessionRecord[] }
      >;
    }

    const buckets = new Map<string, FolderBucket>();

    for (const g of activeLaunchedGames) {
      const upperCode = String(g.code || '').toUpperCase();
      if (!upperCode) continue;
      const key = `code:${upperCode}`;
      buckets.set(key, {
        key,
        code: upperCode,
        title: (g.title || 'Materi Guru').trim(),
        createdAt: g.createdAt || '',
        active: Boolean(g.active),
        hasGame: true,
        questionCount: g.gameSettings?.questionCount ?? g.questions?.length ?? 5,
        joinedIds: new Set(
          Array.isArray(g.joinedStudentIds) ? g.joinedStudentIds : []
        ),
        studentSessions: new Map(),
      });
    }

    const ensureBucket = (
      key: string,
      defaults: Omit<FolderBucket, 'key' | 'joinedIds' | 'studentSessions'>
    ): FolderBucket => {
      const existing = buckets.get(key);
      if (existing) return existing;
      const created: FolderBucket = {
        key,
        ...defaults,
        joinedIds: new Set(),
        studentSessions: new Map(),
      };
      buckets.set(key, created);
      return created;
    };

    for (const s of activeReportStudents) {
      // Attach every run session into its corresponding material folder
      for (const ses of s.sessions || []) {
        const cleanCode = String(ses.roomCode || '')
          .trim()
          .toUpperCase();
        const topic = (ses.topicTitle || 'Materi Guru').trim();
        let bucket: FolderBucket;
        if (cleanCode && cleanCode !== '-') {
          bucket = ensureBucket(`code:${cleanCode}`, {
            code: cleanCode,
            title: topic,
            createdAt: ses.date || s.updatedAt || '',
            active: false,
            hasGame: false,
            questionCount: ses.totalQuestions || 5,
          });
        } else {
          const topicKey = `topic:${topic.toLowerCase()}`;
          bucket = ensureBucket(topicKey, {
            code: '-',
            title: topic,
            createdAt: ses.date || s.updatedAt || '',
            active: false,
            hasGame: false,
            questionCount: ses.totalQuestions || 5,
          });
        }

        if (!bucket.createdAt && ses.date) {
          bucket.createdAt = ses.date;
        }
        const entry = bucket.studentSessions.get(s.id) || {
          student: s,
          sessions: [],
        };
        entry.sessions.push(ses);
        bucket.studentSessions.set(s.id, entry);
      }

      // Include students who joined via roomCodes or game.joinedStudentIds even if 0 runs yet
      for (const rc of s.roomCodes || []) {
        const upperCode = String(rc || '').toUpperCase();
        const bucket = buckets.get(`code:${upperCode}`);
        if (bucket && !bucket.studentSessions.has(s.id)) {
          bucket.studentSessions.set(s.id, { student: s, sessions: [] });
        }
      }
      for (const bucket of buckets.values()) {
        if (bucket.joinedIds.has(s.id) && !bucket.studentSessions.has(s.id)) {
          bucket.studentSessions.set(s.id, { student: s, sessions: [] });
        }
      }
    }

    const result: MaterialReportFolder[] = [];
    for (const bucket of buckets.values()) {
      const studentSummaries: FolderStudentSummary[] = [];
      const submissions: FolderSubmissionRow[] = [];
      const classSet = new Set<string>();
      let completedRunsCount = 0;
      let folderBestScore = 0;

      for (const { student: stu, sessions } of bucket.studentSessions.values()) {
        if (stu.kelas) classSet.add(stu.kelas);

        let attemptsCount = 0;
        let completedCount = 0;
        let bestScore = 0;
        let bestGrade = 0;
        let bestCorrect = 0;
        let bestTotalQ = bucket.questionCount || 5;
        let playTimeSeconds = 0;
        let lastActivityAt = stu.updatedAt || '';

        for (const ses of sessions) {
          attemptsCount += 1;
          const sesTotal = getSessionTotalQuestions(ses);
          const sesGrade = calculateSessionGrade(ses);
          const isCompleted =
            !ses.crashedToStart && ses.questionsAnswered >= sesTotal;
          if (isCompleted) {
            completedCount += 1;
            completedRunsCount += 1;
          }
          if (ses.score > bestScore) bestScore = ses.score;
          if (ses.score > folderBestScore) folderBestScore = ses.score;
          if (
            sesGrade > bestGrade ||
            (sesGrade === bestGrade && ses.correctAnswers > bestCorrect)
          ) {
            bestGrade = sesGrade;
            bestCorrect = ses.correctAnswers;
            bestTotalQ = sesTotal;
          }
          playTimeSeconds += Math.max(0, ses.durationSeconds || 0);
          if (
            ses.date &&
            (!lastActivityAt ||
              new Date(ses.date).getTime() > new Date(lastActivityAt).getTime())
          ) {
            lastActivityAt = ses.date;
          }

          if (ses.questionsAnswered > 0 || !ses.crashedToStart) {
            submissions.push({
              studentId: stu.id,
              name: stu.name,
              kelas: stu.kelas,
              sessionId: ses.id,
              date: ses.date,
              level: ses.level,
              questionsAnswered: ses.questionsAnswered,
              totalQuestions: sesTotal,
              correctAnswers: ses.correctAnswers,
              wrongAnswers: ses.wrongAnswers,
              score: ses.score,
              grade: sesGrade,
              crashedToStart: ses.crashedToStart,
            });
          }
        }

        studentSummaries.push({
          student: stu,
          name: stu.name,
          kelas: stu.kelas,
          attemptsCount,
          completedCount,
          bestScore,
          bestGrade,
          totalCorrect: bestCorrect,
          totalQuestions: bestTotalQ,
          playTimeSeconds,
          lastActivityAt,
        });
      }

      studentSummaries.sort(
        (a, b) => b.bestGrade - a.bestGrade || b.bestScore - a.bestScore
      );
      submissions.sort(
        (a, b) =>
          new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime()
      );

      const pesertaCount = studentSummaries.length;
      const avgGrade =
        pesertaCount > 0
          ? Math.round(
              studentSummaries.reduce((acc, row) => acc + row.bestGrade, 0) /
                pesertaCount
            )
          : 0;

      result.push({
        key: bucket.key,
        code: bucket.code,
        title: bucket.title,
        createdAt: bucket.createdAt,
        active: bucket.active,
        hasGame: bucket.hasGame,
        questionCount: bucket.questionCount,
        pesertaCount,
        classes: Array.from(classSet).sort(),
        avgGrade,
        completedRunsCount,
        bestScore: folderBestScore,
        studentSummaries,
        submissions,
      });
    }

    return result.sort(
      (a, b) =>
        new Date(b.createdAt || 0).getTime() -
        new Date(a.createdAt || 0).getTime()
    );
  }, [activeLaunchedGames, activeReportStudents]);

  const availableClasses = useMemo(() => {
    const set = new Set<string>();
    for (const s of activeReportStudents) {
      if (s.kelas) set.add(s.kelas);
    }
    return Array.from(set).sort();
  }, [activeReportStudents]);

  const filteredFolders = useMemo(() => {
    const q = folderSearch.trim().toLowerCase();
    const now = Date.now();
    return materialFolders.filter((f) => {
      if (folderStatusFilter === 'active' && !f.active) return false;
      if (folderStatusFilter === 'ended' && f.active) return false;
      if (
        folderClassFilter !== 'all' &&
        !f.classes.includes(folderClassFilter)
      ) {
        return false;
      }
      if (folderDateFilter !== 'all' && f.createdAt) {
        const ts = new Date(f.createdAt).getTime();
        if (Number.isFinite(ts)) {
          const diffDays = (now - ts) / (1000 * 60 * 60 * 24);
          if (folderDateFilter === 'today') {
            const d1 = new Date(ts).toDateString();
            const d2 = new Date(now).toDateString();
            if (d1 !== d2) return false;
          } else if (folderDateFilter === '7d' && diffDays > 7) {
            return false;
          } else if (folderDateFilter === '30d' && diffDays > 30) {
            return false;
          }
        }
      }
      if (q) {
        return (
          f.title.toLowerCase().includes(q) || f.code.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [
    materialFolders,
    folderStatusFilter,
    folderClassFilter,
    folderDateFilter,
    folderSearch,
  ]);

  const selectedFolder = useMemo(
    () =>
      selectedFolderKey
        ? materialFolders.find((f) => f.key === selectedFolderKey) || null
        : null,
    [materialFolders, selectedFolderKey]
  );

  const selectedFolderStudentsFiltered = useMemo(() => {
    if (!selectedFolder) return [];
    const q = search.trim().toLowerCase();
    if (!q) return selectedFolder.studentSummaries;
    return selectedFolder.studentSummaries.filter(
      (row) =>
        row.name.toLowerCase().includes(q) ||
        row.kelas.toLowerCase().includes(q)
    );
  }, [selectedFolder, search]);

  const selectedFolderSubmissionsFiltered = useMemo(() => {
    if (!selectedFolder) return [];
    const q = search.trim().toLowerCase();
    if (!q) return selectedFolder.submissions;
    return selectedFolder.submissions.filter(
      (row) =>
        row.name.toLowerCase().includes(q) ||
        row.kelas.toLowerCase().includes(q)
    );
  }, [selectedFolder, search]);

  const activeFoldersCount = materialFolders.filter((f) => f.active).length;
  const endedFoldersCount = materialFolders.length - activeFoldersCount;
  const pendingPermsCount = permissions.filter(
    (p) => p.status === 'pending'
  ).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-2.5 sm:p-5">
      <div className="w-full max-w-5xl max-h-[92vh] flex flex-col rounded-2xl border border-white/15 bg-slate-900 shadow-2xl overflow-hidden">
        {/* Top Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-slate-800 to-indigo-950 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                DASHBOARD GURU · STUDENT RUNNER
              </h2>
              <p className="text-xs text-slate-300">
                {teacherSession
                  ? `Akun Guru: ${teacherSession.name} (${teacherSession.email})`
                  : viewerAccessState
                    ? `Mode Lihat Laporan (Izin dari ${viewerAccessState.teacherName} · ${viewerAccessState.teacherEmail})`
                    : 'Masuk dengan Email Guru & Sandi/PIN untuk mengelola materi dan laporan pribadi Anda'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {teacherSession && (
              <button
                type="button"
                onClick={handleTeacherLogout}
                className="px-3 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 text-xs font-bold text-rose-200 flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Keluar Akun
              </button>
            )}
            {viewerAccessState && !teacherSession && (
              <button
                type="button"
                onClick={() => {
                  setViewerAccessState(null);
                  setSelectedStudent(null);
                }}
                className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-slate-200 flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Tutup Laporan
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs when Teacher Authenticated */}
        {teacherSession && (
          <div className="px-5 py-2.5 bg-slate-950/70 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-xl bg-slate-900 p-1 border border-white/10 gap-1">
              <button
                type="button"
                onClick={() => setActiveTab('laporan')}
                className={`px-3.5 py-2 rounded-lg text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  activeTab === 'laporan'
                    ? 'bg-sky-500 text-slate-950 shadow'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <ClipboardList className="w-4 h-4" />
                Laporan &amp; Nilai Siswa ({students.length})
                {pendingPermsCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-extrabold">
                    {pendingPermsCount} Izin
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('materi')}
                className={`px-3.5 py-2 rounded-lg text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  activeTab === 'materi'
                    ? 'bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white shadow'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Wand2 className="w-4 h-4" />
                Materi, Soal &amp; Luncurkan Game
                {teacherContent.questions.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-300 text-slate-950 text-[10px] font-extrabold">
                    {teacherContent.questions.length}
                  </span>
                )}
              </button>
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-400">
              {lastSyncedAt && <span>Sinkron: {lastSyncedAt}</span>}
              <button
                type="button"
                onClick={() => loadTeacherDataFromServer(teacherSession)}
                disabled={isSyncingReports}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-sky-300 font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isSyncingReports ? 'animate-spin' : ''}`}
                />
                Muat Ulang Data
              </button>
            </div>
          </div>
        )}

        {/* Main Content Switcher */}
        {isRestoringSession ? (
          <div className="p-12 flex flex-col items-center justify-center gap-3 text-slate-300 text-sm">
            <Loader2 className="w-7 h-7 animate-spin text-sky-400" />
            <span>Memeriksa sesi akun guru...</span>
          </div>
        ) : !teacherSession && !viewerAccessState ? (
          /* ==================== AUTH / PERMISSION GATE ==================== */
          <div className="flex-1 overflow-y-auto custom-scroll p-5 sm:p-7 flex flex-col items-center">
            {/* Mode Switcher */}
            <div className="w-full max-w-2xl mb-5 grid grid-cols-1 sm:grid-cols-3 gap-2 p-1.5 rounded-2xl bg-slate-950 border border-white/10">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setAuthError('');
                }}
                className={`py-2.5 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  authMode === 'login'
                    ? 'bg-sky-500 text-slate-950 shadow'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <KeyRound className="w-4 h-4" />
                Masuk Akun Guru
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('register');
                  setAuthError('');
                }}
                className={`py-2.5 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  authMode === 'register'
                    ? 'bg-emerald-500 text-slate-950 shadow'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <UserPlus className="w-4 h-4" />
                Daftar Akun Baru
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('viewer');
                  setViewerError('');
                  setViewerNotice('');
                }}
                className={`py-2.5 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  authMode === 'viewer'
                    ? 'bg-amber-400 text-slate-950 shadow'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Eye className="w-4 h-4" />
                Lihat Laporan (Izin Guru)
              </button>
            </div>

            {authMode === 'login' && (
              <form
                onSubmit={handleTeacherLogin}
                className="w-full max-w-md rounded-2xl bg-slate-800/80 border border-white/10 p-6 space-y-4"
              >
                <div className="w-12 h-12 rounded-xl bg-sky-500/20 border border-sky-400/30 flex items-center justify-center mx-auto">
                  <Lock className="w-6 h-6 text-sky-300" />
                </div>
                <div className="text-center">
                  <h3 className="font-display text-lg font-bold text-white">
                    Masuk Akun Guru
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    Semua materi, kode game, dan laporan siswa tersimpan pribadi di akun email guru Anda dan hanya bisa diakses oleh Anda.
                  </p>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Email Guru
                    </label>
                    <input
                      type="email"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="contoh: ibu.siti@sekolah.sch.id"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/15 text-white text-sm focus:outline-none focus:border-sky-400"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Sandi / PIN Guru
                    </label>
                    <input
                      type="password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Masukkan sandi atau PIN Anda..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/15 text-white text-sm focus:outline-none focus:border-sky-400"
                      required
                    />
                  </div>
                </div>

                {authError && (
                  <div className="px-3 py-2 rounded-xl bg-rose-950/70 border border-rose-500/40 text-xs text-rose-300 font-semibold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{authError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmittingAuth}
                  className="w-full py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isSubmittingAuth && (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  )}
                  Masuk ke Akun Guru
                </button>

                <p className="text-center text-xs text-slate-400">
                  Belum punya akun guru?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('register');
                      setAuthError('');
                    }}
                    className="text-emerald-300 hover:underline font-bold cursor-pointer"
                  >
                    Daftar Akun Baru
                  </button>
                </p>
              </form>
            )}

            {authMode === 'register' && (
              <form
                onSubmit={handleTeacherRegister}
                className="w-full max-w-md rounded-2xl bg-slate-800/80 border border-emerald-400/25 p-6 space-y-4"
              >
                <div className="w-12 h-12 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center mx-auto">
                  <UserPlus className="w-6 h-6 text-emerald-300" />
                </div>
                <div className="text-center">
                  <h3 className="font-display text-lg font-bold text-white">
                    Daftar Akun Guru Baru
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    Buat akun pribadi dengan email dan sandi/PIN Anda sendiri agar data materi dan laporan nilai siswa tidak bisa diakses guru atau pihak lain tanpa izin.
                  </p>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Nama Guru
                    </label>
                    <input
                      type="text"
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="Contoh: Ibu Siti Aminah, S.Pd."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/15 text-white text-sm focus:outline-none focus:border-emerald-400"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Email Guru
                    </label>
                    <input
                      type="email"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="contoh: ibu.siti@sekolah.sch.id"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/15 text-white text-sm focus:outline-none focus:border-emerald-400"
                      required
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Buat Sandi / PIN
                      </label>
                      <input
                        type="password"
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Min. 4 karakter"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/15 text-white text-sm focus:outline-none focus:border-emerald-400"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Ulangi Sandi / PIN
                      </label>
                      <input
                        type="password"
                        value={regConfirmPassword}
                        onChange={(e) => setRegConfirmPassword(e.target.value)}
                        placeholder="Ketik ulang"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/15 text-white text-sm focus:outline-none focus:border-emerald-400"
                        required
                      />
                    </div>
                  </div>
                </div>

                {authError && (
                  <div className="px-3 py-2 rounded-xl bg-rose-950/70 border border-rose-500/40 text-xs text-rose-300 font-semibold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{authError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmittingAuth}
                  className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isSubmittingAuth && (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  )}
                  Buat Akun &amp; Masuk Dashboard
                </button>
              </form>
            )}

            {authMode === 'viewer' && (
              <div className="w-full max-w-2xl space-y-4">
                {viewerError && (
                  <div className="px-4 py-2.5 rounded-xl bg-rose-950/80 border border-rose-400/50 text-rose-200 text-xs font-semibold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>{viewerError}</span>
                  </div>
                )}
                {viewerNotice && (
                  <div className="px-4 py-2.5 rounded-xl bg-emerald-950/80 border border-emerald-400/50 text-emerald-200 text-xs font-semibold flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>{viewerNotice}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Form A: Enter Approved Kode Izin */}
                  <form
                    onSubmit={handleOpenAuthorizedReport}
                    className="rounded-2xl bg-slate-800/80 border border-amber-400/30 p-5 space-y-3"
                  >
                    <div className="flex items-center gap-2 text-amber-300 font-bold text-sm">
                      <ShieldCheck className="w-5 h-5" />
                      Sudah Punya Kode Izin?
                    </div>
                    <p className="text-xs text-slate-400">
                      Masukkan email guru pemilik laporan, email Anda, dan Kode Izin yang telah disetujui guru untuk melihat laporan (hanya baca).
                    </p>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                        Email Guru Pemilik Laporan
                      </label>
                      <input
                        type="email"
                        value={viewTeacherEmail}
                        onChange={(e) => setViewTeacherEmail(e.target.value)}
                        placeholder="email.guru@sekolah.sch.id"
                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs text-white"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                        Email Anda (Penerima Izin)
                      </label>
                      <input
                        type="email"
                        value={viewMyEmail}
                        onChange={(e) => setViewMyEmail(e.target.value)}
                        placeholder="kepsek@sekolah.sch.id"
                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs text-white"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                        Kode Izin dari Guru
                      </label>
                      <input
                        type="text"
                        value={viewAccessCode}
                        onChange={(e) =>
                          setViewAccessCode(e.target.value.toUpperCase())
                        }
                        placeholder="Contoh: IZN-AB12CD"
                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs font-mono-num uppercase text-amber-300"
                        required
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={isViewerBusy}
                      className="w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {isViewerBusy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                      Buka Laporan (Mode Izin)
                    </button>
                  </form>

                  {/* Form B: Request Report Viewing Permission */}
                  <form
                    onSubmit={handleRequestReportAccess}
                    className="rounded-2xl bg-slate-800/80 border border-sky-400/25 p-5 space-y-3"
                  >
                    <div className="flex items-center gap-2 text-sky-300 font-bold text-sm">
                      <Send className="w-4 h-4" />
                      Minta Izin ke Guru
                    </div>
                    <p className="text-xs text-slate-400">
                      Ajukan permohonan kepada guru pemilik laporan. Guru dapat menyetujui dan memberikan Kode Izin melalui dashboard akun mereka.
                    </p>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                        Email Guru Pemilik Laporan
                      </label>
                      <input
                        type="email"
                        value={reqTeacherEmail}
                        onChange={(e) => setReqTeacherEmail(e.target.value)}
                        placeholder="email.guru@sekolah.sch.id"
                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs text-white"
                        required
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                          Nama Anda
                        </label>
                        <input
                          type="text"
                          value={reqName}
                          onChange={(e) => setReqName(e.target.value)}
                          placeholder="Kepala Sekolah / Ortu"
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs text-white"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                          Email Anda
                        </label>
                        <input
                          type="email"
                          value={reqEmail}
                          onChange={(e) => setReqEmail(e.target.value)}
                          placeholder="anda@sekolah.sch.id"
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs text-white"
                          required
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                        Keperluan / Catatan
                      </label>
                      <input
                        type="text"
                        value={reqNote}
                        onChange={(e) => setReqNote(e.target.value)}
                        placeholder="Contoh: Monitoring nilai kelas VII-A"
                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs text-white"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={isViewerBusy}
                      className="w-full py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {isViewerBusy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                      Kirim Permohonan Izin
                    </button>
                  </form>
                </div>
              </div>
            )}
          </div>
        ) : teacherSession && activeTab === 'materi' ? (
          /* ==================== TAB 2: TEACHER STUDIO ==================== */
          <div className="flex-1 overflow-y-auto custom-scroll p-4 sm:p-5">
            <TeacherMaterialModal
              embedded
              teacherSession={teacherSession}
              initialContent={teacherContent}
              onContentSaved={onTeacherContentSaved}
              launchedGames={launchedGames}
              initialEditGameCode={editingCodeFromReport}
              onEditCodeHandled={() => setEditingCodeFromReport(null)}
              onGameLaunched={(game) => {
                setLaunchedGames((prev) => [
                  game,
                  ...prev.filter((x) => x.code !== game.code),
                ]);
                const savedJoined = loadSavedJoinedGame();
                if (savedJoined && savedJoined.code === game.code) {
                  saveJoinedGame(game);
                  onGameUpdated?.(game);
                }
              }}
              onGamesUpdated={(games) => {
                setLaunchedGames(games);
                const savedJoined = loadSavedJoinedGame();
                if (savedJoined) {
                  const matched = games.find((g) => g.code === savedJoined.code);
                  if (matched) {
                    saveJoinedGame(matched);
                    onGameUpdated?.(matched);
                  }
                }
              }}
            />
          </div>
        ) : (
          /* ==================== TAB 1 (TEACHER OR AUTHORIZED VIEWER): REPORTS ==================== */
          <div className="flex-1 overflow-y-auto custom-scroll p-5 space-y-5">
            {isReadOnlyViewer && viewerAccessState && (
              <div className="rounded-xl bg-amber-950/60 border border-amber-400/50 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-100">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>
                    Anda sedang melihat laporan milik{' '}
                    <strong>{viewerAccessState.teacherName}</strong> (
                    {viewerAccessState.teacherEmail}) atas nama{' '}
                    <strong>{viewerAccessState.viewerName}</strong> (Hanya Baca).
                  </span>
                </div>
              </div>
            )}

            {statusMsg && (
              <div className="px-3.5 py-2 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-xs text-emerald-200 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{statusMsg}</span>
              </div>
            )}

            {!selectedFolder ? (
              /* ==================== FOLDER LIST VIEW ("HASIL" WAYGROUND STYLE) ==================== */
              <div className="space-y-4">
                {/* Header & Search */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-xl sm:text-2xl font-bold text-white flex items-center gap-2">
                      Hasil
                      <span className="text-xs font-semibold text-slate-400 font-sans">
                        (Folder Laporan Terpisah Per Materi)
                      </span>
                    </h3>
                  </div>

                  <div className="relative w-full sm:w-72">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={folderSearch}
                      onChange={(e) => setFolderSearch(e.target.value)}
                      placeholder="Cari berdasarkan nama laporan atau kode..."
                      className="w-full pl-9 pr-3 py-2 rounded-full bg-slate-800/90 border border-white/15 text-xs sm:text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400"
                    />
                  </div>
                </div>

                {/* Filter Bar: Segmented Status Pills + Class & Date Dropdowns */}
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setFolderStatusFilter('all')}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer border transition-colors ${
                        folderStatusFilter === 'all'
                          ? 'bg-slate-800 border-sky-400 text-white shadow'
                          : 'bg-transparent border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      <span>Semua</span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-700 text-[10px] font-mono-num text-slate-200">
                        {materialFolders.length}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFolderStatusFilter('active')}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer border transition-colors ${
                        folderStatusFilter === 'active'
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 shadow'
                          : 'bg-transparent border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      <span>Sedang berjalan</span>
                      <span className="font-mono-num text-[11px] opacity-80">
                        ({activeFoldersCount})
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFolderStatusFilter('ended')}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer border transition-colors ${
                        folderStatusFilter === 'ended'
                          ? 'bg-slate-700 border-slate-400 text-white shadow'
                          : 'bg-transparent border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      <span>Selesai</span>
                      <span className="font-mono-num text-[11px] opacity-80">
                        ({endedFoldersCount})
                      </span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={folderClassFilter}
                      onChange={(e) => setFolderClassFilter(e.target.value)}
                      className="px-3 py-1.5 rounded-xl bg-slate-800 border border-white/15 text-xs font-semibold text-slate-200 focus:outline-none focus:border-sky-400 cursor-pointer"
                    >
                      <option value="all">Semua Kelas</option>
                      {availableClasses.map((cls) => (
                        <option key={cls} value={cls}>
                          Kelas {cls}
                        </option>
                      ))}
                    </select>

                    <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-800 border border-white/15 text-xs font-semibold text-slate-200">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      <select
                        value={folderDateFilter}
                        onChange={(e) =>
                          setFolderDateFilter(
                            e.target.value as 'all' | 'today' | '7d' | '30d'
                          )
                        }
                        className="bg-transparent text-xs font-semibold text-slate-200 focus:outline-none cursor-pointer"
                      >
                        <option value="all" className="bg-slate-900">
                          Filter menurut Tanggal
                        </option>
                        <option value="today" className="bg-slate-900">
                          Hari Ini
                        </option>
                        <option value="7d" className="bg-slate-900">
                          7 Hari Terakhir
                        </option>
                        <option value="30d" className="bg-slate-900">
                          30 Hari Terakhir
                        </option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Per-Material Folder Table */}
                <div className="rounded-xl border border-white/10 bg-slate-950/60 overflow-x-auto">
                  {filteredFolders.length === 0 ? (
                    <div className="py-10 px-4 text-center space-y-2">
                      <Folder className="w-9 h-9 text-slate-500 mx-auto" />
                      <div className="text-sm font-bold text-slate-300">
                        Belum ada folder laporan materi yang cocok
                      </div>
                      <p className="text-xs text-slate-400">
                        Luncurkan materi di tab &ldquo;Materi, Soal &amp; Luncurkan Game&rdquo; untuk membuat folder laporan baru per materi.
                      </p>
                    </div>
                  ) : (
                    <table className="w-full text-left border-collapse text-xs sm:text-sm">
                      <thead>
                        <tr className="border-b border-white/10 bg-slate-800/70 text-slate-400 text-xs">
                          <th className="py-3 px-3.5 font-semibold">
                            Nama aktivitas
                          </th>
                          <th className="py-3 px-2.5 font-semibold">Tanggal</th>
                          <th className="py-3 px-2.5 font-semibold text-center">
                            Peserta
                          </th>
                          <th className="py-3 px-2.5 font-semibold">Kode</th>
                          <th className="py-3 px-2.5 font-semibold">Kelas</th>
                          <th className="py-3 px-3.5 font-semibold text-right">
                            Tindakan
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {filteredFolders.map((folder) => {
                          const dateStr = folder.createdAt
                            ? new Date(folder.createdAt).toLocaleDateString(
                                'id-ID',
                                { day: 'numeric', month: 'short' }
                              )
                            : '-';
                          return (
                            <tr
                              key={folder.key}
                              className="hover:bg-slate-800/45 transition-colors group"
                            >
                              <td className="py-3 px-3.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedFolderKey(folder.key);
                                    setSearch('');
                                    setSelectedStudent(null);
                                  }}
                                  className="text-left flex items-start gap-2.5 cursor-pointer group"
                                >
                                  <div className="w-8 h-8 rounded-lg bg-amber-400/15 border border-amber-400/30 flex items-center justify-center shrink-0 mt-0.5">
                                    <Folder className="w-4 h-4 text-amber-300" />
                                  </div>
                                  <div>
                                    <div className="font-bold text-white group-hover:text-sky-300 transition-colors">
                                      {folder.title}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] mt-0.5">
                                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-semibold">
                                        Kuis ({folder.questionCount} Soal)
                                      </span>
                                      <span className="text-slate-500">·</span>
                                      {folder.active ? (
                                        <span className="text-emerald-400 font-semibold flex items-center gap-1">
                                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" />
                                          Sedang berjalan
                                        </span>
                                      ) : (
                                        <span className="text-slate-400 font-semibold">
                                          Selesai
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </button>
                              </td>
                              <td className="py-3 px-2.5 text-slate-300 whitespace-nowrap font-mono-num text-xs">
                                {dateStr}
                              </td>
                              <td className="py-3 px-2.5 text-center font-mono-num font-bold text-white">
                                {folder.pesertaCount}
                              </td>
                              <td className="py-3 px-2.5 font-mono-num font-bold text-amber-300">
                                {folder.code}
                              </td>
                              <td className="py-3 px-2.5 text-xs text-slate-300 max-w-[140px] truncate">
                                {folder.classes.length > 0
                                  ? folder.classes.join(', ')
                                  : '-'}
                              </td>
                              <td className="py-3 px-3.5 text-right">
                                <div className="flex flex-wrap items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedFolderKey(folder.key);
                                      setSearch('');
                                      setSelectedStudent(null);
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-sky-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                                  >
                                    <FolderOpen className="w-3.5 h-3.5" />
                                    Buka Folder
                                  </button>

                                  {!isReadOnlyViewer && folder.hasGame && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleEditQuestionsFromFolder(
                                            folder.code
                                          )
                                        }
                                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/15 text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                                      >
                                        <Edit3 className="w-3.5 h-3.5 text-amber-300" />
                                        Sunting Pertanyaan
                                      </button>
                                      <button
                                        type="button"
                                        disabled={
                                          togglingFolderCode === folder.code
                                        }
                                        onClick={() =>
                                          handleToggleFolderStatus(
                                            folder.code,
                                            folder.active
                                          )
                                        }
                                        className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                                          folder.active
                                            ? 'bg-rose-500/15 hover:bg-rose-500/30 border-rose-400/40 text-rose-200'
                                            : 'bg-emerald-500/15 hover:bg-emerald-500/30 border-emerald-400/40 text-emerald-200'
                                        }`}
                                      >
                                        {folder.active ? (
                                          <>
                                            <Lock className="w-3 h-3" />
                                            Tutup Sesi
                                          </>
                                        ) : (
                                          <>
                                            <Play className="w-3 h-3" />
                                            Buka lagi
                                          </>
                                        )}
                                      </button>
                                    </>
                                  )}

                                  {!isReadOnlyViewer &&
                                    (confirmDeleteFolderKey === folder.key ? (
                                      <div className="inline-flex items-center gap-1 rounded-lg bg-rose-950/80 border border-rose-500/50 px-2 py-1">
                                        <span className="text-[11px] font-bold text-rose-200 mr-0.5">
                                          Hapus?
                                        </span>
                                        <button
                                          type="button"
                                          disabled={
                                            deletingFolderKey === folder.key
                                          }
                                          onClick={() =>
                                            handleDeleteFolder(folder)
                                          }
                                          className="px-2 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                        >
                                          {deletingFolderKey === folder.key ? (
                                            <Loader2 className="w-3 h-3 animate-spin" />
                                          ) : null}
                                          Ya, Hapus
                                        </button>
                                        <button
                                          type="button"
                                          disabled={
                                            deletingFolderKey === folder.key
                                          }
                                          onClick={() =>
                                            setConfirmDeleteFolderKey(null)
                                          }
                                          className="px-2 py-1 rounded bg-slate-700 hover:bg-slate-600 text-slate-200 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                                        >
                                          Batal
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setConfirmDeleteFolderKey(folder.key)
                                        }
                                        title="Hapus folder laporan ini"
                                        className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                        Hapus
                                      </button>
                                    ))}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>

                {/* Global Backup / Import Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                  <span className="text-slate-400">
                    Klik salah satu folder materi di atas untuk melihat rincian nilai &amp; log siswa khusus materi tersebut.
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => exportStudentsExcel(activeReportStudents)}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-emerald-300 font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      Ekspor Semua (.xls)
                    </button>
                    <button
                      type="button"
                      onClick={() => exportStudentsCSV(activeReportStudents)}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-sky-300 font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Semua CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportAllJson(activeReportStudents)}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-200 font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Backup JSON
                    </button>
                    {!isReadOnlyViewer && (
                      <>
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          Impor JSON
                        </button>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept=".json"
                          multiple
                          onChange={handleImportFiles}
                          className="hidden"
                        />
                      </>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              /* ==================== OPENED MATERIAL FOLDER DETAIL VIEW ==================== */
              <div className="space-y-4">
                {/* Back button + Folder Header */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFolderKey(null);
                      setSearch('');
                      setSelectedStudent(null);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 text-xs font-bold text-slate-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Kembali ke Semua Folder Hasil
                  </button>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        exportMaterialFolderExcel(
                          selectedFolder.title,
                          selectedFolder.code,
                          selectedFolderStudentsFiltered
                        )
                      }
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-4 h-4" />
                      Ekspor Excel Folder Ini
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        exportMaterialFolderCSV(
                          selectedFolder.title,
                          selectedFolder.code,
                          selectedFolderStudentsFiltered
                        )
                      }
                      className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      Ekspor CSV Folder Ini
                    </button>
                  </div>
                </div>

                {/* Folder Title Banner */}
                <div className="rounded-2xl bg-slate-800/75 border border-amber-400/35 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-11 h-11 rounded-xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center shrink-0">
                      <FolderOpen className="w-6 h-6 text-amber-300" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-lg font-bold text-white">
                          {selectedFolder.title}
                        </h3>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold flex items-center gap-1 ${
                            selectedFolder.active
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-slate-700 text-slate-300'
                          }`}
                        >
                          {selectedFolder.active ? (
                            <>
                              <Unlock className="w-3 h-3" />
                              Sedang berjalan
                            </>
                          ) : (
                            <>
                              <Lock className="w-3 h-3" />
                              Selesai
                            </>
                          )}
                        </span>
                      </div>
                      <div className="text-xs text-slate-300 mt-0.5 flex flex-wrap items-center gap-2">
                        <span>
                          Kode Unik:{' '}
                          <strong className="font-mono-num text-amber-300">
                            {selectedFolder.code}
                          </strong>
                        </span>
                        <span>·</span>
                        <span>{selectedFolder.questionCount} Soal</span>
                        {selectedFolder.createdAt && (
                          <>
                            <span>·</span>
                            <span>
                              Dibuat:{' '}
                              {new Date(
                                selectedFolder.createdAt
                              ).toLocaleString('id-ID', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric',
                              })}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {!isReadOnlyViewer && (
                    <div className="flex flex-wrap items-center gap-2">
                      {selectedFolder.hasGame && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              handleEditQuestionsFromFolder(selectedFolder.code)
                            }
                            className="px-3 py-1.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-sky-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            Sunting Pertanyaan
                          </button>
                          <button
                            type="button"
                            disabled={
                              togglingFolderCode === selectedFolder.code
                            }
                            onClick={() =>
                              handleToggleFolderStatus(
                                selectedFolder.code,
                                selectedFolder.active
                              )
                            }
                            className={`px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer disabled:opacity-50 ${
                              selectedFolder.active
                                ? 'bg-rose-500/20 hover:bg-rose-500/35 border-rose-400/40 text-rose-200'
                                : 'bg-emerald-500/20 hover:bg-emerald-500/35 border-emerald-400/40 text-emerald-200'
                            }`}
                          >
                            {selectedFolder.active ? 'Tutup Sesi' : 'Buka lagi'}
                          </button>
                        </>
                      )}

                      {confirmDeleteFolderKey === selectedFolder.key ? (
                        <div className="inline-flex items-center gap-1.5 rounded-xl bg-rose-950/80 border border-rose-500/50 px-2.5 py-1.5">
                          <span className="text-xs font-bold text-rose-200">
                            Hapus folder ini permanen?
                          </span>
                          <button
                            type="button"
                            disabled={deletingFolderKey === selectedFolder.key}
                            onClick={() => handleDeleteFolder(selectedFolder)}
                            className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            {deletingFolderKey === selectedFolder.key && (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            )}
                            Ya, Hapus
                          </button>
                          <button
                            type="button"
                            disabled={deletingFolderKey === selectedFolder.key}
                            onClick={() => setConfirmDeleteFolderKey(null)}
                            className="px-2.5 py-1 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-semibold cursor-pointer disabled:opacity-50"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDeleteFolderKey(selectedFolder.key)
                          }
                          className="px-3 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 text-rose-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Hapus Folder
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* 4 Scoped KPI Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-xl bg-slate-800/80 border border-white/10 p-3.5">
                    <div className="text-xs text-slate-400">
                      Peserta Materi Ini
                    </div>
                    <div className="font-mono-num text-2xl font-bold text-white mt-0.5">
                      {selectedFolder.pesertaCount}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-800/80 border border-white/10 p-3.5">
                    <div className="text-xs text-slate-400">Rata-rata Nilai</div>
                    <div className="font-mono-num text-2xl font-bold text-emerald-400 mt-0.5">
                      {selectedFolder.avgGrade}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-800/80 border border-white/10 p-3.5">
                    <div className="text-xs text-slate-400">Sesi Tuntas</div>
                    <div className="font-mono-num text-2xl font-bold text-sky-400 mt-0.5">
                      {selectedFolder.completedRunsCount}x
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-800/80 border border-white/10 p-3.5">
                    <div className="text-xs text-slate-400">Skor Tertinggi</div>
                    <div className="font-mono-num text-2xl font-bold text-amber-400 mt-0.5">
                      {selectedFolder.bestScore}
                    </div>
                  </div>
                </div>

                {/* Scoped Student Search */}
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={`Cari nama siswa atau kelas di folder "${selectedFolder.title}"...`}
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-800 border border-white/10 text-sm text-white focus:outline-none focus:border-sky-400"
                  />
                </div>

                {/* Table 1: Rekap Nilai Siswa Khusus Materi Ini */}
                <div className="space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-sky-300">
                    Rekap Nilai Siswa · {selectedFolder.title} (Kode{' '}
                    {selectedFolder.code})
                  </div>
                  <div className="rounded-xl border border-white/10 bg-slate-950/60 overflow-x-auto">
                    {selectedFolderStudentsFiltered.length === 0 ? (
                      <p className="text-xs text-slate-400 py-6 text-center">
                        Belum ada siswa yang mengerjakan kuis pada materi/kode ini.
                      </p>
                    ) : (
                      <table className="w-full text-left border-collapse text-xs sm:text-sm">
                        <thead>
                          <tr className="border-b border-white/10 bg-slate-800/70 text-slate-300">
                            <th className="py-3 px-3">Nama Siswa</th>
                            <th className="py-3 px-2.5">Kelas</th>
                            <th className="py-3 px-2.5 text-center">Percobaan</th>
                            <th className="py-3 px-2.5 text-center">
                              Benar / Soal
                            </th>
                            <th className="py-3 px-2.5 text-center">
                              Nilai Terbaik
                            </th>
                            <th className="py-3 px-2.5 text-right">
                              Skor Terbaik
                            </th>
                            <th className="py-3 px-2.5 text-right">Waktu</th>
                            {!isReadOnlyViewer && (
                              <th className="py-3 px-3 text-right">Aksi</th>
                            )}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                          {selectedFolderStudentsFiltered.map((row) => (
                            <tr
                              key={row.student.id}
                              className="hover:bg-slate-800/40 transition-colors"
                            >
                              <td className="py-2.5 px-3 font-semibold text-white">
                                <button
                                  type="button"
                                  onClick={() => setSelectedStudent(row.student)}
                                  className="hover:text-sky-300 text-left cursor-pointer"
                                >
                                  {row.name}
                                </button>
                              </td>
                              <td className="py-2.5 px-2.5 text-slate-300">
                                {row.kelas}
                              </td>
                              <td className="py-2.5 px-2.5 text-center font-mono-num text-slate-300">
                                {row.attemptsCount}x{' '}
                                <span className="text-sky-400">
                                  ({row.completedCount} tuntas)
                                </span>
                              </td>
                              <td className="py-2.5 px-2.5 text-center font-mono-num">
                                <span className="text-emerald-400">
                                  {row.totalCorrect}
                                </span>
                                /{row.totalQuestions}
                              </td>
                              <td className="py-2.5 px-2.5 text-center font-mono-num font-bold">
                                <span
                                  className={`px-2 py-0.5 rounded-md ${
                                    row.bestGrade >= 75
                                      ? 'bg-emerald-500/20 text-emerald-300'
                                      : row.bestGrade >= 50
                                        ? 'bg-amber-500/20 text-amber-300'
                                        : 'bg-slate-700 text-slate-300'
                                  }`}
                                >
                                  {row.bestGrade}
                                </span>
                              </td>
                              <td className="py-2.5 px-2.5 text-right font-mono-num text-amber-300">
                                {row.bestScore}
                              </td>
                              <td className="py-2.5 px-2.5 text-right font-mono-num text-slate-300">
                                {formatPlayTime(row.playTimeSeconds)}
                              </td>
                              {!isReadOnlyViewer && (
                                <td className="py-2.5 px-3 text-right">
                                  <button
                                    type="button"
                                    onClick={() => handleDelete(row.student.id)}
                                    title="Hapus data siswa dari laporan Anda"
                                    className="p-1.5 rounded-lg hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>

                {selectedStudent && (
                  <div className="rounded-xl bg-slate-800/80 border border-sky-400/30 p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="font-bold text-white">
                        Detail Siswa: {selectedStudent.name} (
                        {selectedStudent.kelas})
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedStudent(null)}
                        className="text-xs text-slate-400 hover:text-white cursor-pointer"
                      >
                        Tutup Detail
                      </button>
                    </div>
                    <div className="text-xs text-slate-300">
                      Skor Terbaik Keseluruhan:{' '}
                      <strong>{selectedStudent.bestScore}</strong> · Koin:{' '}
                      <strong>{selectedStudent.totalCoins}</strong> · Level
                      Terakhir: <strong>Level {selectedStudent.lastLevel}</strong>{' '}
                      · Materi Dipelajari:{' '}
                      <strong>
                        {selectedStudent.learnedMaterialIds.length} bagian
                      </strong>
                    </div>
                  </div>
                )}

                {/* Table 2: Log Aktivitas Khusus Materi Ini */}
                <div className="space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                    Log Aktivitas Siswa di Folder Ini (
                    {selectedFolderSubmissionsFiltered.length} Sesi)
                  </div>
                  <div className="rounded-xl border border-white/10 bg-slate-950/60 overflow-x-auto max-h-64 custom-scroll">
                    {selectedFolderSubmissionsFiltered.length === 0 ? (
                      <p className="text-xs text-slate-400 py-5 text-center">
                        Belum ada log pengerjaan kuis pada folder materi ini.
                      </p>
                    ) : (
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-white/10 bg-slate-800/70 text-slate-300">
                            <th className="py-2.5 px-3">Waktu</th>
                            <th className="py-2.5 px-2.5">Nama &amp; Kelas</th>
                            <th className="py-2.5 px-2.5 text-center">
                              Dijawab
                            </th>
                            <th className="py-2.5 px-2.5 text-center">
                              Nilai Sesi
                            </th>
                            <th className="py-2.5 px-2.5 text-right">Skor</th>
                            <th className="py-2.5 px-3 text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                          {selectedFolderSubmissionsFiltered
                            .slice(0, 50)
                            .map((row) => {
                              const isCompleted =
                                !row.crashedToStart &&
                                row.questionsAnswered >= row.totalQuestions;
                              return (
                                <tr
                                  key={`${row.studentId}_${row.sessionId}`}
                                  className="hover:bg-slate-800/40"
                                >
                                  <td className="py-2 px-3 text-slate-400 whitespace-nowrap">
                                    {new Date(row.date).toLocaleString(
                                      'id-ID',
                                      {
                                        day: '2-digit',
                                        month: 'short',
                                        hour: '2-digit',
                                        minute: '2-digit',
                                      }
                                    )}
                                  </td>
                                  <td className="py-2 px-2.5 font-semibold text-white">
                                    {row.name}{' '}
                                    <span className="text-slate-400 font-normal">
                                      ({row.kelas})
                                    </span>
                                  </td>
                                  <td className="py-2 px-2.5 text-center font-mono-num">
                                    <span className="text-emerald-400">
                                      {row.correctAnswers}
                                    </span>
                                    /{row.totalQuestions}
                                  </td>
                                  <td className="py-2 px-2.5 text-center font-mono-num font-bold text-amber-300">
                                    {row.grade}
                                  </td>
                                  <td className="py-2 px-2.5 text-right font-mono-num text-slate-300">
                                    {row.score}
                                  </td>
                                  <td className="py-2 px-3 text-right">
                                    <span
                                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                        isCompleted
                                          ? 'bg-emerald-500/20 text-emerald-300'
                                          : row.crashedToStart
                                            ? 'bg-rose-500/20 text-rose-300'
                                            : 'bg-amber-500/20 text-amber-300'
                                      }`}
                                    >
                                      {isCompleted
                                        ? `Tuntas (${row.totalQuestions} Soal)`
                                        : row.crashedToStart
                                          ? 'Tertangkap Guru'
                                          : `Selesai (${row.questionsAnswered}/${row.totalQuestions})`}
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Teacher-only: Report Viewing Permissions & Password Management */}
            {teacherSession && !isReadOnlyViewer && (
              <>
                <div className="rounded-2xl bg-slate-800/60 border border-amber-400/30 p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-5 h-5 text-amber-300" />
                      <div>
                        <div className="text-sm font-bold text-white">
                          Izin Akses Melihat Laporan (Kontrol Guru)
                        </div>
                        <div className="text-xs text-slate-400">
                          Pihak lain (Kepala Sekolah, Wali Kelas, atau Orang Tua) wajib mendapatkan izin &amp; Kode Izin dari Anda untuk melihat laporan nilai siswa ini.
                        </div>
                      </div>
                    </div>
                  </div>

                  {latestIssuedCode && (
                    <div className="rounded-xl bg-emerald-950/70 border border-emerald-400/50 p-3.5 flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs text-emerald-100 space-y-0.5">
                        <div className="font-bold text-emerald-300">
                          Kode Izin Laporan Aktif untuk {latestIssuedCode.viewerEmail}:
                        </div>
                        <div>
                          Berikan <strong>Email Guru ({latestIssuedCode.teacherEmail})</strong> dan Kode Izin:{' '}
                          <code className="px-2 py-0.5 rounded bg-slate-950 text-amber-300 font-mono-num font-bold text-sm">
                            {latestIssuedCode.code}
                          </code>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyAccessCode(latestIssuedCode.code)
                        }
                        className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                      >
                        {copiedAccessCode ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        {copiedAccessCode ? 'Disalin!' : 'Salin Kode Izin'}
                      </button>
                    </div>
                  )}

                  {/* Direct Grant Form */}
                  <form
                    onSubmit={handleGrantDirectPermission}
                    className="grid grid-cols-1 sm:grid-cols-4 gap-2"
                  >
                    <input
                      type="text"
                      value={grantName}
                      onChange={(e) => setGrantName(e.target.value)}
                      placeholder="Nama Penerima Izin"
                      className="px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs text-white"
                      required
                    />
                    <input
                      type="email"
                      value={grantEmail}
                      onChange={(e) => setGrantEmail(e.target.value)}
                      placeholder="Email Penerima Izin"
                      className="px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs text-white"
                      required
                    />
                    <input
                      type="text"
                      value={grantNote}
                      onChange={(e) => setGrantNote(e.target.value)}
                      placeholder="Catatan (opsional)"
                      className="px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs text-white"
                    />
                    <button
                      type="submit"
                      disabled={isGrantingPerm}
                      className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {isGrantingPerm ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <UserCheck className="w-3.5 h-3.5" />
                      )}
                      Beri Izin &amp; Buat Kode
                    </button>
                  </form>

                  {/* Existing Permission Requests & Granted List */}
                  {permissions.length > 0 && (
                    <div className="space-y-2 max-h-52 overflow-y-auto custom-scroll">
                      {permissions.map((perm) => (
                        <div
                          key={perm.id}
                          className="rounded-xl bg-slate-950/80 border border-white/10 p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-white">
                                {perm.requesterName}
                              </span>
                              <span className="text-sky-300 flex items-center gap-1">
                                <Mail className="w-3 h-3" />
                                {perm.requesterEmail}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  perm.status === 'approved'
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : perm.status === 'pending'
                                      ? 'bg-amber-500/20 text-amber-300'
                                      : 'bg-rose-500/20 text-rose-300'
                                }`}
                              >
                                {perm.status === 'approved'
                                  ? 'Diizinkan'
                                  : perm.status === 'pending'
                                    ? 'Menunggu Persetujuan'
                                    : 'Izin Dicabut'}
                              </span>
                            </div>
                            {perm.note && (
                              <div className="text-[11px] text-slate-400">
                                Catatan: {perm.note}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5">
                            {perm.status !== 'approved' && (
                              <button
                                type="button"
                                disabled={permActionId === perm.id}
                                onClick={() =>
                                  handleUpdatePermissionStatus(
                                    perm.id,
                                    'approve'
                                  )
                                }
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <Check className="w-3.5 h-3.5" />
                                Setujui &amp; Buat Kode
                              </button>
                            )}
                            {perm.status === 'approved' && (
                              <>
                                <button
                                  type="button"
                                  disabled={permActionId === perm.id}
                                  onClick={() =>
                                    handleUpdatePermissionStatus(
                                      perm.id,
                                      'approve'
                                    )
                                  }
                                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold cursor-pointer disabled:opacity-50"
                                >
                                  Buat Kode Baru
                                </button>
                                <button
                                  type="button"
                                  disabled={permActionId === perm.id}
                                  onClick={() =>
                                    handleUpdatePermissionStatus(
                                      perm.id,
                                      'revoke'
                                    )
                                  }
                                  className="px-2.5 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 text-rose-200 font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  Cabut Izin
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Change Teacher Password / PIN */}
                <form
                  onSubmit={handleUpdatePassword}
                  className="rounded-xl bg-slate-800/50 border border-white/10 p-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="text-xs text-slate-300">
                    Ubah Sandi / PIN Akun Guru ({teacherSession.email}):
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="password"
                      value={currentPasswordInput}
                      onChange={(e) => setCurrentPasswordInput(e.target.value)}
                      placeholder="Sandi / PIN lama"
                      className="px-3 py-1.5 rounded-lg bg-slate-950 border border-white/15 text-xs text-white"
                      required
                    />
                    <input
                      type="password"
                      value={newPasswordInput}
                      onChange={(e) => setNewPasswordInput(e.target.value)}
                      placeholder="Sandi / PIN baru (min. 4)"
                      className="px-3 py-1.5 rounded-lg bg-slate-950 border border-white/15 text-xs text-white"
                      required
                    />
                    <button
                      type="submit"
                      disabled={isUpdatingPassword}
                      className="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                    >
                      {isUpdatingPassword ? 'Menyimpan...' : 'Simpan Sandi'}
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
