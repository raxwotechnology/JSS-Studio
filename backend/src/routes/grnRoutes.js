import express from 'express';
import { createGrn, getGrns, getGrnById, updateGrn, cancelGrn } from '../controllers/grnController.js';
import { protect, authorize } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { createGrnSchema } from '../validators/purchaseOrderValidator.js';

const router = express.Router();
router.use(protect);

router.route('/')
    .get(getGrns)
    .post(authorize('admin', 'manager', 'warehouse_staff'), validate(createGrnSchema), createGrn);

router.route('/:id')
    .get(getGrnById)
    .put(authorize('admin', 'manager', 'warehouse_staff'), updateGrn)
    .delete(authorize('admin', 'manager'), cancelGrn);

export default router;