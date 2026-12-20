const express = require("express");
const mongoose = require("mongoose");
const { performance } = require("node:perf_hooks");
const Document = require("../models/Document");
const authMiddleware = require("../middleware/authMiddleware");
const { getDocumentChunkModel } = require("../models/DocumentChunk");
const { embedQuestion } = require("../services/embeddingService");
const { generateTextWithMetadata } = require("../services/aiService");
const {
  PRODUCTION_TOP_K,
  retrieveChunks,
  buildRagPrompt,
  buildRagSources,
  buildRetrievalMetrics,
} = require("../services/ragService");

const router = express.Router();
router.use(authMiddleware);

router.post("/ask", async (req, res) => {
  const requestStartedAt = performance.now();
  const question = typeof req.body?.question === "string"
    ? req.body.question.trim()
    : "";
  const documentIds = Array.isArray(req.body?.documentIds)
    ? req.body.documentIds
    : typeof req.body?.documentId === "string"
      ? [req.body.documentId]
      : [];

  if (!question || question.length > 2000) {
    return res.status(400).json({
      error: "Question must be between 1 and 2000 characters",
    });
  }
  if (!documentIds.length || documentIds.length > 10) {
    return res.status(400).json({
      error: "Select between one and ten documents",
    });
  }
  if (documentIds.some((id) => !mongoose.Types.ObjectId.isValid(id))) {
    return res.status(400).json({ error: "Invalid document ID" });
  }

  try {
    const ids = documentIds.map((id) => new mongoose.Types.ObjectId(id));
    const ownedDocuments = await Document.find({
      _id: { $in: ids },
      userId: req.user._id,
    }).select("originalName ragStatus");

    if (ownedDocuments.length !== ids.length) {
      return res.status(404).json({ error: "One or more documents were not found" });
    }
    const notReady = ownedDocuments.filter((document) => document.ragStatus !== "ready");
    if (notReady.length) {
      return res.status(409).json({
        error: "One or more selected notes are not indexed yet. Retry document processing, then ask again.",
        documents: notReady.map((document) => ({
          id: String(document._id),
          status: document.ragStatus || "pending",
        })),
      });
    }

    const questionEmbedding = await embedQuestion(question);
    const DocumentChunk = await getDocumentChunkModel();
    const indexedChunkCount = await DocumentChunk.countDocuments({
      userId: req.user._id,
      documentId: { $in: ids },
    });
    if (!indexedChunkCount) {
      return res.status(409).json({
        error: "No chunks are indexed for the selected notes. Retry document processing, then ask again.",
      });
    }

    let retrieval;
    try {
      retrieval = await retrieveChunks({
        DocumentChunk,
        queryVector: questionEmbedding,
        userId: req.user._id,
        documentIds: ids,
        topK: PRODUCTION_TOP_K,
      });
    } catch (error) {
      if (String(error.message || "").includes("index")) {
        return res.status(503).json({
          error: "Atlas Vector Search is not ready. Create the configured vector index and retry.",
        });
      }
      throw error;
    }

    const { chunks, retrievalLatencyMs } = retrieval;
    const retrievalMetrics = buildRetrievalMetrics(
      chunks,
      PRODUCTION_TOP_K,
      retrievalLatencyMs
    );
    if (!chunks.length) {
      return res.json({
        answer: "The selected notes do not provide enough information to answer this question.",
        sources: [],
        metrics: {
          retrieval: retrievalMetrics,
          generation: {
            latencyMs: null,
            inputTokens: null,
            outputTokens: null,
            totalTokens: null,
          },
          totalLatencyMs: performance.now() - requestStartedAt,
        },
      });
    }

    const documentNames = new Map(
      ownedDocuments.map((document) => [String(document._id), document.originalName])
    );
    const prompt = buildRagPrompt(chunks, documentNames, question);
    const generationStartedAt = performance.now();
    const generation = await generateTextWithMetadata(prompt);
    const generationLatencyMs = performance.now() - generationStartedAt;

    return res.json({
      answer: generation.text.trim(),
      sources: buildRagSources(chunks, documentNames),
      metrics: {
        retrieval: retrievalMetrics,
        generation: {
          latencyMs: generationLatencyMs,
          ...generation.usage,
        },
        totalLatencyMs: performance.now() - requestStartedAt,
      },
    });
  } catch (error) {
    const status = error.statusCode || 500;
    if (status >= 500) {
      console.error("RAG request failed:", error.message, error.cause?.status || "");
    }
    return res.status(status).json({
      error: status === 503
        ? error.message
        : status === 429
          ? "Gemini quota limit reached. Please try again later."
        : status === 502
          ? "The AI service could not answer the question"
          : "Could not process the question",
    });
  }
});

module.exports = router;
