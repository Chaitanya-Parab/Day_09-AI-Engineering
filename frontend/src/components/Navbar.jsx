import { Menu, Search, Sparkles } from "lucide-react";

const labels = {
  "/": ["Good morning", "Your research, in one place"],
  "/documents": ["Your library", "Manage and explore your documents"],
  "/chat": ["AI workspace", "Ask questions. Follow the evidence."],
  "/history": ["Chat history", "Pick up where your research left off"],
  "/settings": ["Settings", "Your workspace and connection"],
};

export default function Navbar({ path, onMenu, onSearch }) {
  const [eyebrow, subtitle] = labels[path] || labels["/"];
  return (
    <header className="topbar">
      <button className="icon-button mobile-menu" aria-label="Open navigation" onClick={onMenu}><Menu size={20} /></button>
      <div className="page-heading"><span>{eyebrow}</span><small>{subtitle}</small></div>
      <div className="topbar-actions">
        <button className="search-trigger" onClick={onSearch}><Search size={16} /><span>Search documents</span><kbd>⌘ K</kbd></button>
        <div className="topbar-divider" />
        <div className="user-avatar" aria-label="Local user">C</div>
      </div>
    </header>
  );
}
