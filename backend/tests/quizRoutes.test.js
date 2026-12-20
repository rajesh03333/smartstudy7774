const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const mongoose = require("mongoose");

const userA = new mongoose.Types.ObjectId();
const userB = new mongoose.Types.ObjectId();
const documentId = new mongoose.Types.ObjectId();
const savedQuizzes = [];
const savedAttempts = [];

const Document = require("../models/Document");
Document.findOne = (query) => ({
  select: async () => String(query.userId) === String(userA) ? {
    _id: documentId,
    originalName: "Algorithms.txt",
    extractedText: "A binary search repeatedly divides a sorted search interval in half. It has logarithmic time complexity.",
    extractionStatus: "completed",
  } : null,
});

const Quiz = require("../models/Quiz");
Quiz.create = async (data) => {
  const quiz = {
    ...data,
    _id: new mongoose.Types.ObjectId(),
    createdAt: new Date(),
    save: async function () { return this; },
  };
  savedQuizzes.push(quiz);
  return quiz;
};
Quiz.findOne = async (query) => savedQuizzes.find((quiz) =>
  String(quiz._id) === String(query._id) &&
  String(quiz.userId) === String(query.userId)
) || null;

const QuizAttempt = require("../models/QuizAttempt");
QuizAttempt.create = async (data) => {
  const attempt = {
    ...data,
    _id: new mongoose.Types.ObjectId(),
  };
  savedAttempts.push(attempt);
  return attempt;
};
QuizAttempt.findOne = async (query) => savedAttempts.find((attempt) =>
  String(attempt.userId) === String(query.userId) &&
  (!query.quizId || String(attempt.quizId) === String(query.quizId)) &&
  (!query._id || String(attempt._id) === String(query._id))
) || null;
QuizAttempt.find = (query) => ({
  sort() { return this; },
  limit: async () => savedAttempts
    .filter((attempt) => String(attempt.userId) === String(query.userId))
    .sort((a, b) => b.submittedAt - a.submittedAt),
});

const authPath = require.resolve("../middleware/authMiddleware");
require.cache[authPath] = {
  id: authPath,
  filename: authPath,
  loaded: true,
  exports: (req, res, next) => {
    req.user = {
      _id: req.headers["x-test-user"] === "b" ? userB : userA,
    };
    next();
  },
};

const aiPath = require.resolve("../services/aiService");
require.cache[aiPath] = {
  id: aiPath,
  filename: aiPath,
  loaded: true,
  exports: {
    generateText: async () => JSON.stringify({
      questions: [
        {
          question: "What does binary search divide?",
          options: ["A sorted search interval", "A database table", "A network", "A file system"],
          correctAnswer: 0,
          explanation: "Binary search repeatedly divides a sorted search interval in half.",
          source: { chunkIndex: 0, pageNumber: null },
        },
      ],
    }),
  },
};

const quizRoutes = require("../routes/quizRoutes");
const app = express();
app.use(express.json());
app.use("/api/quizzes", quizRoutes);
const server = app.listen(0);

test("quiz generation, private answer keys, submission, and history work", async (t) => {
  if (!server.listening) await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => server.close());
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/quizzes`;
  const headers = {
    "Content-Type": "application/json",
    "x-test-user": "a",
  };

  const unauthorized = await fetch(`${baseUrl}/generate`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      documentId: documentId.toString(),
      numberOfQuestions: 1,
      difficulty: "easy",
    }),
  });
  assert.equal(unauthorized.status, 201);
  const generated = (await unauthorized.json()).quiz;
  assert.equal(generated.questions.length, 1);
  assert.equal("correctAnswer" in generated.questions[0], false);

  const detail = await fetch(`${baseUrl}/${generated.id}`, { headers });
  assert.equal(detail.status, 200);
  const publicQuiz = (await detail.json()).quiz;
  assert.equal("correctAnswer" in publicQuiz.questions[0], false);
  assert.equal("explanation" in publicQuiz.questions[0], false);

  const submit = await fetch(`${baseUrl}/${generated.id}/submit`, {
    method: "POST",
    headers,
    body: JSON.stringify({ answers: [0], timeTaken: 30 }),
  });
  assert.equal(submit.status, 201);
  const result = (await submit.json()).result;
  assert.equal(result.correctAnswers, 1);
  assert.equal(result.percentage, 100);
  assert.equal(result.review[0].correctAnswer, 0);

  const duplicate = await fetch(`${baseUrl}/${generated.id}/submit`, {
    method: "POST",
    headers,
    body: JSON.stringify({ answers: [1], timeTaken: 30 }),
  });
  assert.equal(duplicate.status, 409);

  const history = await fetch(`${baseUrl}/history`, { headers });
  assert.equal(history.status, 200);
  assert.equal((await history.json()).attempts.length, 1);

  const attemptDetail = await fetch(`${baseUrl}/attempts/${result.id}`, { headers });
  assert.equal(attemptDetail.status, 200);

  const otherDetail = await fetch(`${baseUrl}/${generated.id}`, {
    headers: { ...headers, "x-test-user": "b" },
  });
  assert.equal(otherDetail.status, 404);
});
