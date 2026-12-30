const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync(require.resolve('./db'), 'utf8');
function load(env = {}, fetchImpl) {
  const writes = [];
  const seed = { users: [{ id: 'admin' }] };
  const context = {
    module: { exports: {} },
    process: { env, cwd: () => '/test' },
    require: name => name === 'fs' ? {
      readFileSync: () => JSON.stringify(seed),
      existsSync: () => true,
      mkdirSync: () => {},
      writeFileSync: (...args) => writes.push(args),
      renameSync: () => {},
    } : require(name),
    fetch: fetchImpl,
    AbortSignal,
    setTimeout,
  };
  vm.runInNewContext(source, context);
  return { db: context.module.exports, writes, seed };
}
const env = { VERCEL: '1', UPSTASH_REDIS_REST_URL: 'https://redis.test', UPSTASH_REDIS_REST_TOKEN: 'test' };
function redis(values, commands) {
  return async (_, options) => {
    commands.push(JSON.parse(options.body));
    return { ok: true, json: async () => ({ result: values.shift() }) };
  };
}
test('Vercel refuses temporary storage without Redis', async () => {
  const { db, writes } = load({ VERCEL: '1' });
  await assert.rejects(db.readDb(), /Configure Upstash/);
  await assert.rejects(db.writeDb({ users: [] }), /Configure Upstash/);
  assert.equal(writes.length, 0);
});
test('Redis saves a single JSON value and never writes a local shadow copy', async () => {
  const commands = [];
  const { db, writes, seed } = load(env, redis(['OK', JSON.stringify({ users: [{ id: 'saved' }] })], commands));
  await db.writeDb(seed);
  assert.deepEqual(commands[0], ['SET', 'patalingo:db:v2', JSON.stringify(seed)]);
  assert.equal((await db.readDb()).users[0].id, 'saved');
  assert.equal(writes.length, 0);
});
test('Redis failures reach callers instead of reporting successful persistence', async () => {
  const { db, writes } = load(env, async () => { throw Error('offline'); });
  await assert.rejects(db.readDb(), /offline/);
  await assert.rejects(db.writeDb({ users: [] }), /offline/);
  assert.equal(writes.length, 0);
});
test('cold start initialization cannot overwrite a competing initialization', async () => {
  const commands = [];
  const { db } = load(env, redis([null, null, JSON.stringify({ users: [{ id: 'winner' }] })], commands));
  assert.equal((await db.readDb()).users[0].id, 'winner');
  assert.equal(commands[1][3], 'NX');
});
test('previous double-serialized values remain readable', async () => {
  const { db } = load(env, redis([JSON.stringify(JSON.stringify({ users: [{ id: 'legacy' }] }))], []));
  assert.equal((await db.readDb()).users[0].id, 'legacy');
});
test('local development retains file persistence', async () => {
  const { db, writes } = load();
  assert.equal((await db.readDb()).users[0].id, 'admin');
  await db.writeDb({ users: [] });
  assert.equal(writes.length, 1);
});

test('local read-modify-write locks serialize concurrent requests', async () => {
  const { db } = load();
  const releaseFirst = await db.acquireMutationLock();
  let acquired = false;
  const second = db.acquireMutationLock().then(release => { acquired = true; return release; });
  await Promise.resolve();
  assert.equal(acquired, false);
  releaseFirst();
  const releaseSecond = await second;
  assert.equal(acquired, true);
  releaseSecond();
});

test('Redis mutations acquire a shared expiring lock and release only their own lock', async () => {
  const commands = [];
  const { db } = load(env, redis(['OK', 1], commands));
  const release = await db.acquireMutationLock();
  assert.equal(commands[0][0], 'SET');
  assert.equal(commands[0][1], 'patalingo:db:v2:mutation-lock');
  assert.equal(commands[0][3], 'NX');
  assert.equal(commands[0][5], 60000);
  await release();
  assert.equal(commands[1][0], 'EVAL');
  assert.equal(commands[1][4], commands[0][2]);
});
