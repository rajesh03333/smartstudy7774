const express = require("express");
const authMiddleware = require("../middleware/authMiddleware");
const { generateText } = require("../services/aiService");

const router = express.Router();

router.post("/", authMiddleware, async (req, res) => {
  const { question } = req.body;
  if (typeof question !== "string" || !question.trim()) {
    return res.status(400).json({ msg: "Question is required" });
  }

  try {
    const answer = await generateText(
      `You are a helpful study assistant.\n\n${question.trim()}`
    );
    return res.json({ answer });
  } catch (error) {
    return res.status(error.statusCode || 502).json({ msg: "AI request failed" });
  }
});

module.exports = router;
