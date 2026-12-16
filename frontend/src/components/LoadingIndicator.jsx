import { LoaderCircle } from "lucide-react";

export default function LoadingIndicator({ label = "Loading..." }) {
  return <div className="loading-indicator" role="status"><LoaderCircle size={17} className="spin" />{label}</div>;
}
