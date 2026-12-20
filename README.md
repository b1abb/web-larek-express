# WebLarek Express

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
Для доступа к админке зарегистрируйтесь в магазине.

## Проверки

```bash
npm run lint
npm run build
npm test
npm --prefix frontend run build
```

[Тестирование и очистка временных файлов](backend/README.md)
