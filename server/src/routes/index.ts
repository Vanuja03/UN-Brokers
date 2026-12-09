import { Router } from 'express';
import mongoose from 'mongoose';
import { login, logout, me, refresh } from '../controllers/authController.js';
import {
  archiveQuote,
  createQuote,
  exportQuotes,
  getQuote,
  listQuotes,
  quoteStats,
  updateQuote,
  updateQuoteStatus,
} from '../controllers/quoteController.js';
import { createContact, listContacts, updateContactStatus } from '../controllers/contactController.js';
import {
  createFaq,
  createPartner,
  createTeamMember,
  createTestimonial,
  deleteFaq,
  deletePartner,
  deleteTeamMember,
  deleteTestimonial,
  getInsurance,
  listAllFaqs,
  listAllPartners,
  listAllTeam,
  listAllTestimonials,
  listFaqs,
  listInsurance,
  listPublicPartners,
  listPublicTeam,
  listPublicTestimonials,
  updateFaq,
  updateInsurance,
  updatePartner,
  updateTeamMember,
  updateTestimonial,
} from '../controllers/contentController.js';
import {
  createMotorQuotation,
  downloadMotorQuotation,
  getMotorQuotation,
  listMotorQuotations,
  previewMotorQuotation,
  updateMotorQuotation,
} from '../controllers/motorQuotationController.js';
import {
  createMotorQuotationSlip,
  downloadMotorQuotationSlip,
  getMotorQuotationSlip,
  listMotorQuotationSlips,
  updateMotorQuotationSlip,
} from '../controllers/motorQuotationSlipController.js';
import {
  createNonMotorQuotationSlip,
  downloadNonMotorQuotationSlip,
  getNonMotorQuotationSlip,
  listNonMotorQuotationSlips,
  updateNonMotorQuotationSlip,
} from '../controllers/nonMotorQuotationSlipController.js';
import {
  createDebitAdvice,
  downloadDebitAdvice,
  getDebitAdvice,
  listDebitAdvice,
  updateDebitAdvice,
} from '../controllers/debitAdviceController.js';
import {
  checkDebitNoteNo,
  createPolicyRegister,
  deletePolicyRegister,
  downloadPolicyRegisterReport,
  listPolicyRegisterReport,
  listPolicyRegisters,
  listUnSalesCodes,
  listUnSalesIncentivePolicies,
  listUnSalesIncentiveReport,
  markPolicyRegisterChecked,
  updatePolicyRegister,
} from '../controllers/policyRegisterController.js';
import {
  createPolicyRenewal,
  deletePolicyRenewal,
  downloadPolicyRenewals,
  getPolicyRenewal,
  listPolicyRenewals,
  updatePolicyRenewal,
} from '../controllers/policyRenewalController.js';
import {
  createNonMotorPolicyRegister,
  createNonMotorPolicyRenewal,
  deleteNonMotorPolicyRegister,
  deleteNonMotorPolicyRenewal,
  downloadNonMotorPolicyRenewals,
  listNonMotorPolicyRegisters,
  listNonMotorPolicyRenewals,
  markNonMotorPolicyRegisterChecked,
  updateNonMotorPolicyRegister,
  updateNonMotorPolicyRenewal,
} from '../controllers/nonMotorPolicyController.js';
import { adminSettings, createStaff, listAudit, listStaff, publicSettings, updatePolicyRegisterSettings, updateSettings, updateStaff } from '../controllers/settingsController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { requireIncentiveAccess } from '../middleware/incentiveAccess.js';
import { requireCsrf } from '../middleware/csrf.js';
import { authLimiter, inquiryLimiter } from '../middleware/rateLimits.js';
import { validateBody } from '../middleware/validate.js';
import { faqSchema, insuranceContentSchema, partnerSchema, settingsSchema, teamSchema, testimonialSchema } from '../validators/content.js';
import { motorQuotationSlipSchema } from '../validators/motorQuotationSlip.js';
import { debitAdviceSchema } from '../validators/debitAdvice.js';
import { nonMotorQuotationSlipSchema } from '../validators/nonMotorQuotationSlip.js';
import { nonMotorPolicyRegisterSchema } from '../validators/nonMotorPolicyRegister.js';
import { policyCheckSchema, policyRegisterSchema } from '../validators/policyRegister.js';
import { policyReportPdfSchema } from '../validators/policyReport.js';
import { policyRegisterSettingsSchema } from '../validators/policyRegisterSettings.js';
import { policyRenewalUpdateSchema } from '../validators/policyRenewal.js';

export const router = Router();

const admin = [requireAuth, requireRole('admin'), requireCsrf] as const;
const staff = [requireAuth, requireCsrf] as const;

router.get('/health', (_req, res) => {
  const connected = mongoose.connection.readyState === 1;
  res.status(connected ? 200 : 503).json({
    success: connected,
    data: { status: connected ? 'ok' : 'degraded', db: connected ? 'connected' : 'disconnected' },
  });
});

router.post('/auth/login', authLimiter, login);
router.post('/auth/logout', requireAuth, requireCsrf, logout);
router.post('/auth/refresh', requireCsrf, refresh);
router.get('/auth/me', requireAuth, me);

router.post('/quotes', inquiryLimiter, createQuote);
router.get('/quotes/stats', requireAuth, quoteStats);
router.get('/quotes/export', requireAuth, exportQuotes);
router.get('/quotes', requireAuth, listQuotes);
router.get('/quotes/:id', requireAuth, getQuote);
router.patch('/quotes/:id/status', ...staff, updateQuoteStatus);
router.patch('/quotes/:id', ...staff, updateQuote);
router.delete('/quotes/:id', ...staff, archiveQuote);

router.get('/policy-registers/report', requireAuth, listPolicyRegisterReport);
router.get('/policy-registers/incentive-report', requireAuth, requireIncentiveAccess, listUnSalesIncentiveReport);
router.get('/policy-registers/incentive-policies', requireAuth, requireIncentiveAccess, listUnSalesIncentivePolicies);
router.post('/policy-registers/report/pdf', ...staff, validateBody(policyReportPdfSchema), downloadPolicyRegisterReport);
router.get('/policy-registers/un-sales-codes', requireAuth, listUnSalesCodes);
router.get('/policy-registers/debit-note', requireAuth, checkDebitNoteNo);
router.get('/policy-registers', requireAuth, listPolicyRegisters);
router.post('/policy-registers', ...staff, validateBody(policyRegisterSchema), createPolicyRegister);
router.patch('/policy-registers/:id/check', ...staff, validateBody(policyCheckSchema), markPolicyRegisterChecked);
router.patch('/policy-registers/:id', ...staff, validateBody(policyRegisterSchema), updatePolicyRegister);
router.delete('/policy-registers/:id', ...staff, deletePolicyRegister);

router.get('/non-motor-policy-registers', requireAuth, listNonMotorPolicyRegisters);
router.post('/non-motor-policy-registers', ...staff, validateBody(nonMotorPolicyRegisterSchema), createNonMotorPolicyRegister);
router.patch('/non-motor-policy-registers/:id/check', ...staff, validateBody(policyCheckSchema), markNonMotorPolicyRegisterChecked);
router.patch('/non-motor-policy-registers/:id', ...staff, validateBody(nonMotorPolicyRegisterSchema), updateNonMotorPolicyRegister);
router.delete('/non-motor-policy-registers/:id', ...staff, deleteNonMotorPolicyRegister);

router.get('/non-motor-policy-renewals', requireAuth, listNonMotorPolicyRenewals);
router.get('/non-motor-policy-renewals/pdf', requireAuth, downloadNonMotorPolicyRenewals);
router.post('/non-motor-policy-renewals', ...staff, createNonMotorPolicyRenewal);
router.patch('/non-motor-policy-renewals/:id', ...staff, validateBody(policyRenewalUpdateSchema), updateNonMotorPolicyRenewal);
router.delete('/non-motor-policy-renewals/:id', ...staff, deleteNonMotorPolicyRenewal);

router.get('/policy-renewals', requireAuth, listPolicyRenewals);
router.get('/policy-renewals/pdf', requireAuth, downloadPolicyRenewals);
router.post('/policy-renewals', ...staff, createPolicyRenewal);
router.get('/policy-renewals/:id', requireAuth, getPolicyRenewal);
router.patch('/policy-renewals/:id', ...staff, validateBody(policyRenewalUpdateSchema), updatePolicyRenewal);
router.delete('/policy-renewals/:id', ...staff, deletePolicyRenewal);

router.get('/motor-quotations', requireAuth, listMotorQuotations);
router.post('/motor-quotations/preview', ...staff, previewMotorQuotation);
router.post('/motor-quotations', ...staff, createMotorQuotation);
router.get('/motor-quotations/:id/pdf', requireAuth, downloadMotorQuotation);
router.get('/motor-quotations/:id', requireAuth, getMotorQuotation);
router.patch('/motor-quotations/:id', ...staff, updateMotorQuotation);

router.get('/motor-quotation-slips', requireAuth, listMotorQuotationSlips);
router.post('/motor-quotation-slips', ...staff, validateBody(motorQuotationSlipSchema), createMotorQuotationSlip);
router.get('/motor-quotation-slips/:id/pdf', requireAuth, downloadMotorQuotationSlip);
router.get('/motor-quotation-slips/:id', requireAuth, getMotorQuotationSlip);
router.patch('/motor-quotation-slips/:id', ...staff, validateBody(motorQuotationSlipSchema), updateMotorQuotationSlip);

router.get('/non-motor-quotation-slips', requireAuth, listNonMotorQuotationSlips);
router.post('/non-motor-quotation-slips', ...staff, validateBody(nonMotorQuotationSlipSchema), createNonMotorQuotationSlip);
router.get('/non-motor-quotation-slips/:id/pdf', requireAuth, downloadNonMotorQuotationSlip);
router.get('/non-motor-quotation-slips/:id', requireAuth, getNonMotorQuotationSlip);
router.patch('/non-motor-quotation-slips/:id', ...staff, validateBody(nonMotorQuotationSlipSchema), updateNonMotorQuotationSlip);

router.get('/debit-advice', requireAuth, listDebitAdvice);
router.post('/debit-advice', ...staff, validateBody(debitAdviceSchema), createDebitAdvice);
router.get('/debit-advice/:id/pdf', requireAuth, downloadDebitAdvice);
router.get('/debit-advice/:id', requireAuth, getDebitAdvice);
router.patch('/debit-advice/:id', ...staff, validateBody(debitAdviceSchema), updateDebitAdvice);

router.post('/contacts', inquiryLimiter, createContact);
router.get('/contacts', requireAuth, listContacts);
router.patch('/contacts/:id/status', ...staff, updateContactStatus);

router.get('/partners', listPublicPartners);
router.get('/admin/partners', requireAuth, requireRole('admin'), listAllPartners);
router.post('/partners', ...admin, validateBody(partnerSchema), createPartner);
router.patch('/partners/:id', ...admin, validateBody(partnerSchema), updatePartner);
router.delete('/partners/:id', ...admin, deletePartner);

router.get('/testimonials', listPublicTestimonials);
router.get('/admin/testimonials', requireAuth, requireRole('admin'), listAllTestimonials);
router.post('/testimonials', ...admin, validateBody(testimonialSchema), createTestimonial);
router.patch('/testimonials/:id', ...admin, validateBody(testimonialSchema), updateTestimonial);
router.delete('/testimonials/:id', ...admin, deleteTestimonial);

router.get('/team', listPublicTeam);
router.get('/admin/team', requireAuth, requireRole('admin'), listAllTeam);
router.post('/team', ...admin, validateBody(teamSchema), createTeamMember);
router.patch('/team/:id', ...admin, validateBody(teamSchema), updateTeamMember);
router.delete('/team/:id', ...admin, deleteTeamMember);

router.get('/faqs', listFaqs);
router.get('/admin/faqs', requireAuth, requireRole('admin'), listAllFaqs);
router.post('/faqs', ...admin, validateBody(faqSchema), createFaq);
router.patch('/faqs/:id', ...admin, validateBody(faqSchema), updateFaq);
router.delete('/faqs/:id', ...admin, deleteFaq);

router.get('/insurance', listInsurance);
router.get('/insurance/:slug', getInsurance);
router.put('/insurance/:slug', ...admin, validateBody(insuranceContentSchema), updateInsurance);

router.get('/settings/public', publicSettings);
router.get('/settings', requireAuth, requireRole('admin'), adminSettings);
router.put('/settings/policy-register', ...admin, requireIncentiveAccess, validateBody(policyRegisterSettingsSchema), updatePolicyRegisterSettings);
router.put('/settings', ...admin, validateBody(settingsSchema), updateSettings);

router.get('/admin/staff', requireAuth, listStaff);
router.post('/admin/staff', ...admin, createStaff);
router.patch('/admin/staff/:id', ...admin, updateStaff);
router.get('/admin/audit', requireAuth, requireRole('admin'), listAudit);
