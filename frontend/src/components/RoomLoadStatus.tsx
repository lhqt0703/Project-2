import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import AppReadySignal from "./AppReadySignal";
import "./RoomLoadStatus.css";

export default function RoomLoadStatus({ error }: { error?: string | null }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 10_000);
    return () => window.clearTimeout(timer);
  }, []);
  const message = error || (slow ? "Tải phòng lâu hơn dự kiến. Bạn có thể tiếp tục chờ hoặc tải lại." : null);
  return <div className="room-load-status" role="status">
    {message && <AppReadySignal />}
    <p>{message || "Đang tải phòng…"}</p>
    {message && <div><button onClick={() => window.location.reload()}>Tải lại</button><Link to="/lobby">Về sảnh</Link></div>}
  </div>;
}
