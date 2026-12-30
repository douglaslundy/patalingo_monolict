'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SEED_PATH = path.join(process.cwd(), 'data', 'patalingo-db.json');
const IS_VERCEL = Boolean(process.env.VERCEL);
const FILE_DB_PATH = process.env.PATALINGO_DB_PATH
  || (IS_VERCEL ? '/tmp/patalingo-db.json' : SEED_PATH);

const KV_URL = (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '').replace(/\/+$/, '');
const KV_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';
const KV_KEY = process.env.PATALINGO_KV_KEY || 'patalingo:db:v2';
let localMutation = Promise.resolve();

// The database is one JSON document. Hold a lock across read -> mutate -> write,
// including between separate Vercel instances, to avoid losing profile/health saves.
async function acquireMutationLock() {
  requirePersistentConfig();
  if (KV_URL && KV_TOKEN) {
    const lockKey = KV_KEY + ':mutation-lock';
    const owner = crypto.randomUUID();
    for (let attempt = 0; attempt < 12; attempt++) {
      if (await kvCommand(['SET', lockKey, owner, 'NX', 'PX', 60000]) === 'OK') {
        return async () => {
          await kvCommand(['EVAL', 'if redis.call("get",KEYS[1]) == ARGV[1] then return redis.call("del",KEYS[1]) else return 0 end', 1, lockKey, owner]);
        };
      }
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    const error = new Error('Banco ocupado. Tente salvar novamente em alguns instantes.');
    error.status = 503;
    throw error;
  }
  const previous = localMutation;
  let release;
  localMutation = new Promise(resolve => { release = resolve; });
  await previous;
  return release;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored || typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expected] = parts;
  const derived = crypto.scryptSync(String(password), salt, expected.length / 2).toString('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(derived, 'hex'), Buffer.from(expected, 'hex'));
  } catch {
    return false;
  }
}

function readSeed() {
  const raw = fs.readFileSync(SEED_PATH, 'utf8');
  return JSON.parse(raw);
}

async function kvCommand(command) {
  const res = await fetch(KV_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${KV_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(command),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Redis request failed (${res.status})`);
  const body = await res.json();
  if (!body || body.error) throw new Error('Redis command failed');
  return body.result;
}

function parseRemote(value) {
  // Also accept values written with the previous double-serialization format.
  let db = value;
  for (let i = 0; i < 2 && typeof db === 'string'; i++) db = JSON.parse(db);
  if (!db || !Array.isArray(db.users)) throw new Error('Invalid Redis database');
  return db;
}

function requirePersistentConfig() {
  if (Boolean(KV_URL) !== Boolean(KV_TOKEN) || (IS_VERCEL && !(KV_URL && KV_TOKEN))) {
    throw new Error('Configure Upstash Redis REST URL and token, then redeploy');
  }
}

async function readDb() {
  requirePersistentConfig();
  if (KV_URL && KV_TOKEN) {
    const remote = await kvCommand(['GET', KV_KEY]);
    if (remote !== null) return parseRemote(remote);
    const seed = readSeed();
    // A simultaneous cold start must never overwrite another instance's data.
    const created = await kvCommand(['SET', KV_KEY, JSON.stringify(seed), 'NX']);
    if (created === 'OK') return seed;
    return parseRemote(await kvCommand(['GET', KV_KEY]));
  }
  if (!fs.existsSync(FILE_DB_PATH)) {
    const seed = readSeed();
    fs.mkdirSync(path.dirname(FILE_DB_PATH), { recursive: true });
    fs.writeFileSync(FILE_DB_PATH, JSON.stringify(seed, null, 2), 'utf8');
    return seed;
  }
  return JSON.parse(fs.readFileSync(FILE_DB_PATH, 'utf8'));
}

async function writeDb(dbObj) {
  requirePersistentConfig();
  if (KV_URL && KV_TOKEN) {
    const result = await kvCommand(['SET', KV_KEY, JSON.stringify(dbObj)]);
    if (result !== 'OK') throw new Error('Redis did not confirm the write');
    return;
  }
  fs.mkdirSync(path.dirname(FILE_DB_PATH), { recursive: true });
  const tmp = FILE_DB_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(dbObj, null, 2), 'utf8');
  fs.renameSync(tmp, FILE_DB_PATH);
}

function getStorageMode() {
  if (KV_URL && KV_TOKEN) return 'vercel-kv-persistent';
  if (IS_VERCEL) return 'vercel-tmp-json';
  return 'local-file-json';
}

function sanitizeUser(u) {
  if (!u) return null;
  const { passwordHash, ...safe } = u;
  return safe;
}

module.exports = {
  acquireMutationLock,
  readDb,
  writeDb,
  hashPassword,
  verifyPassword,
  getStorageMode,
  sanitizeUser,
  FILE_DB_PATH,
};
