const test = require("node:test");
const assert = require("node:assert/strict");
const {
  PRODUCTION_TOP_K,
  retrieveChunks,
  buildRetrievalMetrics,
  buildRagPrompt,
} = require("../services/ragService");
const { precisionAtK, buildEvaluationReport } = require("../services/ragEvaluation");

test("retrieval preserves Top 6 defaults, vector score metadata, and ownership filters", async () => {
  let pipeline;
  const chunks = [
    { _id: "chunk-1", score: 0.9 },
    { _id: "chunk-2", score: 0.7 },
  ];
  const DocumentChunk = {
    aggregate: async (value) => {
      pipeline = value;
      return chunks;
    },
  };
  const result = await retrieveChunks({
    DocumentChunk,
    queryVector: [0.1, 0.2],
    userId: "user-1",
    documentIds: ["document-1"],
  });

  assert.equal(PRODUCTION_TOP_K, 6);
  assert.equal(pipeline[0].$vectorSearch.limit, 6);
  assert.equal(pipeline[0].$vectorSearch.numCandidates, 100);
  assert.deepEqual(pipeline[0].$vectorSearch.filter, {
    $and: [
      { userId: { $eq: "user-1" } },
      { documentId: { $in: ["document-1"] } },
    ],
  });
  assert.deepEqual(pipeline[1].$project.score, { $meta: "vectorSearchScore" });
  assert.deepEqual(result.chunks, chunks);
  assert.ok(result.retrievalLatencyMs >= 0);

  const metrics = buildRetrievalMetrics(chunks, 6, result.retrievalLatencyMs);
  assert.equal(metrics.chunksRetrieved, 2);
  assert.deepEqual(metrics.similarityScores, [
    { chunkId: "chunk-1", score: 0.9 },
    { chunkId: "chunk-2", score: 0.7 },
  ]);
  assert.equal(metrics.averageSimilarityScore, 0.8);

  await retrieveChunks({
    DocumentChunk,
    queryVector: [0.1, 0.2],
    userId: "user-1",
    documentIds: ["document-1"],
    topK: 5,
  });
  assert.equal(pipeline[0].$vectorSearch.limit, 5);
});

test("precision uses K as denominator even when fewer chunks are retrieved", () => {
  assert.equal(precisionAtK(["relevant-1", "other"], ["relevant-1"], 2), 1 / 2);
  assert.equal(precisionAtK(["relevant-1"], ["relevant-1"], 2), 1 / 2);
  assert.equal(precisionAtK(["a", "b", "c"], ["b", "c"], 1), 0);
  assert.equal(precisionAtK([], ["relevant-1"], 2), 0);
});

test("evaluation report keeps manual ratings separate and excludes failed cases", () => {
  const report = buildEvaluationReport(
    [{ id: "one" }, { id: "two" }],
    {
      5: [
        {
          precisionAtK: 1,
          retrievalLatencyMs: 10,
          generationLatencyMs: 20,
          endToEndLatencyMs: 40,
          averageSimilarityScore: 0.7,
          inputTokens: 30,
          outputTokens: null,
          totalTokens: null,
          manualReview: { correctness: true, faithfulness: false },
        },
        { error: "request_failed_502" },
      ],
      6: [
        {
          precisionAtK: 1 / 6,
          retrievalLatencyMs: 12,
          generationLatencyMs: 22,
          endToEndLatencyMs: 45,
          averageSimilarityScore: 0.75,
          inputTokens: null,
          outputTokens: 8,
          totalTokens: 8,
          manualReview: { correctness: null, faithfulness: true },
        },
        { error: "request_failed_502" },
      ],
    }
  );

  assert.equal(report.totalQuestionsEvaluated, 2);
  assert.equal(report.topK[5].failedQuestions, 1);
  assert.equal(report.topK[5].averagePrecisionAtK, 1);
  assert.equal(report.topK[5].averageInputTokens, 30);
  assert.equal(report.topK[5].averageOutputTokens, null);
  assert.equal(report.topK[5].averageTotalTokens, null);
  assert.equal(report.topK[5].answerCorrectnessPercentage, 100);
  assert.equal(report.topK[5].faithfulnessPercentage, 0);
  assert.equal(report.topK[6].answerCorrectnessPercentage, null);
  assert.equal(report.topK[6].faithfulnessPercentage, 100);
  assert.equal(report.comparison.averageRetrievalLatencyMs.top6MinusTop5, 2);
});

test("generation failures retain successful retrieval metrics", () => {
  const report = buildEvaluationReport(
    [{ id: "one" }],
    {
      5: [{
        precisionAtK: 0.8,
        retrievalLatencyMs: 100,
        generationLatencyMs: null,
        endToEndLatencyMs: 300,
        averageSimilarityScore: 0.9,
        inputTokens: null,
        outputTokens: null,
        totalTokens: null,
        generationError: {
          error: "request_failed_429",
          stage: "generation",
        },
        manualReview: { correctness: null, faithfulness: null },
      }],
      6: [{ error: "request_failed_503" }],
    }
  );

  assert.equal(report.topK[5].successfulQuestions, 0);
  assert.equal(report.topK[5].failedQuestions, 1);
  assert.equal(report.topK[5].retrievalSuccessfulQuestions, 1);
  assert.equal(report.topK[5].retrievalFailedQuestions, 0);
  assert.equal(report.topK[5].generationFailedQuestions, 1);
  assert.equal(report.topK[5].averagePrecisionAtK, 0.8);
  assert.equal(report.topK[5].averageRetrievalLatencyMs, 100);
  assert.equal(report.topK[5].averageGenerationLatencyMs, null);
});

test("shared RAG prompt retains the note-grounded response instructions", () => {
  const prompt = buildRagPrompt(
    [{ documentId: "doc-1", chunkIndex: 2, text: "Grounded excerpt" }],
    new Map([["doc-1", "Notes.pdf"]]),
    "What is the key idea?"
  );
  assert.match(prompt, /Answer ONLY using the retrieved note excerpts/);
  assert.match(prompt, /Notes\.pdf; Chunk 2; chunkIndex=2/);
  assert.match(prompt, /What is the key idea\?/);
});
