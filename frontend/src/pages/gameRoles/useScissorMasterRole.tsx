import { useCallback, useEffect, useMemo, useState } from "react";
import { clientId, emitSocketAction, requestRoomSync } from "../../socket";
import ConfirmModal from "../../components/ConfirmModal";
import type { RoomData } from "../../context/RoomContext";
import type { GamePhase } from "./socketEvents";
import "./useScissorMasterRole.css";

interface UseScissorMasterRoleParams {
  roomId: string | null;
  room: RoomData | null;
  phase: GamePhase;
  role: string | null;
  deadPlayers: string[];
  isHost: boolean;
  isNightInfoVisible: boolean;
  isRobbed: boolean;
  dayDiscussionDeadline: number | null;
  dayDeadline: number | null;
  trialStage: "none" | "defense" | "verdict";
  dayPaused: boolean;
  dayRemainingMs: number | null;
  gameEnded: boolean;
  serverTimeOffset: number;
  mockActorId?: string;
  mockRevealed?: boolean;
  mockUsed?: boolean;
  onMockReveal?: () => void;
  onMockThrow?: (targetId: string) => void;
}

export function useScissorMasterRole({
  roomId,
  room,
  phase,
  role,
  deadPlayers,
  isHost,
  isNightInfoVisible,
  isRobbed,
  dayDiscussionDeadline,
  dayDeadline,
  trialStage,
  dayPaused,
  dayRemainingMs,
  gameEnded,
  serverTimeOffset,
  mockActorId = "P3",
  mockRevealed = false,
  mockUsed = false,
  onMockReveal,
  onMockThrow,
}: UseScissorMasterRoleParams) {
  const isMock8 = roomId === "mock-8";
  const [showRevealConfirm, setShowRevealConfirm] = useState(false);
  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null);
  const [showTargetConfirm, setShowTargetConfirm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now() + serverTimeOffset);

  useEffect(() => {
    if (isMock8 || phase !== "day" || gameEnded || dayPaused || !dayDiscussionDeadline) return;
    setNow(Date.now() + serverTimeOffset);
    const timer = window.setInterval(() => setNow(Date.now() + serverTimeOffset), 1000);
    return () => window.clearInterval(timer);
  }, [dayDiscussionDeadline, dayPaused, gameEnded, isMock8, phase, serverTimeOffset]);

  useEffect(() => {
    if (phase !== "day" || gameEnded) {
      setShowRevealConfirm(false);
      setShowTargetConfirm(false);
      setSelectedTargetId(null);
    }
  }, [gameEnded, phase]);

  const scissorState = room?.scissorState;
  const effectiveActorId = isMock8 ? mockActorId : clientId;
  const isScissorRole = role === "Kéo thủ";
  const isActorDead = !!effectiveActorId && deadPlayers.includes(effectiveActorId);

  const isRevealed = isMock8
    ? mockRevealed
    : !!(effectiveActorId && scissorState?.revealedPlayerIds?.includes(effectiveActorId));
  const isUsed = isMock8
    ? mockUsed
    : !!(effectiveActorId && scissorState?.usedPlayerIds?.includes(effectiveActorId));
  const activeScissorActorId = isMock8
    ? (mockRevealed && !mockUsed ? mockActorId : null)
    : (scissorState?.activeActorId ?? null);

  const isDiscussionOpen = useMemo(() => {
    if (phase !== "day" || gameEnded) return false;
    if (isMock8) return !mockUsed;
    if (dayDeadline) return false;
    if (trialStage !== "none") return false;
    if (scissorState?.nightTransitionDeadline) return false;
    if (dayPaused) {
      return room?.dayPausedType === "discussion" && (dayRemainingMs ?? 0) > 0;
    }
    return !!dayDiscussionDeadline && dayDiscussionDeadline > now;
  }, [
    dayDeadline,
    dayDiscussionDeadline,
    dayPaused,
    dayRemainingMs,
    gameEnded,
    isMock8,
    mockUsed,
    now,
    phase,
    room?.dayPausedType,
    scissorState?.nightTransitionDeadline,
    trialStage,
  ]);

  const shouldShowDayEyeIcon =
    phase === "day" &&
    !gameEnded &&
    !isHost &&
    isScissorRole &&
    !isActorDead &&
    !isRobbed &&
    !isRevealed &&
    !isUsed &&
    !activeScissorActorId &&
    isDiscussionOpen;

  const canShowRevealButton = shouldShowDayEyeIcon && isNightInfoVisible;

  const isMyAimActive =
    phase === "day" &&
    !gameEnded &&
    !isHost &&
    isScissorRole &&
    !isActorDead &&
    !isUsed &&
    !!activeScissorActorId &&
    activeScissorActorId === effectiveActorId;

  const targetName = useMemo(() => {
    if (!selectedTargetId || !room?.players) return "người chơi này";
    return room.players.find((p) => p.id === selectedTargetId)?.name || selectedTargetId;
  }, [room?.players, selectedTargetId]);

  const confirmReveal = useCallback(async () => {
    if (isSubmitting) return;
    setShowRevealConfirm(false);

    if (isMock8) {
      onMockReveal?.();
      return;
    }
    if (!roomId) return;

    setIsSubmitting(true);
    const result = await emitSocketAction("scissorReveal", { roomId });
    setIsSubmitting(false);

    if (!result.ok) {
      setInfoMessage(result.message || "Không thể rút kéo lúc này.");
      void requestRoomSync(roomId);
    }
  }, [isMock8, isSubmitting, onMockReveal, roomId]);

  const confirmThrow = useCallback(async () => {
    if (isSubmitting || !selectedTargetId) return;
    const chosenTargetId = selectedTargetId;
    setShowTargetConfirm(false);

    if (isMock8) {
      setSelectedTargetId(null);
      onMockThrow?.(chosenTargetId);
      return;
    }
    if (!roomId) return;

    setIsSubmitting(true);
    const result = await emitSocketAction("scissorThrow", { roomId, targetId: chosenTargetId });
    setIsSubmitting(false);
    setSelectedTargetId(null);

    if (!result.ok) {
      setInfoMessage(result.message || "Không thể phóng kéo vào mục tiêu này.");
      void requestRoomSync(roomId);
    }
  }, [isMock8, isSubmitting, onMockThrow, roomId, selectedTargetId]);

  const onPlayerClick = useCallback((playerId: string) => {
    if (!isMyAimActive || isSubmitting) return false;
    if (!playerId || playerId === room?.hostId) return true;
    if (playerId === effectiveActorId) return true;
    if (deadPlayers.includes(playerId)) return true;

    setSelectedTargetId(playerId);
    setShowTargetConfirm(true);
    return true;
  }, [deadPlayers, effectiveActorId, isMyAimActive, isSubmitting, room?.hostId]);

  const button =
    canShowRevealButton || isMyAimActive ? (
      <div className="scissor-skill-panel">
        {canShowRevealButton && (
          <button
            type="button"
            className="scissor-reveal-btn"
            disabled={isSubmitting}
            onClick={() => setShowRevealConfirm(true)}
          >
            <span>✂️</span>
            <span>Rút kéo ra</span>
          </button>
        )}
        {isMyAimActive && (
          <div className="scissor-aim-hint">
            <span>✂️</span>
            <span>Hãy chọn một người chơi để phóng kéo vào</span>
          </div>
        )}
      </div>
    ) : null;

  const modals = (
    <>
      <ConfirmModal
        open={showRevealConfirm}
        title="Xác nhận rút kéo lộ diện"
        message="Bạn có muốn lật bài lộ diện thân phận Kéo thủ ngay lập tức để sử dụng kỹ năng không? Toàn bộ phòng sẽ thấy vai trò của bạn và thời gian đếm ngược sẽ tạm dừng."
        confirmText="Rút kéo ra"
        cancelText="Hủy"
        onConfirm={confirmReveal}
        onCancel={() => setShowRevealConfirm(false)}
      />
      <ConfirmModal
        open={showTargetConfirm && !!selectedTargetId}
        title="Xác nhận phóng kéo"
        message={`Bạn có chắc muốn phóng kéo vào ${targetName}? Nếu mục tiêu không phải phe Sói, chiếc kéo sẽ quay ngược lại khiến bạn cũng chết cùng.`}
        confirmText="Phóng kéo"
        cancelText="Chọn lại"
        onConfirm={confirmThrow}
        onCancel={() => {
          setShowTargetConfirm(false);
          setSelectedTargetId(null);
        }}
      />
      <ConfirmModal
        open={!!infoMessage}
        title="Không thể thực hiện"
        message={infoMessage || ""}
        infoOnly
        onConfirm={() => setInfoMessage(null)}
        onCancel={() => setInfoMessage(null)}
      />
    </>
  );

  return {
    canShowRevealButton,
    shouldShowDayEyeIcon,
    activeScissorActorId,
    isMyAimActive,
    button,
    modals,
    onPlayerClick,
    playerPositionsProps: {
      selectedOutlinePlayerId: isMyAimActive ? selectedTargetId : null,
    },
  };
}
