import { RequestHandler } from 'express';
import Product, { IProduct } from '../models/product';
import { NotFoundError } from '../errors';
import { removeImage, saveWithImage } from '../utils/files';

export const getProducts: RequestHandler = async (_req, res, next) => {
  try {
    const items = await Product.find({});
    res.json({ items, total: items.length });
  } catch (error) {
    next(error);
  }
};

export const getProduct: RequestHandler = async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.productId);
    if (!product) {
      next(new NotFoundError('Товар не найден'));
      return;
    }
    res.json(product);
  } catch (error) {
    next(error);
  }
};

export const createProduct: RequestHandler = async (req, res, next) => {
  try {
    const data: IProduct = req.body;
    const product = await saveWithImage(data.image.fileName, () => Product.create(data));
    res.status(201).json(product);
  } catch (error) {
    next(error);
  }
};

export const updateProduct: RequestHandler = async (req, res, next) => {
  try {
    const data: Partial<IProduct> = req.body;
    const previous = await Product.findById(req.params.productId);
    if (!previous) {
      next(new NotFoundError('Товар не найден'));
      return;
    }

    const product = await saveWithImage(data.image?.fileName, async () => {
      const updatedProduct = await Product.findByIdAndUpdate(req.params.productId, { $set: data }, {
        runValidators: true, returnDocument: 'after',
      });
      if (!updatedProduct) throw new NotFoundError('Товар не найден');
      return updatedProduct;
    });

    if (data.image && previous.image.fileName !== data.image.fileName) {
      await removeImage(previous.image.fileName, async () => Boolean(
        await Product.exists({ 'image.fileName': previous.image.fileName }),
      ));
    }
    res.json(product);
  } catch (error) {
    next(error);
  }
};

export const deleteProduct: RequestHandler = async (req, res, next) => {
  try {
    const product = await Product.findByIdAndDelete(req.params.productId);
    if (!product) {
      next(new NotFoundError('Товар не найден'));
      return;
    }
    res.json(product);
  } catch (error) {
    next(error);
  }
};
