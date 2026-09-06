
import { useLocation } from "react-router-dom";
import { useRoomContext } from "../context/RoomContext";
import { useRoomSocketSync } from "./gameRoles/useRoomSocketSync";
import Room from "./Room";
import CoTyPhuRoom from "./CoTyPhuRoom";
import CoTyPhu2Room from "./CoTyPhu2Room";
import AppReadySignal from "../components/AppReadySignal";

import RoomLoadStatus from "../components/RoomLoadStatus";

export default function RoomRouter() {
  const { room, setRoom } = useRoomContext();
  const location = useLocation();
  const roomId = new URLSearchParams(location.search).get("roomId");

  const error = useRoomSocketSync(roomId, setRoom);
  if (!roomId || !room || room.id !== roomId || error?.unavailable) {
    return <RoomLoadStatus key={roomId} error={!roomId ? "Thiếu mã phòng." : error?.message} />;
  }

  const roomPage = room.gameMode === "co_ty_phu_2"
    ? <CoTyPhu2Room />
    : room.gameMode === "co_ty_phu"
      ? <CoTyPhuRoom />
      : <Room />;

  return (
    <>
      {roomPage}
      <AppReadySignal rememberCurrentRoom />
    </>
  );
}
