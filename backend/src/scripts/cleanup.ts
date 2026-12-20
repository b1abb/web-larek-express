import { logger } from '../middlewares/logger';
import { cleanupTempFiles } from '../utils/files';

cleanupTempFiles().catch((error: Error) => {
  logger.error('Ошибка очистки временных файлов', { message: error.message });
  process.exitCode = 1;
});
