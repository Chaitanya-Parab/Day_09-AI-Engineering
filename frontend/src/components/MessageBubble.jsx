import { Bot, UserRound } from "lucide-react";

export default function MessageBubble({ message, onSourceClick }) {
  const isUser = message.role === "user";
  return (
    <article className={`message-row ${isUser ? "message-user" : "message-assistant"}`}>
      <div className={`message-avatar ${isUser ? "avatar-user" : "avatar-ai"}`}>{isUser ? <UserRound size={16} /> : <Bot size={17} />}</div>
      <div className="message-content">
        <div className="message-label">{isUser ? "You" : "DocuMind"} <span>{message.created_at ? new Date(message.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "Now"}</span></div>
        <p>{message.content}</p>
        {!isUser && message.sources?.length > 0 && (
          <div className="inline-sources">
            <span className="inline-source-label">Evidence</span>
            {message.sources.map((source, index) => (
              <button key={`${source.chunk_id}-${index}`} className="citation-chip" onClick={() => onSourceClick(source)}>
                <span>{index + 1}</span> {source.document_name}, p. {source.page_number}
              </button>
            ))}
          </div>
        )}
      </div>
    </article>
  );
}
