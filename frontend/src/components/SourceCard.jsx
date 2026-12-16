import { ArrowUpRight, FileText } from "lucide-react";

export default function SourceCard({ source, index, onOpen }) {
  return (
    <button className="source-card" onClick={() => onOpen(source)}>
      <div className="source-card-top"><span className="source-number">{String(index + 1).padStart(2, "0")}</span><span className="source-page"><FileText size={13} /> Page {source.page_number}</span><ArrowUpRight size={14} className="source-arrow" /></div>
      <strong>{source.document_name}</strong>
      <p>“{source.excerpt}”</p>
      <span className="source-method">{source.extraction_method === "ocr" ? "OCR EXTRACTED" : "DOCUMENT TEXT"}</span>
    </button>
  );
}
