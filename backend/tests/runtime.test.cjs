const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { setTimeout: delay } = require('node:timers/promises');
const net = require('node:net');
const path = require('node:path');
const os = require('node:os');
const {
  access, mkdtemp, rm, stat, utimes, writeFile,
} = require('node:fs/promises');
const { MongoMemoryServer } = require('mongodb-memory-server');

async function waitFor(check, deadline = Date.now() + 20000) {
  if (Date.now() >= deadline) {
    throw new Error('Сервер не достиг ожидаемого состояния за 20 секунд');
  }
  if (await check()) return;
  await delay(100);
  await waitFor(check, deadline);
}

async function availablePort() {
  const server = net.createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  server.close();
  await once(server, 'close');
  return port;
}

test('npm start и npm run dev запускают очистку по cron, dev перезапускает сервер', async () => {
  const mongo = await MongoMemoryServer.create();
  const directory = await mkdtemp(path.join(os.tmpdir(), 'weblarek-runtime-'));
  try {
    const checkCommand = async (command) => {
      const port = await availablePort();
      const tempPath = path.join(directory, command);
      let output = '';
      const child = spawn('npm', ['run', command], {
        cwd: path.join(__dirname, '..'),
        detached: true,
        env: {
          ...process.env,
          PORT: String(port),
          DB_ADDRESS: mongo.getUri(),
          LOG_PATH: directory,
          UPLOAD_PATH_TEMP: tempPath,
          UPLOAD_TEMP_CLEANUP_CRON: '* * * * * *',
          UPLOAD_TEMP_MAX_AGE: '86400000',
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      child.stdout.on('data', (data) => { output += data; });
      child.stderr.on('data', (data) => { output += data; });
      try {
        await waitFor(() => output.includes(`Сервер запущен на порту ${port}`));
        const response = await fetch(`http://127.0.0.1:${port}/product`);
        assert.equal(response.status, 200);
        assert.deepEqual(await response.json(), { items: [], total: 0 });

        const fresh = path.join(tempPath, 'fresh.png');
        const old = path.join(tempPath, 'old.png');
        await writeFile(fresh, 'fresh');
        await writeFile(old, 'old');
        await utimes(old, new Date(0), new Date(0));
        await waitFor(() => access(old).then(() => false, (error) => {
          if (error.code !== 'ENOENT') throw error;
          return true;
        }));
        await access(fresh);

        if (command === 'dev') {
          const entry = path.join(__dirname, '../src/app.ts');
          const info = await stat(entry);
          await utimes(entry, info.atime, new Date());
          await waitFor(() => output.split(`Сервер запущен на порту ${port}`).length >= 3);
          const restarted = await fetch(`http://127.0.0.1:${port}/product`);
          assert.equal(restarted.status, 200);
        }
        assert.doesNotMatch(output, /TSError|UnhandledPromiseRejection|EADDRINUSE/);
      } catch (error) {
        error.message += `\n${output}`;
        throw error;
      } finally {
        if (child.exitCode === null && child.signalCode === null) {
          const stopped = once(child, 'close');
          process.kill(-child.pid, 'SIGTERM');
          await stopped;
        }
      }
    };
    await checkCommand('start');
    await checkCommand('dev');
  } finally {
    await mongo.stop();
    await rm(directory, { recursive: true, force: true });
  }
});
