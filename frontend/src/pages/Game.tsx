import { lazy, Suspense, useEffect } from "react";
import { useRoomContext, DEFAULT_ROOM_GAME_RULES } from "../context/RoomContext";
import { useRoomSocketSync } from "./gameRoles/useRoomSocketSync";
import { useLocation } from "react-router-dom";
import RoomLoadStatus from "../components/RoomLoadStatus";
import AppReadySignal from "../components/AppReadySignal";

// Lazy-load the mode-specific game pages
const GameDaNghich = lazy(() => import("./GameDaNghich"));
const GameSoiMu = lazy(() => import("./GameSoiMu"));
const GameCoTyPhu = lazy(() => import("./GameCoTyPhu"));
const GameCoTyPhu2 = lazy(() => import("./GameCoTyPhu2"));

export default function Game() {
  const { room, setRoom } = useRoomContext();
  const location = useLocation();

  const query = new URLSearchParams(location.search);
  const roomId = query.get("roomId");

  const isMock = roomId === "mock-ctp2" || roomId === "mock-8" || roomId === "mock-dusk";
  const hasMatchingRoom = !!roomId && room?.id === roomId;
  const modeOwnsRecovery = hasMatchingRoom && room.gameMode !== "co_ty_phu_2";
  const errorMsg = useRoomSocketSync(isMock || modeOwnsRecovery ? null : roomId, setRoom);

  useEffect(() => {
    if (!roomId) return;
    if (room && room.id === roomId) return;

    if (roomId === "mock-ctp2") {
      setRoom({
        id: roomId,
        hostId: "P1",
        gameMode: "co_ty_phu_2",
        players: [{ id: "P1", name: "Người thử nghiệm" }],
        phase: "playing",
        gameOver: false,
      });
      return;
    }

    if (roomId === "mock-8" || roomId === "mock-dusk") {
      const isDebugHeartExplosion = new URLSearchParams(window.location.search).get("debugHeartExplosion") === "1";
      const isDebugNightTransition = new URLSearchParams(window.location.search).get("debugNightTransition") === "1";
      setRoom({
        id: roomId,
        hostId: "P1",
        gameMode: "da_nghich",
        players: [
          { id: "P1", name: "Player 1" },
          { id: "P2", name: "Player 2" },
          { id: "P3", name: "Player 3" },
          { id: "P4", name: "Player 4" },
          { id: "P5", name: "Player 5" },
          { id: "P6", name: "Player 6" },
          { id: "P7", name: "Player 7" },
          { id: "P8", name: "Player 8" },
        ],
        positions: [
          { playerId: "P1", x: 0.415, y: 0.16 },
          { playerId: "P2", x: 0.585, y: 0.16 },
          { playerId: "P3", x: 0.27, y: 0.32 },
          { playerId: "P4", x: 0.73, y: 0.32 },
          { playerId: "P5", x: 0.27, y: 0.54 },
          { playerId: "P6", x: 0.73, y: 0.54 },
          { playerId: "P7", x: 0.415, y: 0.7 },
          { playerId: "P8", x: 0.585, y: 0.7 },
        ],
        roles: ["Sói Dại", "Tiên tri", "Phù thủy", "Bảo vệ", "Thợ săn", "Kéo thủ", "Thần tình yêu", "Dân làng", "Sói thường"],
        phase: roomId === "mock-dusk" ? "dusk" : "night",
        nightTransitionEndsAt: isDebugNightTransition ? Date.now() + 3_900 : null,
        nightCount: isDebugHeartExplosion ? 2 : 1,
        nightTurnRemainingMs: 690 * 1000,
        nightTurnPaused: true,
        deadPlayers: [],
        gameRules: {
          ...DEFAULT_ROOM_GAME_RULES,
          twoHeartsFirstTwoNights: true,
        },
        daNghichState: {
          sharedHeartsVisible: isDebugHeartExplosion ? true : undefined,
          playerHearts: isDebugHeartExplosion ? {
            P2: 2,
            P3: 2,
            P4: 2,
            P5: 2,
            P6: 2,
            P7: 2,
            P8: 2,
          } : undefined,
        },
      });
      return;
    }

  }, [room, roomId, setRoom]);

  if (!roomId || !hasMatchingRoom || errorMsg?.unavailable) {
    return <RoomLoadStatus key={roomId} error={!roomId ? "Thiếu mã phòng." : errorMsg?.message} />;
  }

  return (
    <Suspense fallback={<RoomLoadStatus />}>
      {room.gameMode === "co_ty_phu_2" ? (
        <GameCoTyPhu2 />
      ) : room.gameMode === "co_ty_phu" ? (
        <GameCoTyPhu />
      ) : room.gameMode === "soi_mu" ? (
        <GameSoiMu />
      ) : (
        <GameDaNghich />
      )}
      <AppReadySignal rememberCurrentRoom />
    </Suspense>
  );
}
