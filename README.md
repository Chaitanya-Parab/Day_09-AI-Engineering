# DocuMind AI

DocuMind AI is a local-first PDF research workspace. Upload PDFs, ask questions grounded in one or more selected documents, and open the exact pages used as evidence. The React client talks to a FastAPI backend; PDF storage, OCR, and embeddings are local. For a chat request, retrieved excerpts and recent conversation text are sent to Gemini by the backend to generate an answer. The Gemini key is never sent to the browser.

## What it does

- Validates PDF extension, MIME type, signature, size, page count, encryption, and parser integrity before processing.
- Extracts selectable text page by page with PyMuPDF. Pages without enough selectable text go through Tesseract OCR, so mixed text/scanned PDFs are supported.
- Chunks each page with LangChain's `RecursiveCharacterTextSplitter`; every chunk keeps its document ID/name, 1-based page number, and extraction method.
- Embeds locally with `sentence-transformers/all-MiniLM-L6-v2` and persists a separate FAISS index per document.
- Retrieves evidence only from the documents selected for that chat. Gemini is instructed to answer only from the retrieved context; citations are independently assembled from index metadata rather than model output.
- Stores documents, conversations, and messages in SQLite. Deleting a document also removes its PDF and vector index.
- Provides a responsive dashboard, document library, conversation history, source evidence panel, and in-app PDF reader.

## Requirements

- Windows 10/11, 64-bit.
- Python 3.11+ (64-bit); Python 3.13 was exercised on Windows for this project.
- Node.js 20+ and npm.
- Tesseract OCR for scanned or image-only pages. Selectable-text PDFs work without Tesseract.
- A Gemini API key to generate chat answers. Obtain one from Google AI Studio; it is only read by the backend and is never bundled into the frontend.
- Internet access on first setup to install packages, download the local embedding model, and contact Gemini for answers.

The local embedding model is downloaded the first time a PDF is indexed. The API can start without a Gemini key; health, upload, document storage, and history remain available, while chat returns a clear configuration error until the key is set.

## Windows setup

Open two PowerShell terminals in the project root.

### 1. Configure the backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
Copy-Item ..\.env.example .env
```

Edit `backend\.env` and set `GEMINI_API_KEY`. The upload and vector directories are created automatically. For OCR, install [Tesseract for Windows](https://github.com/UB-Mannheim/tesseract/wiki), then either add it to `PATH` or set `TESSERACT_CMD` to the full `tesseract.exe` path in `backend\.env`.

FAISS publishes platform-specific wheels. If `pip install -r requirements.txt` reports that no `faiss-cpu` distribution is available for your Python/platform combination, use a Conda environment with a Windows `faiss-cpu` package, then install the remaining requirements with pip:

```powershell
conda create -n documind python=3.11
conda activate documind
conda install -c conda-forge faiss-cpu
python -m pip install -r requirements.txt
```

Start the API (keep this terminal open):

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
uvicorn app.main:app --reload
```

If using Conda, activate `documind` instead of activating `.venv`. The API is at `http://localhost:8000`; interactive endpoint documentation is at `http://localhost:8000/docs`.

### 2. Start the frontend

```powershell
cd frontend
npm install
npm run dev
```

Open the Vite URL shown in the terminal (normally `http://localhost:5173`). The frontend defaults to the local API at `http://localhost:8000/api`; set `VITE_API_URL` in `frontend\.env.local` only if the API runs elsewhere.

To create a production frontend bundle, run `npm run build` in `frontend`.

## Configuration

All backend values can be set in `backend\.env` (see [`.env.example`](./.env.example)):

| Variable | Default | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | empty | Backend-only Gemini credential. Required for AI chat. |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | LangChain Google GenAI model name. |
| `DATABASE_URL` | `sqlite:///./documind.db` | SQLAlchemy database URL. |
| `UPLOAD_DIR` | `./uploads` | Private server-side PDF storage. |
| `VECTOR_STORE_DIR` | `./vector_store` | Per-document FAISS indexes and chunk metadata. |
| `MAX_FILE_SIZE_MB` | `20` | Maximum PDF size. |
| `MAX_PAGES` | `100` | Maximum number of PDF pages. |
| `CHUNK_SIZE` / `CHUNK_OVERLAP` | `900` / `150` | Character chunking settings. |
| `RETRIEVAL_K` | `5` | Maximum evidence chunks passed to Gemini. |
| `OCR_LANGUAGE` | `eng` | Installed Tesseract language code. |
| `TESSERACT_CMD` | empty | Optional full path to `tesseract.exe`. |
| `FRONTEND_ORIGIN` | `http://localhost:5173` | Comma-separated CORS origins. |

Uploaded files are stored under generated UUID filenames; original names are kept as display metadata. Do not expose the backend upload/vector directories from a public web server.

## Gemini troubleshooting

The Settings page displays the model loaded by the running API. After editing `backend\.env`, restart Uvicorn so it reloads the setting. Chat errors report actionable messages for invalid credentials, unavailable models, and quota limits; an unfamiliar error includes its type and is logged in the backend terminal. Provider details shown for validation errors redact API-key values.

- `401` / `403`: check that the key is active and has access to the Gemini API.
- `404`: check that `GEMINI_MODEL` is available to the Google AI project associated with the key.
- `429`: check the project's Gemini API quota and rate limits.
- Unsupported location: check Google's supported regions for the Gemini API.

Never paste API keys or backend logs containing secrets into public issues.

## API overview

- `GET /api/health` — API, Gemini configuration, OCR availability, and configured limits.
- `POST /api/documents` — multipart PDF upload, validation, extraction, OCR, chunking, and indexing.
- `GET /api/documents` / `GET /api/documents/{id}` — list and inspect indexed documents.
- `GET /api/documents/{id}/file` — serve an uploaded PDF to the in-app reader.
- `DELETE /api/documents/{id}` — remove its PDF, vectors, and document associations.
- `POST /api/chat` — grounded answer and backend-generated source metadata.
- `GET /api/conversations` / `GET /api/conversations/{id}` — persisted chat history.

## Tests and checks

```powershell
cd frontend
npm run build
cd ..\backend
.\.venv\Scripts\Activate.ps1
python -m compileall app
python -m unittest discover -s tests -v
```

The first PDF upload downloads `all-MiniLM-L6-v2`, then runs extraction and embedding locally. A scanned page requires Tesseract and its configured language data. Missing OCR or a missing/invalid Gemini key is reported explicitly instead of returning a fabricated success or answer.

## Project layout

```text
backend/
  app/
    core/          Settings and SQLAlchemy session
    routes/        FastAPI document, chat, history, and health endpoints
    services/      Validation, extraction/OCR, chunking, embeddings, FAISS, and RAG
  uploads/         Server-generated PDF filenames
  vector_store/    Per-document FAISS index and chunk metadata
frontend/
  src/components/  Workspace, upload, chat, citations, and PDF reader
  src/services/    Axios API client
```
