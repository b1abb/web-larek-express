import { Router } from 'express';
import products from './products';
import authentication from './auth';
import createOrder from '../controllers/orders';
import uploadFile from '../controllers/upload';
import auth from '../middlewares/auth';
import file from '../middlewares/file';
import { validateAuthorization, validateOrder } from '../middlewares/validation';

const router = Router();
router.use('/product', products);
router.use('/auth', authentication);
router.post('/order', validateOrder, createOrder);
router.post('/upload', auth, validateAuthorization, file.single('file'), uploadFile);

export default router;
