import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { initializeApp, getApps } from 'firebase/app';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Firestore,
} from 'firebase/firestore';

export type ServerQuestionType =
  | 'multiple_choice'
  | 'true_false'
  | 'essay'
  | 'multiple_select';

export interface ServerQuestion {
  id: string;
  topicTitle: string;
  type?: ServerQuestionType;
  question: string;
  options: string[];
  correctIndex: number;
  correctIndices?: number[];
  acceptedAnswers?: string[];
  explanation: string;
  difficulty: 'mudah' | 'sedang' | 'analisis';
}

export interface ServerGameSettings {
  questionCount: number;
  gateIntervalMinSeconds: number;
  gateIntervalMaxSeconds: number;
  questionTimeLimitSeconds: number;
  gameDurationSeconds: number;
}

export interface ServerSessionRecord {
  id: string;
  date: string;
  level: 1 | 2 | 3;
  score: number;
  coinsEarned: number;
  questionsAnswered: number;
  totalQuestions?: number;
  correctAnswers: number;
  wrongAnswers: number;
  crashedToStart: boolean;
  durationSeconds: number;
  topicTitle?: string;
  roomCode?: string;
  teacherId?: string;
}

export interface ServerStudentProfile {
  id: string;
  name: string;
  kelas: string;
  profileConfirmed?: boolean;
  selectedCharacterId: string;
  unlockedCharacterIds: string[];
  totalCoins: number;
  bestScore: number;
  totalScore: number;
  completedRuns: number;
  learnedMaterialIds: number[];
  totalCorrect: number;
  totalWrong: number;
  totalPlayTimeSeconds: number;
  lastLevel: 1 | 2 | 3;
  sessions: ServerSessionRecord[];
  roomCodes?: string[];
  teacherIds?: string[];
  updatedAt: string;
}

export interface ServerTeacherContent {
  enabled: boolean;
  topicTitle: string;
  materialText: string;
  summary: string;
  keyFacts: string[];
  example: string;
  questions: ServerQuestion[];
  gameSettings?: ServerGameSettings;
  updatedAt: string;
}

export interface ServerLaunchedGame {
  code: string;
  teacherId?: string;
  teacherEmail?: string;
  title: string;
  materialText: string;
  summary: string;
  keyFacts: string[];
  example: string;
  questions: ServerQuestion[];
  gameSettings?: ServerGameSettings;
  active: boolean;
  deleted?: boolean;
  createdAt: string;
  joinedStudentIds: string[];
}

export interface ServerTeacherAccount {
  teacherId: string;
  email: string;
  name: string;
  passwordHash: string;
  sessionTokenHashes: string[];
  teacherContent: ServerTeacherContent;
  recentGameCodes: string[];
  updatedAt: string;
}

export interface ServerAuthenticatedTeacher {
  teacherId: string;
  email: string;
  name: string;
}

export interface ServerReportPermission {
  id: string;
  teacherId: string;
  teacherEmail: string;
  requesterName: string;
  requesterEmail: string;
  note: string;
  status: 'pending' | 'approved' | 'revoked';
  accessCodeHash: string;
  createdAt: string;
  updatedAt: string;
}

interface LocalFallbackDb {
  teachers: Record<string, ServerTeacherAccount>;
  students: ServerStudentProfile[];
  launchedGames: ServerLaunchedGame[];
  reportPermissions: ServerReportPermission[];
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.resolve(ROOT_DIR, 'data');
const DB_FILE = path.join(DATA_DIR, 'bank_runner_db.json');
const CONFIG_FILE = path.join(ROOT_DIR, 'firebase-applet-config.json');

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function normalizeEmail(raw: string): string {
  return String(raw || '').trim().toLowerCase();
}

export function isValidEmailFormat(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 120;
}

export function getTeacherIdFromEmail(email: string): string {
  return sha256Hex(normalizeEmail(email));
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  try {
    const parts = String(storedHash || '').split(':');
    if (parts.length !== 2) return false;
    const [salt, expectedHex] = parts;
    const actualBuf = crypto.scryptSync(password, salt, 64);
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (actualBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(actualBuf, expectedBuf);
  } catch {
    return false;
  }
}

function generateAccessCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[crypto.randomInt(0, chars.length)];
  }
  return `IZN-${out}`;
}

export function getDefaultGameSettings(
  fallbackQuestionCount = 5
): ServerGameSettings {
  const safeCount = Math.min(
    30,
    Math.max(1, Math.round(fallbackQuestionCount || 5))
  );
  return {
    questionCount: safeCount,
    gateIntervalMinSeconds: 30,
    gateIntervalMaxSeconds: 60,
    questionTimeLimitSeconds: 30,
    gameDurationSeconds: 0,
  };
}

export function sanitizeGameSettings(
  input?: Partial<ServerGameSettings> | null,
  fallbackQuestionCount = 5
): ServerGameSettings {
  const defaults = getDefaultGameSettings(fallbackQuestionCount);
  const rawCount =
    input?.questionCount !== undefined && input?.questionCount !== null
      ? Number(input.questionCount)
      : defaults.questionCount;
  const questionCount = clampInt(rawCount || defaults.questionCount, 1, 30);

  const rawMin =
    input?.gateIntervalMinSeconds !== undefined
      ? Number(input.gateIntervalMinSeconds)
      : defaults.gateIntervalMinSeconds;
  const gateIntervalMinSeconds = clampInt(
    rawMin || defaults.gateIntervalMinSeconds,
    5,
    180
  );

  const rawMax =
    input?.gateIntervalMaxSeconds !== undefined
      ? Number(input.gateIntervalMaxSeconds)
      : defaults.gateIntervalMaxSeconds;
  const gateIntervalMaxSeconds = Math.max(
    gateIntervalMinSeconds,
    clampInt(rawMax || defaults.gateIntervalMaxSeconds, 5, 180)
  );

  const rawQTime =
    input?.questionTimeLimitSeconds !== undefined
      ? Number(input.questionTimeLimitSeconds)
      : defaults.questionTimeLimitSeconds;
  const questionTimeLimitSeconds = clampInt(
    rawQTime || defaults.questionTimeLimitSeconds,
    5,
    300
  );

  const rawGameDur =
    input?.gameDurationSeconds !== undefined
      ? Number(input.gameDurationSeconds)
      : defaults.gameDurationSeconds;
  const gameDurationSeconds = clampInt(rawGameDur, 0, 3600);

  return {
    questionCount,
    gateIntervalMinSeconds,
    gateIntervalMaxSeconds,
    questionTimeLimitSeconds,
    gameDurationSeconds,
  };
}

export function getDefaultTeacherContent(): ServerTeacherContent {
  return {
    enabled: false,
    topicTitle: '',
    materialText: '',
    summary: '',
    keyFacts: [],
    example: '',
    questions: [],
    gameSettings: getDefaultGameSettings(5),
    updatedAt: new Date().toISOString(),
  };
}

function loadLocalDatabase(): LocalFallbackDb {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DB_FILE)) {
      const initial: LocalFallbackDb = {
        teachers: {},
        students: [],
        launchedGames: [],
        reportPermissions: [],
      };
      fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf-8');
      return initial;
    }
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<LocalFallbackDb>;
    return {
      teachers:
        parsed.teachers && typeof parsed.teachers === 'object'
          ? parsed.teachers
          : {},
      students: Array.isArray(parsed.students) ? parsed.students : [],
      launchedGames: Array.isArray(parsed.launchedGames)
        ? parsed.launchedGames
        : [],
      reportPermissions: Array.isArray(parsed.reportPermissions)
        ? parsed.reportPermissions
        : [],
    };
  } catch {
    return {
      teachers: {},
      students: [],
      launchedGames: [],
      reportPermissions: [],
    };
  }
}

const localCache: LocalFallbackDb = loadLocalDatabase();

function persistLocalDatabase(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(localCache, null, 2), 'utf-8');
    fs.renameSync(tmpFile, DB_FILE);
  } catch (err) {
    console.error('Failed to write local DB file:', err);
  }
}

let firestoreInstance: Firestore | null = null;
let firestoreInitAttempted = false;

function getFirestoreDb(): Firestore | null {
  if (firestoreInstance) return firestoreInstance;
  if (firestoreInitAttempted) return null;
  firestoreInitAttempted = true;
  try {
    if (!fs.existsSync(CONFIG_FILE)) {
      console.warn('firebase-applet-config.json not found, using local DB only.');
      return null;
    }
    const cfg = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf-8')) as {
      projectId: string;
      appId: string;
      apiKey: string;
      authDomain: string;
      firestoreDatabaseId: string;
      storageBucket?: string;
      messagingSenderId?: string;
    };
    const app =
      getApps().length > 0
        ? getApps()[0]
        : initializeApp(cfg, 'server-firestore');
    firestoreInstance = getFirestore(app, cfg.firestoreDatabaseId);
    return firestoreInstance;
  } catch (err) {
    console.error('Failed to initialize Firestore in server:', err);
    return null;
  }
}

function toIsoString(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (typeof val === 'string') return val;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof (val as { toDate?: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

function sanitizeId(raw: string): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  return cleaned.length >= 3 ? cleaned : `stu_${Date.now()}`;
}

function clampInt(val: unknown, min = 0, max = 100000000): number {
  const num = Math.round(Number(val) || 0);
  return Math.min(max, Math.max(min, num));
}

function sanitizeGameCode(raw: string): string {
  return String(raw || '')
    .toUpperCase()
    .replace(/^BR-?/i, '')
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12)
    .trim();
}

export function sanitizeServerQuestion(
  q: Partial<ServerQuestion> | null | undefined,
  idx: number,
  fallbackTopic: string,
  idPrefix: string
): ServerQuestion {
  const rawType = q?.type;
  const type: ServerQuestionType =
    rawType === 'true_false' ||
    rawType === 'essay' ||
    rawType === 'multiple_select'
      ? rawType
      : 'multiple_choice';

  const difficulty: 'mudah' | 'sedang' | 'analisis' =
    q?.difficulty === 'sedang' || q?.difficulty === 'analisis'
      ? q.difficulty
      : 'mudah';

  const base = {
    id: String(q?.id || `${idPrefix}_${idx}`).slice(0, 80),
    topicTitle: String(q?.topicTitle || fallbackTopic || 'Materi Guru').slice(
      0,
      120
    ),
    type,
    question: String(q?.question || '').slice(0, 500),
    explanation: String(q?.explanation || '').slice(0, 400),
    difficulty,
  };

  if (type === 'true_false') {
    const opt0 = String(q?.options?.[0] || 'Benar').trim().slice(0, 120) || 'Benar';
    const opt1 = String(q?.options?.[1] || 'Salah').trim().slice(0, 120) || 'Salah';
    const correctIndex = Number(q?.correctIndex) === 1 ? 1 : 0;
    return {
      ...base,
      options: [opt0, opt1],
      correctIndex,
    };
  }

  if (type === 'essay') {
    const rawAccepted = Array.isArray(q?.acceptedAnswers)
      ? q.acceptedAnswers
      : [];
    const acceptedAnswers = rawAccepted
      .map((a) => String(a || '').trim().slice(0, 200))
      .filter(Boolean)
      .slice(0, 12);
    if (acceptedAnswers.length === 0 && q?.options?.[0]) {
      const fb = String(q.options[0]).trim().slice(0, 200);
      if (fb) acceptedAnswers.push(fb);
    }
    return {
      ...base,
      options: [],
      correctIndex: 0,
      acceptedAnswers,
    };
  }

  const opts = [
    String(q?.options?.[0] || '').slice(0, 200),
    String(q?.options?.[1] || '').slice(0, 200),
    String(q?.options?.[2] || '').slice(0, 200),
    String(q?.options?.[3] || '').slice(0, 200),
  ];

  if (type === 'multiple_select') {
    const rawIndices = Array.isArray(q?.correctIndices)
      ? q.correctIndices
      : [];
    const cleanedIndices = Array.from(
      new Set(
        rawIndices
          .map((n) => Number(n))
          .filter((n) => Number.isInteger(n) && n >= 0 && n <= 3)
      )
    ).sort((a, b) => a - b);
    const fallbackIdx = [0, 1, 2, 3].includes(Number(q?.correctIndex))
      ? Number(q?.correctIndex)
      : 0;
    const correctIndices =
      cleanedIndices.length > 0 ? cleanedIndices : [fallbackIdx];
    return {
      ...base,
      options: opts,
      correctIndex: correctIndices[0],
      correctIndices,
    };
  }

  const correctIndex = [0, 1, 2, 3].includes(Number(q?.correctIndex))
    ? Number(q?.correctIndex)
    : 0;
  return {
    ...base,
    options: opts,
    correctIndex,
  };
}

function sanitizeTeacherContent(
  input: Partial<ServerTeacherContent>
): ServerTeacherContent {
  const fallbackTopic = String(input.topicTitle || 'Materi Guru');
  const questions = Array.isArray(input.questions)
    ? input.questions
        .slice(0, 30)
        .map((q, idx) =>
          sanitizeServerQuestion(q, idx, fallbackTopic, `q_${Date.now()}`)
        )
    : [];

  return {
    enabled: Boolean(input.enabled),
    topicTitle: String(input.topicTitle || '').slice(0, 120),
    materialText: String(input.materialText || '').slice(0, 12000),
    summary: String(input.summary || '').slice(0, 6000),
    keyFacts: Array.isArray(input.keyFacts)
      ? input.keyFacts.slice(0, 12).map((x) => String(x || '').slice(0, 400))
      : [],
    example: String(input.example || '').slice(0, 2000),
    questions,
    gameSettings: sanitizeGameSettings(
      input.gameSettings,
      questions.length > 0 ? questions.length : 5
    ),
    updatedAt: toIsoString(input.updatedAt),
  };
}

function parseTeacherDoc(
  data: Record<string, unknown>
): ServerTeacherAccount {
  return {
    teacherId: String(data.teacherId || ''),
    email: normalizeEmail(String(data.email || '')),
    name: String(data.name || 'Guru'),
    passwordHash: String(data.passwordHash || ''),
    sessionTokenHashes: Array.isArray(data.sessionTokenHashes)
      ? data.sessionTokenHashes.map(String).slice(0, 10)
      : [],
    teacherContent: data.teacherContent
      ? sanitizeTeacherContent(data.teacherContent as Partial<ServerTeacherContent>)
      : getDefaultTeacherContent(),
    recentGameCodes: Array.isArray(data.recentGameCodes)
      ? data.recentGameCodes.map(sanitizeGameCode).filter(Boolean).slice(0, 50)
      : [],
    updatedAt: toIsoString(data.updatedAt),
  };
}

async function getTeacherAccountById(
  teacherId: string
): Promise<ServerTeacherAccount | null> {
  if (!/^[a-f0-9]{64}$/.test(teacherId)) return null;
  const db = getFirestoreDb();
  if (db) {
    try {
      const snap = await getDoc(doc(db, 'teachers', teacherId));
      if (snap.exists()) {
        const parsed = parseTeacherDoc(snap.data() as Record<string, unknown>);
        localCache.teachers[teacherId] = parsed;
        persistLocalDatabase();
        return parsed;
      }
    } catch (err) {
      console.error('Firestore getTeacherAccountById error:', err);
    }
  }
  return localCache.teachers[teacherId] || null;
}

export async function registerTeacherAccount(params: {
  name: string;
  email: string;
  password: string;
}): Promise<{
  ok: boolean;
  teacher?: ServerAuthenticatedTeacher & { token: string };
  error?: string;
}> {
  const email = normalizeEmail(params.email);
  const name = String(params.name || '').trim().slice(0, 100);
  const password = String(params.password || '').trim();

  if (!isValidEmailFormat(email)) {
    return { ok: false, error: 'Masukkan alamat email guru yang valid.' };
  }
  if (name.length < 2) {
    return { ok: false, error: 'Nama guru minimal 2 karakter.' };
  }
  if (password.length < 4) {
    return { ok: false, error: 'Sandi / PIN guru minimal 4 karakter.' };
  }

  const teacherId = getTeacherIdFromEmail(email);
  const existing = await getTeacherAccountById(teacherId);
  if (existing) {
    return {
      ok: false,
      error:
        'Email guru ini sudah terdaftar. Silakan masuk menggunakan Email dan Sandi/PIN Anda.',
    };
  }

  const sessionToken = crypto.randomBytes(24).toString('hex');
  const sessionTokenHash = sha256Hex(sessionToken);
  const passwordHash = hashPassword(password);
  const defaultContent = getDefaultTeacherContent();

  const created: ServerTeacherAccount = {
    teacherId,
    email,
    name,
    passwordHash,
    sessionTokenHashes: [sessionTokenHash],
    teacherContent: defaultContent,
    recentGameCodes: [],
    updatedAt: new Date().toISOString(),
  };

  const db = getFirestoreDb();
  if (db) {
    try {
      await setDoc(doc(db, 'teachers', teacherId), {
        teacherId,
        email,
        name,
        passwordHash,
        sessionTokenHashes: [sessionTokenHash],
        teacherContent: defaultContent,
        recentGameCodes: [],
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      console.error('Firestore registerTeacherAccount error:', err);
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('Quota exceeded') || msg.includes('resource-exhausted')) {
        return {
          ok: false,
          error:
            'Kuota baca/tulis harian database Firestore sementara habis. Silakan coba lagi besok atau tingkatkan paket Firestore.',
        };
      }
      return {
        ok: false,
        error: 'Gagal mendaftarkan akun guru ke database cloud.',
      };
    }
  }

  localCache.teachers[teacherId] = created;
  persistLocalDatabase();

  return {
    ok: true,
    teacher: {
      teacherId,
      email,
      name,
      token: sessionToken,
    },
  };
}

export async function loginTeacherAccount(params: {
  email: string;
  password: string;
}): Promise<{
  ok: boolean;
  teacher?: ServerAuthenticatedTeacher & { token: string };
  error?: string;
}> {
  const email = normalizeEmail(params.email);
  const password = String(params.password || '').trim();

  if (!isValidEmailFormat(email)) {
    return { ok: false, error: 'Masukkan alamat email guru yang valid.' };
  }
  if (!password) {
    return { ok: false, error: 'Masukkan sandi atau PIN guru.' };
  }

  const teacherId = getTeacherIdFromEmail(email);
  const account = await getTeacherAccountById(teacherId);
  if (!account) {
    return {
      ok: false,
      error:
        'Akun email guru belum terdaftar. Silakan klik "Daftar Akun Guru Baru" terlebih dahulu.',
    };
  }

  if (!verifyPassword(password, account.passwordHash)) {
    return {
      ok: false,
      error: 'Sandi atau PIN guru salah untuk akun email ini.',
    };
  }

  const sessionToken = crypto.randomBytes(24).toString('hex');
  const nextHashes = [
    sha256Hex(sessionToken),
    ...account.sessionTokenHashes,
  ].slice(0, 10);

  account.sessionTokenHashes = nextHashes;
  account.updatedAt = new Date().toISOString();
  localCache.teachers[teacherId] = account;
  persistLocalDatabase();

  const db = getFirestoreDb();
  if (db) {
    try {
      const ref = doc(db, 'teachers', teacherId);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, {
          sessionTokenHashes: nextHashes,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          teacherId: account.teacherId,
          email: account.email,
          name: account.name,
          passwordHash: account.passwordHash,
          sessionTokenHashes: nextHashes,
          teacherContent: account.teacherContent,
          recentGameCodes: account.recentGameCodes,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      console.error('Firestore loginTeacherAccount update error:', err);
    }
  }

  return {
    ok: true,
    teacher: {
      teacherId,
      email: account.email,
      name: account.name,
      token: sessionToken,
    },
  };
}

export async function verifyTeacherSession(
  rawEmail: string,
  rawToken: string
): Promise<ServerAuthenticatedTeacher | null> {
  const email = normalizeEmail(rawEmail);
  const token = String(rawToken || '').trim();
  if (!isValidEmailFormat(email) || token.length < 16) return null;

  const teacherId = getTeacherIdFromEmail(email);
  const account = await getTeacherAccountById(teacherId);
  if (!account) return null;

  const tokenHash = sha256Hex(token);
  if (!account.sessionTokenHashes.includes(tokenHash)) return null;

  return {
    teacherId: account.teacherId,
    email: account.email,
    name: account.name,
  };
}

export async function logoutTeacherSession(
  rawEmail: string,
  rawToken: string
): Promise<void> {
  const email = normalizeEmail(rawEmail);
  const token = String(rawToken || '').trim();
  if (!isValidEmailFormat(email) || !token) return;

  const teacherId = getTeacherIdFromEmail(email);
  const account = await getTeacherAccountById(teacherId);
  if (!account) return;

  const tokenHash = sha256Hex(token);
  const nextHashes = account.sessionTokenHashes.filter((h) => h !== tokenHash);
  account.sessionTokenHashes = nextHashes;
  localCache.teachers[teacherId] = account;
  persistLocalDatabase();

  const db = getFirestoreDb();
  if (db) {
    try {
      const ref = doc(db, 'teachers', teacherId);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, {
          sessionTokenHashes: nextHashes,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      console.error('Firestore logoutTeacherSession error:', err);
    }
  }
}

export async function updateTeacherPassword(
  teacherId: string,
  currentPassword: string,
  newPassword: string
): Promise<{ ok: boolean; error?: string }> {
  const account = await getTeacherAccountById(teacherId);
  if (!account) {
    return { ok: false, error: 'Akun guru tidak ditemukan.' };
  }
  if (!verifyPassword(String(currentPassword || '').trim(), account.passwordHash)) {
    return { ok: false, error: 'Sandi / PIN lama salah.' };
  }
  const cleanNew = String(newPassword || '').trim();
  if (cleanNew.length < 4) {
    return { ok: false, error: 'Sandi / PIN baru minimal 4 karakter.' };
  }

  const nextHash = hashPassword(cleanNew);
  account.passwordHash = nextHash;
  account.updatedAt = new Date().toISOString();
  localCache.teachers[teacherId] = account;
  persistLocalDatabase();

  const db = getFirestoreDb();
  if (db) {
    try {
      const ref = doc(db, 'teachers', teacherId);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, {
          passwordHash: nextHash,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          teacherId: account.teacherId,
          email: account.email,
          name: account.name,
          passwordHash: nextHash,
          sessionTokenHashes: account.sessionTokenHashes,
          teacherContent: account.teacherContent,
          recentGameCodes: account.recentGameCodes,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      console.error('Firestore updateTeacherPassword error:', err);
      return { ok: false, error: 'Gagal memperbarui sandi ke database cloud.' };
    }
  }
  return { ok: true };
}

export async function getTeacherContentForAccount(
  teacherId: string
): Promise<ServerTeacherContent> {
  const account = await getTeacherAccountById(teacherId);
  return account?.teacherContent || getDefaultTeacherContent();
}

export async function saveTeacherContentForAccount(
  teacherId: string,
  content: Partial<ServerTeacherContent>
): Promise<ServerTeacherContent> {
  const next = sanitizeTeacherContent({
    ...getDefaultTeacherContent(),
    ...content,
    updatedAt: new Date().toISOString(),
  });

  const account = await getTeacherAccountById(teacherId);
  if (account) {
    account.teacherContent = next;
    account.updatedAt = new Date().toISOString();
    localCache.teachers[teacherId] = account;
    persistLocalDatabase();
  }

  const db = getFirestoreDb();
  if (db) {
    try {
      const ref = doc(db, 'teachers', teacherId);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, {
          teacherContent: next,
          updatedAt: serverTimestamp(),
        });
      } else if (account) {
        await setDoc(ref, {
          teacherId: account.teacherId,
          email: account.email,
          name: account.name,
          passwordHash: account.passwordHash,
          sessionTokenHashes: account.sessionTokenHashes,
          teacherContent: next,
          recentGameCodes: account.recentGameCodes,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      console.error('Firestore saveTeacherContentForAccount error:', err);
    }
  }
  return next;
}

function buildFirestoreGamePayload(
  game: ServerLaunchedGame,
  isCreate: boolean
): Record<string, unknown> {
  const code = sanitizeGameCode(game.code);
  const title =
    String(game.title || 'Materi Guru').trim().slice(0, 120) || 'Materi Guru';
  const questions = (Array.isArray(game.questions) ? game.questions : [])
    .slice(0, 30)
    .map((q, idx) =>
      sanitizeServerQuestion(q, idx, title, `q_${code}`)
    );

  const gameSettings = sanitizeGameSettings(
    game.gameSettings,
    questions.length > 0 ? questions.length : 5
  );

  const payload: Record<string, unknown> = {
    code,
    teacherId: String(game.teacherId || '').slice(0, 64),
    teacherEmail: normalizeEmail(String(game.teacherEmail || '')).slice(0, 120),
    title,
    materialText: String(game.materialText || '').slice(0, 12000),
    summary: String(game.summary || '').slice(0, 6000),
    keyFacts: Array.isArray(game.keyFacts)
      ? game.keyFacts.slice(0, 12).map((x) => String(x || '').slice(0, 400))
      : [],
    example: String(game.example || '').slice(0, 2000),
    questions,
    gameSettings,
    active: Boolean(game.active),
    deleted: Boolean(game.deleted),
    joinedStudentIds: Array.isArray(game.joinedStudentIds)
      ? Array.from(
          new Set(game.joinedStudentIds.map((id) => sanitizeId(id)))
        ).slice(-500)
      : [],
    updatedAt: serverTimestamp(),
  };

  if (isCreate) {
    payload.createdAt = serverTimestamp();
  }
  return payload;
}

function parseFirestoreGame(data: Record<string, unknown>): ServerLaunchedGame {
  const title = String(data.title || 'Materi Guru');
  const code = sanitizeGameCode(String(data.code || ''));
  const questions = Array.isArray(data.questions)
    ? (data.questions as Partial<ServerQuestion>[]).map((q, idx) =>
        sanitizeServerQuestion(q, idx, title, `q_${code || 'fs'}`)
      )
    : [];
  return {
    code,
    teacherId: String(data.teacherId || ''),
    teacherEmail: normalizeEmail(String(data.teacherEmail || '')),
    title,
    materialText: String(data.materialText || ''),
    summary: String(data.summary || ''),
    keyFacts: Array.isArray(data.keyFacts) ? data.keyFacts.map(String) : [],
    example: String(data.example || ''),
    questions,
    gameSettings: sanitizeGameSettings(
      data.gameSettings as Partial<ServerGameSettings> | undefined,
      questions.length > 0 ? questions.length : 5
    ),
    active: Boolean(data.active),
    deleted: Boolean(data.deleted),
    createdAt: toIsoString(data.createdAt),
    joinedStudentIds: Array.isArray(data.joinedStudentIds)
      ? data.joinedStudentIds.map(String)
      : [],
  };
}

export async function generateUniqueGameCodeAsync(): Promise<string> {
  const db = getFirestoreDb();
  const localCodes = new Set(localCache.launchedGames.map((g) => g.code));
  for (let i = 0; i < 20; i++) {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    if (localCodes.has(code)) continue;
    if (db) {
      try {
        const snap = await getDoc(doc(db, 'launchedGames', code));
        if (snap.exists()) continue;
      } catch {
        // ignore transient lookup error
      }
    }
    return code;
  }
  return String(Date.now()).slice(-6);
}

export async function saveNewLaunchedGameForTeacher(
  teacher: ServerAuthenticatedTeacher,
  game: ServerLaunchedGame,
  teacherContent: ServerTeacherContent
): Promise<void> {
  const cleanContent = sanitizeTeacherContent(teacherContent);
  const ownedGame: ServerLaunchedGame = {
    ...game,
    teacherId: teacher.teacherId,
    teacherEmail: teacher.email,
  };

  localCache.launchedGames = [
    ownedGame,
    ...localCache.launchedGames.filter((g) => g.code !== ownedGame.code),
  ].slice(0, 60);

  const account = await getTeacherAccountById(teacher.teacherId);
  const nextCodes = [
    ownedGame.code,
    ...(account?.recentGameCodes || []).filter((c) => c !== ownedGame.code),
  ].slice(0, 50);

  if (account) {
    account.teacherContent = cleanContent;
    account.recentGameCodes = nextCodes;
    account.updatedAt = new Date().toISOString();
    localCache.teachers[teacher.teacherId] = account;
  }
  persistLocalDatabase();

  const db = getFirestoreDb();
  if (db) {
    try {
      const code = sanitizeGameCode(ownedGame.code);
      await setDoc(
        doc(db, 'launchedGames', code),
        buildFirestoreGamePayload(ownedGame, true)
      );
      const tRef = doc(db, 'teachers', teacher.teacherId);
      const tSnap = await getDoc(tRef);
      if (tSnap.exists()) {
        await updateDoc(tRef, {
          teacherContent: cleanContent,
          recentGameCodes: nextCodes,
          updatedAt: serverTimestamp(),
        });
      } else if (account) {
        await setDoc(tRef, {
          teacherId: account.teacherId,
          email: account.email,
          name: account.name,
          passwordHash: account.passwordHash,
          sessionTokenHashes: account.sessionTokenHashes,
          teacherContent: cleanContent,
          recentGameCodes: nextCodes,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      console.error('Firestore saveNewLaunchedGameForTeacher error:', err);
    }
  }
}

export async function listLaunchedGamesForTeacher(
  teacherId: string
): Promise<ServerLaunchedGame[]> {
  const db = getFirestoreDb();
  if (db) {
    try {
      const q = query(
        collection(db, 'launchedGames'),
        where('active', 'in', [true, false])
      );
      const snaps = await getDocs(q);
      const games: ServerLaunchedGame[] = [];
      snaps.forEach((docSnap) => {
        const parsed = parseFirestoreGame(docSnap.data() as Record<string, unknown>);
        if (parsed.teacherId === teacherId && !parsed.deleted) {
          games.push(parsed);
        }
      });
      games.sort(
        (a, b) =>
          new Date(b.createdAt || 0).getTime() -
          new Date(a.createdAt || 0).getTime()
      );
      return games.slice(0, 30);
    } catch (err) {
      console.error('Firestore listLaunchedGamesForTeacher error:', err);
    }
  }
  return localCache.launchedGames
    .filter((g) => g.teacherId === teacherId && !g.deleted)
    .sort(
      (a, b) =>
        new Date(b.createdAt || 0).getTime() -
        new Date(a.createdAt || 0).getTime()
    );
}

export async function getGameByCodeFromStore(
  rawCode: string,
  includeDeleted = false
): Promise<ServerLaunchedGame | null> {
  const code = sanitizeGameCode(rawCode);
  if (!code || code.length < 4) return null;

  const db = getFirestoreDb();
  if (db) {
    try {
      const snap = await getDoc(doc(db, 'launchedGames', code));
      if (snap.exists()) {
        const parsed = parseFirestoreGame(snap.data() as Record<string, unknown>);
        if (parsed.deleted) {
          localCache.launchedGames = localCache.launchedGames.filter(
            (g) => g.code !== parsed.code
          );
          persistLocalDatabase();
          return includeDeleted ? parsed : null;
        }
        localCache.launchedGames = [
          parsed,
          ...localCache.launchedGames.filter((g) => g.code !== parsed.code),
        ].slice(0, 60);
        persistLocalDatabase();
        return parsed;
      }
    } catch (err) {
      console.error('Firestore getGameByCodeFromStore error:', err);
    }
  }
  const localFound = localCache.launchedGames.find((g) => g.code === code) || null;
  if (localFound?.deleted && !includeDeleted) return null;
  return localFound;
}

export async function registerDecodedGameInStore(
  game: ServerLaunchedGame
): Promise<ServerLaunchedGame> {
  const code = sanitizeGameCode(game.code);
  const existing = await getGameByCodeFromStore(code);
  if (existing) return existing;

  localCache.launchedGames = [
    game,
    ...localCache.launchedGames.filter((g) => g.code !== code),
  ].slice(0, 60);
  persistLocalDatabase();

  const db = getFirestoreDb();
  if (db) {
    try {
      await setDoc(
        doc(db, 'launchedGames', code),
        buildFirestoreGamePayload(game, true)
      );
    } catch (err) {
      console.error('Firestore registerDecodedGameInStore error:', err);
    }
  }
  return game;
}

export async function setGameActiveStatusForTeacher(
  rawCode: string,
  teacherId: string,
  active: boolean
): Promise<ServerLaunchedGame | null> {
  const code = sanitizeGameCode(rawCode);
  const found = await getGameByCodeFromStore(code);
  if (!found || found.teacherId !== teacherId) return null;

  found.active = active;
  localCache.launchedGames = localCache.launchedGames.map((g) =>
    g.code === code ? { ...g, active } : g
  );
  persistLocalDatabase();

  const db = getFirestoreDb();
  if (db) {
    try {
      const ref = doc(db, 'launchedGames', code);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, {
          active,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, buildFirestoreGamePayload(found, true));
      }
    } catch (err) {
      console.error('Firestore setGameActiveStatusForTeacher error:', err);
    }
  }
  return found;
}

export async function updateLaunchedGameForTeacher(
  teacher: ServerAuthenticatedTeacher,
  rawCode: string,
  updates: Partial<ServerTeacherContent> & { active?: boolean }
): Promise<{
  ok: boolean;
  game?: ServerLaunchedGame;
  teacherContent?: ServerTeacherContent;
  error?: string;
}> {
  const code = sanitizeGameCode(rawCode);
  if (!code) {
    return { ok: false, error: 'Kode permainan tidak valid.' };
  }

  const found = await getGameByCodeFromStore(code);
  if (!found || found.teacherId !== teacher.teacherId) {
    return {
      ok: false,
      error: 'Kode permainan milik akun Anda tidak ditemukan.',
    };
  }

  const sanitizedContent = sanitizeTeacherContent({
    enabled: true,
    topicTitle: updates.topicTitle ?? found.title,
    materialText: updates.materialText ?? found.materialText,
    summary: updates.summary ?? found.summary,
    keyFacts: updates.keyFacts ?? found.keyFacts,
    example: updates.example ?? found.example,
    questions: Array.isArray(updates.questions)
      ? updates.questions
      : found.questions,
    gameSettings: updates.gameSettings ?? found.gameSettings,
    updatedAt: new Date().toISOString(),
  });

  if (sanitizedContent.questions.length === 0) {
    return {
      ok: false,
      error: 'Minimal harus ada 1 soal dalam permainan.',
    };
  }

  const resolvedTitle =
    sanitizedContent.topicTitle.trim() || found.title || 'Materi Guru';
  const resolvedMaterial = sanitizedContent.materialText.trim();
  const resolvedSummary = sanitizedContent.summary.trim() || resolvedMaterial;

  const updatedGame: ServerLaunchedGame = {
    ...found,
    title: resolvedTitle,
    materialText: resolvedMaterial,
    summary: resolvedSummary,
    keyFacts: sanitizedContent.keyFacts,
    example: sanitizedContent.example,
    questions: sanitizedContent.questions,
    gameSettings: sanitizedContent.gameSettings,
    active:
      typeof updates.active === 'boolean' ? updates.active : found.active,
  };

  localCache.launchedGames = [
    updatedGame,
    ...localCache.launchedGames.filter((g) => g.code !== code),
  ].slice(0, 60);

  const account = await getTeacherAccountById(teacher.teacherId);
  if (account) {
    account.teacherContent = {
      ...sanitizedContent,
      topicTitle: resolvedTitle,
      summary: resolvedSummary,
    };
    account.updatedAt = new Date().toISOString();
    localCache.teachers[teacher.teacherId] = account;
  }
  persistLocalDatabase();

  const db = getFirestoreDb();
  if (db) {
    try {
      const gRef = doc(db, 'launchedGames', code);
      const gSnap = await getDoc(gRef);
      const fullPayload = buildFirestoreGamePayload(updatedGame, !gSnap.exists());
      if (gSnap.exists()) {
        await updateDoc(gRef, {
          title: fullPayload.title,
          materialText: fullPayload.materialText,
          summary: fullPayload.summary,
          keyFacts: fullPayload.keyFacts,
          example: fullPayload.example,
          questions: fullPayload.questions,
          gameSettings: fullPayload.gameSettings,
          active: fullPayload.active,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(gRef, fullPayload);
      }

      const tRef = doc(db, 'teachers', teacher.teacherId);
      const tSnap = await getDoc(tRef);
      if (tSnap.exists()) {
        await updateDoc(tRef, {
          teacherContent: account?.teacherContent || sanitizedContent,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      console.error('Firestore updateLaunchedGameForTeacher error:', err);
    }
  }

  return {
    ok: true,
    game: updatedGame,
    teacherContent: account?.teacherContent || sanitizedContent,
  };
}

function sanitizeSessionsList(
  sessions: ServerSessionRecord[],
  fallbackTeacherId?: string
): ServerSessionRecord[] {
  return (Array.isArray(sessions) ? sessions : [])
    .filter((s) => s && typeof s.id === 'string' && s.id.trim().length > 0)
    .slice(0, 40)
    .map((s) => ({
      id: String(s.id).slice(0, 80),
      date: toIsoString(s.date),
      level: (s.level === 2 || s.level === 3 ? s.level : 1) as 1 | 2 | 3,
      score: clampInt(s.score, 0, 100000000),
      coinsEarned: clampInt(s.coinsEarned, 0, 10000000),
      questionsAnswered: clampInt(s.questionsAnswered, 0, 100),
      ...(s.totalQuestions
        ? { totalQuestions: clampInt(s.totalQuestions, 1, 100) }
        : {}),
      correctAnswers: clampInt(s.correctAnswers, 0, 100),
      wrongAnswers: clampInt(s.wrongAnswers, 0, 100),
      crashedToStart: Boolean(s.crashedToStart),
      durationSeconds: clampInt(s.durationSeconds, 0, 1000000),
      topicTitle: String(s.topicTitle || 'Materi Guru').slice(0, 120),
      roomCode: s.roomCode ? sanitizeGameCode(s.roomCode) : '',
      teacherId: String(s.teacherId || fallbackTeacherId || '').slice(0, 64),
    }));
}

function buildFirestoreStudentPayload(
  student: ServerStudentProfile,
  deleted = false
): Record<string, unknown> {
  const id = sanitizeId(student.id);
  const cleanSessions = sanitizeSessionsList(student.sessions || []);
  const extractedRoomCodes = cleanSessions
    .map((s) => s.roomCode || '')
    .filter((c) => c.length >= 4);
  const existingRoomCodes = Array.isArray(student.roomCodes)
    ? student.roomCodes.map(sanitizeGameCode).filter((c) => c.length >= 4)
    : [];
  const roomCodes = Array.from(
    new Set([...existingRoomCodes, ...extractedRoomCodes])
  ).slice(0, 30);

  const extractedTeacherIds = cleanSessions
    .map((s) => s.teacherId || '')
    .filter((t) => /^[a-f0-9]{64}$/.test(t));
  const existingTeacherIds = Array.isArray(student.teacherIds)
    ? student.teacherIds.filter((t) => /^[a-f0-9]{64}$/.test(t))
    : [];
  const teacherIds = Array.from(
    new Set([...existingTeacherIds, ...extractedTeacherIds])
  ).slice(0, 30);

  const unlocked = Array.isArray(student.unlockedCharacterIds)
    ? Array.from(
        new Set(
          student.unlockedCharacterIds
            .map((c) => String(c || '').slice(0, 50))
            .filter(Boolean)
        )
      ).slice(0, 10)
    : ['raka'];
  if (unlocked.length === 0) unlocked.push('raka');

  const learned = Array.isArray(student.learnedMaterialIds)
    ? Array.from(
        new Set(
          student.learnedMaterialIds
            .map((n) => clampInt(n, 0, 1000))
            .filter((n) => n > 0)
        )
      ).slice(0, 30)
    : [];

  return {
    id,
    name: String(student.name || 'Siswa').trim().slice(0, 100) || 'Siswa',
    kelas: String(student.kelas || 'VII-A').trim().slice(0, 50) || 'VII-A',
    profileConfirmed: Boolean(student.profileConfirmed),
    selectedCharacterId:
      String(student.selectedCharacterId || 'raka').slice(0, 50) || 'raka',
    unlockedCharacterIds: unlocked,
    totalCoins: clampInt(student.totalCoins, 0, 10000000),
    bestScore: clampInt(student.bestScore, 0, 100000000),
    totalScore: clampInt(student.totalScore, 0, 1000000000),
    completedRuns: clampInt(student.completedRuns, 0, 100000),
    learnedMaterialIds: learned,
    totalCorrect: clampInt(student.totalCorrect, 0, 1000000),
    totalWrong: clampInt(student.totalWrong, 0, 1000000),
    totalPlayTimeSeconds: clampInt(student.totalPlayTimeSeconds, 0, 100000000),
    lastLevel: (student.lastLevel === 2 || student.lastLevel === 3
      ? student.lastLevel
      : 1) as 1 | 2 | 3,
    sessions: cleanSessions,
    roomCodes,
    teacherIds,
    deleted: Boolean(deleted),
    updatedAt: serverTimestamp(),
  };
}

function parseFirestoreStudent(
  data: Record<string, unknown>
): ServerStudentProfile {
  return {
    id: sanitizeId(String(data.id || '')),
    name: String(data.name || 'Siswa'),
    kelas: String(data.kelas || 'VII-A'),
    profileConfirmed: Boolean(data.profileConfirmed),
    selectedCharacterId: String(data.selectedCharacterId || 'raka'),
    unlockedCharacterIds: Array.isArray(data.unlockedCharacterIds)
      ? data.unlockedCharacterIds.map(String)
      : ['raka'],
    totalCoins: clampInt(data.totalCoins, 0, 10000000),
    bestScore: clampInt(data.bestScore, 0, 100000000),
    totalScore: clampInt(data.totalScore, 0, 1000000000),
    completedRuns: clampInt(data.completedRuns, 0, 100000),
    learnedMaterialIds: Array.isArray(data.learnedMaterialIds)
      ? data.learnedMaterialIds.map((n) => clampInt(n, 0, 1000))
      : [],
    totalCorrect: clampInt(data.totalCorrect, 0, 1000000),
    totalWrong: clampInt(data.totalWrong, 0, 1000000),
    totalPlayTimeSeconds: clampInt(data.totalPlayTimeSeconds, 0, 100000000),
    lastLevel: (Number(data.lastLevel) === 2 || Number(data.lastLevel) === 3
      ? Number(data.lastLevel)
      : 1) as 1 | 2 | 3,
    sessions: Array.isArray(data.sessions)
      ? sanitizeSessionsList(data.sessions as ServerSessionRecord[])
      : [],
    roomCodes: Array.isArray(data.roomCodes)
      ? data.roomCodes.map(String)
      : [],
    teacherIds: Array.isArray(data.teacherIds)
      ? data.teacherIds.map(String)
      : [],
    updatedAt: toIsoString(data.updatedAt),
  };
}

function mergeStudentRecords(
  existing: ServerStudentProfile | undefined,
  incoming: ServerStudentProfile,
  incomingSession?: ServerSessionRecord,
  extraRoomCode?: string,
  extraTeacherId?: string
): ServerStudentProfile {
  const nowIso = new Date().toISOString();
  const mergedSessionsMap = new Map<string, ServerSessionRecord>();

  if (existing) {
    for (const s of existing.sessions || []) {
      if (s && s.id) mergedSessionsMap.set(s.id, s);
    }
  }
  for (const s of incoming.sessions || []) {
    if (s && s.id) mergedSessionsMap.set(s.id, s);
  }
  if (incomingSession && incomingSession.id) {
    mergedSessionsMap.set(incomingSession.id, {
      ...incomingSession,
      teacherId: incomingSession.teacherId || extraTeacherId || '',
    });
  }

  const mergedSessions = Array.from(mergedSessionsMap.values())
    .sort(
      (a, b) =>
        new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime()
    )
    .slice(0, 40);

  const unlockedSet = new Set<string>([
    ...(existing?.unlockedCharacterIds || []),
    ...(incoming.unlockedCharacterIds || ['raka']),
  ]);
  const unlockedCharacterIds = Array.from(unlockedSet).slice(0, 10);

  const learnedSet = new Set<number>([
    ...(existing?.learnedMaterialIds || []),
    ...(incoming.learnedMaterialIds || []),
  ]);
  const learnedMaterialIds = Array.from(learnedSet)
    .sort((a, b) => a - b)
    .slice(0, 30);

  const roomCodeSet = new Set<string>([
    ...(existing?.roomCodes || []),
    ...(incoming.roomCodes || []),
    ...mergedSessions.map((s) => s.roomCode || '').filter(Boolean),
    ...(extraRoomCode ? [sanitizeGameCode(extraRoomCode)] : []),
  ]);
  const roomCodes = Array.from(roomCodeSet).filter(Boolean).slice(0, 30);

  const teacherIdSet = new Set<string>([
    ...(existing?.teacherIds || []),
    ...(incoming.teacherIds || []),
    ...mergedSessions.map((s) => s.teacherId || '').filter(Boolean),
    ...(extraTeacherId ? [extraTeacherId] : []),
  ]);
  const teacherIds = Array.from(teacherIdSet)
    .filter((t) => /^[a-f0-9]{64}$/.test(t))
    .slice(0, 30);

  const existingUnlockedCount = existing?.unlockedCharacterIds?.length || 1;
  const totalCoins =
    unlockedCharacterIds.length > existingUnlockedCount
      ? clampInt(incoming.totalCoins, 0, 10000000)
      : Math.max(
          clampInt(existing?.totalCoins, 0, 10000000),
          clampInt(incoming.totalCoins, 0, 10000000)
        );

  return {
    id: sanitizeId(incoming.id || existing?.id || ''),
    name:
      (incoming.name && incoming.name.trim()) || existing?.name || 'Siswa',
    kelas:
      (incoming.kelas && incoming.kelas.trim()) || existing?.kelas || 'VII-A',
    profileConfirmed: Boolean(
      incoming.profileConfirmed || existing?.profileConfirmed
    ),
    selectedCharacterId:
      incoming.selectedCharacterId || existing?.selectedCharacterId || 'raka',
    unlockedCharacterIds,
    totalCoins,
    bestScore: Math.max(
      existing?.bestScore || 0,
      incoming.bestScore || 0,
      incomingSession?.score || 0
    ),
    totalScore: Math.max(existing?.totalScore || 0, incoming.totalScore || 0),
    completedRuns: Math.max(
      existing?.completedRuns || 0,
      incoming.completedRuns || 0
    ),
    learnedMaterialIds,
    totalCorrect: Math.max(
      existing?.totalCorrect || 0,
      incoming.totalCorrect || 0
    ),
    totalWrong: Math.max(existing?.totalWrong || 0, incoming.totalWrong || 0),
    totalPlayTimeSeconds: Math.max(
      existing?.totalPlayTimeSeconds || 0,
      incoming.totalPlayTimeSeconds || 0
    ),
    lastLevel: (incoming.lastLevel || existing?.lastLevel || 1) as 1 | 2 | 3,
    sessions: mergedSessions,
    roomCodes,
    teacherIds,
    updatedAt: nowIso,
  };
}

export async function addStudentToGameAndUpsertProfile(
  game: ServerLaunchedGame,
  incomingStudent: ServerStudentProfile
): Promise<{ game: ServerLaunchedGame; student: ServerStudentProfile }> {
  const sid = sanitizeId(incomingStudent.id);
  const code = sanitizeGameCode(game.code);
  const ownerTeacherId = game.teacherId || '';

  const nextJoined = Array.from(
    new Set([...(game.joinedStudentIds || []), sid])
  ).slice(-500);
  const updatedGame: ServerLaunchedGame = {
    ...game,
    joinedStudentIds: nextJoined,
  };
  localCache.launchedGames = localCache.launchedGames.map((g) =>
    g.code === code ? updatedGame : g
  );
  persistLocalDatabase();

  const db = getFirestoreDb();
  if (db) {
    try {
      const gRef = doc(db, 'launchedGames', code);
      const gSnap = await getDoc(gRef);
      if (gSnap.exists()) {
        const remoteJoined = Array.isArray(
          (gSnap.data() as { joinedStudentIds?: string[] }).joinedStudentIds
        )
          ? (gSnap.data() as { joinedStudentIds: string[] }).joinedStudentIds
          : [];
        const mergedJoined = Array.from(
          new Set([...remoteJoined, sid])
        ).slice(-500);
        updatedGame.joinedStudentIds = mergedJoined;
        await updateDoc(gRef, {
          joinedStudentIds: mergedJoined,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      console.error('Firestore update joinedStudentIds error:', err);
    }
  }

  const savedStudent = await upsertStudentReport(
    {
      ...incomingStudent,
      id: sid,
      profileConfirmed: true,
    },
    undefined,
    code,
    ownerTeacherId
  );

  return { game: updatedGame, student: savedStudent };
}

export async function upsertStudentReport(
  incomingStudent: ServerStudentProfile,
  incomingSession?: ServerSessionRecord,
  extraRoomCode?: string,
  extraTeacherId?: string
): Promise<ServerStudentProfile> {
  let sid = sanitizeId(incomingStudent.id);
  const resolvedRoomCode = sanitizeGameCode(
    extraRoomCode || incomingSession?.roomCode || ''
  );
  let resolvedTeacherId =
    extraTeacherId || incomingSession?.teacherId || '';

  if (!resolvedTeacherId && resolvedRoomCode) {
    const room = await getGameByCodeFromStore(resolvedRoomCode);
    if (room?.teacherId) {
      resolvedTeacherId = room.teacherId;
    }
  }

  const db = getFirestoreDb();
  let existingRemote: ServerStudentProfile | undefined;
  let remoteExists = false;

  if (db) {
    try {
      const snap = await getDoc(doc(db, 'students', sid));
      if (snap.exists()) {
        if (snap.data()?.deleted === true) {
          // Existing doc was locked as deleted; allocate a fresh ID so rules allow create
          sid = sanitizeId(`${sid}_${Date.now().toString(36)}`);
        } else {
          remoteExists = true;
          existingRemote = parseFirestoreStudent(
            snap.data() as Record<string, unknown>
          );
        }
      }
    } catch (err) {
      console.error('Firestore get student error:', err);
    }
  }

  const normalizedIncoming: ServerStudentProfile = {
    ...incomingStudent,
    id: sid,
  };

  const existingLocal = localCache.students.find((s) => s.id === sid);
  const baseline = existingRemote || existingLocal;
  const merged = mergeStudentRecords(
    baseline,
    normalizedIncoming,
    incomingSession,
    resolvedRoomCode,
    resolvedTeacherId
  );

  const idx = localCache.students.findIndex((s) => s.id === sid);
  if (idx >= 0) {
    localCache.students[idx] = merged;
  } else {
    localCache.students.unshift(merged);
  }
  persistLocalDatabase();

  if (db) {
    try {
      const ref = doc(db, 'students', sid);
      const payload = buildFirestoreStudentPayload(merged, false);
      if (remoteExists) {
        const { id: _ignoreId, deleted: _ignoreDel, ...updateFields } = payload;
        await updateDoc(ref, updateFields);
      } else {
        await setDoc(ref, payload);
      }
    } catch (err) {
      console.error('Firestore upsertStudentReport write error:', err);
    }
  }

  return merged;
}

function scopeStudentToTeacher(
  student: ServerStudentProfile,
  teacherId: string,
  ownedCodes: Set<string>
): ServerStudentProfile | null {
  const belongsByTeacherId = (student.teacherIds || []).includes(teacherId);
  const belongsByRoomCode = (student.roomCodes || []).some((c) =>
    ownedCodes.has(c)
  );
  const ownedSessions = (student.sessions || []).filter(
    (ses) =>
      ses.teacherId === teacherId ||
      (ses.roomCode ? ownedCodes.has(ses.roomCode) : false)
  );

  if (!belongsByTeacherId && !belongsByRoomCode && ownedSessions.length === 0) {
    return null;
  }

  // Recompute teacher-specific aggregates if student has sessions across multiple teachers
  const hasForeignSessions = (student.sessions || []).some(
    (ses) =>
      ses.teacherId &&
      ses.teacherId !== teacherId &&
      (!ses.roomCode || !ownedCodes.has(ses.roomCode))
  );

  if (!hasForeignSessions) {
    return {
      ...student,
      sessions: ownedSessions,
    };
  }

  let bestScore = 0;
  let totalScore = 0;
  let completedRuns = 0;
  let totalCorrect = 0;
  let totalWrong = 0;
  let totalPlayTimeSeconds = 0;
  let totalCoins = 0;
  for (const ses of ownedSessions) {
    bestScore = Math.max(bestScore, ses.score || 0);
    totalScore += ses.score || 0;
    totalCoins += ses.coinsEarned || 0;
    totalCorrect += ses.correctAnswers || 0;
    totalWrong += ses.wrongAnswers || 0;
    totalPlayTimeSeconds += ses.durationSeconds || 0;
    const sesTotal = Math.max(
      1,
      ses.totalQuestions || Math.max(5, ses.questionsAnswered || 0)
    );
    if (!ses.crashedToStart && ses.questionsAnswered >= sesTotal) {
      completedRuns += 1;
    }
  }

  return {
    ...student,
    bestScore,
    totalScore,
    completedRuns,
    totalCorrect,
    totalWrong,
    totalPlayTimeSeconds,
    totalCoins,
    sessions: ownedSessions,
  };
}

export async function listStudentReportsForTeacher(
  teacherId: string
): Promise<ServerStudentProfile[]> {
  const ownedGames = await listLaunchedGamesForTeacher(teacherId);
  const ownedCodes = new Set(ownedGames.map((g) => g.code));

  const db = getFirestoreDb();
  let allStudents: ServerStudentProfile[] = localCache.students;

  if (db) {
    try {
      const q = query(
        collection(db, 'students'),
        where('deleted', '==', false)
      );
      const snaps = await getDocs(q);
      const remoteStudents: ServerStudentProfile[] = [];
      snaps.forEach((docSnap) => {
        const parsed = parseFirestoreStudent(
          docSnap.data() as Record<string, unknown>
        );
        if (
          parsed.profileConfirmed ||
          parsed.sessions.length > 0 ||
          parsed.totalCorrect > 0 ||
          parsed.totalWrong > 0
        ) {
          remoteStudents.push(parsed);
        }
      });
      allStudents = remoteStudents;
      localCache.students = remoteStudents;
      persistLocalDatabase();
    } catch (err) {
      console.error('Firestore listStudentReportsForTeacher error:', err);
    }
  }

  const scoped: ServerStudentProfile[] = [];
  for (const stu of allStudents) {
    const match = scopeStudentToTeacher(stu, teacherId, ownedCodes);
    if (match) scoped.push(match);
  }

  return scoped.sort(
    (a, b) =>
      new Date(b.updatedAt || 0).getTime() -
      new Date(a.updatedAt || 0).getTime()
  );
}

export async function softDeleteStudentReportForTeacher(
  id: string,
  teacherId: string
): Promise<ServerStudentProfile[]> {
  const sid = sanitizeId(id);
  const ownedGames = await listLaunchedGamesForTeacher(teacherId);
  const ownedCodes = new Set(ownedGames.map((g) => g.code));

  const db = getFirestoreDb();
  if (db) {
    try {
      const ref = doc(db, 'students', sid);
      const snap = await getDoc(ref);
      if (snap.exists() && snap.data()?.deleted !== true) {
        const existing = parseFirestoreStudent(
          snap.data() as Record<string, unknown>
        );
        const remainingTeachers = (existing.teacherIds || []).filter(
          (t) => t !== teacherId
        );
        const remainingSessions = (existing.sessions || []).filter(
          (ses) =>
            ses.teacherId !== teacherId &&
            (!ses.roomCode || !ownedCodes.has(ses.roomCode))
        );
        const remainingRooms = (existing.roomCodes || []).filter(
          (c) => !ownedCodes.has(c)
        );

        await updateDoc(ref, {
          teacherIds: remainingTeachers,
          roomCodes: remainingRooms,
          sessions: remainingSessions,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      console.error('Firestore softDeleteStudentReportForTeacher error:', err);
    }
  }

  localCache.students = localCache.students.map((stu) => {
    if (stu.id !== sid) return stu;
    return {
      ...stu,
      teacherIds: (stu.teacherIds || []).filter((t) => t !== teacherId),
      roomCodes: (stu.roomCodes || []).filter((c) => !ownedCodes.has(c)),
      sessions: (stu.sessions || []).filter(
        (ses) =>
          ses.teacherId !== teacherId &&
          (!ses.roomCode || !ownedCodes.has(ses.roomCode))
      ),
    };
  });
  persistLocalDatabase();
  return listStudentReportsForTeacher(teacherId);
}

export async function deleteReportFolderForTeacher(
  teacher: ServerAuthenticatedTeacher,
  params: { code?: string; topicTitle?: string }
): Promise<{
  ok: boolean;
  students: ServerStudentProfile[];
  games: ServerLaunchedGame[];
  error?: string;
}> {
  const rawCode = String(params.code || '').trim();
  const cleanCode =
    rawCode && rawCode !== '-' ? sanitizeGameCode(rawCode) : '';
  const cleanTopic = String(params.topicTitle || '')
    .trim()
    .toLowerCase();

  if (!cleanCode && !cleanTopic) {
    return {
      ok: false,
      students: [],
      games: [],
      error: 'Identitas folder laporan tidak valid.',
    };
  }

  const db = getFirestoreDb();
  const teacherId = teacher.teacherId;

  // 1. If folder corresponds to a room code, verify ownership & soft-delete launchedGames/{code}
  if (cleanCode) {
    const existingGame = await getGameByCodeFromStore(cleanCode, true);
    if (
      existingGame &&
      existingGame.teacherId &&
      existingGame.teacherId !== teacherId
    ) {
      return {
        ok: false,
        students: [],
        games: [],
        error: 'Anda tidak memiliki izin untuk menghapus folder milik guru lain.',
      };
    }

    localCache.launchedGames = localCache.launchedGames.filter(
      (g) => g.code !== cleanCode
    );

    const account = await getTeacherAccountById(teacherId);
    if (account) {
      const nextRecent = (account.recentGameCodes || []).filter(
        (c) => c !== cleanCode
      );
      account.recentGameCodes = nextRecent;
      account.updatedAt = new Date().toISOString();
      localCache.teachers[teacherId] = account;

      if (db) {
        try {
          const tRef = doc(db, 'teachers', teacherId);
          const tSnap = await getDoc(tRef);
          if (tSnap.exists()) {
            await updateDoc(tRef, {
              recentGameCodes: nextRecent,
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          console.error('Firestore update teacher recentGameCodes error:', err);
        }
      }
    }

    if (db) {
      try {
        const gRef = doc(db, 'launchedGames', cleanCode);
        const gSnap = await getDoc(gRef);
        if (gSnap.exists() && gSnap.data()?.deleted !== true) {
          await updateDoc(gRef, {
            deleted: true,
            active: false,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        console.error('Firestore soft-delete launchedGames error:', err);
      }
    }
  }

  // 2. Determine remaining owned game codes for this teacher
  const remainingGames = await listLaunchedGamesForTeacher(teacherId);
  const remainingOwnedCodes = new Set(remainingGames.map((g) => g.code));

  // 3. Load students (prefer Firestore to ensure cross-device consistency)
  let sourceStudents: ServerStudentProfile[] = localCache.students;
  if (db) {
    try {
      const q = query(
        collection(db, 'students'),
        where('deleted', '==', false)
      );
      const snaps = await getDocs(q);
      const remote: ServerStudentProfile[] = [];
      snaps.forEach((docSnap) => {
        remote.push(
          parseFirestoreStudent(docSnap.data() as Record<string, unknown>)
        );
      });
      sourceStudents = remote;
      localCache.students = remote;
    } catch (err) {
      console.error('Firestore fetch students for folder delete error:', err);
    }
  }

  const updateTasks: Promise<unknown>[] = [];
  const nextLocalStudents: ServerStudentProfile[] = [];

  for (const stu of sourceStudents) {
    const hasTeacherId = (stu.teacherIds || []).includes(teacherId);
    const hasCleanCodeInRooms = cleanCode
      ? (stu.roomCodes || []).some((c) => sanitizeGameCode(c) === cleanCode)
      : false;
    const hasTeacherOwnedCode = (stu.roomCodes || []).some((c) =>
      remainingOwnedCodes.has(sanitizeGameCode(c))
    );
    const hasTeacherSession = (stu.sessions || []).some(
      (ses) =>
        ses.teacherId === teacherId ||
        (ses.roomCode
          ? remainingOwnedCodes.has(sanitizeGameCode(ses.roomCode)) ||
            (cleanCode && sanitizeGameCode(ses.roomCode) === cleanCode)
          : false)
    );

    if (!hasTeacherId && !hasCleanCodeInRooms && !hasTeacherOwnedCode && !hasTeacherSession) {
      nextLocalStudents.push(stu);
      continue;
    }

    let modified = false;
    const nextSessions = (stu.sessions || []).filter((ses) => {
      const sesCode = ses.roomCode ? sanitizeGameCode(ses.roomCode) : '';
      const belongsToTeacher =
        !ses.teacherId ||
        ses.teacherId === teacherId ||
        (cleanCode ? sesCode === cleanCode : false);

      if (cleanCode) {
        if (sesCode === cleanCode && belongsToTeacher) {
          modified = true;
          return false;
        }
        return true;
      }

      // Orphan / topic-only folder (code === '-')
      const sesTopic = String(ses.topicTitle || 'Materi Guru')
        .trim()
        .toLowerCase();
      if (
        belongsToTeacher &&
        (!sesCode || sesCode === '-') &&
        sesTopic === cleanTopic
      ) {
        modified = true;
        return false;
      }
      return true;
    });

    const nextRoomCodes = (stu.roomCodes || []).filter((c) => {
      if (cleanCode && sanitizeGameCode(c) === cleanCode) {
        modified = true;
        return false;
      }
      return true;
    });

    const stillHasOwnedSession = nextSessions.some(
      (ses) =>
        ses.teacherId === teacherId ||
        (ses.roomCode &&
          remainingOwnedCodes.has(sanitizeGameCode(ses.roomCode)))
    );
    const stillHasOwnedRoom = nextRoomCodes.some((c) =>
      remainingOwnedCodes.has(sanitizeGameCode(c))
    );

    let nextTeacherIds = [...(stu.teacherIds || [])];
    if (!stillHasOwnedSession && !stillHasOwnedRoom && nextTeacherIds.includes(teacherId)) {
      nextTeacherIds = nextTeacherIds.filter((t) => t !== teacherId);
      modified = true;
    }

    if (!modified) {
      nextLocalStudents.push(stu);
      continue;
    }

    const updatedStu: ServerStudentProfile = {
      ...stu,
      sessions: nextSessions,
      roomCodes: nextRoomCodes,
      teacherIds: nextTeacherIds,
      updatedAt: new Date().toISOString(),
    };
    nextLocalStudents.push(updatedStu);

    if (db) {
      updateTasks.push(
        updateDoc(doc(db, 'students', sanitizeId(stu.id)), {
          sessions: sanitizeSessionsList(nextSessions),
          roomCodes: nextRoomCodes,
          teacherIds: nextTeacherIds,
          updatedAt: serverTimestamp(),
        }).catch((err) => {
          console.error('Firestore strip folder sessions from student error:', err);
        })
      );
    }
  }

  localCache.students = nextLocalStudents;
  persistLocalDatabase();
  if (updateTasks.length > 0) {
    await Promise.all(updateTasks);
  }

  const scopedStudents = await listStudentReportsForTeacher(teacherId);
  return {
    ok: true,
    students: scopedStudents,
    games: remainingGames,
  };
}

// ==================== TEACHER-CONTROLLED REPORT PERMISSIONS ====================

function buildPermissionId(teacherId: string, requesterEmail: string): string {
  return `perm_${teacherId.slice(0, 16)}_${sha256Hex(normalizeEmail(requesterEmail)).slice(0, 16)}`;
}

function parsePermissionDoc(
  data: Record<string, unknown>
): ServerReportPermission {
  const statusRaw = String(data.status || 'pending');
  const status =
    statusRaw === 'approved' || statusRaw === 'revoked' ? statusRaw : 'pending';
  return {
    id: String(data.id || ''),
    teacherId: String(data.teacherId || ''),
    teacherEmail: normalizeEmail(String(data.teacherEmail || '')),
    requesterName: String(data.requesterName || ''),
    requesterEmail: normalizeEmail(String(data.requesterEmail || '')),
    note: String(data.note || ''),
    status,
    accessCodeHash: String(data.accessCodeHash || ''),
    createdAt: toIsoString(data.createdAt),
    updatedAt: toIsoString(data.updatedAt),
  };
}

export async function listReportPermissionsForTeacher(
  teacherId: string
): Promise<ServerReportPermission[]> {
  const db = getFirestoreDb();
  if (db) {
    try {
      const q = query(
        collection(db, 'reportPermissions'),
        where('status', 'in', ['pending', 'approved', 'revoked'])
      );
      const snaps = await getDocs(q);
      const list: ServerReportPermission[] = [];
      snaps.forEach((d) => {
        const parsed = parsePermissionDoc(d.data() as Record<string, unknown>);
        if (parsed.teacherId === teacherId) {
          list.push(parsed);
        }
      });
      list.sort(
        (a, b) =>
          new Date(b.updatedAt || 0).getTime() -
          new Date(a.updatedAt || 0).getTime()
      );
      return list;
    } catch (err) {
      console.error('Firestore listReportPermissionsForTeacher error:', err);
    }
  }
  return localCache.reportPermissions
    .filter((p) => p.teacherId === teacherId)
    .sort(
      (a, b) =>
        new Date(b.updatedAt || 0).getTime() -
        new Date(a.updatedAt || 0).getTime()
    );
}

export async function requestReportAccess(params: {
  teacherEmail: string;
  requesterName: string;
  requesterEmail: string;
  note?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const teacherEmail = normalizeEmail(params.teacherEmail);
  const requesterEmail = normalizeEmail(params.requesterEmail);
  const requesterName = String(params.requesterName || '').trim().slice(0, 100);
  const note = String(params.note || '').trim().slice(0, 300);

  if (!isValidEmailFormat(teacherEmail)) {
    return { ok: false, error: 'Masukkan email guru pemilik laporan yang valid.' };
  }
  if (!isValidEmailFormat(requesterEmail)) {
    return { ok: false, error: 'Masukkan email Anda yang valid.' };
  }
  if (requesterName.length < 2) {
    return { ok: false, error: 'Nama pemohon minimal 2 karakter.' };
  }

  const teacherId = getTeacherIdFromEmail(teacherEmail);
  const teacherAcc = await getTeacherAccountById(teacherId);
  if (!teacherAcc) {
    return {
      ok: false,
      error: 'Email guru pemilik laporan tidak ditemukan.',
    };
  }

  const permId = buildPermissionId(teacherId, requesterEmail);
  const nowIso = new Date().toISOString();
  const db = getFirestoreDb();

  let existsRemote = false;
  if (db) {
    try {
      const snap = await getDoc(doc(db, 'reportPermissions', permId));
      existsRemote = snap.exists();
    } catch {
      // ignore
    }
  }

  const item: ServerReportPermission = {
    id: permId,
    teacherId,
    teacherEmail: teacherAcc.email,
    requesterName,
    requesterEmail,
    note,
    status: 'pending',
    accessCodeHash: '',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  localCache.reportPermissions = [
    item,
    ...localCache.reportPermissions.filter((p) => p.id !== permId),
  ];
  persistLocalDatabase();

  if (db) {
    try {
      const ref = doc(db, 'reportPermissions', permId);
      if (existsRemote) {
        await updateDoc(ref, {
          requesterName,
          note,
          status: 'pending',
          accessCodeHash: '',
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          ...item,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      console.error('Firestore requestReportAccess error:', err);
      return { ok: false, error: 'Gagal mengirim permohonan izin ke server.' };
    }
  }

  return { ok: true };
}

export async function grantDirectReportPermission(
  teacher: ServerAuthenticatedTeacher,
  params: { viewerName: string; viewerEmail: string; note?: string }
): Promise<{
  ok: boolean;
  permission?: ServerReportPermission;
  accessCode?: string;
  error?: string;
}> {
  const viewerEmail = normalizeEmail(params.viewerEmail);
  const viewerName = String(params.viewerName || '').trim().slice(0, 100);
  const note = String(params.note || '').trim().slice(0, 300);

  if (!isValidEmailFormat(viewerEmail)) {
    return { ok: false, error: 'Masukkan alamat email penerima izin yang valid.' };
  }
  if (viewerName.length < 2) {
    return { ok: false, error: 'Nama penerima izin minimal 2 karakter.' };
  }

  const permId = buildPermissionId(teacher.teacherId, viewerEmail);
  const accessCode = generateAccessCode();
  const accessCodeHash = sha256Hex(accessCode);
  const nowIso = new Date().toISOString();

  const item: ServerReportPermission = {
    id: permId,
    teacherId: teacher.teacherId,
    teacherEmail: teacher.email,
    requesterName: viewerName,
    requesterEmail: viewerEmail,
    note: note || 'Diizinkan langsung oleh guru',
    status: 'approved',
    accessCodeHash,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  localCache.reportPermissions = [
    item,
    ...localCache.reportPermissions.filter((p) => p.id !== permId),
  ];
  persistLocalDatabase();

  const db = getFirestoreDb();
  if (db) {
    try {
      const ref = doc(db, 'reportPermissions', permId);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, {
          requesterName: item.requesterName,
          note: item.note,
          status: 'approved',
          accessCodeHash,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          ...item,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      console.error('Firestore grantDirectReportPermission error:', err);
      return { ok: false, error: 'Gagal menyimpan izin akses laporan.' };
    }
  }

  return { ok: true, permission: item, accessCode };
}

export async function updateReportPermissionStatus(
  teacher: ServerAuthenticatedTeacher,
  permId: string,
  nextStatus: 'approved' | 'revoked'
): Promise<{
  ok: boolean;
  permission?: ServerReportPermission;
  accessCode?: string;
  error?: string;
}> {
  const cleanId = sanitizeId(permId);
  const db = getFirestoreDb();
  let existing: ServerReportPermission | undefined =
    localCache.reportPermissions.find((p) => p.id === cleanId);

  if (db) {
    try {
      const snap = await getDoc(doc(db, 'reportPermissions', cleanId));
      if (snap.exists()) {
        existing = parsePermissionDoc(snap.data() as Record<string, unknown>);
      }
    } catch (err) {
      console.error('Firestore get reportPermission error:', err);
    }
  }

  if (!existing || existing.teacherId !== teacher.teacherId) {
    return { ok: false, error: 'Data izin laporan tidak ditemukan.' };
  }

  const accessCode = nextStatus === 'approved' ? generateAccessCode() : '';
  const accessCodeHash = accessCode ? sha256Hex(accessCode) : '';
  const updated: ServerReportPermission = {
    ...existing,
    status: nextStatus,
    accessCodeHash,
    updatedAt: new Date().toISOString(),
  };

  localCache.reportPermissions = localCache.reportPermissions.map((p) =>
    p.id === cleanId ? updated : p
  );
  persistLocalDatabase();

  if (db) {
    try {
      const ref = doc(db, 'reportPermissions', cleanId);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, {
          status: nextStatus,
          accessCodeHash,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          ...updated,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      console.error('Firestore updateReportPermissionStatus error:', err);
    }
  }

  return {
    ok: true,
    permission: updated,
    accessCode: accessCode || undefined,
  };
}

export async function viewReportsWithPermission(params: {
  teacherEmail: string;
  viewerEmail: string;
  accessCode: string;
}): Promise<{
  ok: boolean;
  teacherName?: string;
  teacherEmail?: string;
  viewerName?: string;
  students?: ServerStudentProfile[];
  launchedGames?: ServerLaunchedGame[];
  error?: string;
}> {
  const teacherEmail = normalizeEmail(params.teacherEmail);
  const viewerEmail = normalizeEmail(params.viewerEmail);
  const accessCode = String(params.accessCode || '').trim().toUpperCase();

  if (!isValidEmailFormat(teacherEmail) || !isValidEmailFormat(viewerEmail)) {
    return {
      ok: false,
      error: 'Masukkan email guru dan email Anda dengan format yang valid.',
    };
  }
  if (!accessCode) {
    return { ok: false, error: 'Masukkan Kode Izin Laporan dari guru.' };
  }

  const teacherId = getTeacherIdFromEmail(teacherEmail);
  const teacherAcc = await getTeacherAccountById(teacherId);
  if (!teacherAcc) {
    return { ok: false, error: 'Akun guru pemilik laporan tidak ditemukan.' };
  }

  const permId = buildPermissionId(teacherId, viewerEmail);
  const db = getFirestoreDb();
  let perm: ServerReportPermission | undefined =
    localCache.reportPermissions.find((p) => p.id === permId);

  if (db) {
    try {
      const snap = await getDoc(doc(db, 'reportPermissions', permId));
      if (snap.exists()) {
        perm = parsePermissionDoc(snap.data() as Record<string, unknown>);
      }
    } catch (err) {
      console.error('Firestore viewReportsWithPermission error:', err);
    }
  }

  if (!perm) {
    return {
      ok: false,
      error:
        'Anda belum memiliki izin dari guru tersebut. Ajukan permohonan izin terlebih dahulu.',
    };
  }
  if (perm.status === 'pending') {
    return {
      ok: false,
      error:
        'Permohonan izin Anda masih menunggu persetujuan dari guru pemilik laporan.',
    };
  }
  if (perm.status !== 'approved' || !perm.accessCodeHash) {
    return {
      ok: false,
      error: 'Izin melihat laporan telah dicabut atau belum disetujui guru.',
    };
  }
  if (sha256Hex(accessCode) !== perm.accessCodeHash) {
    return {
      ok: false,
      error: 'Kode Izin Laporan salah. Periksa kembali kode dari guru.',
    };
  }

  const [students, launchedGames] = await Promise.all([
    listStudentReportsForTeacher(teacherId),
    listLaunchedGamesForTeacher(teacherId),
  ]);
  return {
    ok: true,
    teacherName: teacherAcc.name,
    teacherEmail: teacherAcc.email,
    viewerName: perm.requesterName,
    students,
    launchedGames,
  };
}
