const express = require('express');
const router = express.Router();
const saveProgress = require('../controllers/progress');
const authMiddleware = require('../middleware/authMiddleware');
const getProgress = require('../controllers/getProgress');

router.post('/', authMiddleware, saveProgress);
router.get('/',authMiddleware,getProgress);

module.exports = router;
