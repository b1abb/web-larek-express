import mongoose, { Schema } from 'mongoose';
import { removeImage } from '../utils/files';

export interface ProductImage {
  fileName: string;
  originalName: string;
}

export interface IProduct {
  title: string;
  image: ProductImage;
  category: string;
  description?: string;
  price: number | null;
}

const imageSchema = new Schema<ProductImage>({
  fileName: {
    type: String,
    required: [true, 'Укажите путь к изображению'],
    validate: {
      validator: (value: string) => /^\/(?:[\w-]+\/)+[\w.-]+$/.test(value) && !value.includes('..'),
      message: 'Некорректный путь к изображению',
    },
  },
  originalName: { type: String, required: [true, 'Укажите исходное имя изображения'] },
}, { _id: false });

const productSchema = new Schema<IProduct>({
  title: {
    type: String,
    required: [true, 'Поле title должно быть заполнено'],
    minlength: [2, 'Минимальная длина title — 2 символа'],
    maxlength: [30, 'Максимальная длина title — 30 символов'],
    unique: true,
    trim: true,
  },
  image: { type: imageSchema, required: [true, 'Укажите изображение товара'] },
  category: { type: String, required: [true, 'Укажите категорию'], trim: true },
  description: { type: String },
  price: {
    type: Number,
    default: null,
    min: [0, 'Цена не может быть отрицательной'],
    validate: { validator: (value: number | null) => value === null || Number.isFinite(value), message: 'Некорректная цена' },
  },
}, { versionKey: false });

productSchema.post('findOneAndDelete', async (document) => {
  if (document) {
    await removeImage(document.image.fileName, async () => Boolean(
      await mongoose.model<IProduct>('product').exists({ 'image.fileName': document.image.fileName }),
    ));
  }
});

export default mongoose.model<IProduct>('product', productSchema);
