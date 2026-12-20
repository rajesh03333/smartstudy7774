const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const mongoose = require("mongoose");

const userA = new mongoose.Types.ObjectId();
const userB = new mongoose.Types.ObjectId();
const documentA = new mongoose.Types.ObjectId();
const documentB = new mongoose.Types.ObjectId();
const chunks = Array.from({ length: 6 }, (_, index) => ({
  _id: new mongoose.Types.ObjectId(),
  documentId: documentA,
  chunkIndex: index,
  text: `Study note chunk ${index}`,
  pageNumber: index + 1,
  pageStart: null,
  pageEnd: null,
  heading: "",
  score: 0.9 - index * 0.1,
}));
let lastPipeline;

const Document = require("../models/Document");
Document.find = (query) => ({
  select: async () => {
    const docs = [
      { _id: documentA, userId: userA, originalName: "Owned notes", ragStatus: "ready" },
      { _id: documentB, userId: userB, originalName: "Other notes", ragStatus: "ready" },
    ];
    return docs.filter((document) =>
      query._id.$in.some((id) => String(id) === String(document._id)) &&
      String(query.userId) === String(document.userId)
    );
  },
});

function mockModule(modulePath, exports) {
  const resolvedPath = require.resolve(modulePath);
  require.cache[resolvedPath] = {
    id: resolvedPath,
    filename: resolvedPath,
    loaded: true,
    exports,
  };
}

mockModule("../middleware/authMiddleware", (req, res, next) => {
  if (!req.headers.authorization) return res.status(401).json({ error: "Unauthorized" });
  req.user = { _id: req.headers["x-test-user"] === "b" ? userB : userA };
  next();
});
mockModule("../models/DocumentChunk", {
  getDocumentChunkModel: async () => ({
    countDocuments: async (query) =>
      String(query.userId) === String(userA) ? chunks.length : 0,
    aggregate: async (pipeline) => {
      lastPipeline = pipeline;
      return chunks.slice(0, pipeline[0].$vectorSearch.limit);
    },
  }),
});
mockModule("../services/embeddingService", {
  embedQuestion: async () => [0.1, 0.2, 0.3],
});
mockModule("../services/aiService", {
  generateTextWithMetadata: async () => ({
    text: "Grounded answer",
    usage: { inputTokens: 45, outputTokens: 8, totalTokens: 53 },
  }),
});

const ragRoutes = require("../routes/ragRoutes");
const app = express();
app.use(express.json());
app.use("/api/rag", ragRoutes);
const server = app.listen(0);

test("RAG ask stays authenticated, owner-scoped, and returns Top-6 metrics", async (t) => {
  if (!server.listening) await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => server.close());

  const endpoint = `http://127.0.0.1:${server.address().port}/api/rag/ask`;
  const unauthorized = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ question: "What do the notes explain?", documentId: String(documentA) }),
  });
  assert.equal(unauthorized.status, 401);

  const forbiddenDocument = await fetch(endpoint, {
    method: "POST",
    headers: {
      authorization: "Bearer test",
      "x-test-user": "b",
      "content-type": "application/json",
    },
    body: JSON.stringify({ question: "What do the notes explain?", documentId: String(documentA) }),
  });
  assert.equal(forbiddenDocument.status, 404);

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      authorization: "Bearer test",
      "x-test-user": "a",
      "content-type": "application/json",
    },
    body: JSON.stringify({ question: "What do the notes explain?", documentId: String(documentA) }),
  });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.answer, "Grounded answer");
  assert.equal(result.sources.length, 6);
  assert.equal(lastPipeline[0].$vectorSearch.limit, 6);
  assert.equal(result.metrics.retrieval.topK, 6);
  assert.equal(result.metrics.retrieval.chunksRetrieved, 6);
  assert.equal(result.metrics.retrieval.similarityScores[0].score, 0.9);
  assert.ok(result.metrics.retrieval.retrievalLatencyMs >= 0);
  assert.ok(result.metrics.generation.latencyMs >= 0);
  assert.equal(result.metrics.generation.inputTokens, 45);
  assert.equal(result.metrics.generation.outputTokens, 8);
  assert.equal(result.metrics.totalLatencyMs >= result.metrics.generation.latencyMs, true);
});
