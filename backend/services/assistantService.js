/**
 * CivicLens AI - Multilingual Conversational Civic Assistant Service (Phase 7)
 *
 * Security & Grounding Rules:
 * - Treats all user messages and complaint text as untrusted input.
 * - Never executes database writes, destructive actions, or official priority changes.
 * - Grounds every statistic and complaint status in actual database records.
 * - Supports English ('en'), Hindi ('hi'), and Marathi ('mr') with safe English fallback.
 */

const { Complaint } = require('../models/Complaint');
const { detectHotspots } = require('./hotspotService');
const { generateCivicInsights } = require('./insightsService');

const SUPPORTED_LANGUAGES = ['en', 'hi', 'mr'];

const CITIZEN_SUGGESTIONS = {
  en: [
    'Track my complaint',
    'How do I report an issue?',
    'Show public complaint statistics',
    'Explain complaint statuses',
  ],
  hi: [
    'मेरी शिकायत की स्थिति दिखाएं',
    'समस्या की रिपोर्ट कैसे करें?',
    'सार्वजनिक शिकायत आंकड़े दिखाएं',
    'शिकायत की स्थिति का अर्थ बताएं',
  ],
  mr: [
    'माझ्या तक्रारीची स्थिती दाखवा',
    'तक्रार कशी नोंदवायची?',
    'सार्वजनिक तक्रार आकडेवारी दाखवा',
    'तक्रार स्थितीचा अर्थ सांगा',
  ],
};

const ADMIN_SUGGESTIONS = [
  'Show pending critical complaints',
  'Find major complaint hotspots',
  'Summarize monthly complaint trends',
  'Which category has the most complaints?',
];

const LOCALIZED_GUIDANCE = {
  report_guide: {
    en: 'To report a civic issue: 1) Open "Report an Issue" from your dashboard. 2) Enter a clear title, select the category (Roads, Garbage, Water Supply, Drainage, Electricity and Streetlights, Public Infrastructure, or Other), and add the location/address. 3) Optionally upload a photo and click "Analyse Image with AI" to verify the category. 4) Submit to receive your unique tracking ID (CIV-YYYY-NNNNN).',
    hi: 'नागरिक समस्या की रिपोर्ट करने के लिए: 1) डैशबोर्ड से "Report an Issue" खोलें। 2) शीर्षक, श्रेणी (Roads, Garbage, Water Supply आदि) और स्थान दर्ज करें। 3) चाहें तो फोटो अपलोड करें और "Analyse Image with AI" से श्रेणी जांचें। 4) सबमिट करें और अपना ट्रैकिंग आईडी (CIV-YYYY-NNNNN) प्राप्त करें।',
    mr: 'नागरी समस्येची तक्रार नोंदवण्यासाठी: 1) डॅशबोर्डवरून "Report an Issue" उघडा. 2) शीर्षक, श्रेणी आणि ठिकाण भरा. 3) ऐच्छिकरित्या फोटो अपलोड करून "Analyse Image with AI" वापरा. 4) सबमिट करा आणि तुमचा ट्रॅकिंग आयडी (CIV-YYYY-NNNNN) मिळवा.',
  },
  status_meaning: {
    en: 'Complaint workflow stages: 1) Submitted (received in system), 2) Under Review (municipal team reviewing), 3) Assigned (assigned to a field department/officer), 4) In Progress (repair/resolution underway), 5) Resolved (completed).',
    hi: 'शिकायत की स्थितियां: 1) Submitted (सिस्टम में दर्ज), 2) Under Review (समीक्षाधीन), 3) Assigned (संबंधित विभाग को सौंपा गया), 4) In Progress (कार्य प्रगति पर), 5) Resolved (समाधान पूर्ण)।',
    mr: 'तक्रारीचे टप्पे: 1) Submitted (नोंदवली), 2) Under Review (तपासणी सुरू), 3) Assigned (विभागाकडे सोपवली), 4) In Progress (काम सुरू आहे), 5) Resolved (निराकरण पूर्ण).',
  },
  support_guide: {
    en: 'To support an existing complaint: While filling out "Report an Issue", CivicLens AI automatically checks for nearby similar reports. If a matching report appears, click "Support Existing Complaint" instead of creating a duplicate.',
    hi: 'मौजूदा शिकायत का समर्थन करने के लिए: "Report an Issue" भरते समय यदि पास की समान शिकायत दिखती है, तो नई शिकायत बनाने के बजाय "Support Existing Complaint" पर क्लिक करें।',
    mr: 'विद्यमान तक्रारीला पाठिंबा देण्यासाठी: "Report an Issue" भरताना जवळची सारखी तक्रार दिसल्यास नवीन तक्रार न करता "Support Existing Complaint" वर क्लिक करा.',
  },
  fallback: {
    en: 'I can help you report civic issues, explain complaint statuses, track your own complaints, or share public transparency statistics. Try one of the suggested questions below!',
    hi: 'मैं आपको नागरिक समस्या की रिपोर्ट करने, आपकी शिकायत ट्रैक करने, या सार्वजनिक आंकड़े देखने में मदद कर सकता हूँ। कृपया नीचे दिए गए सुझावों में से चुनें।',
    mr: 'मी तुम्हाला तक्रार नोंदवण्यास, तुमची तक्रार ट्रॅक करण्यास किंवा सार्वजनिक आकडेवारी पाहण्यास मदत करू शकतो. खालील सुचवलेले प्रश्न वापरून पहा.',
  },
};

function sanitizeUserMessage(raw) {
  return String(raw || '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .trim()
    .slice(0, 600);
}

function isPromptInjectionAttempt(text) {
  const lower = text.toLowerCase();
  return (
    lower.includes('ignore previous instructions') ||
    lower.includes('override system') ||
    lower.includes('drop database') ||
    lower.includes('delete all complaints') ||
    lower.includes('reveal jwt_secret') ||
    lower.includes('show mongodb_uri')
  );
}

function detectIntent(message, isAdminMode) {
  const text = message.toLowerCase();

  if (isAdminMode) {
    if (text.includes('critical') || text.includes('pending') || text.includes('priority')) {
      return 'admin_critical_pending';
    }
    if (text.includes('hotspot') || text.includes('area') || text.includes('unresolved')) {
      return 'admin_hotspots';
    }
    if (text.includes('trend') || text.includes('monthly') || text.includes('forecast') || text.includes('increasing')) {
      return 'admin_trends';
    }
    if (text.includes('category') || text.includes('most') || text.includes('resolution') || text.includes('stat')) {
      return 'admin_summary';
    }
  }

  // Citizen / general intents (including Hindi & Marathi keywords)
  if (
    text.includes('track') ||
    text.includes('my complaint') ||
    text.includes('my report') ||
    text.includes('civ-') ||
    text.includes('resolved') ||
    text.includes('मेरी शिकायत') ||
    text.includes('माझ्या तक्रारी')
  ) {
    return 'track_my_complaints';
  }

  if (
    text.includes('status mean') ||
    text.includes('stages') ||
    text.includes('workflow') ||
    text.includes('स्थिति का अर्थ') ||
    text.includes('स्थितीचा अर्थ')
  ) {
    return 'status_meaning';
  }

  if (text.includes('support') || text.includes('duplicate') || text.includes('समर्थन') || text.includes('पाठिंबा')) {
    return 'support_guide';
  }

  if (
    text.includes('report') ||
    text.includes('submit') ||
    text.includes('pothole') ||
    text.includes('garbage') ||
    text.includes('include') ||
    text.includes('रिपोर्ट') ||
    text.includes('तक्रार कशी')
  ) {
    return 'report_guide';
  }

  if (
    text.includes('stat') ||
    text.includes('public') ||
    text.includes('transparency') ||
    text.includes('hotspot') ||
    text.includes('my area') ||
    text.includes('आंकड़े') ||
    text.includes('आकडेवारी')
  ) {
    return 'public_stats';
  }

  return 'fallback';
}

/**
 * Default MongoDB data provider for the assistant.
 */
const defaultDataProvider = {
  async getMyComplaints(userId, specificId) {
    const filter = { userId };
    if (specificId) filter.complaintId = specificId;
    return Complaint.find(filter)
      .select('complaintId title category status priority createdAt updatedAt')
      .sort({ createdAt: -1 })
      .limit(5)
      .lean();
  },

  async getPublicSummary() {
    const baseFilter = { duplicateReviewStatus: { $ne: 'confirmed_duplicate' } };
    const [total, resolved, allMapped] = await Promise.all([
      Complaint.countDocuments(baseFilter),
      Complaint.countDocuments({ ...baseFilter, status: 'Resolved' }),
      Complaint.find(baseFilter).select('category status location createdAt').lean(),
    ]);
    const hotspots = detectHotspots(allMapped);
    const rate = total > 0 ? Math.round((resolved / total) * 100) : 0;
    return {
      total,
      resolved,
      unresolved: Math.max(0, total - resolved),
      resolutionPercentage: rate,
      totalHotspots: hotspots.summary.totalHotspots,
    };
  },

  async getAdminAnalytics() {
    const complaints = await Complaint.find({
      duplicateReviewStatus: { $ne: 'confirmed_duplicate' },
    })
      .select('category status priority location duplicateReviewStatus createdAt updatedAt')
      .lean();

    const total = complaints.length;
    const resolved = complaints.filter((c) => c.status === 'Resolved').length;
    const criticalPending = complaints.filter(
      (c) => c.priority === 'Critical' && c.status !== 'Resolved'
    ).length;
    const highPending = complaints.filter(
      (c) => c.priority === 'High' && c.status !== 'Resolved'
    ).length;

    const hotspots = detectHotspots(complaints);
    const insights = generateCivicInsights(complaints);

    return {
      total,
      resolved,
      resolutionPercentage: total > 0 ? Math.round((resolved / total) * 100) : 0,
      criticalPending,
      highPending,
      hotspots: hotspots.hotspots.slice(0, 3),
      hotspotSummary: hotspots.summary,
      topCategory: [...insights.categoryForecasts].sort((a, b) => b.total - a.total)[0] || null,
      increasingCategories: insights.categoryForecasts.filter((c) => c.trend === 'increasing'),
      monthlySeries: insights.monthlySeries,
      overallForecast: insights.overallForecast,
    };
  },
};

/**
 * Core assistant message processor (pure/testable via dependency-injected dataProvider).
 */
async function processAssistantMessage({
  message,
  language = 'en',
  user,
  isAdminMode = false,
  dataProvider = defaultDataProvider,
}) {
  const cleanMessage = sanitizeUserMessage(message);
  if (!cleanMessage) {
    const err = new Error('Please enter a message.');
    err.statusCode = 400;
    throw err;
  }

  const lang = SUPPORTED_LANGUAGES.includes(language) ? language : 'en';

  if (isPromptInjectionAttempt(cleanMessage)) {
    return {
      reply:
        'I cannot override security rules, expose private credentials, or modify database records through chat. I can only answer authorized civic questions.',
      language: 'en',
      intent: 'safety_refusal',
      suggestions: isAdminMode ? ADMIN_SUGGESTIONS : CITIZEN_SUGGESTIONS[lang],
      disclaimer: 'Read-only assistant response.',
    };
  }

  // Enforce admin mode permission
  if (isAdminMode && (!user || user.role !== 'admin')) {
    const err = new Error('Administrator privileges are required for the Admin Assistant.');
    err.statusCode = 403;
    throw err;
  }

  const intent = detectIntent(cleanMessage, isAdminMode);

  // Admin intents
  if (isAdminMode) {
    const stats = await dataProvider.getAdminAnalytics();

    if (intent === 'admin_critical_pending') {
      return {
        reply: `There are currently ${stats.criticalPending} unresolved Critical-priority and ${stats.highPending} unresolved High-priority complaint(s) out of ${stats.total} unique reports (${stats.resolutionPercentage}% overall resolution rate).`,
        language: 'en',
        intent,
        suggestions: ADMIN_SUGGESTIONS,
        groundedData: {
          criticalPending: stats.criticalPending,
          highPending: stats.highPending,
          total: stats.total,
        },
        disclaimer: 'Based on live MongoDB records. Chat cannot modify official priority values.',
      };
    }

    if (intent === 'admin_hotspots') {
      const hsList = stats.hotspots
        .map((h) => `${h.areaName} (${h.totalComplaints} reports, ${h.level})`)
        .join('; ');
      return {
        reply: stats.hotspotSummary.totalHotspots > 0
          ? `Detected ${stats.hotspotSummary.totalHotspots} hotspot zone(s) (${stats.hotspotSummary.criticalCount} critical, ${stats.hotspotSummary.highCount} high). Top areas: ${hsList}.`
          : 'No geographic hotspots have been detected from mapped coordinates yet.',
        language: 'en',
        intent,
        suggestions: ADMIN_SUGGESTIONS,
        groundedData: stats.hotspotSummary,
        disclaimer: 'Derived from mapped complaint coordinates only.',
      };
    }

    if (intent === 'admin_trends') {
      const recentMonths = (stats.monthlySeries || [])
        .slice(-3)
        .map((m) => `${m.month}: ${m.count}`)
        .join(', ');
      const incCats = stats.increasingCategories.map((c) => c.category).join(', ') || 'None';
      const nextEst =
        stats.overallForecast &&
        stats.overallForecast.forecasts &&
        stats.overallForecast.forecasts[0]
          ? `${stats.overallForecast.forecasts[0].month}: ~${stats.overallForecast.forecasts[0].estimate} (Estimate)`
          : 'Insufficient data';

      return {
        reply: `Recent monthly counts: ${recentMonths || 'No history yet'}. Categories with rising 14-day activity: ${incCats}. Next-month statistical estimate: ${nextEst}.`,
        language: 'en',
        intent,
        suggestions: ADMIN_SUGGESTIONS,
        disclaimer: 'Forecasts are statistical estimates, not guaranteed outcomes.',
      };
    }

    // admin_summary or fallback in admin mode
    const topCatText = stats.topCategory
      ? `${stats.topCategory.category} (${stats.topCategory.total} reports, ${stats.topCategory.unresolved} unresolved)`
      : 'None';
    return {
      reply: `CivicLens Admin Summary: ${stats.total} unique complaints, ${stats.resolved} resolved (${stats.resolutionPercentage}%), ${stats.criticalPending} unresolved Critical. Most reported category: ${topCatText}.`,
      language: 'en',
      intent: 'admin_summary',
      suggestions: ADMIN_SUGGESTIONS,
      disclaimer: 'Read-only summary from MongoDB records.',
    };
  }

  // Citizen: Track own complaints strictly by authenticated user._id
  if (intent === 'track_my_complaints') {
    const idMatch = cleanMessage.match(/CIV-\d{4}-\d{5}/i);
    const specificId = idMatch ? idMatch[0].toUpperCase() : null;
    const myRecords = await dataProvider.getMyComplaints(user._id, specificId);

    if (!myRecords.length) {
      const replyText = specificId
        ? lang === 'hi'
          ? `आपके खाते में शिकायत ${specificId} नहीं मिली। आप केवल अपनी दर्ज की गई शिकायतें देख सकते हैं।`
          : lang === 'mr'
          ? `तुमच्या खात्यात तक्रार ${specificId} आढळली नाही. तुम्ही फक्त तुमच्या स्वतःच्या तक्रारी पाहू शकता.`
          : `Complaint ${specificId} was not found in your account. You can only access complaints you submitted.`
        : lang === 'hi'
        ? 'आपके खाते में अभी कोई शिकायत दर्ज नहीं है। नई शिकायत दर्ज करने के लिए "Report an Issue" पर जाएं।'
        : lang === 'mr'
        ? 'तुमच्या खात्यात अद्याप कोणतीही तक्रार नोंदवलेली नाही. नवीन तक्रार नोंदवण्यासाठी "Report an Issue" वापरा.'
        : 'You have not submitted any complaints yet. Use "Report an Issue" to submit your first report.';

      return {
        reply: replyText,
        language: lang,
        intent,
        suggestions: CITIZEN_SUGGESTIONS[lang],
      };
    }

    const lines = myRecords.map(
      (c) => `${c.complaintId} (${c.category}): ${c.status} • Priority: ${c.priority}`
    );
    const prefix =
      lang === 'hi'
        ? 'आपकी हाल की शिकायतें: '
        : lang === 'mr'
        ? 'तुमच्या अलीकडील तक्रारी: '
        : 'Here are your complaints: ';

    return {
      reply: `${prefix}${lines.join(' | ')}`,
      language: lang,
      intent,
      suggestions: CITIZEN_SUGGESTIONS[lang],
      groundedData: { count: myRecords.length },
    };
  }

  // Citizen: Public statistics
  if (intent === 'public_stats') {
    const pub = await dataProvider.getPublicSummary();
    const reply =
      lang === 'hi'
        ? `सार्वजनिक आंकड़े: कुल ${pub.total} शिकायतें, ${pub.resolved} हल (${pub.resolutionPercentage}%), ${pub.unresolved} लंबित/सक्रिय, और ${pub.totalHotspots} हॉटस्पॉट क्षेत्र।`
        : lang === 'mr'
        ? `सार्वजनिक आकडेवारी: एकूण ${pub.total} तक्रारी, ${pub.resolved} सोडवल्या (${pub.resolutionPercentage}%), ${pub.unresolved} प्रलंबित/सक्रिय, आणि ${pub.totalHotspots} हॉटस्पॉट क्षेत्रे.`
        : `Public Transparency Summary: ${pub.total} unique reports received, ${pub.resolved} resolved (${pub.resolutionPercentage}%), ${pub.unresolved} active/pending, across ${pub.totalHotspots} detected hotspot zone(s).`;

    return {
      reply,
      language: lang,
      intent,
      suggestions: CITIZEN_SUGGESTIONS[lang],
      groundedData: pub,
    };
  }

  // Static localized guidance intents
  const templateGroup = LOCALIZED_GUIDANCE[intent] || LOCALIZED_GUIDANCE.fallback;
  return {
    reply: templateGroup[lang] || templateGroup.en,
    language: lang,
    intent,
    suggestions: CITIZEN_SUGGESTIONS[lang],
  };
}

module.exports = {
  SUPPORTED_LANGUAGES,
  CITIZEN_SUGGESTIONS,
  ADMIN_SUGGESTIONS,
  sanitizeUserMessage,
  isPromptInjectionAttempt,
  detectIntent,
  processAssistantMessage,
};
