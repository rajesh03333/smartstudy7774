const test = require("node:test");
const assert = require("node:assert/strict");
const { chunkDocument, normalizeText } = require("../services/documentChunking");
const { getDimensions } = require("../services/embeddingService");

test("chunking returns stable, non-empty chunks", () => {
  const text = Array.from({ length: 40 }, (_, index) =>
    `Paragraph ${index + 1}: This is a meaningful study note about an important concept.`
  ).join("\n\n");

  const chunks = chunkDocument(text);
  assert.ok(chunks.length > 1);
  assert.equal(chunks[0].chunkIndex, 0);
  assert.ok(chunks.every((chunk) => chunk.text.trim()));
  assert.ok(chunks.every((chunk) => chunk.contentHash));
  assert.ok(normalizeText(text).includes("Paragraph"));
});

test("empty and short documents are handled predictably", () => {
  assert.deepEqual(chunkDocument(""), []);
  assert.equal(chunkDocument("Short note").length, 1);
});

test("embedding dimensions default to 3072", () => {
  delete process.env.GEMINI_EMBEDDING_DIMENSIONS;
  assert.equal(getDimensions(), 3072);
});
