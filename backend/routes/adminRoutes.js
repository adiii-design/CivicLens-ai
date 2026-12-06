const express = require('express');
const {
  getAllComplaints,
  getAnalyticsOverview,
  getCategoryAnalytics,
  getStatusAnalytics,
  getMonthlyAnalytics,
  getPriorityAnalytics,
  getLocationAnalytics,
  getMapComplaints,
  updateComplaintStatus,
  assignComplaint,
  getComplaintPriorityDetails,
  updateComplaintPriority,
  getDuplicateSuggestions,
  confirmDuplicate,
  rejectDuplicate,
  getHotspots,
  getHotspotDetails,
  getInsightsOverview,
  getInsightsForecasts,
  getInsightsRecommendations,
} = require('../controllers/adminController');
const { protect } = require('../middleware/authMiddleware');
const { requireAdmin } = require('../middleware/adminMiddleware');

const router = express.Router();

router.use(protect);
router.use(requireAdmin);

router.get('/analytics/overview', getAnalyticsOverview);
router.get('/analytics/categories', getCategoryAnalytics);
router.get('/analytics/status', getStatusAnalytics);
router.get('/analytics/monthly', getMonthlyAnalytics);
router.get('/analytics/priority', getPriorityAnalytics);
router.get('/analytics/locations', getLocationAnalytics);

router.get('/map/complaints', getMapComplaints);

router.get('/complaints', getAllComplaints);
router.patch('/complaints/:id/status', updateComplaintStatus);
router.patch('/complaints/:id/assign', assignComplaint);
router.get('/complaints/:id/priority', getComplaintPriorityDetails);
router.patch('/complaints/:id/priority', updateComplaintPriority);

router.get('/duplicates', getDuplicateSuggestions);
router.patch('/duplicates/:id/confirm', confirmDuplicate);
router.patch('/duplicates/:id/reject', rejectDuplicate);

router.get('/hotspots', getHotspots);
router.get('/hotspots/:hotspotId', getHotspotDetails);

router.get('/insights/overview', getInsightsOverview);
router.get('/insights/forecasts', getInsightsForecasts);
router.get('/insights/recommendations', getInsightsRecommendations);

module.exports = router;
