function precisionAtK(retrievedChunkIds, relevantChunkIds, k) {
  if (!Number.isInteger(k) || k < 1) {
    throw new RangeError("Precision@K requires a positive integer K");
  }
  const relevantIds = new Set(relevantChunkIds.map(String));
  const relevantRetrieved = retrievedChunkIds
    .slice(0, k)
    .filter((chunkId) => relevantIds.has(String(chunkId))).length;
  return relevantRetrieved / k;
}

function average(values) {
  const available = values.filter(Number.isFinite);
  return available.length
    ? available.reduce((total, value) => total + value, 0) / available.length
    : null;
}

function manualPercentage(reviews, key) {
  const ratings = reviews
    .map((review) => review?.[key])
    .filter((rating) => typeof rating === "boolean");
  return {
    percentage: ratings.length
      ? ratings.filter(Boolean).length * 100 / ratings.length
      : null,
    reviewed: ratings.length,
  };
}

function summarizeVariant(results, topK, totalQuestions) {
  const retrievalSuccessful = results.filter((result) => !result.error);
  const generationSuccessful = retrievalSuccessful.filter(
    (result) => !result.generationError
  );
  const generationFailed = retrievalSuccessful.filter(
    (result) => result.generationError
  );
  const correctness = manualPercentage(
    generationSuccessful.map((result) => result.manualReview),
    "correctness"
  );
  const faithfulness = manualPercentage(
    generationSuccessful.map((result) => result.manualReview),
    "faithfulness"
  );

  return {
    totalQuestions,
    successfulQuestions: generationSuccessful.length,
    failedQuestions: totalQuestions - generationSuccessful.length,
    retrievalSuccessfulQuestions: retrievalSuccessful.length,
    retrievalFailedQuestions: totalQuestions - retrievalSuccessful.length,
    generationFailedQuestions: generationFailed.length,
    averagePrecisionAtK: average(
      retrievalSuccessful.map((result) => result.precisionAtK)
    ),
    averageRetrievalLatencyMs: average(
      retrievalSuccessful.map((result) => result.retrievalLatencyMs)
    ),
    averageGenerationLatencyMs: average(
      generationSuccessful.map((result) => result.generationLatencyMs)
    ),
    averageEndToEndLatencyMs: average(
      retrievalSuccessful.map((result) => result.endToEndLatencyMs)
    ),
    averageSimilarityScore: average(
      retrievalSuccessful.map((result) => result.averageSimilarityScore)
    ),
    averageInputTokens: average(generationSuccessful.map((result) => result.inputTokens)),
    averageOutputTokens: average(generationSuccessful.map((result) => result.outputTokens)),
    averageTotalTokens: average(generationSuccessful.map((result) => result.totalTokens)),
    answerCorrectnessPercentage: correctness.percentage,
    answerCorrectnessReviewed: correctness.reviewed,
    faithfulnessPercentage: faithfulness.percentage,
    faithfulnessReviewed: faithfulness.reviewed,
    topK,
    precisionDenominator: topK,
    evaluationMethod: {
      precisionAtK: "Automatically measured against manually labelled relevant chunk IDs",
      correctnessAndFaithfulness: "Manual review; unreviewed cases are excluded",
      unsupportedClaims: "Manual review recorded per case; not automatically inferred",
    },
  };
}

function buildEvaluationReport(cases, resultsByTopK) {
  const topK = {};
  for (const k of [5, 6]) {
    topK[k] = summarizeVariant(resultsByTopK[k], k, cases.length);
  }

  const comparisonFields = [
    "averagePrecisionAtK",
    "averageRetrievalLatencyMs",
    "averageGenerationLatencyMs",
    "averageEndToEndLatencyMs",
    "averageSimilarityScore",
    "averageInputTokens",
    "averageOutputTokens",
    "averageTotalTokens",
    "answerCorrectnessPercentage",
    "faithfulnessPercentage",
  ];
  const comparison = {};
  for (const field of comparisonFields) {
    const top5 = topK[5][field];
    const top6 = topK[6][field];
    comparison[field] = Number.isFinite(top5) && Number.isFinite(top6)
      ? { top5, top6, top6MinusTop5: top6 - top5 }
      : { top5, top6, top6MinusTop5: null };
  }

  return {
    totalQuestionsEvaluated: cases.length,
    automaticMetrics: ["precisionAtK", "retrievalLatencyMs", "generationLatencyMs",
      "endToEndLatencyMs", "similarityScore", "inputTokens", "outputTokens", "totalTokens"],
    manualMetrics: ["answerCorrectness", "faithfulness", "unsupportedClaims"],
    topK,
    comparison,
  };
}

module.exports = { precisionAtK, average, buildEvaluationReport };
