'use strict';

const crypto = require('crypto');
const { normalizeDogs, normalizeProducts } = require('./_lib/dog-health');
const {
  readDb,
  writeDb,
  hashPassword,
  verifyPassword,
  getStorageMode,
  sanitizeUser,
  acquireMutationLock,
} = require('./_lib/db');

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Accept');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.end(JSON.stringify(payload));
}

async function parseBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string' && req.body.trim()) {
    try { return JSON.parse(req.body); } catch { return {}; }
  }
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try { resolve(JSON.parse(raw)); } catch { resolve({}); }
    });
    req.on('error', () => resolve({}));
  });
}

function maskCpf(val) {
  const d = String(val || '').replace(/\D/g, '').slice(0, 11);
  return d
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
}

function isValidPass(p) {
  const s = String(p || '').trim();
  return s.length >= 6 && s.length <= 8;
}

function getBearerToken(req) {
  const auth = req.headers.authorization || req.headers.Authorization || '';
  const m = String(auth).match(/^Bearer\s+(.+)$/i);
  return m ? m[1].trim() : '';
}

function createSessionToken(db, userId) {
  const token = crypto.randomBytes(24).toString('hex');
  db.sessions = db.sessions || {};
  db.sessions[token] = { userId, createdAt: new Date().toISOString() };
  return token;
}

function getAuthUser(db, req) {
  const token = getBearerToken(req);
  if (!token || !db.sessions || !db.sessions[token]) return null;
  const uid = db.sessions[token].userId;
  return db.users.find((u) => u.id === uid) || null;
}

function defaultProgress() {
  return {
    activeCourseId: 'pet',
    xp: 0,
    streak: 0,
    hearts: 5,
    completedLessons: [],
    courseUnlocks: {},
    triageResult: null,
    settings: {},
  };
}

module.exports = async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    return sendJson(res, 204, {});
  }

  const parsedUrl = new URL(req.url, 'http://localhost');
  let routePath = parsedUrl.pathname.replace(/^\/api\/v1/, '').replace(/\/+$/, '') || '/';
  if (routePath === '/api' || routePath === '/api/index.js') routePath = '/';
  const method = (req.method || 'GET').toUpperCase();

  let releaseMutation;
  try {
    if (!['GET', 'HEAD'].includes(method)) releaseMutation = await acquireMutationLock();
    const db = await readDb();

    // Public: Health check
    if (method === 'GET' && (routePath === '/' || routePath === '/health')) {
      return sendJson(res, 200, {
        status: 'ok',
        platform: 'PataLingo Monolith',
        storage: getStorageMode(),
        usersCount: db.users.length,
        coursesCount: (db.coursesCatalog || []).length,
      });
    }

    // Public: Courses catalog
    if (method === 'GET' && routePath === '/courses') {
      return sendJson(res, 200, { courses: db.coursesCatalog || [] });
    }

    // Public: Login
    if (method === 'POST' && routePath === '/auth/login') {
      const body = await parseBody(req);
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '').trim();
      const user = db.users.find((u) => u.email.toLowerCase() === email);
      if (!user || !verifyPassword(password, user.passwordHash)) {
        return sendJson(res, 401, { message: 'E-mail ou senha incorretos.' });
      }
      if (user.status !== 'active') {
        return sendJson(res, 403, { message: 'Sua conta está inativa. Fale com o administrador.' });
      }
      user.lastLoginAt = new Date().toISOString();
      const token = createSessionToken(db, user.id);
      await writeDb(db);
      return sendJson(res, 200, { token, user: sanitizeUser(user) });
    }

    // Public: Register
    if (method === 'POST' && routePath === '/auth/register') {
      const body = await parseBody(req);
      const name = String(body.name || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const cpf = maskCpf(body.cpf || '');
      const password = String(body.password || '').trim();

      if (name.length < 3) return sendJson(res, 422, { message: 'Informe seu nome completo.' });
      if (!email.includes('@')) return sendJson(res, 422, { message: 'E-mail inválido.' });
      if (!isValidPass(password)) return sendJson(res, 422, { message: 'A senha deve ter entre 6 e 8 dígitos.' });
      if (db.users.some((u) => u.email.toLowerCase() === email)) {
        return sendJson(res, 422, { message: 'Este e-mail já está cadastrado.' });
      }
      if (cpf && db.users.some((u) => u.cpf === cpf)) {
        return sendJson(res, 422, { message: 'Este CPF já está cadastrado.' });
      }

      const newUser = {
        id: 'u_' + Date.now(),
        name,
        email,
        cpf,
        passwordHash: hashPassword(password),
        role: 'student',
        status: 'active',
        fullAccess: false,
        theme: body.theme === 'dark' ? 'dark' : 'light',
        createdAt: new Date().toISOString(),
        lastLoginAt: new Date().toISOString(),
        progress: defaultProgress(),
      };
      db.users.push(newUser);
      const token = createSessionToken(db, newUser.id);
      await writeDb(db);
      return sendJson(res, 201, { token, user: sanitizeUser(newUser) });
    }

    // Authenticated routes below
    const authUser = getAuthUser(db, req);
    if (!authUser) {
      return sendJson(res, 401, { message: 'Não autenticado.' });
    }
    if (authUser.status !== 'active') {
      return sendJson(res, 403, { message: 'Conta inativa.' });
    }

    // Logout
    if (method === 'POST' && routePath === '/auth/logout') {
      const token = getBearerToken(req);
      if (token && db.sessions) delete db.sessions[token];
      await writeDb(db);
      return sendJson(res, 200, { ok: true });
    }

    // GET /me
    if (method === 'GET' && routePath === '/me') {
      return sendJson(res, 200, { user: sanitizeUser(authUser) });
    }

    // PUT /me
    if (method === 'PUT' && routePath === '/me') {
      const body = await parseBody(req);
      const name = String(body.name || authUser.name).trim();
      const email = String(body.email || authUser.email).trim().toLowerCase();
      const cpf = body.cpf !== undefined ? maskCpf(body.cpf) : authUser.cpf;
      if (name.length < 3) return sendJson(res, 422, { message: 'Nome inválido.' });
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return sendJson(res, 422, { message: 'E-mail inválido.' });
      if (cpf && db.users.some(u => u.id !== authUser.id && u.cpf === cpf)) return sendJson(res, 422, { message: 'Este CPF já pertence a outro usuário.' });
      if (body.password && !isValidPass(body.password)) return sendJson(res, 422, { message: 'A nova senha deve ter entre 6 e 8 dígitos.' });
      if (db.users.some((u) => u.id !== authUser.id && u.email.toLowerCase() === email)) {
        return sendJson(res, 422, { message: 'Este e-mail já pertence a outro usuário.' });
      }
      authUser.name = name;
      authUser.email = email;
      authUser.cpf = cpf;
      if (body.theme === 'dark' || body.theme === 'light') authUser.theme = body.theme;
      if (body.password) {
        authUser.passwordHash = hashPassword(body.password);
      }
      await writeDb(db);
      return sendJson(res, 200, { user: sanitizeUser(authUser) });
    }

    // GET /me/progress
    if (method === 'GET' && routePath === '/me/progress') {
      return sendJson(res, 200, { progress: authUser.progress || defaultProgress() });
    }

    // PUT /me/progress
    if (method === 'PUT' && routePath === '/me/progress') {
      const body = await parseBody(req);
      let dogs, healthProducts;
      try {
        dogs = body.dogs === undefined ? (authUser.progress?.dogs || []) : normalizeDogs(body.dogs);
        healthProducts = body.healthProducts === undefined ? (authUser.progress?.healthProducts || []) : normalizeProducts(body.healthProducts);
      }
      catch (err) { return sendJson(res, 422, { message: err.message }); }
      authUser.progress = {
        ...defaultProgress(),
        ...(authUser.progress || {}),
        ...body,
        activeCourseId: body.activeCourseId || 'pet',
        xp: Number(body.xp) || 0,
        streak: Number(body.streak) || 0,
        hearts: body.hearts ?? 5,
        completedLessons: Array.isArray(body.completedLessons) ? body.completedLessons : [],
        courseUnlocks: body.courseUnlocks || {},
        triageResult: body.triageResult ?? null,
        settings: body.settings || {},
        dogs,
        healthProducts,
        activeDogId: body.activeDogId === undefined ? (authUser.progress?.activeDogId || null) : body.activeDogId,
      };
      await writeDb(db);
      return sendJson(res, 200, { progress: authUser.progress });
    }

    // POST /telemetry/events
    if (method === 'POST' && routePath === '/telemetry/events') {
      const body = await parseBody(req);
      db.activityLogs = db.activityLogs || [];
      const ev = {
        id: 'ev_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        userId: authUser.id,
        type: body.event_type || 'view',
        courseId: body.course_id || null,
        lessonId: body.lesson_id || null,
        hour: Number(body.hour_of_day ?? new Date().getHours()),
        meta: body.meta || null,
        ts: Date.now(),
      };
      db.activityLogs.push(ev);
      await writeDb(db);
      return sendJson(res, 201, { event: ev });
    }

    // GET /exercises/logs
    if (method === 'GET' && routePath === '/exercises/logs') {
      const courseId = parsedUrl.searchParams.get('course_id');
      const logs = (db.dailyExerciseLogs || []).filter(
        (l) => l.userId === authUser.id && (!courseId || l.course_id === courseId)
      );
      return sendJson(res, 200, { logs });
    }

    // POST /exercises/logs
    if (method === 'POST' && routePath === '/exercises/logs') {
      const body = await parseBody(req);
      db.dailyExerciseLogs = db.dailyExerciseLogs || [];
      const log = {
        id: 'ex_' + Date.now(),
        userId: authUser.id,
        course_id: body.course_id || 'pet',
        exercise_id: body.exercise_id || '',
        score_pct: Number(body.score_pct) || 0,
        passed: Boolean(body.passed),
        recommendation: body.recommendation || (Number(body.score_pct) >= 80 ? 'advance' : 'repeat'),
        answers: body.answers || [],
        createdAt: new Date().toISOString(),
      };
      db.dailyExerciseLogs.push(log);
      await writeDb(db);
      return sendJson(res, 201, { log });
    }

    // Dogs CRUD
    if (method === 'GET' && routePath === '/dogs') {
      const dogs = (db.dogs || []).filter((d) => d.userId === authUser.id);
      return sendJson(res, 200, { dogs });
    }
    if (method === 'POST' && routePath === '/dogs') {
      const body = await parseBody(req);
      db.dogs = db.dogs || [];
      const dog = {
        id: 'dog_' + Date.now(),
        userId: authUser.id,
        name: String(body.name || 'Cão').trim(),
        breed_name: String(body.breed_name || 'SRD').trim(),
        dob: body.dob || null,
        weight_kg: Number(body.weight_kg) || 10,
        neuter_status: body.neuter_status || 'neutered',
        climate: body.climate || 'normal',
        diets: [],
        createdAt: new Date().toISOString(),
      };
      db.dogs.push(dog);
      await writeDb(db);
      return sendJson(res, 201, { dog });
    }

    // ================= ADMIN ROUTES =================
    if (routePath.startsWith('/admin')) {
      if (authUser.role !== 'admin') {
        return sendJson(res, 403, { message: 'Acesso restrito a administradores.' });
      }

      if (method === 'GET' && routePath === '/admin/dashboard') {
        return sendJson(res, 200, {
          users: db.users.map(sanitizeUser),
          activityLogs: db.activityLogs || [],
          storage: getStorageMode(),
        });
      }

      if (method === 'GET' && routePath === '/admin/users') {
        const q = (parsedUrl.searchParams.get('q') || '').trim().toLowerCase();
        const list = db.users
          .filter((u) => !q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || (u.cpf || '').includes(q))
          .map(sanitizeUser);
        return sendJson(res, 200, { users: list });
      }

      if (method === 'POST' && routePath === '/admin/users') {
        const body = await parseBody(req);
        const name = String(body.name || '').trim();
        const email = String(body.email || '').trim().toLowerCase();
        const cpf = maskCpf(body.cpf || '');
        const password = String(body.password || '').trim();
        if (name.length < 3) return sendJson(res, 422, { message: 'Nome inválido.' });
        if (!isValidPass(password)) return sendJson(res, 422, { message: 'A senha deve ter entre 6 e 8 dígitos.' });
        if (db.users.some((u) => u.email.toLowerCase() === email)) {
          return sendJson(res, 422, { message: 'E-mail já cadastrado.' });
        }
        const u = {
          id: 'u_' + Date.now(),
          name,
          email,
          cpf,
          passwordHash: hashPassword(password),
          role: body.role === 'admin' ? 'admin' : 'student',
          status: body.status === 'inactive' ? 'inactive' : 'active',
          fullAccess: Boolean(body.fullAccess),
          theme: 'light',
          createdAt: new Date().toISOString(),
          lastLoginAt: null,
          progress: defaultProgress(),
        };
        db.users.push(u);
        await writeDb(db);
        return sendJson(res, 201, { user: sanitizeUser(u) });
      }

      const mToggleStatus = routePath.match(/^\/admin\/users\/([^/]+)\/toggle-status$/);
      if (method === 'PATCH' && mToggleStatus) {
        const target = db.users.find((u) => u.id === mToggleStatus[1]);
        if (!target) return sendJson(res, 404, { message: 'Usuário não encontrado.' });
        if (target.id === authUser.id) return sendJson(res, 422, { message: 'Não é possível inativar o próprio admin.' });
        target.status = target.status === 'active' ? 'inactive' : 'active';
        await writeDb(db);
        return sendJson(res, 200, { user: sanitizeUser(target) });
      }

      const mToggleFull = routePath.match(/^\/admin\/users\/([^/]+)\/toggle-full-access$/);
      if (method === 'PATCH' && mToggleFull) {
        const target = db.users.find((u) => u.id === mToggleFull[1]);
        if (!target) return sendJson(res, 404, { message: 'Usuário não encontrado.' });
        target.fullAccess = !target.fullAccess;
        await writeDb(db);
        return sendJson(res, 200, { user: sanitizeUser(target) });
      }

      const mUser = routePath.match(/^\/admin\/users\/([^/]+)$/);
      if (mUser) {
        const targetIdx = db.users.findIndex((u) => u.id === mUser[1]);
        if (targetIdx === -1) return sendJson(res, 404, { message: 'Usuário não encontrado.' });
        const target = db.users[targetIdx];

        if (method === 'PUT') {
          const body = await parseBody(req);
          if (body.name) target.name = String(body.name).trim();
          if (body.email) target.email = String(body.email).trim().toLowerCase();
          if (body.cpf !== undefined) target.cpf = maskCpf(body.cpf);
          if (body.role === 'admin' || body.role === 'student') target.role = body.role;
          if (body.status === 'active' || body.status === 'inactive') target.status = body.status;
          if (body.fullAccess !== undefined) target.fullAccess = Boolean(body.fullAccess);
          if (body.password) {
            if (!isValidPass(body.password)) return sendJson(res, 422, { message: 'A senha deve ter entre 6 e 8 dígitos.' });
            target.passwordHash = hashPassword(body.password);
          }
          await writeDb(db);
          return sendJson(res, 200, { user: sanitizeUser(target) });
        }

        if (method === 'DELETE') {
          if (target.id === authUser.id) return sendJson(res, 422, { message: 'Não é possível excluir o próprio admin.' });
          db.users.splice(targetIdx, 1);
          await writeDb(db);
          return sendJson(res, 200, { deleted: true });
        }
      }
    }

    return sendJson(res, 404, { message: `Rota não encontrada: ${method} ${routePath}` });
  } catch (err) {
    console.error('[PataLingo API Error]', err);
    return sendJson(res, err.status || 500, { message: err.status === 503 ? err.message : 'Não foi possível salvar ou carregar os dados. Tente novamente.', detail: err.message });
  } finally {
    if (releaseMutation) {
      try { await releaseMutation(); } catch (err) { console.error('[PataLingo lock release]', err.message); }
    }
  }
};
