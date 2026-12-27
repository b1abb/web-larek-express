import mongoose from 'mongoose';
import validator from 'validator';
import { config } from '../config';
import User from '../models/user';

async function grantAdmin() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email || !validator.isEmail(email)) throw new Error('Укажите email зарегистрированного пользователя');
  await mongoose.connect(config.dbAddress);
  const result = await User.updateOne({ email }, { $set: { role: 'admin' } });
  if (!result.matchedCount) throw new Error('Пользователь не найден');
  process.stdout.write('Роль администратора назначена\n');
}

grantAdmin().catch((error: Error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
