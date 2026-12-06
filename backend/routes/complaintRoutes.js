const express = require('express');
const {
  analyzeComplaintImage,
  analyzeTextWithAI,
  checkSimilarAndPriority,
  createComplaint,
  getMyComplaints,
  getComplaintById,
  supportComplaint,
} = require('../controllers/complaintController');
const { protect } = require('../middleware/authMiddleware');
const { upload } = require('../middleware/uploadMiddleware');

const router = express.Router();

router.use(protect);

router.post('/analyze', upload.single('image'), analyzeComplaintImage);
router.post('/analyze-text', analyzeTextWithAI);
router.post('/check-similar', checkSimilarAndPriority);
router.post('/', upload.single('image'), createComplaint);
router.get('/my', getMyComplaints);
router.post('/:id/support', supportComplaint);
router.get('/:id', getComplaintById);

module.exports = router;
