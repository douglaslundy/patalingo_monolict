// Own the test server over IPC so teardown also works on restricted Windows hosts.
const { fork, spawn } = require('node:child_process');
const path = require('node:path');

if (process.argv.includes('--server')) {
  const server = require('../server');
  server.on('listening', () => process.send({ ready: true }));
  process.on('message', message => {
    if (message === 'shutdown') {
      server.close(() => process.exit(0));
      server.closeAllConnections();
    }
  });
  process.on('disconnect', () => {
    server.close(() => process.exit(0));
    server.closeAllConnections();
  });
} else {
  const server = fork(__filename, ['--server'], {
    env: { ...process.env, PORT: '3106', PATALINGO_DB_PATH: path.join(__dirname, '..', '.test-data', 'browser-db.json') },
    stdio: ['ignore', 'inherit', 'inherit', 'ipc'], windowsHide: true,
  });
  let tests;
  server.once('message', message => {
    if (!message.ready) return;
    tests = spawn(process.execPath, [require.resolve('@playwright/test/cli'), 'test', ...process.argv.slice(2)], {
      stdio: 'inherit', windowsHide: true,
    });
    tests.once('exit', code => {
      process.exitCode = code ?? 1;
      if (server.connected) server.send('shutdown');
    });
    tests.once('error', err => {
      console.error(err); process.exitCode = 1;
      if (server.connected) server.send('shutdown');
    });
  });
  server.once('exit', code => {
    if (code && !tests) process.exitCode = code;
  });
  process.on('SIGINT', () => {
    if (server.connected) server.send('shutdown');
    process.exitCode = 130;
  });
}
