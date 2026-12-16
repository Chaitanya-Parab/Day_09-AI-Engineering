import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Check, ChevronDown, FileText, PanelRight, Plus, Sparkles } from "lucide-react";
import { api, getErrorMessage } from "../services/api";
import MessageBubble from "./MessageBubble";
import SourceCard from "./SourceCard";
import EmptyState from "./EmptyState";

const PDFViewer = lazy(() => import("./PDFViewer"));

const suggestions = [
  { title: "Give me the big picture", prompt: "Summarize the key ideas across my selected documents." },
  { title: "Find the evidence", prompt: "What evidence supports the main conclusions in these documents?" },
  { title: "Connect the dots", prompt: "What themes or connections appear across these documents?" },
];

export default function ChatWindow({ documents, notify, conversationId, initialDocIds, initialQuestion, onNewChat }) {
  const [selectedIds, setSelectedIds] = useState(initialDocIds?.length ? initialDocIds : documents.filter((document) => document.status === "processed").map((document) => document.id));
  const [messages, setMessages] = useState([]);
  const [conversation, setConversation] = useState(conversationId || null);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [activeSource, setActiveSource] = useState(null);
  const [showSources, setShowSources] = useState(true);
  const [documentMenuOpen, setDocumentMenuOpen] = useState(false);
  const [error, setError] = useState("");
  const [showScrollToLatest, setShowScrollToLatest] = useState(false);
  const conversationScrollRef = useRef(null);
  const shouldAutoScrollRef = useRef(true);
  const selectedDocuments = documents.filter((document) => selectedIds.includes(document.id));
  const latestSources = [...messages].reverse().find((message) => message.role === "assistant" && message.sources?.length)?.sources || [];

  useEffect(() => {
    let active = true;
    setConversation(conversationId || null);
    setMessages([]);
    setError("");
    setQuestion(initialQuestion || "");
    if (conversationId) {
      api.get(`/conversations/${conversationId}`).then(({ data }) => {
        if (active) {
          setMessages(data.messages || []);
          if (data.document_ids?.length) setSelectedIds(data.document_ids);
        }
      }).catch((failure) => { if (active) setError(getErrorMessage(failure)); });
    } else {
      setSelectedIds(initialDocIds?.length ? initialDocIds : documents.filter((document) => document.status === "processed").map((document) => document.id));
    }
    return () => { active = false; };
  }, [conversationId, initialDocIds]);

  useLayoutEffect(() => {
    const scrollContainer = conversationScrollRef.current;
    if (!scrollContainer || !shouldAutoScrollRef.current) return undefined;
    const frame = window.requestAnimationFrame(() => {
      scrollContainer.scrollTo({ top: scrollContainer.scrollHeight, behavior: "smooth" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [messages, busy, error]);

  function handleConversationScroll() {
    const container = conversationScrollRef.current;
    if (!container) return;
    const atLatest = container.scrollHeight - container.scrollTop - container.clientHeight < 48;
    shouldAutoScrollRef.current = atLatest;
    setShowScrollToLatest(!atLatest);
  }

  function scrollToLatest() {
    const container = conversationScrollRef.current;
    if (!container) return;
    shouldAutoScrollRef.current = true;
    setShowScrollToLatest(false);
    container.scrollTo({ top: container.scrollHeight, behavior: "smooth" });
  }

  function toggleDocument(id) {
    setSelectedIds((ids) => ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]);
  }

  async function sendMessage(text = question) {
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    if (!selectedIds.length) {
      notify("Select at least one ready document before asking a question.", "error");
      return;
    }
    setError("");
    setQuestion("");
    setBusy(true);
    const optimistic = { role: "user", content: trimmed, created_at: new Date().toISOString() };
    setMessages((items) => [...items, optimistic]);
    try {
      const { data } = await api.post("/chat", { question: trimmed, document_ids: selectedIds, conversation_id: conversation });
      setConversation(data.conversation_id);
      setMessages((items) => [...items, { role: "assistant", content: data.answer, sources: data.sources, created_at: data.created_at }]);
    } catch (failure) {
      setMessages((items) => items.filter((item) => item !== optimistic));
      setQuestion(trimmed);
      setError(getErrorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  function openSource(source) {
    const doc = documents.find((document) => document.id === source.document_id);
    if (doc) setActiveSource({ document: doc, page: source.page_number });
    else notify("This source document is no longer in your library.", "error");
  }

  return (
    <div className={`chat-layout ${activeSource ? "chat-with-pdf" : ""} ${showSources ? "" : "no-evidence"}`}>
      <section className="conversation-panel">
        <div className="chat-toolbar">
          <div className="chat-doc-select">
            <button type="button" className="document-select-button" aria-expanded={documentMenuOpen} onClick={() => setDocumentMenuOpen((open) => !open)}>
              <span className="select-leading"><FileText size={15} /></span>
              <span className="selected-doc-chips">
                {selectedDocuments.length ? selectedDocuments.slice(0, 2).map((document) => <span className="selected-doc-chip" key={document.id}>{document.original_filename}</span>) : <span className="select-placeholder">Choose documents to chat with</span>}
                {selectedDocuments.length > 2 && <span className="selected-doc-chip">+{selectedDocuments.length - 2}</span>}
              </span>
              <ChevronDown size={15} />
            </button>
            <div className={`document-menu ${documentMenuOpen ? "document-menu-open" : ""}`}>
              {documents.filter((document) => document.status === "processed").map((document) => (
                <button key={document.id} role="option" aria-selected={selectedIds.includes(document.id)} onClick={() => toggleDocument(document.id)}><span className={`check-box ${selectedIds.includes(document.id) ? "checked" : ""}`}>{selectedIds.includes(document.id) && <Check size={12} />}</span><FileText size={14} /><span>{document.original_filename}</span></button>
              ))}
              {!documents.some((document) => document.status === "processed") && <span className="menu-empty">Upload a PDF to get started</span>}
            </div>
          </div>
          <div className="chat-toolbar-actions">
            <span className="privacy-label"><span className="online-dot" /> PRIVATE WORKSPACE</span>
            <button className="button button-quiet" onClick={onNewChat}><Plus size={15} /> New chat</button>
            <button className={`icon-button ${showSources ? "toggled" : ""}`} onClick={() => setShowSources((visible) => !visible)} aria-label="Toggle source panel"><PanelRight size={17} /></button>
          </div>
        </div>

        <div ref={conversationScrollRef} className="conversation-scroll" onScroll={handleConversationScroll}>
          {messages.length === 0 ? (
            <div className="chat-welcome">
              <span className="chat-welcome-icon"><Sparkles size={20} /></span>
              <span className="section-kicker">YOUR AI RESEARCH PARTNER</span>
              <h2>What would you like<br />to <span>understand?</span></h2>
              <p>Answers come only from the documents you select. Every claim links back to its source page.</p>
              {selectedDocuments.length === 0 ? (
                <EmptyState title="Choose your source material" description={documents.length ? "Use the document selector above to choose one or more processed PDFs." : "Upload a PDF from the dashboard, then come back to start asking questions."} />
              ) : (
                <div className="suggestion-grid">{suggestions.map((item) => <button key={item.title} className="suggestion-card" onClick={() => sendMessage(item.prompt)}><span>{item.title}</span><small>{item.prompt}</small><ArrowUp size={14} /></button>)}</div>
              )}
            </div>
          ) : <div className="message-list">{messages.map((message, index) => <MessageBubble key={`${message.id || message.created_at}-${index}`} message={message} onSourceClick={openSource} />)}</div>}
          {busy && <div className="typing-indicator"><span className="message-avatar avatar-ai"><Sparkles size={16} /></span><span className="typing-dots"><i /><i /><i /></span><small>Reading your sources…</small></div>}
          {error && <div className="chat-error" role="alert">{error}</div>}
          {showScrollToLatest && messages.length > 0 && <button className="scroll-to-latest" onClick={scrollToLatest}><ArrowDown size={14} /> Latest message</button>}
        </div>

        <form className="composer" onSubmit={(event) => { event.preventDefault(); sendMessage(); }}>
          <textarea value={question} onChange={(event) => setQuestion(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); sendMessage(); } }} placeholder="Ask a question about your selected documents…" rows={1} aria-label="Ask about your documents" />
          <div className="composer-footer"><span>Answers are grounded in your selected PDFs <i /> Enter to send</span><button className="send-button" type="submit" disabled={!question.trim() || busy}><ArrowUp size={17} /></button></div>
        </form>
      </section>

      {showSources && <aside className="evidence-panel">
        {activeSource ? <Suspense fallback={<div className="pdf-placeholder">Loading PDF reader…</div>}><PDFViewer document={activeSource.document} page={activeSource.page} onClose={() => setActiveSource(null)} /></Suspense> : <>
          <div className="evidence-heading"><div><span className="section-kicker">TRACEABLE ANSWERS</span><h3>Source evidence</h3></div><span className="evidence-count">{latestSources.length.toString().padStart(2, "0")}</span></div>
          {latestSources.length ? <div className="source-list">{latestSources.map((source, index) => <SourceCard key={`${source.chunk_id}-${index}`} source={source} index={index} onOpen={openSource} />)}</div> : <div className="evidence-empty"><div className="evidence-empty-icon"><FileText size={18} /></div><strong>Your sources will appear here</strong><p>Ask a question and DocuMind will show the exact pages used to form its answer.</p><div className="evidence-note"><span className="online-dot" /> Citations are retrieved directly from your PDFs</div></div>}
          <div className="evidence-footer"><span><span className="online-dot" /> Source tracking active</span><small>Only retrieved text is cited</small></div>
        </>}
      </aside>}
    </div>
  );
}
