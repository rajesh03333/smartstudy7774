import axios from "axios";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

const API_URL = "http://localhost:5000";
const supportedTypes = ".pdf,.docx,.txt";
const authHeaders = () => ({
  Authorization: `Bearer ${localStorage.getItem("token")}`,
});

const formatSize = (bytes) => {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
};

const formatDate = (value) => {
  if (!value) return "—";
  return new Date(value).toLocaleString();
};

const Documents = () => {
  const navigate = useNavigate();
  const inputRef = useRef(null);
  const [documents, setDocuments] = useState([]);
  const [selectedFile, setSelectedFile] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState("");
  const [uploadMessage, setUploadMessage] = useState("");
  const [preview, setPreview] = useState(null);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);
  const [selectedDocumentId, setSelectedDocumentId] = useState("");
  const [summary, setSummary] = useState("");
  const [importantPoints, setImportantPoints] = useState(null);
  const [ragQuestion, setRagQuestion] = useState("");
  const [ragAnswer, setRagAnswer] = useState("");
  const [ragSources, setRagSources] = useState([]);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [processingDocumentId, setProcessingDocumentId] = useState("");

  const fetchDocuments = useCallback(async () => {
    setIsLoading(true);
    setError("");
    try {
      const response = await axios.get(`${API_URL}/api/documents`, {
        headers: authHeaders(),
      });
      setDocuments(response.data.documents || []);
    } catch (requestError) {
      setError(requestError.response?.data?.error || "Could not load documents");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  const selectFile = (file) => {
    setUploadMessage("");
    setError("");
    setSelectedFile(file || null);
  };

  const handleDrop = (event) => {
    event.preventDefault();
    if (isUploading) return;
    selectFile(event.dataTransfer.files?.[0] || null);
  };

  const uploadDocument = async () => {
    if (!selectedFile || isUploading) return;
    setIsUploading(true);
    setUploadProgress(0);
    setError("");
    setUploadMessage("");

    const formData = new FormData();
    formData.append("file", selectedFile);

    try {
      const response = await axios.post(`${API_URL}/api/documents/upload`, formData, {
        headers: authHeaders(),
        onUploadProgress: (progressEvent) => {
          if (!progressEvent.total) return;
          setUploadProgress(Math.round((progressEvent.loaded * 100) / progressEvent.total));
        },
      });
      setUploadMessage(
        response.data.document.ragStatus === "ready"
          ? "Document uploaded, extracted, and indexed successfully."
          : response.data.document.extractionStatus === "completed"
            ? "Text extracted, but note indexing failed. Use Retry indexing below."
            : "Document uploaded, but text extraction needs attention."
      );
      setSelectedFile(null);
      if (inputRef.current) inputRef.current.value = "";
      await fetchDocuments();
    } catch (uploadError) {
      if (uploadError.response?.status === 422 && uploadError.response.data.document) {
        setUploadMessage("Document uploaded, but text extraction failed.");
        setSelectedFile(null);
        if (inputRef.current) inputRef.current.value = "";
        await fetchDocuments();
      } else {
        setError(uploadError.response?.data?.error || "The document could not be uploaded");
      }
    } finally {
      setIsUploading(false);
    }
  };

  const openPreview = async (documentId) => {
    setIsPreviewLoading(true);
    setPreview(null);
    try {
      const response = await axios.get(`${API_URL}/api/documents/${documentId}/text`, {
        headers: authHeaders(),
      });
      setPreview(response.data.document);
    } catch (requestError) {
      setPreview({
        originalName: "Document",
        extractionStatus: "failed",
        extractionError: requestError.response?.data?.error || "Could not load document text",
        text: "",
      });
    } finally {
      setIsPreviewLoading(false);
    }
  };

  const deleteDocument = async (documentItem) => {
    if (!window.confirm(`Delete "${documentItem.originalName}"?`)) return;
    setError("");
    try {
      await axios.delete(`${API_URL}/api/documents/${documentItem.id}`, {
        headers: authHeaders(),
      });
      await fetchDocuments();
      if (preview?.id === documentItem.id) setPreview(null);
    } catch (requestError) {
      setError(requestError.response?.data?.error || "Could not delete the document");
    }
  };

  const selectDocument = (documentItem) => {
    setSelectedDocumentId(documentItem.id);
    setSummary(documentItem.summary || "");
    setImportantPoints(null);
    setRagAnswer("");
    setRagSources([]);
  };

  const generateSummary = async (refresh = false) => {
    if (!selectedDocumentId) return;
    setIsAiLoading(true);
    setError("");
    try {
      const response = await axios.post(
        `${API_URL}/api/documents/${selectedDocumentId}/summary${refresh ? "?refresh=true" : ""}`,
        {},
        { headers: authHeaders() }
      );
      setSummary(response.data.summary);
      await fetchDocuments();
    } catch (requestError) {
      setError(requestError.response?.data?.error || "Could not generate the summary");
    } finally {
      setIsAiLoading(false);
    }
  };

  const generateImportantPoints = async (refresh = false) => {
    if (!selectedDocumentId) return;
    setIsAiLoading(true);
    setError("");
    try {
      const response = await axios.post(
        `${API_URL}/api/documents/${selectedDocumentId}/important-points${refresh ? "?refresh=true" : ""}`,
        {},
        { headers: authHeaders() }
      );
      setImportantPoints(response.data.importantPoints);
    } catch (requestError) {
      setError(requestError.response?.data?.error || "Could not extract important points");
    } finally {
      setIsAiLoading(false);
    }
  };

  const askAboutNotes = async () => {
    if (!selectedDocumentId || !ragQuestion.trim() || isAiLoading) return;
    setIsAiLoading(true);
    setError("");
    setRagAnswer("");
    setRagSources([]);
    try {
      const response = await axios.post(
        `${API_URL}/api/rag/ask`,
        { documentIds: [selectedDocumentId], question: ragQuestion.trim() },
        { headers: authHeaders() }
      );
      setRagAnswer(response.data.answer);
      setRagSources(response.data.sources || []);
    } catch (requestError) {
      setError(requestError.response?.data?.error || "Could not answer the question");
    } finally {
      setIsAiLoading(false);
    }
  };

  const retryDocumentProcessing = async (documentItem) => {
    setProcessingDocumentId(documentItem.id);
    setError("");
    try {
      const response = await axios.post(
        `${API_URL}/api/documents/${documentItem.id}/process`,
        {},
        { headers: authHeaders() }
      );
      setDocuments((current) => current.map((item) =>
        item.id === documentItem.id ? response.data.document : item
      ));
      if (selectedDocumentId === documentItem.id) {
        setUploadMessage("Note indexed successfully. You can ask questions now.");
      }
    } catch (requestError) {
      const returnedDocument = requestError.response?.data?.document;
      if (returnedDocument) {
        setDocuments((current) => current.map((item) =>
          item.id === documentItem.id ? returnedDocument : item
        ));
      }
      setError(requestError.response?.data?.error || "Could not index this document");
    } finally {
      setProcessingDocumentId("");
    }
  };

  return (
    <main className="min-h-screen bg-gradient-to-br from-indigo-100 via-pink-50 to-yellow-100 p-4 sm:p-6">
      <div className="mx-auto max-w-6xl">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold">Notes & Documents</h1>
            <p className="mt-1 text-gray-600">Upload private documents and inspect extracted text.</p>
          </div>
          <button
            type="button"
            className="rounded border border-gray-500 px-4 py-2"
            onClick={() => navigate(-1)}
          >
            Back
          </button>
        </header>

        {error && (
          <p role="alert" className="mb-4 rounded-lg bg-red-100 p-4 text-red-800">
            {error}
          </p>
        )}
        {uploadMessage && (
          <p role="status" className="mb-4 rounded-lg bg-green-100 p-4 text-green-800">
            {uploadMessage}
          </p>
        )}

        <section className="mb-6 rounded-xl bg-white p-5 shadow">
          <h2 className="mb-3 text-lg font-semibold">Upload document</h2>
          <div
            className="rounded-xl border-2 border-dashed border-indigo-300 bg-indigo-50 p-6 text-center"
            onDragOver={(event) => event.preventDefault()}
            onDrop={handleDrop}
          >
            <input
              ref={inputRef}
              type="file"
              accept={supportedTypes}
              className="hidden"
              disabled={isUploading}
              onChange={(event) => selectFile(event.target.files?.[0] || null)}
            />
            <p className="text-sm text-gray-700">
              Drag and drop a PDF, DOCX, or TXT file, or{" "}
              <button
                type="button"
                className="font-semibold text-indigo-700 underline"
                onClick={() => inputRef.current?.click()}
                disabled={isUploading}
              >
                choose a file
              </button>
            </p>
            <p className="mt-2 text-xs text-gray-500">Maximum file size: 10 MB</p>
          </div>

          {selectedFile && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
              <div>
                <p className="font-medium">{selectedFile.name}</p>
                <p className="text-sm text-gray-500">{formatSize(selectedFile.size)}</p>
              </div>
              <button
                type="button"
                disabled={isUploading}
                className="rounded bg-indigo-600 px-4 py-2 text-white disabled:cursor-not-allowed disabled:opacity-60"
                onClick={uploadDocument}
              >
                {isUploading ? `Uploading ${uploadProgress}%` : "Upload"}
              </button>
            </div>
          )}
        </section>

        {selectedDocumentId && (
          <section className="mb-6 rounded-xl bg-white p-5 shadow">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">Selected note learning tools</h2>
              <button
                type="button"
                className="text-sm text-indigo-700"
                onClick={() => {
                  setSelectedDocumentId("");
                  setSummary("");
                  setImportantPoints(null);
                  setRagAnswer("");
                  setRagSources([]);
                }}
              >
                Clear selection
              </button>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-lg border p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-semibold">Summary</h3>
                  <button
                    type="button"
                    className="rounded bg-indigo-600 px-3 py-1.5 text-sm text-white"
                    disabled={isAiLoading}
                    onClick={() => generateSummary(Boolean(summary))}
                  >
                    {summary ? "Regenerate" : "Generate"}
                  </button>
                </div>
                {isAiLoading && <p role="status" className="text-sm text-gray-600">Working...</p>}
                {!isAiLoading && (summary
                  ? <p className="whitespace-pre-wrap text-sm leading-6">{summary}</p>
                  : <p className="text-sm text-gray-500">No summary generated yet.</p>)}
              </div>

              <div className="rounded-lg border p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-semibold">Important points</h3>
                  <button
                    type="button"
                    className="rounded bg-indigo-600 px-3 py-1.5 text-sm text-white"
                    disabled={isAiLoading}
                    onClick={() => generateImportantPoints(Boolean(importantPoints))}
                  >
                    {importantPoints ? "Regenerate" : "Extract"}
                  </button>
                </div>
                {importantPoints ? (
                  <div className="space-y-3 text-sm">
                    {Object.entries(importantPoints).map(([key, items]) => (
                      items.length > 0 && (
                        <div key={key}>
                          <h4 className="font-medium capitalize">
                            {key.replace(/([A-Z])/g, " $1")}
                          </h4>
                          <ul className="mt-1 list-disc pl-5">
                            {items.map((item, index) => (
                              <li key={`${key}-${index}`}>
                                {item.text}
                                {item.pageNumber ? ` (page ${item.pageNumber})` : ""}
                                {item.chunkIndex !== null ? ` [chunk ${item.chunkIndex}]` : ""}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-gray-500">No important points extracted yet.</p>
                )}
              </div>
            </div>

            <div className="mt-4 rounded-lg border p-4">
              <h3 className="mb-3 font-semibold">Ask about this note</h3>
              <div className="flex flex-col gap-3 sm:flex-row">
                <input
                  type="text"
                  value={ragQuestion}
                  maxLength={2000}
                  onChange={(event) => setRagQuestion(event.target.value)}
                  placeholder="Ask a question about the selected note"
                  className="flex-1 rounded-lg border px-3 py-2"
                />
                <button
                  type="button"
                  className="rounded bg-indigo-600 px-4 py-2 text-white disabled:opacity-60"
                  disabled={isAiLoading || !ragQuestion.trim()}
                  onClick={askAboutNotes}
                >
                  Ask
                </button>
              </div>

              {ragAnswer && (
                <div className="mt-4">
                  <p className="whitespace-pre-wrap text-sm leading-6">{ragAnswer}</p>
                  {ragSources.length > 0 && (
                    <div className="mt-3 rounded bg-gray-50 p-3 text-xs text-gray-600">
                      <p className="mb-1 font-semibold">Sources</p>
                      {ragSources.map((source, index) => (
                        <p key={`${source.documentId}-${source.chunkIndex}-${index}`}>
                          {source.documentTitle}
                          {source.pageNumber
                            ? ` — page ${source.pageNumber}`
                            : source.pageStart
                              ? ` — pages ${source.pageStart}-${source.pageEnd || source.pageStart}`
                              : ""}
                          {` — chunk ${source.chunkIndex}`}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        )}

        <section className="rounded-xl bg-white p-5 shadow">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Uploaded documents</h2>
            <button type="button" className="text-sm text-indigo-700" onClick={fetchDocuments}>
              Refresh
            </button>
          </div>

          {isLoading && <p role="status" className="py-6 text-gray-600">Loading documents...</p>}
          {!isLoading && documents.length === 0 && (
            <p className="py-8 text-center text-gray-600">No documents uploaded yet.</p>
          )}

          <div className="grid gap-4">
            {documents.map((documentItem) => (
              <article key={documentItem.id} className="rounded-lg border p-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h3 className="break-words font-semibold">{documentItem.originalName}</h3>
                    <p className="mt-1 text-sm text-gray-500">
                      {documentItem.mimeType} · {formatSize(documentItem.fileSize)}
                    </p>
                    <p className="mt-1 text-sm text-gray-500">
                      Uploaded {formatDate(documentItem.createdAt)}
                    </p>
                    <p className={`mt-2 text-sm font-medium ${
                      documentItem.extractionStatus === "completed"
                        ? "text-green-700"
                        : documentItem.extractionStatus === "failed"
                          ? "text-red-700"
                          : "text-yellow-700"
                    }`}>
                      Extraction: {documentItem.extractionStatus}
                    </p>
                    <p className={`mt-1 text-sm font-medium ${
                      documentItem.ragStatus === "ready"
                        ? "text-green-700"
                        : documentItem.ragStatus === "failed"
                          ? "text-red-700"
                          : "text-yellow-700"
                    }`}>
                      Note indexing: {documentItem.ragStatus || "pending"}
                    </p>
                    {documentItem.ragStatus === "failed" && documentItem.ragError && (
                      <p className="mt-1 text-sm text-red-700">{documentItem.ragError}</p>
                    )}
                    {documentItem.extractionStatus === "failed" && documentItem.extractionError && (
                      <p className="mt-1 text-sm text-red-700">{documentItem.extractionError}</p>
                    )}
                  </div>
                  <div className="flex gap-2">
                    {documentItem.extractionStatus === "completed" &&
                      documentItem.ragStatus !== "ready" && (
                        <button
                          type="button"
                          className="rounded bg-amber-600 px-3 py-2 text-sm text-white disabled:opacity-60"
                          disabled={processingDocumentId === documentItem.id}
                          onClick={() => retryDocumentProcessing(documentItem)}
                        >
                          {processingDocumentId === documentItem.id ? "Indexing..." : "Retry indexing"}
                        </button>
                      )}
                    <button
                      type="button"
                      className={`rounded px-3 py-2 text-sm ${
                        selectedDocumentId === documentItem.id
                          ? "bg-emerald-700 text-white"
                          : "bg-emerald-100 text-emerald-800"
                      }`}
                      onClick={() => selectDocument(documentItem)}
                    >
                      {selectedDocumentId === documentItem.id ? "Selected" : "Use note"}
                    </button>
                    <button
                      type="button"
                      className="rounded bg-indigo-600 px-3 py-2 text-sm text-white"
                      onClick={() => openPreview(documentItem.id)}
                    >
                      View text
                    </button>
                    <button
                      type="button"
                      className="rounded bg-red-600 px-3 py-2 text-sm text-white"
                      onClick={() => deleteDocument(documentItem)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>

      {(preview || isPreviewLoading) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[85vh] w-full max-w-3xl overflow-hidden rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b px-5 py-4">
              <h2 className="font-semibold">{preview?.originalName || "Loading document..."}</h2>
              <button type="button" className="text-2xl leading-none" onClick={() => setPreview(null)}>
                ×
              </button>
            </div>
            <div className="max-h-[70vh] overflow-y-auto p-5">
              {isPreviewLoading && <p role="status">Loading extracted text...</p>}
              {!isPreviewLoading && preview?.extractionStatus !== "completed" && (
                <p className="text-red-700">
                  {preview?.extractionError || "No extracted text is available."}
                </p>
              )}
              {!isPreviewLoading && preview?.extractionStatus === "completed" && (
                <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-6">
                  {preview.text || "No extracted text is available."}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
};

export default Documents;
