const {
  CITIZEN_SUGGESTIONS,
  ADMIN_SUGGESTIONS,
  SUPPORTED_LANGUAGES,
  processAssistantMessage,
} = require('../services/assistantService');

/**
 * POST /api/assistant/chat
 * Authenticated citizen (or admin) conversational assistant endpoint.
 */
const chatWithAssistant = async (req, res, next) => {
  try {
    const { message, language } = req.body || {};

    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid non-empty message.',
      });
    }

    const result = await processAssistantMessage({
      message,
      language: language || 'en',
      user: req.user,
      isAdminMode: false,
    });

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/assistant/admin/chat
 * Administrator-only assistant endpoint grounded in admin analytics.
 */
const chatWithAdminAssistant = async (req, res, next) => {
  try {
    const { message, language } = req.body || {};

    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid non-empty message.',
      });
    }

    const result = await processAssistantMessage({
      message,
      language: language || 'en',
      user: req.user,
      isAdminMode: true,
    });

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/assistant/suggestions
 */
const getSuggestions = (req, res) => {
  const lang = SUPPORTED_LANGUAGES.includes(req.query.language)
    ? req.query.language
    : 'en';
  const isAdmin = req.user && req.user.role === 'admin' && req.query.mode === 'admin';

  return res.status(200).json({
    success: true,
    data: {
      suggestions: isAdmin ? ADMIN_SUGGESTIONS : CITIZEN_SUGGESTIONS[lang],
      language: lang,
    },
  });
};

module.exports = {
  chatWithAssistant,
  chatWithAdminAssistant,
  getSuggestions,
};
