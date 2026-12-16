import { useEffect, useMemo, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import { ChevronLeft, ChevronRight, FileText, X } from "lucide-react";
import { api } from "../services/api";

pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();

export default function PDFViewer({ document: selectedDocument, page, onClose }) {
  const [fileUrl, setFileUrl] = useState("");
  const [pageCount, setPageCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(page || 1);
  const [error, setError] = useState("");
  const file = useMemo(() => fileUrl || null, [fileUrl]);

  useEffect(() => {
    let active = true;
    let objectUrl = "";
    setError("");
    setFileUrl("");
    setCurrentPage(page || 1);
    api.get(`/documents/${selectedDocument.id}/file`, { responseType: "blob" })
      .then(({ data }) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(data);
        setFileUrl(objectUrl);
      })
      .catch(() => { if (active) setError("This PDF could not be opened."); });
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [selectedDocument.id, page]);

  function movePage(direction) {
    setCurrentPage((number) => Math.min(pageCount || number, Math.max(1, number + direction)));
  }

  return (
    <section className="pdf-panel">
      <header className="pdf-header">
        <div className="pdf-title"><FileText size={16} /><span title={selectedDocument.original_filename}>{selectedDocument.original_filename}</span></div>
        <div className="pdf-controls">
          <button className="icon-button" disabled={currentPage <= 1} aria-label="Previous page" onClick={() => movePage(-1)}><ChevronLeft size={17} /></button>
          <span>{currentPage} <i>/</i> {pageCount || selectedDocument.page_count || "—"}</span>
          <button className="icon-button" disabled={currentPage >= pageCount} aria-label="Next page" onClick={() => movePage(1)}><ChevronRight size={17} /></button>
          <button className="icon-button" aria-label="Close PDF viewer" onClick={onClose}><X size={17} /></button>
        </div>
      </header>
      <div className="pdf-canvas">
        {error ? <div className="pdf-error">{error}</div> : file ? (
          <Document file={file} onLoadSuccess={({ numPages }) => setPageCount(numPages)} onLoadError={() => setError("This PDF could not be rendered.")} loading={<div className="pdf-placeholder">Opening document…</div>}>
            <Page pageNumber={currentPage} width={Math.min(560, window.innerWidth * 0.44)} renderTextLayer={false} renderAnnotationLayer={false} />
          </Document>
        ) : <div className="pdf-placeholder">Preparing PDF…</div>}
      </div>
    </section>
  );
}
