import { useCallback, useEffect, useState } from "react";
import { Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { AlertCircle, CheckCircle2, Files, Plus, Search, X } from "lucide-react";
import Sidebar from "./components/Sidebar";
import Navbar from "./components/Navbar";
import Dashboard from "./components/Dashboard";
import ChatWindow from "./components/ChatWindow";
import DocumentCard from "./components/DocumentCard";
import EmptyState from "./components/EmptyState";
import LoadingIndicator from "./components/LoadingIndicator";
import { api, getErrorMessage } from "./services/api";

export default function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const [documents, setDocuments] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  const notify = useCallback((message, type = "success") => {
    setToast({ message, type });
    window.setTimeout(() => setToast(null), 4200);
  }, []);

  const loadDocuments = useCallback(async () => {
    const { data } = await api.get("/documents");
    setDocuments(data);
  }, []);

  const loadConversations = useCallback(async () => {
    const { data } = await api.get("/conversations");
    setConversations(data);
  }, []);

  useEffect(() => {
    Promise.all([loadDocuments(), loadConversations()])
      .catch((error) => notify(getErrorMessage(error), "error"))
      .finally(() => setLoading(false));
  }, [loadDocuments, loadConversations, notify]);

  useEffect(() => {
    if (!searchOpen) return undefined;
    function onKey(event) { if (event.key === "Escape") setSearchOpen(false); }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [searchOpen]);

  useEffect(() => {
    if (location.pathname === "/history") loadConversations().catch((error) => notify(getErrorMessage(error), "error"));
  }, [location.pathname, loadConversations, notify]);

  useEffect(() => {
    function onShortcut(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
    }
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, []);

  async function handleDelete(document) {
    if (!window.confirm(`Delete "${document.original_filename}" and its indexed content? This cannot be undone.`)) return;
    try {
      await api.delete(`/documents/${document.id}`);
      setDocuments((items) => items.filter((item) => item.id !== document.id));
      notify("Document and its vectors were deleted.", "success");
    } catch (error) { notify(getErrorMessage(error), "error"); }
  }

  function openDocument(document) {
    navigate("/chat", { state: { documentIds: [document.id] } });
  }

  function searchResults() {
    const value = searchTerm.toLowerCase().trim();
    return value ? documents.filter((document) => document.original_filename.toLowerCase().includes(value)) : documents.slice(0, 5);
  }

  return (
    <div className="app-shell">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} documentCount={documents.length} />
      <div className="app-main">
        <Navbar path={location.pathname} onMenu={() => setSidebarOpen(true)} onSearch={() => setSearchOpen(true)} />
        {loading ? <main className="page-loading"><LoadingIndicator label="Connecting to your workspace…" /></main> : (
          <Routes>
            <Route path="/" element={<Dashboard documents={documents} onUploaded={(document) => setDocuments((items) => [document, ...items])} onDelete={handleDelete} notify={notify} onOpenDocument={openDocument} />} />
            <Route path="/documents" element={<main className="page-content library-page"><div className="library-heading"><div><span className="section-kicker">DOCUMENT LIBRARY</span><h1>Your documents <span>{documents.length.toString().padStart(2, "0")}</span></h1><p>PDFs indexed in your private research workspace.</p></div><button className="button button-primary" onClick={() => navigate("/") }><Plus size={16} /> Add a document</button></div>{documents.length ? <div className="document-grid">{documents.map((document) => <DocumentCard key={document.id} document={document} onOpen={openDocument} onDelete={handleDelete} />)}</div> : <EmptyState title="No documents yet" description="Upload a PDF to start asking questions and tracing answers back to their sources." action={<button className="button button-primary" onClick={() => navigate("/")}>Go to dashboard</button>} />}</main>} />
            <Route path="/chat" element={<ChatWindow key={`${location.key}-${location.state?.conversationId || "new"}`} documents={documents} notify={notify} conversationId={location.state?.conversationId} initialDocIds={location.state?.documentIds} initialQuestion={location.state?.question} onNewChat={() => navigate("/chat", { state: { documentIds: location.state?.documentIds } })} />} />
            <Route path="/history" element={<main className="page-content history-page"><div className="library-heading"><div><span className="section-kicker">YOUR RESEARCH TRAIL</span><h1>Chat history <span>{conversations.length.toString().padStart(2, "0")}</span></h1><p>Continue a conversation right where you left off.</p></div><button className="button button-primary" onClick={() => navigate("/chat")}><Plus size={16} /> New conversation</button></div>{conversations.length ? <div className="history-list">{conversations.map((conversation) => <button key={conversation.id} className="history-item" onClick={() => navigate("/chat", { state: { conversationId: conversation.id } })}><span className="history-icon"><Files size={17} /></span><span className="history-copy"><strong>{conversation.title}</strong><small>{conversation.message_count} messages · {new Date(conversation.updated_at).toLocaleString()}</small></span><span className="history-doc-count">{conversation.document_count} docs</span></button>)}</div> : <EmptyState title="No conversations, yet" description="Start a conversation with your documents and it will be saved here." action={<button className="button button-primary" onClick={() => navigate("/chat")}>Start a conversation</button>} />}</main>} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<main className="page-content"><EmptyState title="Page not found" description="This workspace page doesn't exist." action={<button className="button button-primary" onClick={() => navigate("/")}>Back to dashboard</button>} /></main>} />
          </Routes>
        )}
      </div>
      {toast && <div className={`toast toast-${toast.type}`} role="status">{toast.type === "error" ? <AlertCircle size={17} /> : <CheckCircle2 size={17} />}{toast.message}<button className="icon-button" aria-label="Dismiss notification" onClick={() => setToast(null)}><X size={15} /></button></div>}
      {searchOpen && <div className="search-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setSearchOpen(false); }}><div className="search-modal"><div className="search-input-wrap"><Search size={18} /><input autoFocus placeholder="Search your documents…" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} /><kbd>ESC</kbd></div><div className="search-results">{searchResults().length ? searchResults().map((document) => <button key={document.id} onClick={() => { setSearchOpen(false); openDocument(document); }}><Files size={16} /><span>{document.original_filename}</span><small>{document.page_count} pages</small></button>) : <p>No matching documents in your library.</p>}</div></div></div>}
    </div>
  );
}

function SettingsPage() {
  const [health, setHealth] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api.get("/health").then(({ data }) => setHealth(data)).catch((failure) => setError(getErrorMessage(failure)));
  }, []);
  return       <main className="page-content settings-page"><div className="library-heading"><div><span className="section-kicker">WORKSPACE PREFERENCES</span><h1>Settings</h1><p>Local processing, model connection and document limits.</p></div></div><div className="settings-card"><h2>AI & processing</h2><p>For chat, the backend sends only retrieved excerpts and recent conversation text to Gemini. Your Gemini credentials are never sent to this browser.</p>{error ? <div className="settings-error"><AlertCircle size={16} /> {error}</div> : !health ? <LoadingIndicator label="Checking backend…" /> : <div className="settings-rows"><div><span>API status</span><strong><i className="online-dot" /> Connected</strong></div><div><span>Gemini API key</span><strong className={health.gemini_configured ? "status-good" : "status-missing"}>{health.gemini_configured ? "Configured" : "Not configured"}</strong></div><div><span>Gemini model</span><strong>{health.gemini_model}</strong></div><div><span>OCR engine</span><strong className={health.ocr_available ? "status-good" : "status-missing"}>{health.ocr_available ? "Tesseract available" : "Tesseract not installed"}</strong></div><div><span>Upload limits</span><strong>{health.max_file_size_mb} MB · {health.max_pages} pages</strong></div></div>}{!health?.gemini_configured && <p className="settings-hint">Add GEMINI_API_KEY to backend/.env and restart the API to enable grounded AI answers.</p>}{!health?.ocr_available && <p className="settings-hint">Install Tesseract OCR and set TESSERACT_CMD if it is not on your Windows PATH. Text PDFs still work without OCR.</p>}</div><div className="settings-card"><h2>Data & privacy</h2><p>PDFs, extracted text and vector indexes are stored locally. Chat messages and source excerpts are saved in SQLite. Delete a document from the library to remove its uploaded file and vectors.</p></div></main>;
}
