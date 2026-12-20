import { celebrate, Joi, Segments } from 'celebrate';
import { isProductImagePath } from '../utils/files';

const objectId = Joi.string().hex().length(24);
const image = Joi.object({
  fileName: Joi.string().custom((value: string, helpers) => (
    isProductImagePath(value) ? value : helpers.error('any.invalid')
  )).required(),
  originalName: Joi.string().trim().required(),
});
const productFields = {
  title: Joi.string().trim().min(2).max(30),
  image,
  category: Joi.string().trim(),
  description: Joi.string().allow(''),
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
    email: Joi.string().email({ tlds: { allow: false } }).required(),
    phone: Joi.string().trim().required(),
    address: Joi.string().trim().required(),
    total: Joi.number().min(0).required(),
    items: Joi.array().items(objectId.required()).min(1).unique()
      .required(),
  }),
});

const credentials = {
  email: Joi.string().trim().lowercase().email({ tlds: { allow: false } })
    .required(),
  // bcrypt uses only the first 72 UTF-8 bytes.
  password: Joi.string().min(6).custom((value: string, helpers) => (
    Buffer.byteLength(value, 'utf8') <= 72 ? value : helpers.error('any.invalid')
  )).required(),
};

export const validateRegister = celebrate({
  [Segments.BODY]: Joi.object({ ...credentials, name: Joi.string().trim().min(2).max(30) }),
});

export const validateLogin = celebrate({ [Segments.BODY]: Joi.object(credentials) });

export const validateAuthorization = celebrate({
  [Segments.HEADERS]: Joi.object({ authorization: Joi.string().pattern(/^Bearer \S+$/).required() }).unknown(true),
});
