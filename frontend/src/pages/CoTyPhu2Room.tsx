import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useRoomContext } from "../context/RoomContext";
import { clientId, socket } from "../socket";
import "./CoTyPhu2Room.css";

export default function CoTyPhu2Room() {
  const { room, setRoom } = useRoomContext();
  const nav = useNavigate();
  const roomId = new URLSearchParams(useLocation().search).get("roomId");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!roomId) return;
    const handleGameStarted = () => nav(`/game?roomId=${roomId}`);
    const handleError = (message: string) => setNotice(message);
    socket.on("gameStarted", handleGameStarted);
    socket.on("errorMessage", handleError);
    return () => {
      socket.off("gameStarted", handleGameStarted);
      socket.off("errorMessage", handleError);
    };
  }, [nav, roomId]);

  useEffect(() => {
    import("./GameCoTyPhu2").catch((error: unknown) => {
      console.error("Lỗi tải trước Cờ Tỷ Phú 2.0:", error);
    });
  }, []);

  if (!room || room.gameMode !== "co_ty_phu_2") return null;

  const leaveRoom = () => {
    socket.emit("leaveRoom", { roomId: room.id });
    setRoom(null);
    nav("/lobby?mode=co_ty_phu_2");
  };

  const isHost = room.hostId === clientId;
  const isPlaying = room.phase === "playing" && !room.gameOver;

  return (
    <main className="ctp2-room-page">
      <header className="ctp2-room-header">
        <button onClick={leaveRoom}>← Rời phòng</button>
        <div>
          <span>CỜ TỶ PHÚ 2.0</span>
          <h1>Phòng {room.id}</h1>
        </div>
        <button onClick={() => navigator.clipboard?.writeText(room.id).then(() => setNotice("Đã sao chép mã phòng."))}>
          Sao chép mã
        </button>
      </header>

      <section className="ctp2-room-card">
        <div className="ctp2-room-title">
          <div>
            <span>BẢN THỬ NGHIỆM</span>
            <h2>Bàn cờ dọc 52 ô</h2>
          </div>
          <strong>{room.players.length} người</strong>
        </div>

        <div className="ctp2-room-players">
          {room.players.map((player, index) => (
            <div key={player.id}>
              <b>{String(index + 1).padStart(2, "0")}</b>
              <span>{player.name || "Người chơi"}{player.id === clientId ? " (Bạn)" : ""}</span>
              {player.id === room.hostId && <small>HOST</small>}
            </div>
          ))}
        </div>

        <p className="ctp2-room-note">Phiên bản này tập trung thử cảm giác kéo bàn lớn và điều khiển bằng minimap.</p>
        {notice && <p className="ctp2-room-notice">{notice}</p>}

        {isHost ? (
          <button
            className="ctp2-room-start"
            onClick={() => isPlaying ? nav(`/game?roomId=${room.id}`) : socket.emit("startGame", room.id)}
          >
            {isPlaying ? "Trở lại bàn cờ" : "Mở bàn cờ thử nghiệm"}
          </button>
        ) : (
          <div className="ctp2-room-waiting">Đang chờ host mở bàn cờ…</div>
        )}
      </section>
    </main>
  );
}
