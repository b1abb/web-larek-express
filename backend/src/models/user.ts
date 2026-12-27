import mongoose, { Schema } from 'mongoose';
import validator from 'validator';

export interface IUser {
  name: string;
  email: string;
  password: string;
  role?: 'customer' | 'admin';
  tokens: { token: string }[];
}

const userSchema = new Schema<IUser>({
  name: {
    type: String,
    default: 'Ё-мое',
    minlength: [2, 'Минимальная длина имени — 2 символа'],
    maxlength: [30, 'Максимальная длина имени — 30 символов'],
    trim: true,
  },
  email: {
    type: String,
    required: [true, 'Укажите email'],
    unique: true,
    lowercase: true,
    trim: true,
    validate: { validator: (value: string) => validator.isEmail(value), message: 'Некорректный email' },
  },
  password: {
    type: String,
    required: [true, 'Укажите пароль'],
    minlength: [6, 'Пароль должен содержать не менее 6 символов'],
    select: false,
  },
  role: { type: String, enum: ['customer', 'admin'], default: 'customer' },
  tokens: {
    type: [new Schema({ token: { type: String, required: true } }, { _id: false })],
    default: [],
    select: false,
  },
}, { versionKey: false });

export default mongoose.model<IUser>('user', userSchema);
