import { useEffect, useState } from "react";
import type { RoomData } from "../../context/RoomContext";
import { socket, startRoomRecovery } from "../../socket";

// Shared room synchronization for lobby routes and games without role-specific events.
export function useRoomSocketSync(roomId: string | null, setRoom: React.Dispatch<React.SetStateAction<RoomData | null>>) {
  const [failure, setFailure] = useState<{ roomId: string; message: string; unavailable?: boolean } | null>(null);
  useEffect(() => {
    if (!roomId) return;
    const handleRoomUpdated = (room: RoomData) => {
      if (room.id !== roomId) return;
      setRoom(room);
      setFailure(null);
    };
    const handleConnectError = () => setFailure({ roomId, message: "Chưa kết nối được máy chủ. Đang thử kết nối lại…" });
    const handleRoomClosed = (payload: { roomId: string }) => {
      if (payload.roomId === roomId) setFailure({ roomId, message: "Phòng đã đóng.", unavailable: true });
    };
    socket.on("roomUpdated", handleRoomUpdated);
    socket.on("connect_error", handleConnectError);
    socket.on("roomClosed", handleRoomClosed);
    const stop = startRoomRecovery(roomId, undefined, result => {
      setFailure({ roomId, message: result.message ?? "Chưa tải được thông tin phòng.", unavailable: result.reason === "room_not_found" });
    });
    return () => {
      socket.off("roomUpdated", handleRoomUpdated);
      socket.off("connect_error", handleConnectError);
      socket.off("roomClosed", handleRoomClosed);
      stop();
    };
  }, [roomId, setRoom]);
  return failure?.roomId === roomId ? failure : null;
}
