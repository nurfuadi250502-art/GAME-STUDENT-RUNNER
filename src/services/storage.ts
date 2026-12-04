import {
  GameSettings,
  LaunchedGameSession,
  QuestionType,
  QuizQuestion,
  ReportPermissionItem,
  RunSessionRecord,
  StudentProfile,
  TeacherAccountInfo,
  TeacherMaterialConfig,
} from '../types/game';

const STUDENTS_KEY = 'bank_runner_students_v2';
const ACTIVE_ID_KEY = 'bank_runner_active_student_v2';
const TEACHER_SESSION_KEY = 'student_runner_teacher_session_v1';
const TEACHER_CONTENT_KEY = 'bank_runner_teacher_content_v1';
const JOINED_GAME_KEY = 'bank_runner_joined_game_v1';

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  questionCount: 5,
  gateIntervalMinSeconds: 30,
  gateIntervalMaxSeconds: 60,
  questionTimeLimitSeconds: 30,
  gameDurationSeconds: 0,
};

export function normalizeGameSettings(
  gs?: Partial<GameSettings> | null,
  fallbackQuestionCount = 5
): GameSettings {
  const clamp = (val: unknown, min: number, max: number, fb: number) => {
    const n = Math.round(Number(val));
    if (!Number.isFinite(n)) return fb;
    return Math.min(max, Math.max(min, n));
  };
  const safeFallbackCount = clamp(fallbackQuestionCount, 1, 30, 5);
  const questionCount = clamp(
    gs?.questionCount,
    1,
    30,
    safeFallbackCount
  );
  const gateIntervalMinSeconds = clamp(
    gs?.gateIntervalMinSeconds,
    5,
    180,
    DEFAULT_GAME_SETTINGS.gateIntervalMinSeconds
  );
  const rawMax = clamp(
    gs?.gateIntervalMaxSeconds,
    5,
    180,
    DEFAULT_GAME_SETTINGS.gateIntervalMaxSeconds
  );
  const gateIntervalMaxSeconds = Math.max(gateIntervalMinSeconds, rawMax);
  const questionTimeLimitSeconds = clamp(
    gs?.questionTimeLimitSeconds,
    5,
    300,
    DEFAULT_GAME_SETTINGS.questionTimeLimitSeconds
  );
  const gameDurationSeconds = clamp(
    gs?.gameDurationSeconds,
    0,
    3600,
    DEFAULT_GAME_SETTINGS.gameDurationSeconds
  );

  return {
    questionCount,
    gateIntervalMinSeconds,
    gateIntervalMaxSeconds,
    questionTimeLimitSeconds,
    gameDurationSeconds,
  };
}

export function getDefaultTeacherContent(): TeacherMaterialConfig {
  return {
    enabled: false,
    topicTitle: '',
    materialText: '',
    summary: '',
    keyFacts: [],
    example: '',
    questions: [],
    gameSettings: { ...DEFAULT_GAME_SETTINGS },
    updatedAt: new Date().toISOString(),
  };
}

export function loadTeacherSession(): TeacherAccountInfo | null {
  try {
    const raw = localStorage.getItem(TEACHER_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TeacherAccountInfo>;
    if (!parsed.email || !parsed.token || !parsed.teacherId) return null;
    return {
      teacherId: parsed.teacherId,
      email: parsed.email,
      name: parsed.name || 'Guru',
      token: parsed.token,
    };
  } catch {
    return null;
  }
}

export function saveTeacherSession(session: TeacherAccountInfo): void {
  try {
    localStorage.setItem(TEACHER_SESSION_KEY, JSON.stringify(session));
  } catch {
    // ignore storage quota errors
  }
}

export function clearTeacherSession(): void {
  try {
    localStorage.removeItem(TEACHER_SESSION_KEY);
  } catch {
    // ignore
  }
}

function buildTeacherHeaders(
  session: TeacherAccountInfo,
  extra?: Record<string, string>
): Record<string, string> {
  return {
    'x-teacher-email': session.email,
    'x-teacher-token': session.token,
    ...(extra || {}),
  };
}

export function loadTeacherContent(): TeacherMaterialConfig {
  try {
    // Only load cached teacher draft if a teacher session is currently active on this browser
    if (!loadTeacherSession()) {
      return getDefaultTeacherContent();
    }
    const raw = localStorage.getItem(TEACHER_CONTENT_KEY);
    if (!raw) return getDefaultTeacherContent();
    const parsed = JSON.parse(raw) as Partial<TeacherMaterialConfig>;
    const qs = Array.isArray(parsed.questions) ? parsed.questions : [];
    return {
      ...getDefaultTeacherContent(),
      ...parsed,
      questions: qs,
      keyFacts: Array.isArray(parsed.keyFacts) ? parsed.keyFacts : [],
      gameSettings: normalizeGameSettings(
        parsed.gameSettings,
        qs.length > 0 ? qs.length : 5
      ),
    };
  } catch {
    return getDefaultTeacherContent();
  }
}

export function saveTeacherContent(
  content: TeacherMaterialConfig
): TeacherMaterialConfig {
  const next: TeacherMaterialConfig = {
    ...content,
    updatedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(TEACHER_CONTENT_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export function resetTeacherContent(): TeacherMaterialConfig {
  const fresh = getDefaultTeacherContent();
  try {
    localStorage.removeItem(TEACHER_CONTENT_KEY);
  } catch {
    // ignore
  }
  return fresh;
}

async function parseJsonSafe<T>(res: Response): Promise<T | null> {
  try {
    const text = await res.text();
    if (!text) return null;
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

export async function registerTeacherAccountServer(params: {
  name: string;
  email: string;
  password: string;
}): Promise<{
  ok: boolean;
  teacher?: TeacherAccountInfo;
  error?: string;
}> {
  try {
    const res = await fetch('/api/teacher/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await parseJsonSafe<{
      ok?: boolean;
      teacher?: TeacherAccountInfo;
      error?: string;
    }>(res);
    if (!res.ok || !data?.ok || !data.teacher) {
      return { ok: false, error: data?.error || 'Gagal mendaftar akun guru.' };
    }
    saveTeacherSession(data.teacher);
    return { ok: true, teacher: data.teacher };
  } catch {
    return { ok: false, error: 'Gagal terhubung ke server.' };
  }
}

export async function loginTeacherAccountServer(params: {
  email: string;
  password: string;
}): Promise<{
  ok: boolean;
  teacher?: TeacherAccountInfo;
  error?: string;
}> {
  try {
    const res = await fetch('/api/teacher/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await parseJsonSafe<{
      ok?: boolean;
      teacher?: TeacherAccountInfo;
      error?: string;
    }>(res);
    if (!res.ok || !data?.ok || !data.teacher) {
      return { ok: false, error: data?.error || 'Email atau Sandi/PIN guru salah.' };
    }
    saveTeacherSession(data.teacher);
    return { ok: true, teacher: data.teacher };
  } catch {
    return { ok: false, error: 'Gagal terhubung ke server.' };
  }
}

export async function verifyTeacherSessionServer(
  session: TeacherAccountInfo
): Promise<{
  valid: boolean;
  teacher?: Omit<TeacherAccountInfo, 'token'>;
}> {
  try {
    const res = await fetch('/api/teacher/me', {
      headers: buildTeacherHeaders(session),
    });
    if (!res.ok) return { valid: false };
    const data = await parseJsonSafe<{
      ok?: boolean;
      teacher?: Omit<TeacherAccountInfo, 'token'>;
    }>(res);
    if (!data?.ok || !data.teacher) return { valid: false };
    return { valid: true, teacher: data.teacher };
  } catch {
    return { valid: false };
  }
}

export async function logoutTeacherAccountServer(
  session: TeacherAccountInfo | null
): Promise<void> {
  clearTeacherSession();
  resetTeacherContent();
  if (!session) return;
  try {
    await fetch('/api/teacher/logout', {
      method: 'POST',
      headers: buildTeacherHeaders(session),
    });
  } catch {
    // ignore network error during logout
  }
}

export async function updateTeacherPasswordServer(
  session: TeacherAccountInfo,
  currentPassword: string,
  newPassword: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch('/api/teacher/password', {
      method: 'POST',
      headers: buildTeacherHeaders(session, {
        'Content-Type': 'application/json',
      }),
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const data = await parseJsonSafe<{ ok?: boolean; error?: string }>(res);
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        error: data?.error || 'Gagal memperbarui Sandi / PIN guru.',
      };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Gagal terhubung ke server.' };
  }
}

export async function fetchTeacherContentServer(
  session: TeacherAccountInfo
): Promise<TeacherMaterialConfig | null> {
  try {
    const res = await fetch('/api/teacher/content', {
      headers: buildTeacherHeaders(session),
    });
    if (!res.ok) return null;
    const data = await parseJsonSafe<Partial<TeacherMaterialConfig>>(res);
    if (!data || typeof data !== 'object') return null;
    const qs = Array.isArray(data.questions) ? data.questions : [];
    const normalized: TeacherMaterialConfig = {
      ...getDefaultTeacherContent(),
      ...data,
      questions: qs,
      keyFacts: Array.isArray(data.keyFacts) ? data.keyFacts : [],
      gameSettings: normalizeGameSettings(
        data.gameSettings,
        qs.length > 0 ? qs.length : 5
      ),
    };
    saveTeacherContent(normalized);
    return normalized;
  } catch {
    return null;
  }
}

export async function syncTeacherContentToServer(
  content: TeacherMaterialConfig,
  session: TeacherAccountInfo
): Promise<TeacherMaterialConfig> {
  const savedLocal = saveTeacherContent(content);
  try {
    const res = await fetch('/api/teacher/content', {
      method: 'POST',
      headers: buildTeacherHeaders(session, {
        'Content-Type': 'application/json',
      }),
      body: JSON.stringify(savedLocal),
    });
    if (res.ok) {
      const data = await parseJsonSafe<{ teacherContent?: TeacherMaterialConfig }>(res);
      if (data?.teacherContent) {
        return saveTeacherContent(data.teacherContent);
      }
    }
  } catch {
    // fallback to local if offline
  }
  return savedLocal;
}

export async function launchTeacherGameServer(
  content: TeacherMaterialConfig,
  session: TeacherAccountInfo
): Promise<{
  ok: boolean;
  game?: LaunchedGameSession;
  teacherContent?: TeacherMaterialConfig;
  error?: string;
}> {
  try {
    const res = await fetch('/api/teacher/launch', {
      method: 'POST',
      headers: buildTeacherHeaders(session, {
        'Content-Type': 'application/json',
      }),
      body: JSON.stringify(content),
    });
    const data = await parseJsonSafe<{
      game?: LaunchedGameSession;
      teacherContent?: TeacherMaterialConfig;
      error?: string;
    }>(res);
    if (!res.ok || !data?.game) {
      return {
        ok: false,
        error: data?.error || 'Gagal meluncurkan permainan.',
      };
    }
    if (data.teacherContent) {
      saveTeacherContent(data.teacherContent);
    }
    return {
      ok: true,
      game: data.game,
      teacherContent: data.teacherContent,
    };
  } catch {
    return { ok: false, error: 'Gagal terhubung ke server.' };
  }
}

export async function fetchTeacherGamesServer(
  session: TeacherAccountInfo
): Promise<LaunchedGameSession[]> {
  try {
    const res = await fetch('/api/teacher/games', {
      headers: buildTeacherHeaders(session),
    });
    if (!res.ok) return [];
    const data = await parseJsonSafe<{ games?: LaunchedGameSession[] }>(res);
    return Array.isArray(data?.games) ? data.games : [];
  } catch {
    return [];
  }
}

export async function toggleTeacherGameStatusServer(
  code: string,
  action: 'close' | 'reopen',
  session: TeacherAccountInfo
): Promise<LaunchedGameSession[]> {
  try {
    const res = await fetch(
      `/api/teacher/games/${encodeURIComponent(code)}/${action}`,
      {
        method: 'POST',
        headers: buildTeacherHeaders(session),
      }
    );
    if (!res.ok) return [];
    const data = await parseJsonSafe<{ games?: LaunchedGameSession[] }>(res);
    return Array.isArray(data?.games) ? data.games : [];
  } catch {
    return [];
  }
}

export async function updateTeacherGameServer(
  code: string,
  content: TeacherMaterialConfig,
  session: TeacherAccountInfo
): Promise<{
  ok: boolean;
  game?: LaunchedGameSession;
  games?: LaunchedGameSession[];
  teacherContent?: TeacherMaterialConfig;
  error?: string;
}> {
  try {
    const res = await fetch(
      `/api/teacher/games/${encodeURIComponent(code)}`,
      {
        method: 'PUT',
        headers: buildTeacherHeaders(session, {
          'Content-Type': 'application/json',
        }),
        body: JSON.stringify(content),
      }
    );
    const data = await parseJsonSafe<{
      ok?: boolean;
      game?: LaunchedGameSession;
      games?: LaunchedGameSession[];
      teacherContent?: TeacherMaterialConfig;
      error?: string;
    }>(res);
    if (!res.ok || !data?.ok || !data.game) {
      return {
        ok: false,
        error: data?.error || 'Gagal memperbarui materi & pengaturan kode game.',
      };
    }
    if (data.teacherContent) {
      saveTeacherContent(data.teacherContent);
    }
    return {
      ok: true,
      game: data.game,
      games: Array.isArray(data.games) ? data.games : undefined,
      teacherContent: data.teacherContent,
    };
  } catch {
    return { ok: false, error: 'Gagal terhubung ke server.' };
  }
}

// ==================== REPORT PERMISSIONS (TEACHER APPROVAL) ====================

export async function fetchReportPermissionsServer(
  session: TeacherAccountInfo
): Promise<ReportPermissionItem[]> {
  try {
    const res = await fetch('/api/teacher/permissions', {
      headers: buildTeacherHeaders(session),
    });
    if (!res.ok) return [];
    const data = await parseJsonSafe<{ permissions?: ReportPermissionItem[] }>(res);
    return Array.isArray(data?.permissions) ? data.permissions : [];
  } catch {
    return [];
  }
}

export async function grantReportPermissionServer(
  session: TeacherAccountInfo,
  params: { viewerName: string; viewerEmail: string; note?: string }
): Promise<{
  ok: boolean;
  permission?: ReportPermissionItem;
  accessCode?: string;
  error?: string;
}> {
  try {
    const res = await fetch('/api/teacher/permissions/grant', {
      method: 'POST',
      headers: buildTeacherHeaders(session, {
        'Content-Type': 'application/json',
      }),
      body: JSON.stringify(params),
    });
    const data = await parseJsonSafe<{
      ok?: boolean;
      permission?: ReportPermissionItem;
      accessCode?: string;
      error?: string;
    }>(res);
    if (!res.ok || !data?.ok) {
      return { ok: false, error: data?.error || 'Gagal memberikan izin laporan.' };
    }
    return {
      ok: true,
      permission: data.permission,
      accessCode: data.accessCode,
    };
  } catch {
    return { ok: false, error: 'Gagal terhubung ke server.' };
  }
}

export async function updateReportPermissionStatusServer(
  session: TeacherAccountInfo,
  permId: string,
  action: 'approve' | 'revoke'
): Promise<{
  ok: boolean;
  permission?: ReportPermissionItem;
  accessCode?: string;
  error?: string;
}> {
  try {
    const res = await fetch(
      `/api/teacher/permissions/${encodeURIComponent(permId)}/${action}`,
      {
        method: 'POST',
        headers: buildTeacherHeaders(session),
      }
    );
    const data = await parseJsonSafe<{
      ok?: boolean;
      permission?: ReportPermissionItem;
      accessCode?: string;
      error?: string;
    }>(res);
    if (!res.ok || !data?.ok) {
      return { ok: false, error: data?.error || 'Gagal memperbarui status izin.' };
    }
    return {
      ok: true,
      permission: data.permission,
      accessCode: data.accessCode,
    };
  } catch {
    return { ok: false, error: 'Gagal terhubung ke server.' };
  }
}

export async function requestReportAccessServer(params: {
  teacherEmail: string;
  requesterName: string;
  requesterEmail: string;
  note?: string;
}): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch('/api/reports/request-access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await parseJsonSafe<{ ok?: boolean; error?: string }>(res);
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        error: data?.error || 'Gagal mengirim permohonan izin laporan.',
      };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Gagal terhubung ke server.' };
  }
}

export async function viewReportsWithPermissionServer(params: {
  teacherEmail: string;
  viewerEmail: string;
  accessCode: string;
}): Promise<{
  ok: boolean;
  teacherName?: string;
  teacherEmail?: string;
  viewerName?: string;
  students?: StudentProfile[];
  launchedGames?: LaunchedGameSession[];
  error?: string;
}> {
  try {
    const res = await fetch('/api/reports/view-authorized', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await parseJsonSafe<{
      ok?: boolean;
      teacherName?: string;
      teacherEmail?: string;
      viewerName?: string;
      students?: StudentProfile[];
      launchedGames?: LaunchedGameSession[];
      error?: string;
    }>(res);
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        error: data?.error || 'Izin melihat laporan ditolak atau belum disetujui guru.',
      };
    }
    return {
      ok: true,
      teacherName: data.teacherName,
      teacherEmail: data.teacherEmail,
      viewerName: data.viewerName,
      students: Array.isArray(data.students) ? data.students : [],
      launchedGames: Array.isArray(data.launchedGames)
        ? data.launchedGames
        : [],
    };
  } catch {
    return { ok: false, error: 'Gagal terhubung ke server.' };
  }
}

export function loadSavedJoinedGame(): LaunchedGameSession | null {
  try {
    const raw = localStorage.getItem(JOINED_GAME_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LaunchedGameSession;
    if (!parsed || !parsed.code || !Array.isArray(parsed.questions)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveJoinedGame(game: LaunchedGameSession): void {
  try {
    localStorage.setItem(JOINED_GAME_KEY, JSON.stringify(game));
  } catch {
    // ignore
  }
}

export function clearJoinedGame(): void {
  try {
    localStorage.removeItem(JOINED_GAME_KEY);
  } catch {
    // ignore
  }
}

export function getPublicShareBaseUrl(): string {
  try {
    const u = new URL(window.location.origin);
    if (u.hostname.startsWith('ais-dev-')) {
      u.hostname = u.hostname.replace(/^ais-dev-/, 'ais-pre-');
    }
    return u.origin;
  } catch {
    return typeof window !== 'undefined' ? window.location.origin : '';
  }
}

export function buildGameShareUrl(game: LaunchedGameSession): string {
  const base = getPublicShareBaseUrl();
  const params = new URLSearchParams();
  params.set('kode', game.code);
  if (game.shareToken) {
    params.set('t', game.shareToken);
  }
  return `${base}/?${params.toString()}`;
}

export function parseCodeAndToken(
  rawInput: string,
  explicitToken?: string
): { code: string; token: string } {
  const trimmed = String(rawInput || '').trim();
  let code = '';
  let token = String(explicitToken || '').trim();

  if (trimmed.includes('kode=') || trimmed.startsWith('http')) {
    try {
      const normalized = trimmed.startsWith('http')
        ? trimmed
        : `https://dummy.local/${trimmed.replace(/^\/+/, '')}`;
      const u = new URL(normalized);
      code = u.searchParams.get('kode') || '';
      if (!token) {
        token = u.searchParams.get('t') || '';
      }
    } catch {
      // fallback to plain code cleanup
    }
  }

  if (!code) {
    code = trimmed;
  }

  const cleanCode = code
    .toUpperCase()
    .replace(/^BR-?/i, '')
    .replace(/[^A-Z0-9]/g, '')
    .trim();

  return { code: cleanCode, token };
}

async function decodeShareTokenClient(
  token: string,
  expectedCode?: string
): Promise<LaunchedGameSession | null> {
  try {
    if (!token || typeof DecompressionStream === 'undefined') return null;
    const b64 = token.trim().replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
    const binStr = atob(b64 + pad);
    const bytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) {
      bytes[i] = binStr.charCodeAt(i);
    }

    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    writer.write(bytes);
    writer.close();

    const decompressedText = await new Response(ds.readable).text();
    const parsed = JSON.parse(decompressedText) as {
      c?: string;
      t?: string;
      s?: string;
      k?: string[];
      e?: string;
      cr?: string;
      ti?: string;
      te?: string;
      gs?: [number, number, number, number, number];
      q?: Array<{
        ty?: 'multiple_choice' | 'true_false' | 'essay' | 'multiple_select';
        q: string;
        o?: string[];
        a?: number;
        ci?: number[];
        aa?: string[];
        x?: string;
        d?: 'mudah' | 'sedang' | 'analisis';
      }>;
    };

    const code = String(parsed.c || expectedCode || '')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
    if (!code || !Array.isArray(parsed.q) || parsed.q.length === 0) return null;
    if (expectedCode && expectedCode !== code) return null;

    const title = String(parsed.t || 'Materi Guru').trim() || 'Materi Guru';
    const rawGs = Array.isArray(parsed.gs) ? parsed.gs : null;
    const gameSettings = normalizeGameSettings(
      rawGs
        ? {
            questionCount: rawGs[0],
            gateIntervalMinSeconds: rawGs[1],
            gateIntervalMaxSeconds: rawGs[2],
            questionTimeLimitSeconds: rawGs[3],
            gameDurationSeconds: rawGs[4],
          }
        : undefined,
      parsed.q.length
    );

    const decodedQuestions: QuizQuestion[] = parsed.q.map((item, idx) => {
      const qType: QuestionType =
        item.ty === 'true_false' ||
        item.ty === 'essay' ||
        item.ty === 'multiple_select'
          ? item.ty
          : 'multiple_choice';

      if (qType === 'true_false') {
        return {
          id: `shared_${code}_${idx}`,
          topicTitle: title,
          type: 'true_false' as const,
          question: String(item.q || ''),
          options: [
            String(item.o?.[0] || 'Benar'),
            String(item.o?.[1] || 'Salah'),
          ],
          correctIndex: Number(item.a) === 1 ? 1 : 0,
          explanation:
            String(item.x || '') || 'Sesuai materi pembelajaran dari guru.',
          difficulty: (item.d === 'sedang' || item.d === 'analisis'
            ? item.d
            : 'mudah') as 'mudah' | 'sedang' | 'analisis',
        };
      }

      if (qType === 'essay') {
        const acceptedAnswers = Array.isArray(item.aa)
          ? item.aa.map(String).filter(Boolean)
          : [];
        return {
          id: `shared_${code}_${idx}`,
          topicTitle: title,
          type: 'essay' as const,
          question: String(item.q || ''),
          options: [],
          correctIndex: 0,
          acceptedAnswers,
          explanation:
            String(item.x || '') || 'Sesuai materi pembelajaran dari guru.',
          difficulty: (item.d === 'sedang' || item.d === 'analisis'
            ? item.d
            : 'mudah') as 'mudah' | 'sedang' | 'analisis',
        };
      }

      const opts = [
        String(item.o?.[0] || ''),
        String(item.o?.[1] || ''),
        String(item.o?.[2] || ''),
        String(item.o?.[3] || ''),
      ];
      const baseIdx = [0, 1, 2, 3].includes(Number(item.a))
        ? Number(item.a)
        : 0;
      const correctIndices =
        qType === 'multiple_select'
          ? Array.from(
              new Set(
                (Array.isArray(item.ci) ? item.ci : [baseIdx])
                  .map(Number)
                  .filter((n) => [0, 1, 2, 3].includes(n))
              )
            ).sort((a, b) => a - b)
          : undefined;

      return {
        id: `shared_${code}_${idx}`,
        topicTitle: title,
        type: qType,
        question: String(item.q || ''),
        options: opts,
        correctIndex:
          qType === 'multiple_select' && correctIndices?.length
            ? correctIndices[0]
            : baseIdx,
        ...(correctIndices ? { correctIndices } : {}),
        explanation:
          String(item.x || '') || 'Sesuai materi pembelajaran dari guru.',
        difficulty: (item.d === 'sedang' || item.d === 'analisis'
          ? item.d
          : 'mudah') as 'mudah' | 'sedang' | 'analisis',
      };
    });

    return {
      code,
      teacherId: parsed.ti ? String(parsed.ti) : undefined,
      teacherEmail: parsed.te ? String(parsed.te) : undefined,
      title,
      materialText: String(parsed.s || ''),
      summary: String(parsed.s || ''),
      keyFacts: Array.isArray(parsed.k) ? parsed.k.map(String) : [],
      example: String(parsed.e || ''),
      questions: decodedQuestions,
      gameSettings,
      active: true,
      createdAt: parsed.cr || new Date().toISOString(),
      joinedStudentIds: [],
      shareToken: token,
    };
  } catch {
    return null;
  }
}

export async function lookupGameByCode(
  codeOrUrl: string,
  explicitToken?: string
): Promise<{ valid: boolean; game?: LaunchedGameSession; error?: string }> {
  const { code: clean, token } = parseCodeAndToken(codeOrUrl, explicitToken);
  if (!clean && !token) {
    return { valid: false, error: 'Masukkan kode permainan dari guru.' };
  }
  try {
    const res = token
      ? await fetch('/api/game/resolve', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: clean, token }),
        })
      : await fetch(`/api/game/lookup/${encodeURIComponent(clean)}`);

    const data = await parseJsonSafe<{
      valid?: boolean;
      closed?: boolean;
      game?: LaunchedGameSession;
      error?: string;
    }>(res);

    if (res.ok && data?.valid && data?.game) {
      return { valid: true, game: data.game };
    }

    if (data?.closed) {
      return {
        valid: false,
        error: data.error || 'Sesi permainan ini sudah ditutup oleh guru.',
      };
    }

    if (token) {
      const decoded = await decodeShareTokenClient(token, clean || undefined);
      if (decoded) {
        return { valid: true, game: decoded };
      }
    }

    return {
      valid: false,
      error:
        data?.error ||
        'Kode permainan tidak ditemukan atau sudah ditutup oleh guru.',
    };
  } catch {
    if (token) {
      const decoded = await decodeShareTokenClient(token, clean || undefined);
      if (decoded) {
        return { valid: true, game: decoded };
      }
    }
    return {
      valid: false,
      error: 'Gagal memeriksa kode permainan ke server.',
    };
  }
}

export async function joinGameWithCode(
  codeOrUrl: string,
  student: StudentProfile,
  explicitToken?: string
): Promise<{
  ok: boolean;
  game?: LaunchedGameSession;
  student?: StudentProfile;
  error?: string;
}> {
  const { code: clean, token } = parseCodeAndToken(codeOrUrl, explicitToken);
  try {
    const res = await fetch('/api/game/join', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({ code: clean, token, student }),
    });
    const data = await parseJsonSafe<{
      ok?: boolean;
      game?: LaunchedGameSession;
      student?: StudentProfile;
      error?: string;
    }>(res);
    if (res.ok && data?.ok && data?.game) {
      const game = data.game;
      saveJoinedGame(game);
      if (data.student && data.student.id) {
        const savedStu = updateStudentProfile(data.student);
        setActiveStudentById(savedStu.id);
        return { ok: true, game, student: savedStu };
      }
      return { ok: true, game };
    }

    if (token && !String(data?.error || '').includes('ditutup')) {
      const decoded = await decodeShareTokenClient(token, clean || undefined);
      if (decoded) {
        saveJoinedGame(decoded);
        void syncSessionToServer({ ...student, profileConfirmed: true });
        return { ok: true, game: decoded };
      }
    }

    return {
      ok: false,
      error:
        data?.error ||
        'Kode permainan tidak valid atau sudah ditutup oleh guru.',
    };
  } catch {
    if (token) {
      const decoded = await decodeShareTokenClient(token, clean || undefined);
      if (decoded) {
        saveJoinedGame(decoded);
        void syncSessionToServer({ ...student, profileConfirmed: true });
        return { ok: true, game: decoded };
      }
    }
    return { ok: false, error: 'Gagal terhubung ke server permainan.' };
  }
}

function createDefaultProfile(
  name?: string,
  kelas = 'VII-A',
  confirmed = false
): StudentProfile {
  const guestTag = Math.floor(1000 + Math.random() * 9000);
  const id = `stu_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const resolvedName =
    name && name.trim() ? name.trim() : `Siswa #${guestTag}`;
  return {
    id,
    name: resolvedName,
    kelas: kelas.trim() || 'VII-A',
    profileConfirmed: confirmed,
    selectedCharacterId: 'raka',
    unlockedCharacterIds: ['raka'],
    totalCoins: 50,
    bestScore: 0,
    totalScore: 0,
    completedRuns: 0,
    learnedMaterialIds: [],
    totalCorrect: 0,
    totalWrong: 0,
    totalPlayTimeSeconds: 0,
    lastLevel: 1,
    sessions: [],
    updatedAt: new Date().toISOString(),
  };
}

export function loadAllStudents(): StudentProfile[] {
  try {
    const raw = localStorage.getItem(STUDENTS_KEY);
    if (!raw) {
      const initial = createDefaultProfile(undefined, 'VII-A', false);
      localStorage.setItem(STUDENTS_KEY, JSON.stringify([initial]));
      localStorage.setItem(ACTIVE_ID_KEY, initial.id);
      return [initial];
    }
    const parsed = JSON.parse(raw) as StudentProfile[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      const initial = createDefaultProfile(undefined, 'VII-A', false);
      localStorage.setItem(STUDENTS_KEY, JSON.stringify([initial]));
      localStorage.setItem(ACTIVE_ID_KEY, initial.id);
      return [initial];
    }
    return parsed;
  } catch {
    return [createDefaultProfile(undefined, 'VII-A', false)];
  }
}

export function saveAllStudents(students: StudentProfile[]): void {
  try {
    localStorage.setItem(STUDENTS_KEY, JSON.stringify(students));
  } catch {
    // ignore storage quota errors
  }
}

export function getActiveStudent(): StudentProfile {
  const all = loadAllStudents();
  try {
    const activeId = localStorage.getItem(ACTIVE_ID_KEY);
    const found = all.find((s) => s.id === activeId);
    if (found) return found;
    localStorage.setItem(ACTIVE_ID_KEY, all[0].id);
    return all[0];
  } catch {
    return all[0];
  }
}

export function setActiveStudentById(id: string): StudentProfile {
  const all = loadAllStudents();
  const found = all.find((s) => s.id === id) || all[0];
  try {
    localStorage.setItem(ACTIVE_ID_KEY, found.id);
  } catch {
    // ignore
  }
  return found;
}

export function createOrSelectStudent(
  name: string,
  kelas: string,
  confirmed = true
): StudentProfile {
  const cleanName = name.trim();
  const cleanKelas = kelas.trim() || 'VII-A';
  const all = loadAllStudents();
  const existing = all.find(
    (s) =>
      s.name.toLowerCase() === cleanName.toLowerCase() &&
      s.kelas.toLowerCase() === cleanKelas.toLowerCase()
  );
  if (existing) {
    const updatedExisting =
      existing.profileConfirmed === confirmed
        ? existing
        : updateStudentProfile({ ...existing, profileConfirmed: confirmed });
    setActiveStudentById(updatedExisting.id);
    return updatedExisting;
  }
  const fresh = createDefaultProfile(cleanName, cleanKelas, confirmed);
  const updated = [fresh, ...all];
  saveAllStudents(updated);
  setActiveStudentById(fresh.id);
  return fresh;
}

export function updateStudentProfile(
  updatedStudent: StudentProfile
): StudentProfile {
  const all = loadAllStudents();
  const nextStudent: StudentProfile = {
    ...updatedStudent,
    updatedAt: new Date().toISOString(),
  };
  const idx = all.findIndex((s) => s.id === nextStudent.id);
  if (idx >= 0) {
    all[idx] = nextStudent;
  } else {
    all.unshift(nextStudent);
  }
  saveAllStudents(all);
  return nextStudent;
}

export function markMaterialLearned(
  student: StudentProfile,
  materialId: number
): StudentProfile {
  if (student.learnedMaterialIds.includes(materialId)) return student;
  const learnedMaterialIds = [...student.learnedMaterialIds, materialId].sort(
    (a, b) => a - b
  );
  return updateStudentProfile({ ...student, learnedMaterialIds });
}

export function upsertRunSession(
  student: StudentProfile,
  session: RunSessionRecord
): StudentProfile {
  const prev = student.sessions.find((s) => s.id === session.id);
  const nowTotal = getSessionTotalQuestions(session);
  const prevTotal = prev ? getSessionTotalQuestions(prev) : 5;
  const isCompletedNow =
    !session.crashedToStart && session.questionsAnswered >= nowTotal ? 1 : 0;
  const wasCompletedPrev =
    prev && !prev.crashedToStart && prev.questionsAnswered >= prevTotal ? 1 : 0;

  const filteredSessions = student.sessions.filter((s) => s.id !== session.id);
  const nextSessions = [session, ...filteredSessions].slice(0, 40);

  const nextRoomCodes = Array.from(
    new Set([
      ...(student.roomCodes || []),
      ...(session.roomCode ? [session.roomCode] : []),
    ])
  ).slice(0, 30);

  const nextTeacherIds = Array.from(
    new Set([
      ...(student.teacherIds || []),
      ...(session.teacherId ? [session.teacherId] : []),
    ])
  ).slice(0, 30);

  const next: StudentProfile = {
    ...student,
    totalCoins: Math.max(
      0,
      student.totalCoins + (session.coinsEarned - (prev?.coinsEarned ?? 0))
    ),
    bestScore: Math.max(student.bestScore, session.score),
    totalScore: Math.max(
      0,
      student.totalScore + (session.score - (prev?.score ?? 0))
    ),
    completedRuns: Math.max(
      0,
      student.completedRuns + (isCompletedNow - wasCompletedPrev)
    ),
    totalCorrect: Math.max(
      0,
      student.totalCorrect +
        (session.correctAnswers - (prev?.correctAnswers ?? 0))
    ),
    totalWrong: Math.max(
      0,
      student.totalWrong + (session.wrongAnswers - (prev?.wrongAnswers ?? 0))
    ),
    totalPlayTimeSeconds: Math.max(
      0,
      student.totalPlayTimeSeconds +
        (session.durationSeconds - (prev?.durationSeconds ?? 0))
    ),
    lastLevel: session.level,
    sessions: nextSessions,
    roomCodes: nextRoomCodes,
    teacherIds: nextTeacherIds,
  };
  return updateStudentProfile(next);
}

export function recordRunSession(
  student: StudentProfile,
  session: RunSessionRecord
): StudentProfile {
  return upsertRunSession(student, session);
}

export async function syncSessionToServer(
  student: StudentProfile,
  session?: RunSessionRecord
): Promise<void> {
  const payload = JSON.stringify({ student, session });
  try {
    const res = await fetch('/api/reports/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: payload,
    });
    if (res.status >= 500) {
      throw new Error(`Sync status ${res.status}`);
    }
  } catch {
    window.setTimeout(() => {
      void fetch('/api/reports/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: payload,
      }).catch(() => undefined);
    }, 1500);
  }
}

export async function fetchServerReports(
  session: TeacherAccountInfo
): Promise<StudentProfile[]> {
  try {
    const res = await fetch('/api/teacher/reports', {
      headers: buildTeacherHeaders(session),
    });
    if (!res.ok) return [];
    const data = await parseJsonSafe<{ students?: StudentProfile[] }>(res);
    const remote = Array.isArray(data?.students) ? data.students : [];
    return remote.sort(
      (a, b) =>
        new Date(b.updatedAt || 0).getTime() -
        new Date(a.updatedAt || 0).getTime()
    );
  } catch {
    return [];
  }
}

export async function deleteServerReport(
  id: string,
  session: TeacherAccountInfo
): Promise<StudentProfile[]> {
  try {
    const res = await fetch(`/api/teacher/reports/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: buildTeacherHeaders(session),
    });
    if (res.ok) {
      const data = await parseJsonSafe<{ students?: StudentProfile[] }>(res);
      if (Array.isArray(data?.students)) {
        return data.students;
      }
    }
    return await fetchServerReports(session);
  } catch {
    return [];
  }
}

export async function deleteTeacherReportFolderServer(
  params: { code?: string; topicTitle?: string },
  session: TeacherAccountInfo
): Promise<{
  ok: boolean;
  students?: StudentProfile[];
  games?: LaunchedGameSession[];
  error?: string;
}> {
  try {
    const res = await fetch('/api/teacher/report-folders/delete', {
      method: 'POST',
      headers: buildTeacherHeaders(session, {
        'Content-Type': 'application/json',
      }),
      body: JSON.stringify(params),
    });
    const data = await parseJsonSafe<{
      ok?: boolean;
      students?: StudentProfile[];
      games?: LaunchedGameSession[];
      error?: string;
    }>(res);
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        error: data?.error || 'Gagal menghapus folder laporan.',
      };
    }
    return {
      ok: true,
      students: Array.isArray(data.students) ? data.students : [],
      games: Array.isArray(data.games) ? data.games : [],
    };
  } catch {
    return { ok: false, error: 'Gagal terhubung ke server.' };
  }
}

export function getSessionTotalQuestions(session: {
  totalQuestions?: number;
  questionsAnswered?: number;
}): number {
  return Math.max(
    1,
    session.totalQuestions || Math.max(5, session.questionsAnswered || 0)
  );
}

export function calculateSessionGrade(session: {
  correctAnswers: number;
  totalQuestions?: number;
  questionsAnswered?: number;
}): number {
  const total = getSessionTotalQuestions(session);
  const correct = Math.max(0, session.correctAnswers || 0);
  return Math.min(100, Math.round((correct / total) * 100));
}

export function calculateQuizGrade(student: StudentProfile): number {
  const quizSessions = (student.sessions || []).filter(
    (ses) => ses.questionsAnswered > 0 || !ses.crashedToStart
  );
  if (quizSessions.length > 0) {
    let totalCorrect = 0;
    let totalAllQuestions = 0;
    for (const ses of quizSessions) {
      totalCorrect += Math.max(0, ses.correctAnswers || 0);
      totalAllQuestions += getSessionTotalQuestions(ses);
    }
    if (totalAllQuestions === 0) return 0;
    return Math.min(100, Math.round((totalCorrect / totalAllQuestions) * 100));
  }

  const totalAttempts = student.totalCorrect + student.totalWrong;
  if (totalAttempts === 0) return 0;
  return Math.round((student.totalCorrect / totalAttempts) * 100);
}

export function formatPlayTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return `${hrs}j ${remMins}m`;
  }
  return `${mins}m ${secs}d`;
}

export function deleteStudentById(id: string): StudentProfile[] {
  const all = loadAllStudents().filter((s) => s.id !== id);
  if (all.length === 0) {
    const fallback = createDefaultProfile('Siswa Baru', 'VII-A');
    saveAllStudents([fallback]);
    setActiveStudentById(fallback.id);
    return [fallback];
  }
  saveAllStudents(all);
  const current = localStorage.getItem(ACTIVE_ID_KEY);
  if (current === id) {
    setActiveStudentById(all[0].id);
  }
  return all;
}

export function importStudentsJson(jsonString: string): {
  importedCount: number;
  students: StudentProfile[];
} {
  const parsed = JSON.parse(jsonString);
  const incoming: StudentProfile[] = Array.isArray(parsed) ? parsed : [parsed];
  const existing = loadAllStudents();
  let importedCount = 0;

  for (const item of incoming) {
    if (!item || typeof item.name !== 'string') continue;
    const matchIdx = existing.findIndex(
      (e) =>
        e.id === item.id ||
        (e.name.toLowerCase() === item.name.toLowerCase() &&
          e.kelas.toLowerCase() === (item.kelas || '').toLowerCase())
    );
    if (matchIdx >= 0) {
      existing[matchIdx] = {
        ...existing[matchIdx],
        ...item,
        bestScore: Math.max(existing[matchIdx].bestScore, item.bestScore || 0),
      };
    } else {
      existing.push(item);
    }
    importedCount++;
  }
  saveAllStudents(existing);
  return { importedCount, students: existing };
}

export function exportStudentsCSV(students: StudentProfile[]): void {
  const headers = [
    'No',
    'Nama Siswa',
    'Kelas',
    'Level Terakhir',
    'Tantangan Selesai',
    'Materi Dipelajari',
    'Jawaban Benar',
    'Jawaban Salah',
    'Nilai Kuis',
    'Skor Terbaik',
    'Total Skor',
    'Total Koin',
    'Waktu Bermain',
    'Terakhir Aktif',
  ];

  const rows = students.map((s, idx) => [
    idx + 1,
    `"${s.name.replace(/"/g, '""')}"`,
    `"${s.kelas.replace(/"/g, '""')}"`,
    `Level ${s.lastLevel}`,
    `${s.completedRuns}x`,
    `${s.learnedMaterialIds.length} bagian`,
    s.totalCorrect,
    s.totalWrong,
    calculateQuizGrade(s),
    s.bestScore,
    s.totalScore,
    s.totalCoins,
    `"${formatPlayTime(s.totalPlayTimeSeconds)}"`,
    `"${new Date(s.updatedAt).toLocaleString('id-ID')}"`,
  ]);

  const csvContent =
    '\uFEFF' +
    [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Rekap_Nilai_Student_Runner_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportStudentsExcel(students: StudentProfile[]): void {
  const escapeXml = (val: string | number) =>
    String(val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const headers = [
    'No',
    'Nama Siswa',
    'Kelas',
    'Level Terakhir',
    'Tantangan Selesai',
    'Materi Dipelajari',
    'Jawaban Benar',
    'Jawaban Salah',
    'Nilai Kuis',
    'Skor Terbaik',
    'Total Skor',
    'Total Koin',
    'Waktu Bermain',
  ];

  const rowsXml = students
    .map((s, idx) => {
      const cells = [
        { type: 'Number', val: idx + 1 },
        { type: 'String', val: s.name },
        { type: 'String', val: s.kelas },
        { type: 'String', val: `Level ${s.lastLevel}` },
        { type: 'String', val: `${s.completedRuns}x` },
        { type: 'String', val: `${s.learnedMaterialIds.length} bagian` },
        { type: 'Number', val: s.totalCorrect },
        { type: 'Number', val: s.totalWrong },
        { type: 'Number', val: calculateQuizGrade(s) },
        { type: 'Number', val: s.bestScore },
        { type: 'Number', val: s.totalScore },
        { type: 'Number', val: s.totalCoins },
        { type: 'String', val: formatPlayTime(s.totalPlayTimeSeconds) },
      ];
      return `<Row>${cells
        .map(
          (c) =>
            `<Cell><Data ss:Type="${c.type}">${escapeXml(c.val)}</Data></Cell>`
        )
        .join('')}</Row>`;
    })
    .join('');

  const headerXml = `<Row>${headers
    .map(
      (h) =>
        `<Cell ss:StyleID="Header"><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`
    )
    .join('')}</Row>`;

  const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Header">
   <Font ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#1D4ED8" ss:Pattern="Solid"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="Nilai Student Runner">
  <Table>
   ${headerXml}
   ${rowsXml}
  </Table>
 </Worksheet>
</Workbook>`;

  const blob = new Blob([xml], {
    type: 'application/vnd.ms-excel;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Rekap_Nilai_Student_Runner_${new Date().toISOString().slice(0, 10)}.xls`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export interface MaterialFolderExportRow {
  name: string;
  kelas: string;
  attemptsCount: number;
  completedCount: number;
  bestScore: number;
  bestGrade: number;
  totalCorrect: number;
  totalQuestions: number;
  playTimeSeconds: number;
  lastActivityAt: string;
}

export function exportMaterialFolderCSV(
  folderTitle: string,
  folderCode: string,
  rows: MaterialFolderExportRow[]
): void {
  const safeSlug = (folderTitle || 'Materi')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .slice(0, 40);
  const headers = [
    'No',
    'Materi',
    'Kode Sesi',
    'Nama Siswa',
    'Kelas',
    'Jumlah Percobaan',
    'Sesi Tuntas',
    'Benar / Total Soal',
    'Nilai Terbaik (0-100)',
    'Skor Lari Terbaik',
    'Total Waktu Bermain',
    'Aktivitas Terakhir',
  ];

  const csvRows = rows.map((r, idx) => [
    idx + 1,
    `"${folderTitle.replace(/"/g, '""')}"`,
    `"${folderCode}"`,
    `"${r.name.replace(/"/g, '""')}"`,
    `"${r.kelas.replace(/"/g, '""')}"`,
    r.attemptsCount,
    `${r.completedCount}x`,
    `${r.totalCorrect}/${r.totalQuestions}`,
    r.bestGrade,
    r.bestScore,
    `"${formatPlayTime(r.playTimeSeconds)}"`,
    `"${r.lastActivityAt ? new Date(r.lastActivityAt).toLocaleString('id-ID') : '-'}"`,
  ]);

  const csvContent =
    '\uFEFF' +
    [headers.join(','), ...csvRows.map((r) => r.join(','))].join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Laporan_${safeSlug}_${folderCode}_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportMaterialFolderExcel(
  folderTitle: string,
  folderCode: string,
  rows: MaterialFolderExportRow[]
): void {
  const safeSlug = (folderTitle || 'Materi')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .slice(0, 40);
  const escapeXml = (val: string | number) =>
    String(val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const headers = [
    'No',
    'Materi',
    'Kode Sesi',
    'Nama Siswa',
    'Kelas',
    'Jumlah Percobaan',
    'Sesi Tuntas',
    'Jawaban Benar',
    'Total Soal',
    'Nilai Terbaik',
    'Skor Terbaik',
    'Waktu Bermain',
  ];

  const rowsXml = rows
    .map((r, idx) => {
      const cells = [
        { type: 'Number', val: idx + 1 },
        { type: 'String', val: folderTitle },
        { type: 'String', val: folderCode },
        { type: 'String', val: r.name },
        { type: 'String', val: r.kelas },
        { type: 'Number', val: r.attemptsCount },
        { type: 'String', val: `${r.completedCount}x` },
        { type: 'Number', val: r.totalCorrect },
        { type: 'Number', val: r.totalQuestions },
        { type: 'Number', val: r.bestGrade },
        { type: 'Number', val: r.bestScore },
        { type: 'String', val: formatPlayTime(r.playTimeSeconds) },
      ];
      return `<Row>${cells
        .map(
          (c) =>
            `<Cell><Data ss:Type="${c.type}">${escapeXml(c.val)}</Data></Cell>`
        )
        .join('')}</Row>`;
    })
    .join('');

  const headerXml = `<Row>${headers
    .map(
      (h) =>
        `<Cell ss:StyleID="Header"><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`
    )
    .join('')}</Row>`;

  const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Header">
   <Font ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#1D4ED8" ss:Pattern="Solid"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="Laporan Per Materi">
  <Table>
   ${headerXml}
   ${rowsXml}
  </Table>
 </Worksheet>
</Workbook>`;

  const blob = new Blob([xml], {
    type: 'application/vnd.ms-excel;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Laporan_${safeSlug}_${folderCode}_${new Date().toISOString().slice(0, 10)}.xls`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
