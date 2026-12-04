import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import zlib from 'zlib';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  addStudentToGameAndUpsertProfile,
  deleteReportFolderForTeacher,
  generateUniqueGameCodeAsync,
  getDefaultTeacherContent,
  getGameByCodeFromStore,
  getTeacherContentForAccount,
  grantDirectReportPermission,
  listLaunchedGamesForTeacher,
  listReportPermissionsForTeacher,
  listStudentReportsForTeacher,
  loginTeacherAccount,
  logoutTeacherSession,
  registerDecodedGameInStore,
  registerTeacherAccount,
  requestReportAccess,
  sanitizeGameSettings,
  sanitizeServerQuestion,
  saveNewLaunchedGameForTeacher,
  saveTeacherContentForAccount,
  setGameActiveStatusForTeacher,
  softDeleteStudentReportForTeacher,
  updateLaunchedGameForTeacher,
  updateReportPermissionStatus,
  updateTeacherPassword,
  upsertStudentReport,
  verifyTeacherSession,
  viewReportsWithPermission,
} from './server/firestoreStore.ts';
import type {
  ServerAuthenticatedTeacher,
  ServerGameSettings,
  ServerLaunchedGame,
  ServerQuestion,
  ServerQuestionType,
  ServerSessionRecord,
  ServerStudentProfile,
  ServerTeacherContent,
} from './server/firestoreStore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function normalizeGameCode(raw: string): string {
  return String(raw || '')
    .toUpperCase()
    .replace(/^BR-?/i, '')
    .replace(/[^A-Z0-9]/g, '')
    .trim();
}

function extractTeacherCredentials(req: express.Request): {
  email: string;
  token: string;
} {
  const email = (req.header('x-teacher-email') || '').trim();
  let token = (req.header('x-teacher-token') || '').trim();
  if (!token) {
    const auth = req.header('authorization') || '';
    if (auth.toLowerCase().startsWith('bearer ')) {
      token = auth.slice(7).trim();
    }
  }
  return { email, token };
}

async function getAuthorizedTeacher(
  req: express.Request
): Promise<ServerAuthenticatedTeacher | null> {
  const { email, token } = extractTeacherCredentials(req);
  if (!email || !token) return null;
  return verifyTeacherSession(email, token);
}

function toPublicOrigin(rawUrl: string): string {
  if (!rawUrl) return '';
  try {
    const parsed = new URL(rawUrl);
    if (parsed.hostname.startsWith('ais-dev-')) {
      parsed.hostname = parsed.hostname.replace(/^ais-dev-/, 'ais-pre-');
    }
    return parsed.origin;
  } catch {
    return '';
  }
}

function getPublicShareOrigin(req?: express.Request): string {
  const fromEnv = toPublicOrigin(process.env.APP_URL || '');
  if (fromEnv) return fromEnv;
  if (req) {
    const proto =
      (req.header('x-forwarded-proto') || req.protocol || 'https')
        .split(',')[0]
        .trim() || 'https';
    const host = (req.header('x-forwarded-host') || req.get('host') || '').trim();
    if (host) {
      return toPublicOrigin(`${proto}://${host}`);
    }
  }
  return '';
}

interface CompactSharePayload {
  c: string;
  t: string;
  s: string;
  k: string[];
  e: string;
  cr: string;
  ti?: string;
  te?: string;
  gs?: [number, number, number, number, number];
  q: Array<{
    ty?: ServerQuestionType;
    q: string;
    o?: string[];
    a?: number;
    ci?: number[];
    aa?: string[];
    x: string;
    d: 'mudah' | 'sedang' | 'analisis';
  }>;
}

function encodeGameShareToken(game: ServerLaunchedGame): string {
  try {
    const gs = sanitizeGameSettings(
      game.gameSettings,
      game.questions?.length || 5
    );
    const payload: CompactSharePayload = {
      c: game.code,
      t: String(game.title || 'Materi Guru').slice(0, 100),
      s: String(game.summary || game.materialText || '').slice(0, 1600),
      k: Array.isArray(game.keyFacts)
        ? game.keyFacts.slice(0, 6).map((x) => String(x).slice(0, 180))
        : [],
      e: String(game.example || '').slice(0, 300),
      cr: game.createdAt,
      ...(game.teacherId ? { ti: game.teacherId.slice(0, 64) } : {}),
      ...(game.teacherEmail ? { te: game.teacherEmail.slice(0, 120) } : {}),
      gs: [
        gs.questionCount,
        gs.gateIntervalMinSeconds,
        gs.gateIntervalMaxSeconds,
        gs.questionTimeLimitSeconds,
        gs.gameDurationSeconds,
      ],
      q: (game.questions || []).slice(0, 30).map((rawItem, idx) => {
        const item = sanitizeServerQuestion(
          rawItem,
          idx,
          game.title || 'Materi Guru',
          `share_${game.code}`
        );
        const type = item.type || 'multiple_choice';
        return {
          ...(type !== 'multiple_choice' ? { ty: type } : {}),
          q: item.question.slice(0, 220),
          ...(type === 'essay'
            ? {
                aa: (item.acceptedAnswers || [])
                  .slice(0, 8)
                  .map((ans) => ans.slice(0, 120)),
              }
            : {
                o: item.options.map((opt) => opt.slice(0, 100)),
                a: item.correctIndex,
                ...(type === 'multiple_select' && item.correctIndices?.length
                  ? { ci: item.correctIndices }
                  : {}),
              }),
          x: item.explanation.slice(0, 180),
          d: item.difficulty,
        };
      }),
    };
    const compressed = zlib.deflateRawSync(
      Buffer.from(JSON.stringify(payload), 'utf-8'),
      { level: 9 }
    );
    return compressed.toString('base64url');
  } catch {
    return '';
  }
}

function decodeGameShareToken(
  token: string,
  expectedCode?: string
): ServerLaunchedGame | null {
  try {
    if (!token || typeof token !== 'string') return null;
    const rawBuf = zlib.inflateRawSync(Buffer.from(token.trim(), 'base64url'));
    const parsed = JSON.parse(rawBuf.toString('utf-8')) as Partial<CompactSharePayload>;
    const code = normalizeGameCode(parsed.c || expectedCode || '');
    if (!code || !Array.isArray(parsed.q) || parsed.q.length === 0) return null;
    if (expectedCode && normalizeGameCode(expectedCode) !== code) return null;

    const title = String(parsed.t || 'Materi Guru').trim() || 'Materi Guru';
    const questions: ServerQuestion[] = parsed.q
      .filter((item) => {
        if (!item || !item.q) return false;
        if (item.ty === 'essay') {
          return Array.isArray(item.aa) && item.aa.length > 0;
        }
        if (item.ty === 'true_false') {
          return !item.o || item.o.length >= 2;
        }
        return Array.isArray(item.o) && item.o.length >= 4;
      })
      .map((item, idx) =>
        sanitizeServerQuestion(
          {
            id: `shared_${code}_${idx}`,
            topicTitle: title,
            type: item.ty || 'multiple_choice',
            question: String(item.q || ''),
            options: Array.isArray(item.o) ? item.o.map(String) : [],
            correctIndex: Number(item.a) || 0,
            correctIndices: Array.isArray(item.ci) ? item.ci : undefined,
            acceptedAnswers: Array.isArray(item.aa) ? item.aa : undefined,
            explanation:
              String(item.x || '') || 'Sesuai materi pembelajaran dari guru.',
            difficulty:
              item.d === 'sedang' || item.d === 'analisis' ? item.d : 'mudah',
          },
          idx,
          title,
          `shared_${code}`
        )
      );

    if (questions.length === 0) return null;

    const rawGs = Array.isArray(parsed.gs) ? parsed.gs : null;
    const gameSettings = sanitizeGameSettings(
      rawGs
        ? {
            questionCount: rawGs[0],
            gateIntervalMinSeconds: rawGs[1],
            gateIntervalMaxSeconds: rawGs[2],
            questionTimeLimitSeconds: rawGs[3],
            gameDurationSeconds: rawGs[4],
          }
        : undefined,
      questions.length
    );

    return {
      code,
      teacherId: parsed.ti ? String(parsed.ti).slice(0, 64) : '',
      teacherEmail: parsed.te ? String(parsed.te).slice(0, 120) : '',
      title,
      materialText: String(parsed.s || ''),
      summary: String(parsed.s || ''),
      keyFacts: Array.isArray(parsed.k) ? parsed.k.map(String) : [],
      example: String(parsed.e || ''),
      questions,
      gameSettings,
      active: true,
      createdAt: parsed.cr || new Date().toISOString(),
      joinedStudentIds: [],
    };
  } catch {
    return null;
  }
}

function enrichLaunchedGame(
  game: ServerLaunchedGame,
  req?: express.Request
): ServerLaunchedGame & { shareToken: string; shareUrl: string } {
  const shareToken = encodeGameShareToken(game);
  const origin = getPublicShareOrigin(req);
  const query = shareToken
    ? `/?kode=${encodeURIComponent(game.code)}&t=${encodeURIComponent(shareToken)}`
    : `/?kode=${encodeURIComponent(game.code)}`;
  return {
    ...game,
    shareToken,
    shareUrl: origin ? `${origin}${query}` : query,
  };
}

async function resolveOrRegisterGame(
  rawCode: string,
  token?: string
): Promise<{ game: ServerLaunchedGame | null; closed: boolean }> {
  const code = normalizeGameCode(rawCode);
  const existing = code ? await getGameByCodeFromStore(code, true) : null;

  if (existing) {
    if (existing.deleted || !existing.active) {
      return { game: null, closed: true };
    }
    return { game: existing, closed: false };
  }

  if (token) {
    const decoded = decodeGameShareToken(token, code || undefined);
    if (decoded) {
      const saved = await registerDecodedGameInStore(decoded);
      if (!saved.active) {
        return { game: null, closed: true };
      }
      return { game: saved, closed: false };
    }
  }

  return { game: null, closed: false };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/robots.txt', (req, res) => {
    const origin =
      getPublicShareOrigin(req) ||
      'https://ais-pre-2vzqe4bkdt6rddvce4pktl-998938351892.asia-east1.run.app';
    res.type('text/plain').send(
      [
        'User-agent: *',
        'Allow: /',
        'Disallow: /api/',
        '',
        `Sitemap: ${origin}/sitemap.xml`,
        '',
      ].join('\n')
    );
  });

  app.get('/sitemap.xml', (req, res) => {
    const origin =
      getPublicShareOrigin(req) ||
      'https://ais-pre-2vzqe4bkdt6rddvce4pktl-998938351892.asia-east1.run.app';
    const lastmod = new Date().toISOString().slice(0, 10);
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${origin}/</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>`;
    res.type('application/xml').send(xml);
  });

  // ==================== TEACHER ACCOUNT AUTHENTICATION ====================

  app.post('/api/teacher/register', async (req, res) => {
    const body = (req.body || {}) as {
      name?: string;
      email?: string;
      password?: string;
    };
    const result = await registerTeacherAccount({
      name: body.name || '',
      email: body.email || '',
      password: body.password || '',
    });
    if (!result.ok || !result.teacher) {
      res.status(400).json({ ok: false, error: result.error });
      return;
    }
    res.json({ ok: true, teacher: result.teacher });
  });

  app.post('/api/teacher/login', async (req, res) => {
    const body = (req.body || {}) as {
      email?: string;
      password?: string;
    };
    const result = await loginTeacherAccount({
      email: body.email || '',
      password: body.password || '',
    });
    if (!result.ok || !result.teacher) {
      res.status(401).json({ ok: false, error: result.error });
      return;
    }
    res.json({ ok: true, teacher: result.teacher });
  });

  app.post('/api/teacher/logout', async (req, res) => {
    const { email, token } = extractTeacherCredentials(req);
    if (email && token) {
      await logoutTeacherSession(email, token);
    }
    res.json({ ok: true });
  });

  app.get('/api/teacher/me', async (req, res) => {
    const teacher = await getAuthorizedTeacher(req);
    if (!teacher) {
      res.status(401).json({ ok: false, error: 'Sesi guru tidak valid atau sudah berakhir.' });
      return;
    }
    res.json({ ok: true, teacher });
  });

  app.post('/api/teacher/password', async (req, res) => {
    const teacher = await getAuthorizedTeacher(req);
    if (!teacher) {
      res.status(401).json({
        ok: false,
        error: 'Akses ditolak. Silakan masuk dengan akun email guru Anda.',
      });
      return;
    }
    const body = (req.body || {}) as {
      currentPassword?: string;
      newPassword?: string;
    };
    const result = await updateTeacherPassword(
      teacher.teacherId,
      body.currentPassword || '',
      body.newPassword || ''
    );
    if (!result.ok) {
      res.status(400).json({ ok: false, error: result.error });
      return;
    }
    res.json({ ok: true });
  });

  // ==================== TEACHER-ISOLATED CONTENT & GAMES ====================

  app.get('/api/teacher/content', async (req, res) => {
    const teacher = await getAuthorizedTeacher(req);
    if (!teacher) {
      res.status(401).json({
        error: 'Akses ditolak. Masuk menggunakan Email Guru dan Sandi/PIN Anda.',
      });
      return;
    }
    const content = await getTeacherContentForAccount(teacher.teacherId);
    res.json(content);
  });

  app.post('/api/teacher/content', async (req, res) => {
    const teacher = await getAuthorizedTeacher(req);
    if (!teacher) {
      res.status(401).json({
        error: 'Akses ditolak. Hanya pemilik akun guru yang dapat menyimpan materi.',
      });
      return;
    }
    const body = req.body as Partial<ServerTeacherContent> | undefined;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Data materi tidak valid.' });
      return;
    }

    const saved = await saveTeacherContentForAccount(teacher.teacherId, {
      ...getDefaultTeacherContent(),
      ...body,
      questions: Array.isArray(body.questions) ? body.questions : [],
      keyFacts: Array.isArray(body.keyFacts) ? body.keyFacts : [],
      updatedAt: new Date().toISOString(),
    });
    res.json({ ok: true, teacherContent: saved });
  });

  app.post('/api/teacher/launch', async (req, res) => {
    const teacher = await getAuthorizedTeacher(req);
    if (!teacher) {
      res.status(401).json({
        error: 'Akses ditolak. Hanya pemilik akun guru yang dapat meluncurkan permainan.',
      });
      return;
    }
    const body = req.body as Partial<ServerTeacherContent> | undefined;
    const questions = Array.isArray(body?.questions) ? body!.questions : [];
    if (questions.length === 0) {
      res.status(400).json({
        error: 'Buat minimal 1 soal terlebih dahulu (Manual atau AI) sebelum meluncurkan permainan.',
      });
      return;
    }

    const title = String(body?.topicTitle || '').trim() || 'Materi Guru';
    const materialText = String(body?.materialText || '').trim();
    const summary = String(body?.summary || '').trim() || materialText;
    const keyFacts = Array.isArray(body?.keyFacts) ? body!.keyFacts : [];
    const example = String(body?.example || '').trim();
    const gameSettings: ServerGameSettings = sanitizeGameSettings(
      body?.gameSettings,
      questions.length
    );

    const teacherContent: ServerTeacherContent = {
      enabled: true,
      topicTitle: title,
      materialText,
      summary,
      keyFacts,
      example,
      questions,
      gameSettings,
      updatedAt: new Date().toISOString(),
    };

    const code = await generateUniqueGameCodeAsync();
    const game: ServerLaunchedGame = {
      code,
      teacherId: teacher.teacherId,
      teacherEmail: teacher.email,
      title,
      materialText,
      summary,
      keyFacts,
      example,
      questions,
      gameSettings,
      active: true,
      createdAt: new Date().toISOString(),
      joinedStudentIds: [],
    };
    await saveNewLaunchedGameForTeacher(teacher, game, teacherContent);

    const enriched = enrichLaunchedGame(game, req);
    res.json({
      ok: true,
      game: enriched,
      shareUrl: enriched.shareUrl,
      teacherContent,
    });
  });

  app.get('/api/teacher/games', async (req, res) => {
    const teacher = await getAuthorizedTeacher(req);
    if (!teacher) {
      res.status(401).json({ error: 'Akses ditolak.' });
      return;
    }
    const games = await listLaunchedGamesForTeacher(teacher.teacherId);
    res.json({
      games: games.map((g) => enrichLaunchedGame(g, req)),
    });
  });

  app.post('/api/teacher/games/:code/close', async (req, res) => {
    const teacher = await getAuthorizedTeacher(req);
    if (!teacher) {
      res.status(401).json({ error: 'Akses ditolak.' });
      return;
    }
    const found = await setGameActiveStatusForTeacher(
      req.params.code,
      teacher.teacherId,
      false
    );
    if (!found) {
      res.status(404).json({ error: 'Kode permainan milik akun Anda tidak ditemukan.' });
      return;
    }
    const games = await listLaunchedGamesForTeacher(teacher.teacherId);
    res.json({
      ok: true,
      game: enrichLaunchedGame(found, req),
      games: games.map((g) => enrichLaunchedGame(g, req)),
    });
  });

  app.post('/api/teacher/games/:code/reopen', async (req, res) => {
    const teacher = await getAuthorizedTeacher(req);
    if (!teacher) {
      res.status(401).json({ error: 'Akses ditolak.' });
      return;
    }
    const found = await setGameActiveStatusForTeacher(
      req.params.code,
      teacher.teacherId,
      true
    );
    if (!found) {
      res.status(404).json({ error: 'Kode permainan milik akun Anda tidak ditemukan.' });
      return;
    }
    const games = await listLaunchedGamesForTeacher(teacher.teacherId);
    res.json({
      ok: true,
      game: enrichLaunchedGame(found, req),
      games: games.map((g) => enrichLaunchedGame(g, req)),
    });
  });

  const handleUpdateTeacherGame = async (
    req: express.Request,
    res: express.Response
  ) => {
    const teacher = await getAuthorizedTeacher(req);
    if (!teacher) {
      res.status(401).json({ error: 'Akses ditolak.' });
      return;
    }
    const body = (req.body || {}) as Partial<ServerTeacherContent> & {
      active?: boolean;
    };
    const result = await updateLaunchedGameForTeacher(
      teacher,
      req.params.code,
      body
    );
    if (!result.ok || !result.game) {
      res.status(400).json({ ok: false, error: result.error });
      return;
    }
    const games = await listLaunchedGamesForTeacher(teacher.teacherId);
    res.json({
      ok: true,
      game: enrichLaunchedGame(result.game, req),
      games: games.map((g) => enrichLaunchedGame(g, req)),
      teacherContent: result.teacherContent,
    });
  };

  app.put('/api/teacher/games/:code', handleUpdateTeacherGame);
  app.post('/api/teacher/games/:code/update', handleUpdateTeacherGame);

  // ==================== PUBLIC PLAYER ROOM LOOKUP & JOIN ====================

  app.get('/api/game/lookup/:code', async (req, res) => {
    const token = typeof req.query.t === 'string' ? req.query.t : '';
    const { game, closed } = await resolveOrRegisterGame(req.params.code, token);
    if (!game) {
      res.status(404).json({
        valid: false,
        closed,
        error: closed
          ? 'Sesi permainan ini sudah ditutup oleh guru.'
          : 'Kode unik tidak ditemukan. Pastikan kode dari guru sudah benar.',
      });
      return;
    }
    res.json({ valid: true, game: enrichLaunchedGame(game, req) });
  });

  app.post('/api/game/resolve', async (req, res) => {
    const body = (req.body || {}) as { code?: string; token?: string };
    const { game, closed } = await resolveOrRegisterGame(
      body.code || '',
      body.token || ''
    );
    if (!game) {
      res.status(404).json({
        valid: false,
        closed,
        error: closed
          ? 'Sesi permainan ini sudah ditutup oleh guru.'
          : 'Link atau kode permainan tidak valid atau sudah ditutup guru.',
      });
      return;
    }
    res.json({ valid: true, game: enrichLaunchedGame(game, req) });
  });

  app.post('/api/game/join', async (req, res) => {
    const body = req.body as {
      code?: string;
      token?: string;
      student?: ServerStudentProfile;
    };
    const { game, closed } = await resolveOrRegisterGame(
      body?.code || '',
      body?.token || ''
    );
    if (!game) {
      res.status(404).json({
        error: closed
          ? 'Sesi permainan ini telah ditutup oleh guru.'
          : 'Kode permainan tidak valid atau belum diluncurkan guru.',
      });
      return;
    }

    if (body?.student && body.student.id) {
      const result = await addStudentToGameAndUpsertProfile(game, body.student);
      res.json({
        ok: true,
        game: enrichLaunchedGame(result.game, req),
        student: result.student,
      });
      return;
    }

    res.json({ ok: true, game: enrichLaunchedGame(game, req) });
  });

  // ==================== TEACHER-ISOLATED STUDENT REPORTS ====================

  app.get('/api/teacher/reports', async (req, res) => {
    const teacher = await getAuthorizedTeacher(req);
    if (!teacher) {
      res.status(401).json({
        error: 'Akses ditolak. Hanya guru pemilik akun yang dapat melihat laporan.',
      });
      return;
    }
    const sorted = await listStudentReportsForTeacher(teacher.teacherId);
    res.json({ students: sorted });
  });

  app.post('/api/reports/session', async (req, res) => {
    const body = req.body as {
      student?: ServerStudentProfile;
      session?: ServerSessionRecord;
    };

    const incomingStudent = body?.student;
    if (
      !incomingStudent ||
      typeof incomingStudent.id !== 'string' ||
      typeof incomingStudent.name !== 'string'
    ) {
      res.status(400).json({ error: 'Data siswa tidak valid.' });
      return;
    }

    const saved = await upsertStudentReport(
      incomingStudent,
      body.session,
      body.session?.roomCode,
      body.session?.teacherId
    );
    res.json({ ok: true, student: saved });
  });

  app.delete('/api/teacher/reports/:id', async (req, res) => {
    const teacher = await getAuthorizedTeacher(req);
    if (!teacher) {
      res.status(401).json({
        error: 'Akses ditolak. Hanya guru pemilik akun yang dapat menghapus laporan.',
      });
      return;
    }
    const remaining = await softDeleteStudentReportForTeacher(
      req.params.id,
      teacher.teacherId
    );
    res.json({ ok: true, students: remaining });
  });

  const handleDeleteReportFolder = async (
    req: express.Request,
    res: express.Response
  ) => {
    const teacher = await getAuthorizedTeacher(req);
    if (!teacher) {
      res.status(401).json({
        ok: false,
        error:
          'Akses ditolak. Hanya guru pemilik akun yang dapat menghapus folder laporan.',
      });
      return;
    }
    const body = (req.body || {}) as {
      code?: string;
      topicTitle?: string;
    };
    const result = await deleteReportFolderForTeacher(teacher, {
      code: body.code,
      topicTitle: body.topicTitle,
    });
    if (!result.ok) {
      res.status(400).json({ ok: false, error: result.error });
      return;
    }
    res.json({
      ok: true,
      students: result.students,
      games: result.games.map((g) => enrichLaunchedGame(g, req)),
    });
  };

  app.delete('/api/teacher/report-folders', handleDeleteReportFolder);
  app.post('/api/teacher/report-folders/delete', handleDeleteReportFolder);

  // ==================== REPORT PERMISSIONS (IZIN MELIHAT LAPORAN) ====================

  app.get('/api/teacher/permissions', async (req, res) => {
    const teacher = await getAuthorizedTeacher(req);
    if (!teacher) {
      res.status(401).json({ error: 'Akses ditolak.' });
      return;
    }
    const list = await listReportPermissionsForTeacher(teacher.teacherId);
    res.json({
      permissions: list.map(({ accessCodeHash: _hide, ...rest }) => rest),
    });
  });

  app.post('/api/teacher/permissions/grant', async (req, res) => {
    const teacher = await getAuthorizedTeacher(req);
    if (!teacher) {
      res.status(401).json({ error: 'Akses ditolak.' });
      return;
    }
    const body = (req.body || {}) as {
      viewerName?: string;
      viewerEmail?: string;
      note?: string;
    };
    const result = await grantDirectReportPermission(teacher, {
      viewerName: body.viewerName || '',
      viewerEmail: body.viewerEmail || '',
      note: body.note,
    });
    if (!result.ok || !result.permission) {
      res.status(400).json({ ok: false, error: result.error });
      return;
    }
    const { accessCodeHash: _hide, ...safePerm } = result.permission;
    res.json({ ok: true, permission: safePerm, accessCode: result.accessCode });
  });

  app.post('/api/teacher/permissions/:id/approve', async (req, res) => {
    const teacher = await getAuthorizedTeacher(req);
    if (!teacher) {
      res.status(401).json({ error: 'Akses ditolak.' });
      return;
    }
    const result = await updateReportPermissionStatus(
      teacher,
      req.params.id,
      'approved'
    );
    if (!result.ok || !result.permission) {
      res.status(404).json({ ok: false, error: result.error });
      return;
    }
    const { accessCodeHash: _hide, ...safePerm } = result.permission;
    res.json({ ok: true, permission: safePerm, accessCode: result.accessCode });
  });

  app.post('/api/teacher/permissions/:id/revoke', async (req, res) => {
    const teacher = await getAuthorizedTeacher(req);
    if (!teacher) {
      res.status(401).json({ error: 'Akses ditolak.' });
      return;
    }
    const result = await updateReportPermissionStatus(
      teacher,
      req.params.id,
      'revoked'
    );
    if (!result.ok || !result.permission) {
      res.status(404).json({ ok: false, error: result.error });
      return;
    }
    const { accessCodeHash: _hide, ...safePerm } = result.permission;
    res.json({ ok: true, permission: safePerm });
  });

  app.post('/api/reports/request-access', async (req, res) => {
    const body = (req.body || {}) as {
      teacherEmail?: string;
      requesterName?: string;
      requesterEmail?: string;
      note?: string;
    };
    const result = await requestReportAccess({
      teacherEmail: body.teacherEmail || '',
      requesterName: body.requesterName || '',
      requesterEmail: body.requesterEmail || '',
      note: body.note,
    });
    if (!result.ok) {
      res.status(400).json({ ok: false, error: result.error });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/reports/view-authorized', async (req, res) => {
    const body = (req.body || {}) as {
      teacherEmail?: string;
      viewerEmail?: string;
      accessCode?: string;
    };
    const result = await viewReportsWithPermission({
      teacherEmail: body.teacherEmail || '',
      viewerEmail: body.viewerEmail || '',
      accessCode: body.accessCode || '',
    });
    if (!result.ok) {
      res.status(403).json({ ok: false, error: result.error });
      return;
    }
    res.json(result);
  });

  // ==================== AI QUIZ GENERATION (TEACHER AUTHENTICATED) ====================

  app.post('/api/teacher/generate-quiz', async (req, res) => {
    const teacher = await getAuthorizedTeacher(req);
    if (!teacher) {
      res.status(401).json({
        error: 'Akses ditolak. Masuk menggunakan Email Guru untuk membuat soal AI.',
      });
      return;
    }
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
        res.status(500).json({
          error:
            'GEMINI_API_KEY belum dikonfigurasi di Secrets server AI Studio.',
        });
        return;
      }

      const {
        topicTitle = '',
        materialText = '',
        questionCount = 5,
        difficulty = 'campuran',
        questionTypes = ['multiple_choice', 'true_false', 'essay', 'multiple_select'],
      } = (req.body || {}) as {
        topicTitle?: string;
        materialText?: string;
        questionCount?: number;
        difficulty?: 'campuran' | 'mudah' | 'sedang' | 'analisis';
        questionTypes?: ServerQuestionType[];
      };

      const cleanTopic = String(topicTitle).trim();
      const cleanMaterial = String(materialText).trim();

      if (!cleanTopic && !cleanMaterial) {
        res.status(400).json({
          error: 'Judul materi atau isi materi wajib diisi terlebih dahulu.',
        });
        return;
      }

      const safeCount = Math.min(25, Math.max(1, Number(questionCount) || 5));
      const allowedTypes = new Set<ServerQuestionType>([
        'multiple_choice',
        'true_false',
        'essay',
        'multiple_select',
      ]);
      const requestedTypes = (
        Array.isArray(questionTypes) ? questionTypes : []
      ).filter((t): t is ServerQuestionType => allowedTypes.has(t));
      const activeTypes: ServerQuestionType[] =
        requestedTypes.length > 0 ? requestedTypes : ['multiple_choice'];

      const typeDescriptionMap: Record<ServerQuestionType, string> = {
        multiple_choice:
          '- "multiple_choice" (Pilihan Ganda): isi `options` dengan tepat 4 pilihan singkat, `correctIndex` (0..3) adalah satu-satunya jawaban benar.',
        true_false:
          '- "true_false" (Benar/Salah): buat pernyataan yang jelas benar atau salah. Isi `options` dengan ["Benar", "Salah"], dan `correctIndex` = 0 jika Benar atau 1 jika Salah.',
        essay:
          '- "essay" (Essai / Isian Singkat): pertanyaan terbuka yang jawabannya 1–5 kata kunci penting. Kosongkan `options` ([]), set `correctIndex` = 0, dan isi `acceptedAnswers` dengan 2–4 variasi jawaban benar singkat (kunci utama di urutan pertama, diikuti sinonim/variasi singkat).',
        multiple_select:
          '- "multiple_select" (Banyak Jawaban / Pilihan Ganda Kompleks): isi `options` dengan tepat 4 pilihan, pilih 2 atau 3 jawaban yang benar dalam array `correctIndices` (misal [0, 2]), dan set `correctIndex` = elemen pertama `correctIndices`. Cantumkan petunjuk "(Pilih lebih dari satu jawaban)" jika sesuai.',
      };

      const typeRulesText = activeTypes
        .map((t) => typeDescriptionMap[t])
        .join('\n');

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: { 'User-Agent': 'aistudio-build' },
        },
      });

      const prompt = `Kamu adalah guru profesional sekaligus pembuat kuis interaktif bergaya Quizizz untuk berbagai mata pelajaran sekolah.
Berdasarkan judul topik dan materi dari guru di bawah ini, buatlah:
1. Ringkasan materi sederhana yang mudah dipahami siswa (2-3 kalimat).
2. 3 poin penting (keyFacts) dari materi tersebut.
3. 1 contoh penerapan dalam kehidupan sehari-hari siswa.
4. Tepat ${safeCount} soal kuis bervariasi (singkat, jelas, menarik, nyaman dibaca cepat saat bermain game) yang SELALU sesuai 100% dengan materi yang dimasukkan guru.

Judul Topik: ${cleanTopic || 'Materi Pelajaran dari Guru'}
Isi Materi Guru:
${cleanMaterial || cleanTopic}

Tingkat Kesulitan Diminta: ${difficulty}
Tipe Soal yang Diminta (${activeTypes.join(', ')}):
${
  activeTypes.length > 1
    ? `Distribusikan secara seimbang hanya dari tipe-tipe soal berikut: ${activeTypes.join(', ')}.`
    : `Semua soal WAJIB bertipe: ${activeTypes[0]}.`
}

Panduan Format Tiap Tipe Soal:
${typeRulesText}

Aturan Umum:
- Bahasa Indonesia baku yang ramah siswa.
- Semua isi ringkasan, poin penting, contoh, dan soal WAJIB mengikuti topik dan materi yang diberikan guru (jangan menyimpang ke topik lain).
- Sertakan penjelasan singkat pada field \`explanation\` mengapa jawaban tersebut benar.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              topicTitle: { type: Type.STRING },
              summary: { type: Type.STRING },
              keyFacts: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              example: { type: Type.STRING },
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    type: { type: Type.STRING },
                    question: { type: Type.STRING },
                    options: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    correctIndex: { type: Type.INTEGER },
                    correctIndices: {
                      type: Type.ARRAY,
                      items: { type: Type.INTEGER },
                    },
                    acceptedAnswers: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    explanation: { type: Type.STRING },
                    difficulty: { type: Type.STRING },
                  },
                  required: [
                    'type',
                    'question',
                    'options',
                    'correctIndex',
                    'explanation',
                    'difficulty',
                  ],
                },
              },
            },
            required: [
              'topicTitle',
              'summary',
              'keyFacts',
              'example',
              'questions',
            ],
          },
        },
      });

      const rawText = response.text;
      if (!rawText) {
        res.status(502).json({
          error: 'AI tidak mengembalikan respons soal. Silakan coba lagi.',
        });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        topicTitle?: string;
        summary?: string;
        keyFacts?: string[];
        example?: string;
        questions?: Array<{
          type?: string;
          question?: string;
          options?: string[];
          correctIndex?: number;
          correctIndices?: number[];
          acceptedAnswers?: string[];
          explanation?: string;
          difficulty?: string;
        }>;
      };

      const topicResolved =
        cleanTopic || String(parsed.topicTitle || 'Materi Guru');

      const normalizedQuestions: ServerQuestion[] = (parsed.questions || [])
        .map((q, idx) => {
          if (!q || typeof q.question !== 'string' || !q.question.trim()) {
            return null;
          }
          const rawType = String(q.type || 'multiple_choice').trim();
          const detectedType: ServerQuestionType =
            rawType === 'true_false' ||
            rawType === 'essay' ||
            rawType === 'multiple_select'
              ? rawType
              : 'multiple_choice';

          if (detectedType === 'essay') {
            const answers = Array.isArray(q.acceptedAnswers)
              ? q.acceptedAnswers.map((a) => String(a || '').trim()).filter(Boolean)
              : [];
            if (answers.length === 0) return null;
            return sanitizeServerQuestion(
              {
                id: `ai_${Date.now()}_${idx}`,
                topicTitle: topicResolved,
                type: 'essay',
                question: q.question.trim(),
                options: [],
                correctIndex: 0,
                acceptedAnswers: answers,
                explanation:
                  String(q.explanation || '').trim() ||
                  'Sesuai dengan materi yang diberikan guru.',
                difficulty:
                  q.difficulty === 'sedang' || q.difficulty === 'analisis'
                    ? q.difficulty
                    : 'mudah',
              },
              idx,
              topicResolved,
              `ai_${Date.now()}`
            );
          }

          if (detectedType === 'true_false') {
            return sanitizeServerQuestion(
              {
                id: `ai_${Date.now()}_${idx}`,
                topicTitle: topicResolved,
                type: 'true_false',
                question: q.question.trim(),
                options: ['Benar', 'Salah'],
                correctIndex: Number(q.correctIndex) === 1 ? 1 : 0,
                explanation:
                  String(q.explanation || '').trim() ||
                  'Sesuai dengan materi yang diberikan guru.',
                difficulty:
                  q.difficulty === 'sedang' || q.difficulty === 'analisis'
                    ? q.difficulty
                    : 'mudah',
              },
              idx,
              topicResolved,
              `ai_${Date.now()}`
            );
          }

          if (!Array.isArray(q.options) || q.options.length < 4) {
            return null;
          }

          const opts = q.options.slice(0, 4).map((o) => String(o || '').trim());
          if (opts.some((o) => !o)) return null;

          if (detectedType === 'multiple_select') {
            const indices = Array.isArray(q.correctIndices)
              ? q.correctIndices
              : [];
            return sanitizeServerQuestion(
              {
                id: `ai_${Date.now()}_${idx}`,
                topicTitle: topicResolved,
                type: 'multiple_select',
                question: q.question.trim(),
                options: opts,
                correctIndex: Number(q.correctIndex) || 0,
                correctIndices: indices,
                explanation:
                  String(q.explanation || '').trim() ||
                  'Sesuai dengan materi yang diberikan guru.',
                difficulty:
                  q.difficulty === 'sedang' || q.difficulty === 'analisis'
                    ? q.difficulty
                    : 'mudah',
              },
              idx,
              topicResolved,
              `ai_${Date.now()}`
            );
          }

          return sanitizeServerQuestion(
            {
              id: `ai_${Date.now()}_${idx}`,
              topicTitle: topicResolved,
              type: 'multiple_choice',
              question: q.question.trim(),
              options: opts,
              correctIndex: Number(q.correctIndex) || 0,
              explanation:
                String(q.explanation || '').trim() ||
                'Sesuai dengan materi yang diberikan guru.',
              difficulty:
                q.difficulty === 'sedang' || q.difficulty === 'analisis'
                  ? q.difficulty
                  : 'mudah',
            },
            idx,
            topicResolved,
            `ai_${Date.now()}`
          );
        })
        .filter((item): item is ServerQuestion => item !== null);

      if (normalizedQuestions.length === 0) {
        res.status(502).json({
          error: 'Format soal dari AI belum lengkap. Silakan coba generate ulang.',
        });
        return;
      }

      res.json({
        topicTitle: cleanTopic || parsed.topicTitle || 'Materi Guru',
        summary: parsed.summary || cleanMaterial,
        keyFacts: Array.isArray(parsed.keyFacts)
          ? parsed.keyFacts.slice(0, 4)
          : [],
        example: parsed.example || '',
        questions: normalizedQuestions,
      });
    } catch (err) {
      console.error('Error generating quiz:', err);
      res.status(500).json({
        error:
          err instanceof Error
            ? `Gagal membuat soal AI: ${err.message}`
            : 'Terjadi kesalahan saat membuat soal otomatis dengan AI.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Student Runner server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
