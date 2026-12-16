import { useMemo } from "react";
import { ArrowRight, BookOpenCheck, Files, MessageSquareText, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import UploadZone from "./UploadZone";
import DocumentCard from "./DocumentCard";
import EmptyState from "./EmptyState";

const prompts = ["What are the key findings?", "Summarize the main argument", "Compare the conclusions"];

export default function Dashboard({ documents, onUploaded, onDelete, notify, onOpenDocument }) {
  const readyCount = useMemo(() => documents.filter((document) => document.status === "processed").length, [documents]);
  const pageCount = useMemo(() => documents.reduce((total, document) => total + (document.page_count || 0), 0), [documents]);
  const recent = documents.slice(0, 3);
  return (
    <div className="page-content dashboard-page">
      <section className="welcome-panel">
        <div className="welcome-copy">
          <span className="eyebrow"><span className="eyebrow-dot" /> YOUR RESEARCH, IN FOCUS</span>
          <h1>Good ideas start<br />with <span>better questions.</span></h1>
          <p>Bring your PDFs together. Ask anything. Follow every answer back to the page that proves it.</p>
          <Link to="/chat" className="button button-primary"><Sparkles size={16} /> Start a conversation <ArrowRight size={15} /></Link>
        </div>
        <div className="welcome-art" aria-hidden="true">
          <div className="orb orb-one" /><div className="orb orb-two" />
          <div className="art-page page-back"><i /><i /><i /><i /></div>
          <div className="art-page page-front"><span className="art-page-mark"><BookOpenCheck size={18} /></span><b>Research,<br />connected.</b><i /><i /><i /><span className="art-cite">SOURCE 01 · P. 08</span></div>
          <div className="art-line" />
        </div>
        <div className="welcome-index">01 <span>/</span> 03</div>
      </section>

      <UploadZone onUploaded={onUploaded} notify={notify} />

      <section className="stats-grid" aria-label="Document statistics">
        <div className="stat-card"><span className="stat-icon violet"><Files size={17} /></span><div><strong>{documents.length}</strong><span>Documents</span></div><small>in your library</small></div>
        <div className="stat-card"><span className="stat-icon cyan"><BookOpenCheck size={17} /></span><div><strong>{pageCount}</strong><span>Pages indexed</span></div><small>ready to search</small></div>
        <div className="stat-card"><span className="stat-icon amber"><MessageSquareText size={17} /></span><div><strong>{readyCount}</strong><span>Ready to chat</span></div><small>{documents.length ? "processed documents" : "upload your first PDF"}</small></div>
      </section>

      <section className="section-block">
        <div className="section-heading"><div><span className="section-kicker">YOUR LIBRARY</span><h2>Recent documents</h2></div><Link to="/documents" className="text-link">View all <ArrowRight size={14} /></Link></div>
        {recent.length ? <div className="document-grid">{recent.map((document) => <DocumentCard key={document.id} document={document} onOpen={onOpenDocument} onDelete={onDelete} />)}</div> :
          <EmptyState title="Your library is ready" description="Upload your first PDF to start building a searchable research library." />}
      </section>

      <section className="prompt-strip">
        <div className="prompt-intro"><span className="prompt-sparkle"><Sparkles size={16} /></span><div><strong>Not sure where to start?</strong><small>Try one of these research prompts</small></div></div>
        <div className="prompt-list">{prompts.map((prompt) => <Link key={prompt} to="/chat" state={{ question: prompt }} className="prompt-suggestion">{prompt}<ArrowRight size={13} /></Link>)}</div>
      </section>
    </div>
  );
}
