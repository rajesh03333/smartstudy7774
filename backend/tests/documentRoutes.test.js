const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs/promises");
const path = require("path");
const os = require("os");
const express = require("express");
const mongoose = require("mongoose");

process.env.DOCUMENT_UPLOAD_DIR = path.join(os.tmpdir(), "smartstudy-document-tests");

const userA = new mongoose.Types.ObjectId();
const userB = new mongoose.Types.ObjectId();
const savedDocuments = [];
const Document = require("../models/Document");
const Quiz = require("../models/Quiz");
const QuizAttempt = require("../models/QuizAttempt");

Quiz.find = () => ({ select: async () => [] });
Quiz.deleteMany = async () => ({ deletedCount: 0 });
QuizAttempt.deleteMany = async () => ({ deletedCount: 0 });

Document.find = (query) => ({
  select() {
    return this;
  },
  sort: async () => savedDocuments.filter((document) =>
    String(document.userId) === String(query.userId)
  ),
});
Document.findOne = (query) => {
  const document = savedDocuments.find((item) =>
    String(item._id) === String(query._id) &&
    String(item.userId) === String(query.userId)
  ) || null;
  return {
    select: async () => document,
    then: (resolve, reject) => Promise.resolve(document).then(resolve, reject),
  };
};
Document.create = async (data) => {
  const document = {
    ...data,
    _id: new mongoose.Types.ObjectId(),
    createdAt: new Date(),
    updatedAt: new Date(),
    save: async function () {
      return this;
    },
  };
  savedDocuments.push(document);
  return document;
};
Document.deleteOne = async (query) => {
  const index = savedDocuments.findIndex((document) =>
    String(document._id) === String(query._id) &&
    String(document.userId) === String(query.userId)
  );
  if (index >= 0) savedDocuments.splice(index, 1);
  return { deletedCount: index >= 0 ? 1 : 0 };
};

const authPath = require.resolve("../middleware/authMiddleware");
require.cache[authPath] = {
  id: authPath,
  filename: authPath,
  loaded: true,
  exports: (req, res, next) => {
    if (!req.headers.authorization) {
      return res.status(401).json({ error: "No token provided" });
    }
    req.user = {
      _id: req.headers["x-test-user"] === "b" ? userB : userA,
    };
    next();
  },
};

const documentRoutes = require("../routes/documentRoutes");
const app = express();
app.use("/api/documents", documentRoutes);
const server = app.listen(0);

test("document upload, listing, text preview, and ownership work", async (t) => {
  if (!server.listening) await new Promise((resolve) => server.once("listening", resolve));
  t.after(async () => {
    server.close();
    await fs.rm(process.env.DOCUMENT_UPLOAD_DIR, { recursive: true, force: true });
  });

  const baseUrl = `http://127.0.0.1:${server.address().port}/api/documents`;

  const unauthenticated = await fetch(`${baseUrl}/upload`, { method: "POST" });
  assert.equal(unauthenticated.status, 401);

  const boundary = "----smartstudy-test";
  const body = [
    `--${boundary}`,
    'Content-Disposition: form-data; name="file"; filename="notes.txt"',
    "Content-Type: text/plain",
    "",
    "Chapter one\n\nImportant  study notes",
    `--${boundary}--`,
    "",
  ].join("\r\n");

  const uploadResponse = await fetch(`${baseUrl}/upload`, {
    method: "POST",
    headers: {
      authorization: "Bearer test",
      "x-test-user": "a",
      "content-type": `multipart/form-data; boundary=${boundary}`,
    },
    body,
  });
  assert.equal(uploadResponse.status, 201);
  const uploaded = (await uploadResponse.json()).document;

  const ownerList = await fetch(baseUrl, {
    headers: { authorization: "Bearer test", "x-test-user": "a" },
  });
  assert.equal((await ownerList.json()).documents.length, 1);

  const otherList = await fetch(baseUrl, {
    headers: { authorization: "Bearer test", "x-test-user": "b" },
  });
  assert.equal((await otherList.json()).documents.length, 0);

  const ownerText = await fetch(`${baseUrl}/${uploaded.id}/text`, {
    headers: { authorization: "Bearer test", "x-test-user": "a" },
  });
  assert.equal(ownerText.status, 200);
  const textPayload = (await ownerText.json()).document;
  assert.match(textPayload.text, /Chapter one/);

  const otherText = await fetch(`${baseUrl}/${uploaded.id}/text`, {
    headers: { authorization: "Bearer test", "x-test-user": "b" },
  });
  assert.equal(otherText.status, 404);

  const deleteResponse = await fetch(`${baseUrl}/${uploaded.id}`, {
    method: "DELETE",
    headers: { authorization: "Bearer test", "x-test-user": "a" },
  });
  assert.equal(deleteResponse.status, 200);

  const missingDelete = await fetch(`${baseUrl}/${uploaded.id}`, {
    method: "DELETE",
    headers: { authorization: "Bearer test", "x-test-user": "a" },
  });
  assert.equal(missingDelete.status, 404);
});
