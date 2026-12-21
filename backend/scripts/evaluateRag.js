require("dotenv").config({ quiet: true });

const fs = require("node:fs/promises");
const path = require("node:path");
const mongoose = require("mongoose");
const Document = require("../models/Document");
const { getDocumentChunkModel } = require("../models/DocumentChunk");
const { embedQuestion } = require("../services/embeddingService");
const { generateTextWithMetadata } = require("../services/aiService");
const {
  retrieveChunks,
  buildRagPrompt,
  buildRetrievalMetrics,
} = require("../services/ragService");
const { precisionAtK, buildEvaluationReport } = require("../services/ragEvaluation");
const { performance } = require("node:perf_hooks");

const topKs = [5, 6];

function validateDataset(dataset) {
  if (!dataset || !Array.isArray(dataset.cases) || !dataset.cases.length) {
    throw new Error("Dataset must contain a non-empty cases array");
  }
  if (dataset.cases.length > 50) {
    throw new Error("Dataset cannot contain more than 50 cases per run");
  }

  const ids = new Set();
  for (const [index, testCase] of dataset.cases.entries()) {
    const label = `Case ${index + 1}`;
    if (!testCase || typeof testCase.id !== "string" || !testCase.id.trim()) {
      throw new Error(`${label} requires a non-empty id`);
    }
    if (ids.has(testCase.id)) throw new Error(`Duplicate evaluation case id: ${testCase.id}`);
    ids.add(testCase.id);
    if (typeof testCase.question !== "string" ||
      !testCase.question.trim() || testCase.question.length > 2000) {
      throw new Error(`${label} requires a question between 1 and 2000 characters`);
    }
    if (!mongoose.Types.ObjectId.isValid(testCase.userId)) {
      throw new Error(`${label} requires a valid userId`);
    }
    if (!Array.isArray(testCase.documentIds) ||
      testCase.documentIds.length < 1 ||
      testCase.documentIds.length > 10 ||
      testCase.documentIds.some((id) => !mongoose.Types.ObjectId.isValid(id))) {
      throw new Error(`${label} requires 1 to 10 valid documentIds`);
    }
    if ((typeof testCase.expectedAnswer !== "string" ||
      !testCase.expectedAnswer.trim()) &&
      (typeof testCase.referenceInformation !== "string" ||
        !testCase.referenceInformation.trim())) {
      throw new Error(`${label} requires expectedAnswer or referenceInformation`);
    }
    if (!Array.isArray(testCase.relevantChunkIds) ||
      testCase.relevantChunkIds.some((id) => typeof id !== "string" || !id.trim())) {
      throw new Error(`${label} requires relevantChunkIds as an array of chunk id strings`);
    }
  }
}

function normalizeManualReview(review = {}) {
  return {
    correctness: typeof review.correctness === "boolean" ? review.correctness : null,
    faithfulness: typeof review.faithfulness === "boolean" ? review.faithfulness : null,
    unsupportedClaims: Array.isArray(review.unsupportedClaims)
      ? review.unsupportedClaims
      : null,
    notes: typeof review.notes === "string" ? review.notes : "",
  };
}

async function runEvaluationStage(stage, operation) {
  try {
    return await operation();
  } catch (error) {
    if (error && typeof error === "object") {
      error.evaluationStage = stage;
    }
    throw error;
  }
}

function getFailureDetails(error) {
  const providerError = error?.cause;
  let details = String(providerError?.message || error?.message || "Unknown error");
  for (const secret of [
    process.env.GEMINI_API_KEY,
    process.env.MONGO_URI,
    process.env.ATLAS_URI,
  ]) {
    if (secret) details = details.split(secret).join("[REDACTED]");
  }
  return {
    details: details.slice(0, 500),
    providerStatus: Number.isInteger(providerError?.status)
      ? providerError.status
      : Number.isInteger(providerError?.statusCode)
        ? providerError.statusCode
        : null,
  };
}

async function assertCaseOwnership(testCase) {
  const userId = new mongoose.Types.ObjectId(testCase.userId);
  const documentIds = testCase.documentIds.map((id) => new mongoose.Types.ObjectId(id));
  const documents = await Document.find({
    _id: { $in: documentIds },
    userId,
  }).select("_id originalName ragStatus");
  if (documents.length !== documentIds.length) {
    throw new Error(`Evaluation case ${testCase.id} references documents not owned by its userId`);
  }
  if (documents.some((document) => document.ragStatus !== "ready")) {
    throw new Error(`Evaluation case ${testCase.id} references a document that is not indexed`);
  }

  const DocumentChunk = await getDocumentChunkModel();
  const indexedChunkCount = await DocumentChunk.countDocuments({
    userId,
    documentId: { $in: documentIds },
  });
  if (!indexedChunkCount) {
    throw new Error(`Evaluation case ${testCase.id} has no indexed chunks`);
  }
  return {
    userId,
    documentIds,
    DocumentChunk,
    documentNames: new Map(
      documents.map((document) => [String(document._id), document.originalName])
    ),
  };
}

async function runVariant(testCase, resources, topK) {
  const startedAt = performance.now();
  const queryVector = await runEvaluationStage(
    "embedding",
    () => embedQuestion(testCase.question)
  );
  const { chunks, retrievalLatencyMs } = await runEvaluationStage(
    "retrieval",
    () => retrieveChunks({
      DocumentChunk: resources.DocumentChunk,
      queryVector,
      userId: resources.userId,
      documentIds: resources.documentIds,
      topK,
    })
  );
  const retrievalMetrics = buildRetrievalMetrics(chunks, topK, retrievalLatencyMs);
  let answer = "The selected notes do not provide enough information to answer this question.";
  let generationLatencyMs = null;
  let usage = { inputTokens: null, outputTokens: null, totalTokens: null };
  let generationError = null;

  if (chunks.length) {
    const prompt = buildRagPrompt(chunks, resources.documentNames, testCase.question);
    const generationStartedAt = performance.now();
    try {
      const generation = await runEvaluationStage(
        "generation",
        () => generateTextWithMetadata(prompt)
      );
      generationLatencyMs = performance.now() - generationStartedAt;
      answer = generation.text.trim();
      usage = generation.usage;
    } catch (error) {
      generationError = {
        error: Number.isInteger(error.statusCode)
          ? `request_failed_${error.statusCode}`
          : "request_failed",
        stage: error.evaluationStage || "generation",
        ...getFailureDetails(error),
      };
    }
  }

  const retrievedChunkIds = chunks.map((chunk) => String(chunk._id));
  const manualReview = normalizeManualReview(
    testCase.manualReviewByTopK?.[String(topK)]
  );
  return {
    answer,
    retrievedChunkIds,
    similarityScores: retrievalMetrics.similarityScores,
    chunksRetrieved: retrievalMetrics.chunksRetrieved,
    topK,
    precisionAtK: precisionAtK(
      retrievedChunkIds,
      testCase.relevantChunkIds,
      topK
    ),
    retrievalLatencyMs,
    generationLatencyMs,
    endToEndLatencyMs: performance.now() - startedAt,
    averageSimilarityScore: retrievalMetrics.averageSimilarityScore,
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    totalTokens: usage.totalTokens,
    manualReview,
    generationError,
  };
}

async function run() {
  const datasetPath = process.argv[2];
  if (!datasetPath) {
    throw new Error("Usage: npm run evaluate:rag -- <path-to-dataset.json>");
  }
  if (!process.env.MONGO_URI) throw new Error("MONGO_URI is required");

  const dataset = JSON.parse(await fs.readFile(path.resolve(datasetPath), "utf8"));
  validateDataset(dataset);
  const limitFlag = process.argv.indexOf("--limit", 3);
  let evaluationCases = dataset.cases;
  if (limitFlag !== -1) {
    const limit = Number(process.argv[limitFlag + 1]);
    if (!Number.isInteger(limit) || limit < 1 || limit > dataset.cases.length) {
      throw new Error(`--limit must be an integer from 1 to ${dataset.cases.length}`);
    }
    evaluationCases = dataset.cases.slice(0, limit);
  }
  await mongoose.connect(process.env.MONGO_URI);
  try {
    const resultsByTopK = { 5: [], 6: [] };
    const outputCases = [];
    for (const testCase of evaluationCases) {
      const resources = await assertCaseOwnership(testCase);
      const variants = {};
      for (const topK of topKs) {
        try {
          variants[topK] = await runVariant(testCase, resources, topK);
        } catch (error) {
          variants[topK] = {
            topK,
            error: Number.isInteger(error.statusCode)
              ? `request_failed_${error.statusCode}`
              : "request_failed",
            stage: error.evaluationStage || "unknown",
            ...getFailureDetails(error),
          };
        }
        resultsByTopK[topK].push(variants[topK]);
      }
      outputCases.push({
        id: testCase.id,
        question: testCase.question,
        expectedAnswer: testCase.expectedAnswer || null,
        referenceInformation: testCase.referenceInformation || null,
        relevantChunkIds: testCase.relevantChunkIds,
        evaluationNotes: testCase.evaluationNotes || "",
        variants,
      });
    }

    process.stdout.write(`${JSON.stringify({
      report: buildEvaluationReport(evaluationCases, resultsByTopK),
      cases: outputCases,
    }, null, 2)}\n`);
  } finally {
    await mongoose.disconnect();
  }
}

run().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
