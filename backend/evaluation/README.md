# Private RAG evaluation

The evaluation runner exercises the existing Gemini embeddings, Atlas Vector Search, and Gemini generation flow. It has no HTTP endpoint and does not change the production Top-6 setting. Keep this dataset and its JSON report in a private location: it contains questions and references to a user's documents.

## Run

1. Copy `rag-evaluation.template.json` to a private JSON file.
2. Add 30-50 test cases and set `MONGO_URI`, `ATLAS_URI`, `GEMINI_API_KEY`, and the same model/index settings used by the backend in the environment.
3. From `backend`, run `npm run evaluate:rag -- <path-to-your-dataset.json>`. The JSON report is written to stdout; redirect it to a private report file if needed.
4. To diagnose a failure without rerunning the whole dataset, append `--limit 1` to evaluate only the first case. Failed variants include their stage (`embedding`, `retrieval`, or `generation`), a short error detail, and provider status when available. Error details redact the configured Gemini API key.
   Gemini quota failures preserve HTTP 429; a daily quota-exceeded response requires waiting for the quota reset or using a project/model with available quota, not retrying the evaluation immediately.

Each case has this shape:

```json
{
  "id": "unique-case-id",
  "question": "Question grounded in the selected notes",
  "userId": "MongoDB user ObjectId",
  "documentIds": ["MongoDB document ObjectId"],
  "expectedAnswer": "Manually verified reference answer",
  "referenceInformation": "Optional alternate or additional ground truth",
  "relevantChunkIds": ["Manually verified DocumentChunk ObjectId"],
  "evaluationNotes": "Optional reviewer notes",
  "manualReviewByTopK": {
    "5": {
      "correctness": null,
      "faithfulness": null,
      "unsupportedClaims": null,
      "notes": ""
    },
    "6": {
      "correctness": null,
      "faithfulness": null,
      "unsupportedClaims": null,
      "notes": ""
    }
  }
}
```

`expectedAnswer` or `referenceInformation` is required. `relevantChunkIds` must be supplied for each case; use an empty array only when no chunk is manually judged relevant. Chunk IDs are MongoDB `_id` values, not `chunkIndex` values. The runner verifies that every document is indexed and belongs to the case's `userId` before it queries any chunks.

Both Top-5 and Top-6 variants use each exact same case, document set, ownership filters, embedding model, candidate count, index, prompt, and generation model. Each variant creates its own query embedding and generation request. Production remains at Top 6.

Precision uses `relevant retrieved chunks / K`, with K fixed at 5 or 6 even when fewer chunks are returned. Similarity scores are reported independently and are never treated as relevance labels. Latency and token metrics are automatically measured; token values are `null` when Gemini does not return the corresponding usage metadata. Correctness, faithfulness, and unsupported claims are manual judgments only.

After inspecting the generated answers against the expected/reference information and retrieved context, fill `manualReviewByTopK` separately for each variant and rerun. Set correctness and faithfulness to `true` or `false` only after review; leave them `null` while unreviewed. Set `unsupportedClaims` to an array of claims identified during review (an empty array means reviewed with none found), or `null` when not reviewed. Aggregate percentages exclude unreviewed or failed cases, and are `null` when there are no reviewed ratings.

The report includes separate metrics for K=5 and K=6, aggregate deltas where both metrics are available, per-case retrieved IDs/scores/answers, and failure counts. A generation failure preserves that variant's retrieval IDs and retrieval metrics; retrieval failures are counted separately from generation failures. Failed generation variants include the failing stage and sanitized diagnostic details. It does not contain document text beyond generated answers and the reference fields in the dataset.
