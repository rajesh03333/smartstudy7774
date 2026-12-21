import axios from "axios";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FiFileText } from "react-icons/fi";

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
  const [questionCount, setQuestionCount] = useState(10);
  const [quizDifficulty, setQuizDifficulty] = useState("medium");
  const [quiz, setQuiz] = useState(null);
  const [quizAnswers, setQuizAnswers] = useState([]);
  const [quizIndex, setQuizIndex] = useState(0);
  const [quizResult, setQuizResult] = useState(null);
  const [quizHistory, setQuizHistory] = useState([]);
  const [isQuizLoading, setIsQuizLoading] = useState(false);
  const [quizStartedAt, setQuizStartedAt] = useState(null);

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
    setQuiz(null);
    setQuizAnswers([]);
    setQuizIndex(0);
    setQuizResult(null);
    setQuizHistory([]);
  };

  const generateQuiz = async () => {
    if (!selectedDocumentId || isQuizLoading) return;
    setIsQuizLoading(true);
    setError("");
    setQuiz(null);
    setQuizResult(null);
    try {
      const response = await axios.post(
        `${API_URL}/api/quizzes/generate`,
        {
          documentId: selectedDocumentId,
          numberOfQuestions: Number(questionCount),
          difficulty: quizDifficulty,
        },
        { headers: authHeaders() }
      );
      setQuiz(response.data.quiz);
      setQuizAnswers(Array(response.data.quiz.totalQuestions).fill(null));
      setQuizIndex(0);
      setQuizStartedAt(Date.now());
    } catch (requestError) {
      setError(requestError.response?.data?.error || "Could not generate the quiz");
    } finally {
      setIsQuizLoading(false);
    }
  };

  const fetchQuizHistory = async () => {
    setIsQuizLoading(true);
    setError("");
    try {
      const response = await axios.get(
        `${API_URL}/api/quizzes/history${selectedDocumentId ? `?documentId=${selectedDocumentId}` : ""}`,
        { headers: authHeaders() }
      );
      setQuizHistory(response.data.attempts || []);
    } catch (requestError) {
      setError(requestError.response?.data?.error || "Could not load quiz history");
    } finally {
      setIsQuizLoading(false);
    }
  };

  const submitQuiz = async () => {
    if (!quiz || isQuizLoading) return;
    if (!window.confirm("Submit this quiz now? You will not be able to change your answers afterward.")) return;
    setIsQuizLoading(true);
    setError("");
    try {
      const timeTaken = quizStartedAt
        ? Math.max(0, Math.round((Date.now() - quizStartedAt) / 1000))
        : null;
      const response = await axios.post(
        `${API_URL}/api/quizzes/${quiz.id}/submit`,
        { answers: quizAnswers, timeTaken },
        { headers: authHeaders() }
      );
      setQuizResult(response.data.result);
      await fetchQuizHistory();
    } catch (requestError) {
      setError(requestError.response?.data?.error || "Could not submit the quiz");
    } finally {
      setIsQuizLoading(false);
    }
  };

  const openAttempt = async (attemptId) => {
    setIsQuizLoading(true);
    setError("");
    try {
      const response = await axios.get(
        `${API_URL}/api/quizzes/attempts/${attemptId}`,
        { headers: authHeaders() }
      );
      setQuizResult(response.data.result);
    } catch (requestError) {
      setError(requestError.response?.data?.error || "Could not open quiz result");
    } finally {
      setIsQuizLoading(false);
    }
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
    <main className="app-page">
      <div className="mx-auto max-w-6xl">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-indigo-600">Notes & learning</p>
            <h1 className="page-heading">Your learning library</h1>
            <p className="page-description">Upload notes, get clear explanations, and turn documents into study material.</p>
          </div>
          <button
            type="button"
            className="ui-button ui-button-secondary"
            onClick={() => navigate(-1)}
          >
            Back
          </button>
        </header>

        {error && (
          <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            {error}
          </p>
        )}
        {uploadMessage && (
          <p role="status" className="mb-4 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800">
            {uploadMessage}
          </p>
        )}

        <section className="surface-card mb-6 p-5 sm:p-6">
          <div className="mb-4">
            <h2 className="text-lg font-semibold tracking-tight">Add a document</h2>
            <p className="mt-1 text-sm text-slate-500">PDF, DOCX, and TXT files up to 10 MB are supported.</p>
          </div>
          <div
            className="rounded-xl border-2 border-dashed border-indigo-200 bg-indigo-50/50 p-7 text-center"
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
            <p className="text-sm text-slate-700">
              Drag a file here, or{" "}
              <button
                type="button"
                className="font-semibold text-indigo-700 underline"
                onClick={() => inputRef.current?.click()}
                disabled={isUploading}
              >
                choose a file
              </button>
            </p>
            <p className="mt-2 text-xs text-slate-500">PDF, DOCX, or TXT · Maximum size 10 MB</p>
          </div>

          {selectedFile && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div>
                <p className="font-medium">{selectedFile.name}</p>
                <p className="text-sm text-gray-500">{formatSize(selectedFile.size)}</p>
              </div>
              <button
                type="button"
                disabled={isUploading}
                className="ui-button ui-button-primary disabled:cursor-not-allowed disabled:opacity-60"
                onClick={uploadDocument}
              >
                {isUploading ? `Uploading ${uploadProgress}%` : "Upload"}
              </button>
            </div>
          )}
        </section>

        {selectedDocumentId && (
          <section className="surface-card mb-6 p-5 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold tracking-tight">Learning tools</h2>
                <p className="mt-1 text-sm text-slate-500">Use summaries, quizzes, and Q&A with the selected document.</p>
              </div>
              <button
                type="button"
                className="text-sm font-medium text-indigo-700 hover:text-indigo-900"
                onClick={() => {
                  setSelectedDocumentId("");
                  setSummary("");
                  setImportantPoints(null);
                  setRagAnswer("");
                  setRagSources([]);
                  setQuiz(null);
                  setQuizAnswers([]);
                  setQuizIndex(0);
                  setQuizResult(null);
                  setQuizHistory([]);
                }}
              >
                Clear selection
              </button>
            </div>

            <div className="mt-5 rounded-xl border border-slate-200 p-4 sm:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-semibold">Quiz</h3>
                <button
                  type="button"
                  className="ui-button ui-button-secondary min-h-9 text-indigo-700"
                  disabled={isQuizLoading}
                  onClick={fetchQuizHistory}
                >
                  Attempt history
                </button>
              </div>

              <div className="flex flex-wrap items-end gap-3">
                <label className="text-sm text-gray-700">
                  Questions
                  <select
                    value={questionCount}
                    onChange={(event) => setQuestionCount(Number(event.target.value))}
                    className="mt-1 block rounded border px-3 py-2"
                  >
                    {[5, 10, 15, 20].map((count) => (
                      <option key={count} value={count}>{count}</option>
                    ))}
                  </select>
                </label>
                <label className="text-sm text-gray-700">
                  Difficulty
                  <select
                    value={quizDifficulty}
                    onChange={(event) => setQuizDifficulty(event.target.value)}
                    className="mt-1 block rounded border px-3 py-2"
                  >
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </select>
                </label>
                <button
                  type="button"
                  className="ui-button ui-button-primary disabled:opacity-60"
                  disabled={isQuizLoading}
                  onClick={generateQuiz}
                >
                  {isQuizLoading ? "Working..." : "Generate quiz"}
                </button>
              </div>

              {quiz && !quizResult && (
                <div className="mt-5 rounded-xl border border-indigo-100 bg-indigo-50/60 p-4">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <p className="text-sm font-medium">
                      Question {quizIndex + 1} of {quiz.totalQuestions}
                    </p>
                    <p className="text-xs text-gray-600">
                      {quizAnswers.filter((answer) => answer !== null).length} answered
                    </p>
                  </div>
                  <h4 className="font-semibold">{quiz.questions[quizIndex].question}</h4>
                  <div className="mt-3 grid gap-2">
                    {quiz.questions[quizIndex].options.map((option, optionIndex) => (
                      <label
                        key={`${quizIndex}-${optionIndex}`}
                        className={`cursor-pointer rounded border p-3 text-sm ${
                          quizAnswers[quizIndex] === optionIndex
                            ? "border-indigo-500 bg-indigo-50/50 ring-1 ring-indigo-200"
                            : "border-gray-200 bg-white hover:border-slate-300"
                        }`}
                      >
                        <input
                          type="radio"
                          name={`quiz-question-${quizIndex}`}
                          checked={quizAnswers[quizIndex] === optionIndex}
                          onChange={() => setQuizAnswers((current) => {
                            const next = [...current];
                            next[quizIndex] = optionIndex;
                            return next;
                          })}
                          className="mr-2"
                        />
                        {option}
                      </label>
                    ))}
                  </div>
                  <div className="mt-4 flex flex-wrap justify-between gap-2">
                    <button
                      type="button"
                      className="ui-button ui-button-secondary disabled:opacity-50"
                      disabled={quizIndex === 0}
                      onClick={() => setQuizIndex((current) => Math.max(0, current - 1))}
                    >
                      Previous
                    </button>
                    {quizIndex < quiz.totalQuestions - 1 ? (
                      <button
                        type="button"
                        className="ui-button ui-button-primary"
                        onClick={() => setQuizIndex((current) => current + 1)}
                      >
                        Next
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="ui-button border border-green-200 bg-green-50 text-green-800 disabled:opacity-60"
                        disabled={isQuizLoading}
                        onClick={submitQuiz}
                      >
                        Submit quiz
                      </button>
                    )}
                  </div>
                </div>
              )}

              {quizResult && (
                <div className="mt-5">
                  <div className="rounded-xl border border-green-200 bg-green-50 p-4">
                    <h4 className="text-lg font-semibold">
                      Score: {quizResult.score}/{quizResult.totalQuestions} ({quizResult.percentage}%)
                    </h4>
                    <p className="mt-1 text-sm text-gray-700">
                      {quizResult.correctAnswers} correct · {quizResult.incorrectAnswers} incorrect · {quizResult.unansweredQuestions} unanswered
                    </p>
                  </div>
                  <div className="mt-3 space-y-3">
                    {quizResult.review.map((item, index) => (
                      <div
                        key={`review-${index}`}
                        className={`rounded-lg border p-3 ${item.isCorrect ? "border-green-300" : "border-red-300"}`}
                      >
                        <p className="font-medium">{index + 1}. {item.question}</p>
                        <p className="mt-2 text-sm">
                          Your answer: {item.selectedAnswer === null ? "Unanswered" : item.options[item.selectedAnswer]}
                        </p>
                        <p className="text-sm">Correct answer: {item.options[item.correctAnswer]}</p>
                        <p className="mt-1 text-sm text-gray-700">{item.explanation}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {quizHistory.length > 0 && (
                <div className="mt-5">
                  <h4 className="mb-2 font-semibold">Attempt history</h4>
                  <div className="grid gap-2">
                    {quizHistory.map((attempt) => (
                      <button
                        type="button"
                        key={attempt.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-left transition hover:border-indigo-200 hover:bg-slate-50"
                        onClick={() => openAttempt(attempt.id)}
                      >
                        <span>
                          <span className="font-medium">{attempt.quizTitle}</span>
                          <span className="block text-xs text-gray-500">
                            {formatDate(attempt.submittedAt)}
                          </span>
                        </span>
                        <span className="font-semibold text-indigo-700">
                          {attempt.score}/{attempt.totalQuestions} ({attempt.percentage}%)
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-lg border p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-semibold">Summary</h3>
                  <button
                    type="button"
                    className="ui-button ui-button-primary min-h-9"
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
                    className="ui-button ui-button-primary min-h-9"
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
                                {item.chunkIndex !== null && item.chunkIndex !== undefined
                                  ? ` [chunk ${item.chunkIndex}]`
                                  : ""}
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

            <div className="mt-4 rounded-xl border border-slate-200 p-4">
              <h3 className="mb-3 font-semibold">Ask about this note</h3>
              <div className="flex flex-col gap-3 sm:flex-row">
                <input
                  type="text"
                  value={ragQuestion}
                  maxLength={2000}
                  onChange={(event) => setRagQuestion(event.target.value)}
                  placeholder="Ask a question about the selected note"
                  className="min-w-0 flex-1 rounded-lg border px-3 py-2"
                />
                <button
                  type="button"
                  className="ui-button ui-button-primary disabled:opacity-60"
                  disabled={isAiLoading || !ragQuestion.trim()}
                  onClick={askAboutNotes}
                >
                  Ask
                </button>
              </div>

              {ragAnswer && (
                <div className="mt-4 rounded-xl bg-slate-50 p-4">
                  <p className="whitespace-pre-wrap text-sm leading-7 text-slate-700">{ragAnswer}</p>
                  {ragSources.length > 0 && (
                    <div className="mt-4 rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-600">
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

        <section className="surface-card p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Uploaded documents</h2>
            <button type="button" className="text-sm font-medium text-indigo-700 hover:text-indigo-900" onClick={fetchDocuments}>
              Refresh
            </button>
          </div>

          {isLoading && <p role="status" className="py-6 text-gray-600">Loading documents...</p>}
          {!isLoading && documents.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center">
              <FiFileText className="mx-auto mb-3 text-2xl text-slate-400" aria-hidden="true" />
              <p className="font-medium text-slate-700">No documents yet</p>
              <p className="mt-1 text-sm text-slate-500">Upload your first note to start learning from it.</p>
            </div>
          )}

          <div className="grid gap-4">
            {documents.map((documentItem) => (
              <article key={documentItem.id} className="rounded-xl border border-slate-200 p-4 transition hover:border-slate-300">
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
                  <div className="flex flex-wrap gap-2">
                    {documentItem.extractionStatus === "completed" &&
                      documentItem.ragStatus !== "ready" && (
                        <button
                          type="button"
                          className="ui-button border border-amber-200 bg-amber-50 text-amber-800 disabled:opacity-60"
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
                          ? "border border-indigo-600 bg-indigo-600 text-white"
                          : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                      onClick={() => selectDocument(documentItem)}
                    >
                      {selectedDocumentId === documentItem.id ? "Selected" : "Use note"}
                    </button>
                    <button
                      type="button"
                      className="ui-button ui-button-secondary"
                      onClick={() => openPreview(documentItem.id)}
                    >
                      View text
                    </button>
                    <button
                      type="button"
                      className="ui-button border border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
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
