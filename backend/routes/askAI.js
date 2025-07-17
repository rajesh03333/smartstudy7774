const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const axios = require('axios');
require('dotenv').config();

router.post('/', authMiddleware, async (req, res) => {
  const { question } = req.body;

  if (!question) {
    return res.status(400).json({ msg: 'Question is required' });
  }

  try {
    const response = await axios.post(
      'https://openrouter.ai/api/v1/chat/completions',
      {
        model: 'mistralai/mistral-7b-instruct:free', // or any other model like 'openai/gpt-3.5-turbo'
        messages: [
          { role: 'system', content: 'You are a helpful study assistant.' },
          { role: 'user', content: question },
        ],
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
          'Content-Type': 'application/json',
        },
      }
    );

    const answer = response.data.choices?.[0]?.message?.content || 'No answer found.';
    res.json({ answer });
  } catch (error) {
    console.error('❌ AI Error:', error.message);
    res.status(500).json({ msg: 'AI request failed', error: error.message });
  }
});

module.exports = router;
