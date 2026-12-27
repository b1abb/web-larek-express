# WebLarek Express

[Репозиторий проекта на GitHub](https://github.com/b1abb/web-larek-express)
Балашова Анжелика

## Запуск

Нужны Node.js 22 и запущенная MongoDB. Команды для первого запуска:

```bash
npm ci --prefix backend
npm ci --prefix frontend
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

При необходимости измените `DB_ADDRESS` в `backend/.env`. Загрузите
демонстрационные товары и запустите сервер.

```bash
npm run seed
npm start
```

Во втором терминале выполните `npm --prefix frontend run dev`. Магазин
доступен по адресу [http://localhost:5173](http://localhost:5173),
API - по адресу [http://localhost:3000](http://localhost:3000).
Для доступа к админке зарегистрируйтесь в магазине и назначьте себе
роль в той же базе данных, которую использует сервер.

```bash
npm --prefix backend run grant-admin -- admin@example.org
```

## Запуск через Docker Compose

Указать `MONGO_PASSWORD` в корневом `.env` или окружении оболочки. В
`backend/.env` задать `DB_ADDRESS` с адресом контейнера MongoDB
(`mongo:27017`), именем базы, выбранными логином и паролем и параметром
`authSource=admin`. По умолчанию логин - `root`. Включить адрес
магазина в `ORIGIN_ALLOW`. По умолчанию магазин открывается на
[http://localhost](http://localhost). Порт задаётся переменной `WEB_PORT`.

```bash
docker compose up -d --build
docker compose exec backend node dist/scripts/seed.js
docker compose exec backend node dist/scripts/grant-admin.js admin@example.org
```

Последнюю команду выполните после регистрации администратора. Для
публикации через HTTPS задайте `NODE_ENV=production`, `COOKIE_SECURE=true`
и два разных секретных значения для JWT.

## Защита API

Перед изменяющим запросом клиент запрашивает токен в `GET /auth/csrf` и
отправляет его в заголовке `X-CSRF-Token` вместе с cookie. Обновление
сессии и выход выполняются через `POST /auth/token` и `POST /auth/logout`.
Для управления товарами и файлами сервер проверяет access-токен и роль
в базе данных.

Для защиты от ReDoS имя файла, CSRF-токен и идентификатор пользователя
из JWT проверяются без регулярных выражений. Длина каждого значения
ограничена до проверки формата. Длина самого JWT проверяется до
вызова библиотеки верификации.

`API_RATE_LIMIT` и `LOGIN_RATE_LIMIT` задают лимиты на минуту с одного IP.
API кэширует публичные изображения на час. Логи запросов и ошибок
ротируются по достижении 5 МиБ и хранят до трёх файлов каждого типа.

## Проверки

```bash
npm run lint
npm run build
npm test
npm --prefix frontend run lint
npm --prefix frontend run build
npm audit --prefix backend
npm audit --prefix frontend
```

[Тестирование и очистка временных файлов](backend/README.md)
