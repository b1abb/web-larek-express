# Бэкенд WebLarek

[Инструкция по запуску](../README.md)

## Тестирование

```bash
git clone https://git.sourcecraft.dev/practicum/tests-web-larek-express.git
cd tests-web-larek-express
BASE_URL=http://localhost:3000/ bash api/run.sh --project=admin
```

## Очистка временных файлов

Сервер запускает очистку через `node-cron` в начале каждого часа.
Расписание задаётся в `.env` через `UPLOAD_TEMP_CLEANUP_CRON` (`0 * * * *`),
срок хранения файлов - через `UPLOAD_TEMP_MAX_AGE` в миллисекундах (сутки по
умолчанию). Для разовой очистки выполните `npm --prefix backend run cleanup`
из корня проекта.
