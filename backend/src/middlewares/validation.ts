import { celebrate, Joi, Segments } from 'celebrate';
import { isProductImagePath } from '../utils/files';

const objectId = Joi.string().length(24).hex();
const image = Joi.object({
  fileName: Joi.string().max(255).custom((value: string, helpers) => (
    isProductImagePath(value) ? value : helpers.error('any.invalid')
  )).required(),
  originalName: Joi.string().trim().max(255).required(),
});
const productFields = {
  title: Joi.string().trim().min(2).max(30),
  image,
  category: Joi.string().trim().max(50),
  description: Joi.string().max(2000).allow(''),
  price: Joi.number().min(0).allow(null),
};

export const validateCreateProduct = celebrate({
  [Segments.BODY]: Joi.object({
    ...productFields,
    title: productFields.title.required(),
    image: image.required(),
    category: productFields.category.required(),
  }),
});

export const validateProductId = celebrate({
  [Segments.PARAMS]: Joi.object({ productId: objectId.required() }),
});

export const validateUpdateProduct = celebrate({
  [Segments.BODY]: Joi.object(productFields).min(1),
});

export const validateOrder = celebrate({
  [Segments.BODY]: Joi.object({
    payment: Joi.string().valid('card', 'online').required(),
    email: Joi.string().trim().max(254).email({ tlds: { allow: false } })
      .required(),
    phone: Joi.string().trim().max(32).required(),
    address: Joi.string().trim().max(500).required(),
    total: Joi.number().min(0).required(),
    items: Joi.array().items(objectId.required()).min(1).max(100)
      .unique()
      .required(),
  }),
});

const credentials = {
  email: Joi.string().trim().max(254).lowercase()
    .email({ tlds: { allow: false } })
    .required(),
  // bcrypt uses only the first 72 UTF-8 bytes.
  password: Joi.string().min(6).max(72).custom((value: string, helpers) => (
    Buffer.byteLength(value, 'utf8') <= 72 ? value : helpers.error('any.invalid')
  ))
    .required(),
};

export const validateRegister = celebrate({
  [Segments.BODY]: Joi.object({ ...credentials, name: Joi.string().trim().min(2).max(30) }),
});

export const validateLogin = celebrate({ [Segments.BODY]: Joi.object(credentials) });
