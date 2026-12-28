import express from 'express';
import {
    getCompanySettings,
    updateCompanySettings,
    getSmsSettings,
    updateSmsSettings,
    getEmailSettings,
    updateEmailSettings,
} from '../controllers/settingsController.js';
import { protect, authorize } from '../middleware/authMiddleware.js';

const router = express.Router();

// Public GET so Login page, public bills/receipts, and sidebars can display the company logo & name
router.route('/company')
    .get(getCompanySettings)
    .put(protect, authorize('admin', 'manager'), updateCompanySettings);

// Protected SMS gateway settings (SMSlenz)
router.route('/sms')
    .get(protect, authorize('admin', 'manager'), getSmsSettings)
    .put(protect, authorize('admin', 'manager'), updateSmsSettings);

// Protected Password Reset & Email (SMTP) settings
router.route('/email')
    .get(protect, authorize('admin', 'manager'), getEmailSettings)
    .put(protect, authorize('admin', 'manager'), updateEmailSettings);

export default router;
