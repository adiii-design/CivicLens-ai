const express = require('express');
const {
  getPublicOverview,
  getPublicAreas,
  getPublicCategories,
  getPublicTrends,
  getPublicMap,
  getPublicRecent,
  exportPublicCsv,
} = require('../controllers/publicController');

const router = express.Router();

// Strictly read-only public transparency routes (no private/admin data)
router.get('/overview', getPublicOverview);
router.get('/areas', getPublicAreas);
router.get('/categories', getPublicCategories);
router.get('/trends', getPublicTrends);
router.get('/map', getPublicMap);
router.get('/recent', getPublicRecent);
router.get('/export.csv', exportPublicCsv);

module.exports = router;
