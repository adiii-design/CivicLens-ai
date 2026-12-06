const express = require('express');
const rateLimit = require('express-rate-limit');
const {
  chatWithAssistant,
  chatWithAdminAssistant,
  getSuggestions,
} = require('../controllers/assistantController');
const { protect } = require('../middleware/authMiddleware');
const { requireAdmin } = require('../middleware/adminMiddleware');

const router = express.Router();

const assistantLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 45,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many assistant requests. Please wait a few minutes before trying again.',
  },
});

router.use(protect);

router.get('/suggestions', getSuggestions);
router.post('/chat', assistantLimiter, chatWithAssistant);
router.post('/admin/chat', assistantLimiter, requireAdmin, chatWithAdminAssistant);

module.exports = router;
