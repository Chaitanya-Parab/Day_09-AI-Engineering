import { NavLink } from "react-router-dom";
import { Bot, Files, LayoutDashboard, MessageSquareText, Settings2, History, PanelLeftClose, Sparkles } from "lucide-react";

const links = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/documents", label: "My documents", icon: Files },
  { to: "/chat", label: "AI workspace", icon: MessageSquareText },
  { to: "/history", label: "Chat history", icon: History },
];

export default function Sidebar({ open, onClose, documentCount }) {
  return (
    <>
      {open && <button className="sidebar-backdrop" aria-label="Close navigation" onClick={onClose} />}
      <aside className={`sidebar ${open ? "sidebar-open" : ""}`}>
        <div className="brand-row">
          <div className="brand-mark"><Bot size={21} /></div>
          <div className="brand-name">documind<span>AI</span><small>RESEARCH WORKSPACE</small></div>
          <button className="icon-button sidebar-close" aria-label="Close navigation" onClick={onClose}><PanelLeftClose size={18} /></button>
        </div>
        <div className="workspace-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          {links.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === "/"} onClick={onClose} className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}>
              <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
              {label === "My documents" && <span className="nav-count">{documentCount}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-spacer" />
        <div className="sidebar-tip">
          <div className="tip-icon"><Sparkles size={16} /></div>
          <strong>Answers you can trust</strong>
          <p>Every response is grounded in your documents and linked to its source.</p>
          <span className="tip-tag">SOURCE-VERIFIED AI</span>
        </div>
        <NavLink to="/settings" onClick={onClose} className={({ isActive }) => `nav-link settings-link ${isActive ? "active" : ""}`}>
          <Settings2 size={18} /><span>Settings</span>
        </NavLink>
        <div className="sidebar-footer"><span className="online-dot" /> Local workspace <span className="footer-version">v1.0</span></div>
      </aside>
    </>
  );
}
