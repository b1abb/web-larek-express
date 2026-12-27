import { Router } from 'express';
import {
  createProduct, deleteProduct, getProduct, getProducts, updateProduct,
} from '../controllers/products';
import auth from '../middlewares/auth';
import {
  validateCreateProduct, validateProductId, validateUpdateProduct,
} from '../middlewares/validation';

import requireAdmin from '../middlewares/admin';
import { requireCsrfToken } from '../middlewares/csrf';

const router = Router();
router.get('/', getProducts);
router.get('/:productId', validateProductId, getProduct);
router.post('/', auth, requireAdmin, requireCsrfToken, validateCreateProduct, createProduct);
router.patch('/:productId', auth, requireAdmin, requireCsrfToken, validateProductId, validateUpdateProduct, updateProduct);
router.delete('/:productId', auth, requireAdmin, requireCsrfToken, validateProductId, deleteProduct);

export default router;
