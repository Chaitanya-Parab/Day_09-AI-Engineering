import { FileText, Trash2, MessageSquareText, Clock3, Layers3 } from "lucide-react";

export default function DocumentCard({ document, onOpen, onDelete, compact = false }) {
  const date = document.created_at ? new Date(document.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "Just now";
  return (
    <article className={`document-card ${compact ? "document-card-compact" : ""}`}>
      <button className="document-main" onClick={() => onOpen(document)} aria-label={`Open ${document.original_filename}`}>
        <span className="file-icon"><FileText size={19} /></span>
        <span className="document-title">{document.original_filename}</span>
      </button>
      <div className="document-meta">
        <span><Layers3 size={13} /> {document.page_count} {document.page_count === 1 ? "page" : "pages"}</span>
        <span><Clock3 size={13} /> {date}</span>
      </div>
      <div className="document-bottom">
        <span className={`status-pill status-${document.status || "ready"}`}><i /> {document.status === "processed" ? "Ready" : document.status || "Ready"}</span>
        <span className="document-actions">
          {!compact && <button className="icon-button" title="Open in AI workspace" onClick={() => onOpen(document)}><MessageSquareText size={16} /></button>}
          <button className="icon-button danger-hover" title="Delete document" onClick={() => onDelete(document)}><Trash2 size={15} /></button>
        </span>
      </div>
    </article>
  );
}
