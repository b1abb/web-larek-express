const { test, before, after } = require('node:test');
const { mkdtempSync } = require('node:fs');
const {
  mkdir, writeFile, access, rm,
} = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { setTimeout: delay } = require('node:timers/promises');
require('ts-node/register');

const directory = mkdtempSync(path.join(os.tmpdir(), 'weblarek-files-'));
process.env.PUBLIC_PATH = path.join(directory, 'public');
process.env.UPLOAD_PATH_TEMP = path.join(directory, 'temp');
const { prepareImage } = require('../src/utils/files');

before(() => mkdir(process.env.UPLOAD_PATH_TEMP, { recursive: true }));
after(async () => { await rm(directory, { recursive: true, force: true }); });

test('откат одного запроса не удаляет изображение другого запроса к тому же upload', async () => {
  await writeFile(path.join(directory, 'temp/shared.png'), 'image');
  const first = await prepareImage('/images/shared.png');
  const pendingSecond = prepareImage('/images/shared.png');
  // Give an incorrectly unlocked second prepare time to return its no-op transaction.
  await Promise.race([pendingSecond, delay(1000)]);
  await first.rollback();
  const second = await pendingSecond;
  await second.commit();
  await access(path.join(directory, 'public/images/shared.png'));
});
