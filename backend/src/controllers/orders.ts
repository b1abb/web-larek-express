import { randomUUID } from 'crypto';
import { RequestHandler } from 'express';
import Product from '../models/product';
import { BadRequestError } from '../errors';

interface Order {
  items: string[];
  total: number;
}

const createOrder: RequestHandler = async (req, res, next) => {
  try {
    const { items, total }: Order = req.body;
    const products = await Product.find({ _id: { $in: items } });
    if (products.length !== items.length
      || products.some((product) => product.price === null)) {
      next(new BadRequestError('Часть товаров не найдена или недоступна для покупки'));
      return;
    }
    const amount = products.reduce((sum, product) => sum + (product.price ?? 0), 0);
    const tolerance = Number.EPSILON * Math.max(1, amount, total) * products.length;
    if (!Number.isFinite(amount) || Math.abs(amount - total) > tolerance) {
      next(new BadRequestError('Сумма заказа не совпадает со стоимостью товаров'));
      return;
    }
    res.json({ id: randomUUID(), total });
  } catch (error) {
    next(error);
  }
};

export default createOrder;
