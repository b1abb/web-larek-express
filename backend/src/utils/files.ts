import path from 'path';
import { constants } from 'fs';
import {
  copyFile, lstat, mkdir, readdir, unlink,
} from 'fs/promises';
import { config } from '../config';
import { BadRequestError } from '../errors';

const imageNameCharacters = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_.-';
const imageLocks = new Map<string, Promise<void>>();

async function lockImage(name: string): Promise<() => void> {
  const previous = imageLocks.get(name) || Promise.resolve();
  let release: () => void = () => {};
  const current = new Promise<void>((resolve) => { release = resolve; });
  imageLocks.set(name, current);
  await previous;
  return () => {
    if (imageLocks.get(name) === current) imageLocks.delete(name);
    release();
  };
}

export function isProductImagePath(fileName: string): boolean {
  const prefix = `${config.imageUrl}/`;
  if (!fileName.startsWith(prefix) || fileName.length > prefix.length + 255) return false;

  const name = fileName.slice(prefix.length);
  return name.length > 0 && !name.startsWith('.') && !name.includes('..')
    && [...name].every((character) => imageNameCharacters.includes(character));
}

function imageName(fileName: string): string {
  if (!isProductImagePath(fileName)) {
    throw new BadRequestError('Некорректный путь к изображению');
  }
  return path.posix.basename(fileName);
}

async function exists(file: string): Promise<boolean> {
  try {
    return (await lstat(file)).isFile();
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return false;
    throw error;
  }
}

export async function cleanupTempFiles() {
  await mkdir(config.tempPath, { recursive: true });
  const files = await readdir(config.tempPath, { withFileTypes: true });
  const cutoff = Date.now() - config.tempMaxAge;
  const regularFiles = files.filter((file) => file.isFile());
  const results = await Promise.allSettled(regularFiles.map(async (file) => {
    const filePath = path.join(config.tempPath, file.name);
    const release = await lockImage(file.name);
    try {
      const info = await lstat(filePath);
      if (info.isFile() && info.mtimeMs < cutoff) await unlink(filePath);
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error;
    } finally {
      release();
    }
  }));
  const failure = results.find((result) => result.status === 'rejected');
  if (failure?.status === 'rejected') throw failure.reason;
}

export async function removeImage(
  fileName: string,
  isUsed: () => Promise<boolean>,
): Promise<void> {
  const name = imageName(fileName);
  const release = await lockImage(name);
  try {
    if (!await isUsed()) await unlink(path.join(config.imagePath, name));
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error;
  } finally {
    release();
  }
}

// Keep the temporary file until the DB write succeeds; roll back the copy on failure.
export async function prepareImage(fileName: string) {
  const name = imageName(fileName);
  const release = await lockImage(name);
  const temporary = path.join(config.tempPath, name);
  const destination = path.join(config.imagePath, name);
  let copied = false;
  let prepared = false;
  try {
    await mkdir(config.imagePath, { recursive: true });
    if (!await exists(destination)) {
      if (!await exists(temporary)) {
        throw new BadRequestError('Загрузите изображение перед сохранением товара');
      }
      await copyFile(temporary, destination, constants.COPYFILE_EXCL);
      copied = true;
    }
    prepared = true;
  } finally {
    if (!prepared) release();
  }
  return {
    commit: async () => {
      try {
        await unlink(temporary).catch((error: unknown) => {
          if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error;
        });
      } finally { release(); }
    },
    rollback: async () => {
      try {
        if (copied) await unlink(destination);
      } finally { release(); }
    },
  };
}

export async function saveWithImage<T>(fileName: string | undefined, save: () => Promise<T>) {
  if (!fileName) return save();

  const image = await prepareImage(fileName);
  let result: T;
  try {
    result = await save();
  } catch (error) {
    await image.rollback();
    throw error;
  }
  await image.commit();
  return result;
}
