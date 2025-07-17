const express = require('express');
const router = express.Router();
const StudyPlan = require('../models/StudyPlan');
const generateAndSaveStudyPlan = require('../controllers/gpt');
const authMiddleware = require('../middleware/authMiddleware');

router.get('/', (req, res) => {
  console.log("📡 GET /studyplans hit");
  res.send("Study Plan Routes Working");
});

router.post('/generate/ai',authMiddleware, async (req, res) => {
  try {
    const { examName, examDate, subjects, hoursPerDay, difficulty } = req.body;

    if (!examName || !examDate || !subjects || !hoursPerDay || !difficulty) {
      console.warn("⚠️ Missing required fields");
      return res.status(400).json({ error: "Missing required fields" });
    }

    const token = req.headers.authorization?.split(" ")[1];
    const plan = await generateAndSaveStudyPlan({ examName, examDate, subjects, hoursPerDay, difficulty, token });
    res.json({ plan });  
  } catch (error) {
    console.error("❌ GPT API Error:", error.message);
    res.status(500).json({ error: "Failed to generate study plan" });
  }
});

router.post('/create/ai',authMiddleware, async (req, res) => {
  try {
    console.log("📥 POST /studyplans/create/ai hit");
    console.log("📦 Request Body:", req.body);

    const {
      examName,
      examDate,
      subjects,
      hoursPerDay,
      difficulty,
      aiPlan,
      startDate,
    } = req.body;

    const newPlan = new StudyPlan({
      user:req.user.id,
      examName,
      examDate,
      subjects,
      source: "ai",
      hoursPerDay,
      difficulty,
      startDate,
      aiPlan,
    });

    const savedPlan = await newPlan.save();
    console.log("✅ AI plan saved to DB:", savedPlan);
    res.status(201).json(savedPlan);
  } catch (err) {
    console.error("❌ Error saving AI plan:", err.message);
    res.status(500).json({ error: "Failed to save AI plan" });
  }
});

router.post('/create/manual',authMiddleware, async (req, res) => {
  try {
    console.log("📥 POST /studyplans/create/manual hit");
    console.log("📦 Request Body:", req.body);

    const {
      examName,
      examDate,
      subjectPlans,
      hoursPerDay,
      difficulty,
      aiPlan,
      startDate,
    } = req.body;

    const manual = {
      subjectPlans, 
    };

    const newPlan = new StudyPlan({
      user:req.user.id,
      examName,
      examDate,
      source: "manual",
      hoursPerDay,
      difficulty,
      startDate,
      aiPlan,
      manual,
    });

    const savedPlan = await newPlan.save();
    console.log("✅ Manual plan saved to DB:", savedPlan);
    res.status(201).json(savedPlan);
  } catch (err) {
    console.error("❌ Error saving manual plan:", err.message);
    res.status(500).json({ error: "Failed to save manual plan" });
  }
});

module.exports = router;
