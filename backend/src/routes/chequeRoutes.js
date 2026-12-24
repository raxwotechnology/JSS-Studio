import express from 'express';
import { createCheque, getCheques, updateChequeStatus, deleteCheque } from '../controllers/chequeController.js';
import { protect, authorize } from '../middleware/authMiddleware.js';

const router = express.Router();

router.route('/')
    .get(protect, getCheques)
    .post(protect, createCheque);

router.route('/:id')
    .delete(protect, authorize('admin', 'manager', 'accountant'), deleteCheque);

router.route('/:id/status')
    .put(protect, updateChequeStatus);

export default router;
