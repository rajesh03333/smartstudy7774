const express = require('express');
const router = express.Router();
const { getDashboardData } = require('../controllers/dashboardController');
const authMiddleware = require('../middleware/authMiddleware');

router.get('/data', authMiddleware, getDashboardData); // ✅ Apply authMiddleware

module.exports = router;
