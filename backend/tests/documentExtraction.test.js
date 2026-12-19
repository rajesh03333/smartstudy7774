const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs/promises");
const os = require("os");
const path = require("path");
const { extractText, normalizeText } = require("../services/documentExtraction");

test("normalizes text while preserving paragraph breaks", () => {
  assert.equal(
    normalizeText("  Chapter one \r\n\r\n  Paragraph two  "),
    "Chapter one\n\nParagraph two"
  );
});

test("extracts and rejects empty TXT files", async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "smartstudy-extraction-"));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));

  const textPath = path.join(directory, "notes.txt");
  await fs.writeFile(textPath, "  First paragraph  \n\nSecond paragraph");
  assert.match(await extractText(textPath, ".txt"), /First paragraph[\s\S]*Second paragraph/);

  const emptyPath = path.join(directory, "empty.txt");
  await fs.writeFile(emptyPath, " \n ");
  await assert.rejects(() => extractText(emptyPath, ".txt"), /empty/);
});

test("extracts a valid PDF and rejects corrupted PDF content", async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "smartstudy-pdf-"));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));

  const pdfPath = path.join(directory, "notes.pdf");
  const fixturePath = path.resolve(__dirname, "../node_modules/pdf-parse/test/data/01-valid.pdf");
  await fs.copyFile(fixturePath, pdfPath);
  const extracted = await extractText(pdfPath, ".pdf");
  assert.equal(typeof extracted, "string");
  assert.ok(extracted.length > 0);

  const corruptedPath = path.join(directory, "corrupted.pdf");
  await fs.writeFile(corruptedPath, "%PDF-1.4\nthis is not a complete pdf");
  await assert.rejects(() => extractText(corruptedPath, ".pdf"));
});

test("extracts valid DOCX content and rejects invalid DOCX content", async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "smartstudy-docx-"));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));

  const JSZip = require("jszip");
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'
  );
  zip.folder("word").file(
    "document.xml",
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>DOCX study notes</w:t></w:r></w:p></w:body></w:document>'
  );
  const docxPath = path.join(directory, "notes.docx");
  await fs.writeFile(docxPath, await zip.generateAsync({ type: "nodebuffer" }));
  assert.match(await extractText(docxPath, ".docx"), /DOCX study notes/);

  const invalidPath = path.join(directory, "invalid.docx");
  await fs.writeFile(invalidPath, "not a zip archive");
  await assert.rejects(() => extractText(invalidPath, ".docx"), /valid DOCX/);
});
