import { Router } from 'express';
import {
  createProduct, deleteProduct, getProduct, getProducts, updateProduct,
} from '../controllers/products';
import auth from '../middlewares/auth';
import {
  validateAuthorization, validateCreateProduct, validateProductId, validateUpdateProduct,
} from '../middlewares/validation';

const router = Router();
router.get('/', getProducts);
router.get('/:productId', validateProductId, getProduct);
router.post('/', auth, validateAuthorization, validateCreateProduct, createProduct);
router.patch('/:productId', auth, validateAuthorization, validateProductId, validateUpdateProduct, updateProduct);
router.delete('/:productId', auth, validateAuthorization, validateProductId, deleteProduct);

export default router;
