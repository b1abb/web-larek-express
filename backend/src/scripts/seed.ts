import path from 'path';
import { constants } from 'fs';
import {
  copyFile, mkdir, readFile, readdir,
} from 'fs/promises';
import mongoose from 'mongoose';
import { config, rootPath } from '../config';
import Product, { IProduct } from '../models/product';
import { logger } from '../middlewares/logger';

async function seed() {
  const dumpPath = path.resolve(rootPath, '../.dump');
  const products: IProduct[] = JSON.parse(await readFile(path.join(dumpPath, 'product.json'), 'utf8'));
  const files = await readdir(path.join(dumpPath, 'images'));
  await mkdir(config.imagePath, { recursive: true });
  await mongoose.connect(config.dbAddress);
  await Product.init();
  await Promise.all(products.map(async (product) => {
    const name = path.posix.basename(product.image.fileName);
    const source = files.find((file) => file.toLowerCase() === name.toLowerCase());
    if (!source) throw new Error(`Не найдено изображение ${name}`);
    await copyFile(
      path.join(dumpPath, 'images', source),
      path.join(config.imagePath, name),
      constants.COPYFILE_EXCL,
    ).catch((error: unknown) => {
      if (!(error instanceof Error && 'code' in error && error.code === 'EEXIST')) throw error;
    });
    const data = { ...product, image: { ...product.image, fileName: `${config.imageUrl}/${name}` } };
    await new Product(data).validate();
    await Product.updateOne({ title: product.title }, { $setOnInsert: data }, {
      upsert: true, runValidators: true,
    });
  }));
  process.stdout.write(`Демонстрационный каталог загружен: ${products.length} товаров\n`);
}

seed().catch((error: Error) => {
  logger.error('Ошибка загрузки каталога', { message: error.message });
  process.stderr.write('Не удалось загрузить каталог. Подробности в error.log\n');
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
