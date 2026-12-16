import { useRef, useState } from "react";
import { CloudUpload, FileText, LoaderCircle } from "lucide-react";
import { api, getErrorMessage } from "../services/api";

export default function UploadZone({ onUploaded, notify }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);

  async function upload(file) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      notify("Choose a PDF document to upload.", "error");
      return;
    }
    const form = new FormData();
    form.append("file", file);
    setUploading(true);
    try {
      const { data } = await api.post("/documents", form, { headers: { "Content-Type": "multipart/form-data" } });
      notify(`"${data.original_filename}" is ready to use.`, "success");
      onUploaded(data);
    } catch (error) {
      notify(getErrorMessage(error), "error");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div
      className={`upload-zone ${dragging ? "dragging" : ""} ${uploading ? "uploading" : ""}`}
      onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => { event.preventDefault(); setDragging(false); upload(event.dataTransfer.files[0]); }}
    >
      <input ref={inputRef} type="file" accept=".pdf,application/pdf" hidden onChange={(event) => upload(event.target.files[0])} />
      <div className="upload-symbol">{uploading ? <LoaderCircle className="spin" size={23} /> : <CloudUpload size={23} />}</div>
      <div className="upload-copy">
        <strong>{uploading ? "Reading your document..." : "Bring your research together"}</strong>
        <span>{uploading ? "Extracting pages, preparing evidence and indexing…" : "Drop a PDF here, or browse to add it to your library."}</span>
        {!uploading && <small><FileText size={13} /> PDF only <i /> Up to 20 MB <i /> Up to 100 pages</small>}
      </div>
      {!uploading && <button className="button button-outline" onClick={() => inputRef.current?.click()}>Browse files</button>}
    </div>
  );
}
