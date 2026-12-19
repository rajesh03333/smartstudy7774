const test = require("node:test");
const assert = require("node:assert/strict");
const { requestEmbeddings } = require("../services/embeddingService");

test("embedding request uses Developer API-compatible options", async () => {
  let request;
  const client = {
    models: {
      embedContent: async (parameters) => {
        request = parameters;
        return { embeddings: [{ values: [0.1, 0.2] }] };
      },
    },
  };

  const result = await requestEmbeddings(
    client,
    ["question"],
    "RETRIEVAL_QUERY",
    2
  );
  assert.deepEqual(result, [[0.1, 0.2]]);
  assert.equal(request.config.taskType, "RETRIEVAL_QUERY");
  assert.equal("autoTruncate" in request.config, false);
});

test("embedding provider failures are reported as gateway errors", async () => {
  const client = {
    models: {
      embedContent: async () => {
        throw new Error("provider unavailable");
      },
    },
  };

  await assert.rejects(
    () => requestEmbeddings(client, ["question"], "RETRIEVAL_QUERY", 2),
    (error) => error.statusCode === 502 && error.message === "Gemini embedding request failed"
  );
});

test("embedding quota errors retain the retryable status", async () => {
  const client = {
    models: {
      embedContent: async () => {
        const error = new Error("quota");
        error.status = 429;
        throw error;
      },
    },
  };

  await assert.rejects(
    () => requestEmbeddings(client, ["question"], "RETRIEVAL_QUERY", 2),
    (error) => error.statusCode === 429
  );
});
