const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync } = require('node:fs');
const {
  rm, access, readFile, mkdir, writeFile, utimes,
} = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { execFile: execFileCallback } = require('node:child_process');
const { promisify } = require('node:util');
const { setTimeout: delay } = require('node:timers/promises');
const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { MongoMemoryServer } = require('mongodb-memory-server');
require('ts-node/register');

const directory = mkdtempSync(path.join(os.tmpdir(), 'weblarek-test-'));
process.env.PUBLIC_PATH = path.join(directory, 'public');
process.env.UPLOAD_PATH_TEMP = path.join(directory, 'temp');
process.env.LOG_PATH = path.join(directory, 'logs');
process.env.JWT_ACCESS_SECRET = 'test-access-secret-with-at-least-32-characters';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-with-at-least-32-characters';
process.env.AUTH_ACCESS_TOKEN_EXPIRY = '10m';
process.env.AUTH_REFRESH_TOKEN_EXPIRY = '7d';
process.env.UPLOAD_MAX_SIZE = '1024';
process.env.API_RATE_LIMIT = '300';

const { default: app } = require('../src/app');
const { default: Product } = require('../src/models/product');
const { default: User } = require('../src/models/user');

const execFile = promisify(execFileCallback);

let mongo;
let token;
let cookie;
let productId;
let uploaded;
let csrfCookie;
let csrfToken;

before(async () => {
  const res = await request(app).get('/auth/csrf').expect(200);
  csrfToken = res.body.csrfToken;
  [csrfCookie] = res.headers['set-cookie'][0].split(';');
});

function write(method, url, sessionCookie) {
  const cookies = [csrfCookie, sessionCookie].filter(Boolean).join('; ');
  return request(app)[method](url).set('Cookie', cookies).set('X-CSRF-Token', csrfToken);
}
const product = {
  title: 'Тестовый товар',
  category: 'другое',
  price: 750,
  image: { fileName: '/images/5_Dots.png', originalName: '5_Dots.png' },
};

after(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
  await rm(directory, { recursive: true, force: true });
});

async function readLogs(attempts = 30) {
  const [requests, errors] = await Promise.all([
    readFile(path.join(directory, 'logs/request.log'), 'utf8').catch(() => ''),
    readFile(path.join(directory, 'logs/error.log'), 'utf8').catch(() => ''),
  ]);
  if (attempts === 1 || (requests.includes('/auth/register') && errors.includes('error'))) {
    return { requests, errors };
  }
  await delay(20);
  return readLogs(attempts - 1);
}

test('неизвестный маршрут возвращает JSON с message и 404', async () => {
  const res = await request(app).get('/missing').expect(404);
  assert.equal(typeof res.body.message, 'string');
  assert.deepEqual(Object.keys(res.body), ['message']);
});

test('все административные маршруты требуют access-токен', async () => {
  const routes = [
    ['post', '/product'], ['patch', '/product/123'], ['delete', '/product/123'],
    ['post', '/upload'], ['get', '/auth/user'],
  ];
  await Promise.all(routes.map(([method, url]) => request(app)[method](url).expect(401)));
});

test('невалидные тела запросов отклоняются до обращения к БД', async () => {
  await write('post', '/order').send({ items: [], total: 0 }).expect(400);
  await write('post', '/auth/register').send({ email: 'bad', password: '1' }).expect(400);
  await write('post', '/auth/login').send({ email: 'bad' }).expect(400);
  await write('post', '/auth/register').set('Content-Type', 'application/json').send('{')
    .expect(400);
  await request(app).get('/auth/user').set('Authorization', 'Bearer broken').expect(401);
  await request(app).get('/auth/user').set('Authorization', `Bearer ${'a'.repeat(2042)}`).expect(401);
  await request(app).post('/auth/logout').set('Cookie', csrfCookie)
    .set('X-CSRF-Token', `${csrfToken}00`)
    .expect(403);
  await write('post', '/auth/token').expect(401);
});

test('интеграция с MongoDB: товары, заказы, авторизация и файлы', async (t) => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  await Promise.all([Product.init(), User.init()]);

  await t.test('регистрация выдаёт безопасную cookie и скрывает пароль и tokens', async () => {
    const res = await write('post', '/auth/register').send({
      email: 'admin@example.org', password: 'secret123',
    }).expect(201);
    assert.deepEqual(res.body.user, { email: 'admin@example.org', name: 'Ё-мое', role: 'customer' });
    assert.equal(res.body.success, true);
    token = res.body.accessToken;
    const [setCookie] = res.headers['set-cookie'];
    [cookie] = setCookie.split(';');
    assert.match(setCookie, /HttpOnly/);
    assert.match(setCookie, /SameSite=Lax/);
    const payload = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
    assert.equal(payload.exp - payload.iat, 600);
    const refresh = jwt.verify(cookie.slice('refreshToken='.length), process.env.JWT_REFRESH_SECRET);
    assert.equal(refresh.exp - refresh.iat, 604800);
    const user = await User.findOne({ email: 'admin@example.org' }).select('+password');
    assert.notEqual(user.password, 'secret123');
    assert.equal(await bcrypt.compare('secret123', user.password), true);
    assert.equal(user.tokens, undefined);
  });

  await t.test('дубликат email — 409, неверный пароль — 401, вход и текущий пользователь работают', async () => {
    await write('post', '/auth/register').send({ email: 'admin@example.org', password: 'secret123' }).expect(409);
    await write('post', '/auth/login').send({ email: 'admin@example.org', password: 'wrong123' }).expect(401);
    const res = await write('post', '/auth/login').send({ email: 'admin@example.org', password: 'secret123' }).expect(200);
    assert.equal(typeof res.body.accessToken, 'string');
    const current = await request(app).get('/auth/user').set('Authorization', `Bearer ${token}`).expect(200);
    assert.deepEqual(current.body.user, { email: 'admin@example.org', name: 'Ё-мое', role: 'customer' });
  });

  await t.test('ротация refresh-токена запрещает повторное использование и выход отзывает токен', async () => {
    const res = await write('post', '/auth/token', cookie).expect(200);
    const nextCookie = res.headers['set-cookie'][0].split(';')[0];
    assert.notEqual(nextCookie, cookie);
    await write('post', '/auth/token', cookie).expect(401);
    const logout = await write('post', '/auth/logout', nextCookie).expect(200);
    assert.equal(logout.body.success, true);
    assert.match(logout.headers['set-cookie'][0], /Expires=Thu, 01 Jan 1970/);
    await write('post', '/auth/token', nextCookie).expect(401);
  });

  await t.test('права и CSRF проверяются до выполнения административных операций', async () => {
    await write('post', '/product').set('Authorization', `Bearer ${token}`).send(product).expect(403);
    await User.updateOne({ email: 'admin@example.org' }, { $set: { role: 'admin' } });
    await request(app).post('/product').set('Authorization', `Bearer ${token}`).send(product)
      .expect(403);
    await request(app).post('/auth/logout').expect(403);
    await request(app).get('/auth/logout').expect(404);
  });

  await t.test('создание и список товаров, уникальность title и валидация', async () => {
    // Static fixtures may already exist in public, without a prior upload.
    await mkdir(path.join(directory, 'public/images'), { recursive: true });
    await writeFile(path.join(directory, 'public/images/5_Dots.png'), 'fixture');
    const res = await write('post', '/product').set('Authorization', `Bearer ${token}`).send(product)
      .expect(201);
    productId = res.body._id;
    assert.equal(res.body.price, 750);
    await write('post', '/product').set('Authorization', `Bearer ${token}`).send(product)
      .expect(409);
    const invalidProducts = [
      { ...product, title: 'x' },
      { ...product, price: -1 },
      { ...product, image: { fileName: '../../.env', originalName: 'x' } },
    ];
    await Promise.all(invalidProducts.map((data) => write('post', '/product')
      .set('Authorization', `Bearer ${token}`).send(data)
      .expect(400)));
    const list = await request(app).get('/product').expect(200);
    assert.equal(list.body.total, 1);
    assert.equal(list.body.items[0]._id, productId);
    await request(app).get('/images/5_Dots.png').expect('Cache-Control', /max-age=3600/).expect(200);
    await request(app).get('/.env').expect(404);
  });

  await t.test('заказ проверяет существование, доступность, повторы и сумму товаров', async () => {
    const order = {
      payment: 'card', email: 'buyer@example.org', phone: '+79999999999', address: 'Москва', total: 750, items: [productId],
    };
    const res = await write('post', '/order').send(order).expect(200);
    assert.match(res.body.id, /^[0-9a-f-]{36}$/);
    assert.equal(res.body.total, 750);
    const invalidOrderFields = [
      { total: 1 }, { total: 750.001 }, { items: [new mongoose.Types.ObjectId().toString()] },
      { items: [productId, productId], total: 1500 }, { payment: 'cash' },
      { items: ['invalid'] }, { items: [] },
    ];
    await Promise.all(invalidOrderFields.map((patch) => write('post', '/order')
      .send({ ...order, ...patch }).expect(400)));
    await Product.findByIdAndUpdate(productId, { price: null });
    await write('post', '/order').send(order).expect(400);
    await Product.findByIdAndUpdate(productId, { price: 0 });
    await write('post', '/order').send({ ...order, total: 0 }).expect(200);
    await Product.findByIdAndUpdate(productId, { price: 750 });
  });

  await t.test('загрузка ограничивает формат и размер, файл доступен после сохранения товара', async () => {
    await write('post', '/upload').set('Authorization', `Bearer ${token}`).expect(400);
    await write('post', '/upload').set('Authorization', `Bearer ${token}`).attach('file', Buffer.from('bad'), { filename: 'x.txt', contentType: 'text/plain' })
      .expect(400);
    await write('post', '/upload').set('Authorization', `Bearer ${token}`).attach('file', Buffer.alloc(2048), { filename: 'x.png', contentType: 'image/png' })
      .expect(400);
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jxFkAAAAASUVORK5CYII=', 'base64');
    const res = await write('post', '/upload').set('Authorization', `Bearer ${token}`).attach('file', png, { filename: 'picture.png', contentType: 'image/png' })
      .expect(201);
    uploaded = res.body;
    assert.notEqual(uploaded.fileName, '/images/picture.png');
    assert.equal(uploaded.originalName, 'picture.png');
    await access(path.join(directory, 'temp', path.basename(uploaded.fileName)));
    await request(app).get(uploaded.fileName).expect(404);
    const update = await write('patch', `/product/${productId}`).set('Authorization', `Bearer ${token}`).send({ image: uploaded })
      .expect(200);
    assert.deepEqual(update.body.image, uploaded);
    await assert.rejects(access(path.join(directory, 'temp', path.basename(uploaded.fileName))));
    const image = await request(app).get(uploaded.fileName).expect(200);
    assert.deepEqual(image.body, png);
  });

  await t.test('обновление проверяет поля и ID, удаление очищает файл', async () => {
    await write('patch', `/product/${productId}`).set('Authorization', `Bearer ${token}`).send({ title: 'x' })
      .expect(400);
    await write('patch', `/product/${productId}`).set('Authorization', `Bearer ${token}`).send({ price: 0 })
      .expect(200);
    await write('delete', '/product/not-an-id').set('Authorization', `Bearer ${token}`).expect(400);
    await write('delete', `/product/${new mongoose.Types.ObjectId()}`).set('Authorization', `Bearer ${token}`).expect(404);
    const res = await write('delete', `/product/${productId}`).set('Authorization', `Bearer ${token}`).expect(200);
    assert.equal(res.body._id, productId);
    await assert.rejects(access(path.join(directory, 'public', uploaded.fileName)));
    await request(app).get(uploaded.fileName).expect(404);
  });

  await t.test('отклонённое создание сохраняет временную картинку и не оставляет публичную копию', async () => {
    await writeFile(path.join(directory, 'public/images/5_Dots.png'), 'fixture');
    await write('post', '/product').set('Authorization', `Bearer ${token}`).send(product)
      .expect(201);
    const res = await write('post', '/upload').set('Authorization', `Bearer ${token}`)
      .attach('file', Buffer.from('GIF89a'), { filename: 'a.gif', contentType: 'image/gif' })
      .expect(201);
    await write('post', '/product').set('Authorization', `Bearer ${token}`)
      .send({ ...product, image: res.body })
      .expect(409);
    await access(path.join(directory, 'temp', path.basename(res.body.fileName)));
    await request(app).get(res.body.fileName).expect(404);
  });

  await t.test('публичный SVG изолирован CSP при прямом открытии', async () => {
    const upload = await write('post', '/upload').set('Authorization', `Bearer ${token}`)
      .attach('file', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'), { filename: 'active.svg', contentType: 'image/svg+xml' })
      .expect(201);
    await write('post', '/product').set('Authorization', `Bearer ${token}`)
      .send({ ...product, title: 'Безопасный SVG', image: upload.body })
      .expect(201);
    const res = await request(app).get(upload.body.fileName).expect(200);
    assert.match(res.headers['content-security-policy'], /sandbox/);
    assert.match(res.headers['content-security-policy'], /default-src 'none'/);
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
  });

  await t.test('параллельные запросы к одному upload оставляют картинку успешного товара', async () => {
    const upload = await write('post', '/upload').set('Authorization', `Bearer ${token}`)
      .attach('file', Buffer.from('GIF89a'), { filename: 'shared.gif', contentType: 'image/gif' })
      .expect(201);
    const create = () => write('post', '/product').set('Authorization', `Bearer ${token}`)
      .send({ ...product, title: 'Параллельный товар', image: upload.body });
    const responses = await Promise.all([create(), create()]);
    assert.deepEqual(responses.map((res) => res.status).sort(), [201, 409]);
    await request(app).get(upload.body.fileName).expect(200);
  });

  await t.test('частичное обновление проверяет дубликаты, отсутствие товара и неизвестные поля', async () => {
    const { items } = (await request(app).get('/product')).body;
    const target = items.find((item) => item.title === 'Безопасный SVG');
    await write('patch', `/product/${target._id}`).set('Authorization', `Bearer ${token}`)
      .send({ title: product.title })
      .expect(409);
    await write('patch', `/product/${target._id}`).set('Authorization', `Bearer ${token}`)
      .send({ unexpected: true })
      .expect(400);
    await write('patch', `/product/${new mongoose.Types.ObjectId()}`).set('Authorization', `Bearer ${token}`)
      .send({ price: 1 })
      .expect(404);
    await request(app).get('/product/not-an-id').expect(400);
    await request(app).get(`/product/${new mongoose.Types.ObjectId()}`).expect(404);
    await request(app).get(`/product/${target._id}`).expect(200);
  });

  await t.test('просроченные токены, неверная подпись и удалённый пользователь обрабатываются', async () => {
    const id = new mongoose.Types.ObjectId().toString();
    const expired = jwt.sign({ _id: id }, process.env.JWT_ACCESS_SECRET, { expiresIn: -1 });
    const forged = jwt.sign({ _id: id }, 'wrong-secret');
    await Promise.all([expired, forged].map((value) => request(app).get('/auth/user')
      .set('Authorization', `Bearer ${value}`).expect(401)));
    const deleted = jwt.sign({ _id: id }, process.env.JWT_ACCESS_SECRET, { expiresIn: 60 });
    await request(app).get('/auth/user').set('Authorization', `Bearer ${deleted}`).expect(404);
    const missingRefresh = jwt.sign({ _id: id }, process.env.JWT_REFRESH_SECRET, { expiresIn: 60 });
    await write('post', '/auth/token', `refreshToken=${missingRefresh}`).expect(404);
    await write('post', '/auth/logout').expect(401);
  });

  await t.test('неожиданная ошибка БД даёт 500 без внутренних подробностей', async (context) => {
    const find = context.mock.method(Product, 'find', () => { throw new Error('database-secret'); });
    try {
      const res = await request(app).get('/product').expect(500);
      assert.deepEqual(res.body, { message: 'Внутренняя ошибка сервера' });
    } finally { find.mock.restore(); }
    await request(app).get('/product').expect(200);
  });

  await t.test('seed повторяется без дубликатов и копирует все изображения каталога', async () => {
    const options = { cwd: path.join(__dirname, '..'), env: { ...process.env, DB_ADDRESS: mongo.getUri() } };
    await execFile(process.execPath, ['-r', 'ts-node/register', 'src/scripts/seed.ts'], options);
    const first = await request(app).get('/product').expect(200);
    await execFile(process.execPath, ['-r', 'ts-node/register', 'src/scripts/seed.ts'], options);
    const second = await request(app).get('/product').expect(200);
    assert.equal(second.body.total, first.body.total);
    assert.ok(second.body.total >= 10);
    await Promise.all(
      second.body.items.map((item) => request(app).get(item.image.fileName).expect(200)),
    );
  });

  await t.test('cleanup удаляет только старые временные файлы', async () => {
    const old = path.join(directory, 'temp/old.png');
    const fresh = path.join(directory, 'temp/fresh.png');
    await writeFile(old, 'old');
    await writeFile(fresh, 'fresh');
    await utimes(old, new Date(0), new Date(0));
    await execFile(process.execPath, ['-r', 'ts-node/register', 'src/scripts/cleanup.ts'], { cwd: path.join(__dirname, '..'), env: process.env });
    await assert.rejects(access(old));
    await access(fresh);
  });

  await t.test('схемы защищают данные при прямом обращении к MongoDB', async () => {
    await assert.rejects(Product.create({ ...product, title: 'x' }), mongoose.Error.ValidationError);
    await assert.rejects(User.create({ email: 'invalid', password: '123' }), mongoose.Error.ValidationError);
  });

  await t.test('серия обычных запросов ограничивается, каталог остаётся доступен', async () => {
    const attempts = await Promise.all(Array.from({ length: 16 }, () => write('post', '/auth/login').send({})));
    assert.ok(attempts.some((res) => res.status === 429));
    await request(app).get('/product').expect(200);
  });

  await t.test('JSON-логи содержат запросы, ответы и ошибки, без паролей и токенов', async () => {
    // Wait for the asynchronous file transports to finish writing.
    const { requests, errors } = await readLogs();
    assert.ok(requests.includes('/auth/register'));
    assert.ok(errors.length > 0);
    requests.trim().split('\n').forEach((line) => JSON.parse(line));
    errors.trim().split('\n').forEach((line) => JSON.parse(line));
    assert.equal(requests.includes('secret123'), false);
    assert.equal(requests.includes(token), false);
  });
});
