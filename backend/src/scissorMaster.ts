import type { ServerContext } from "./serverContext.js";
import { appendLogEntry } from "./gameLog.js";
import { appendGameEvent } from "./gameEvent.js";
import { resolveHunterShotsForDeaths } from "./hunter.js";
import { markEliminatedWithLoveChain } from "./love.js";
import { clearTrialState, isWolfAlignedPlayer } from "./roomState.js";
import { emitGameLogToSocket, toPublicRoom } from "./serverEmitters.js";
import { revealRolePublicly } from "./specialRoles.js";
import type { EliminationCause, Room, ScissorMasterState } from "./serverTypes.js";

export const SCISSOR_MASTER_ROLE = "Kéo thủ" as const;
export const SCISSOR_ANIM_HIT_MS = 1000;
export const SCISSOR_ANIM_BACKLASH_TOTAL_MS = 1700;
export const SCISSOR_NIGHT_COUNTDOWN_MS = 7000;

export type ScissorActionResult =
  | { ok: true }
  | { ok: false; reason: string; message: string };

export function ensureScissorState(room: Room): ScissorMasterState {
  if (!room.scissorState) {
    room.scissorState = {
      activeActorId: null,
      revealedPlayerIds: [],
      usedPlayerIds: [],
      nightTransitionDeadline: null,
    };
  }
  return room.scissorState;
}

export function clearScissorTimers(room: Room) {
  if (room.scissorTransitionTimer) {
    clearTimeout(room.scissorTransitionTimer);
    room.scissorTransitionTimer = null;
  }
  if (room.scissorNightTimer) {
    clearTimeout(room.scissorNightTimer);
    room.scissorNightTimer = null;
  }
}

export function resetScissorState(room: Room) {
  clearScissorTimers(room);
  room.scissorState = {
    activeActorId: null,
    revealedPlayerIds: [],
    usedPlayerIds: [],
    nightTransitionDeadline: null,
  };
}

function isDiscussionActive(room: Room): boolean {
  if (room.phase !== "day" || room.gameOver) return false;
  if (room.dayDeadline) return false;
  if (room.trialStage && room.trialStage !== "none") return false;
  if (room.dayPaused) {
    return room.dayPausedType === "discussion" && (room.dayRemainingMs ?? 0) > 0;
  }
  return !!room.dayDiscussionDeadline && room.dayDiscussionDeadline > Date.now();
}

function pauseDayDiscussion(room: Room) {
  if (room.dayDiscussionTimer) {
    clearTimeout(room.dayDiscussionTimer);
    room.dayDiscussionTimer = null;
  }
  if (room.dayPaused && room.dayPausedType === "discussion") return;
  const remainingMs = room.dayDiscussionDeadline
    ? Math.max(1000, room.dayDiscussionDeadline - Date.now())
    : 0;
  room.dayRemainingMs = remainingMs;
  room.dayPaused = true;
  room.dayPausedType = "discussion";
}

function emitPublicRevealAndRoom(ctx: ServerContext, roomId: string, room: Room) {
  ctx.io.to(roomId).emit("publicRolesRevealUpdated", {
    roomId,
    rolesByPlayerId: room.publicRevealedRolesByPlayerId || {},
  });
  ctx.io.to(roomId).emit("roomUpdated", toPublicRoom(room));
}

export function handleScissorReveal(
  ctx: ServerContext,
  roomId: string,
  room: Room,
  actorId: string,
): ScissorActionResult {
  if (room.gameOver || room.phase !== "day") {
    return { ok: false, reason: "phase_changed", message: "Chỉ có thể rút kéo vào ban ngày." };
  }
  if (room.playerRoles?.[actorId] !== SCISSOR_MASTER_ROLE) {
    return { ok: false, reason: "not_allowed", message: "Bạn không phải Kéo thủ." };
  }
  if ((room.deadPlayers || []).includes(actorId)) {
    return { ok: false, reason: "dead", message: "Bạn đã tử vong." };
  }
  if (room.songTrungRobbedPlayerId === actorId) {
    return { ok: false, reason: "robbed", message: "Bạn đã bị Song Trùng cướp mất vai trò." };
  }

  const state = ensureScissorState(room);
  if (state.nightTransitionDeadline || room.scissorTransitionTimer || room.scissorNightTimer) {
    return { ok: false, reason: "day_ending", message: "Ban ngày đang kết thúc." };
  }
  if (state.activeActorId && state.activeActorId !== actorId) {
    return { ok: false, reason: "busy", message: "Một Kéo thủ khác đang hành động." };
  }
  if (state.usedPlayerIds.includes(actorId)) {
    return { ok: false, reason: "already_used", message: "Bạn đã sử dụng kỹ năng rồi." };
  }
  if (state.revealedPlayerIds.includes(actorId) && state.activeActorId === actorId) {
    return { ok: true };
  }
  if (!isDiscussionActive(room)) {
    return { ok: false, reason: "discussion_ended", message: "Đã hết thời gian thảo luận để rút kéo." };
  }

  state.activeActorId = actorId;
  if (!state.revealedPlayerIds.includes(actorId)) {
    state.revealedPlayerIds.push(actorId);
  }

  revealRolePublicly(room, actorId);
  pauseDayDiscussion(room);

  appendLogEntry(room, {
    type: "scissor_reveal",
    phase: "day",
    actorId,
  });
  appendGameEvent(room, {
    type: "SCISSOR_REVEAL",
    phase: "day",
    actorIds: [actorId],
  });

  emitPublicRevealAndRoom(ctx, roomId, room);
  if (room.hostId) emitGameLogToSocket(roomId, room.hostId);

  return { ok: true };
}

export function handleScissorThrow(
  ctx: ServerContext,
  roomId: string,
  room: Room,
  actorId: string,
  targetId: string,
  deps: {
    checkAndEndGame: (roomId: string, reason?: string) => void;
    enterNextNight: (roomId: string) => void;
  },
): ScissorActionResult {
  if (room.gameOver || room.phase !== "day") {
    return { ok: false, reason: "phase_changed", message: "Không còn trong giai đoạn ban ngày." };
  }
  if (room.playerRoles?.[actorId] !== SCISSOR_MASTER_ROLE) {
    return { ok: false, reason: "not_allowed", message: "Bạn không phải Kéo thủ." };
  }
  if ((room.deadPlayers || []).includes(actorId)) {
    return { ok: false, reason: "dead", message: "Bạn đã tử vong." };
  }

  const state = ensureScissorState(room);
  if (state.activeActorId !== actorId) {
    return { ok: false, reason: "not_revealed", message: "Bạn cần rút kéo lộ diện trước khi phóng." };
  }
  if (state.usedPlayerIds.includes(actorId)) {
    return { ok: false, reason: "already_used", message: "Bạn đã phóng kéo rồi." };
  }
  if (!targetId || targetId === actorId || targetId === room.hostId) {
    return { ok: false, reason: "invalid_target", message: "Mục tiêu không hợp lệ." };
  }
  if (!room.players.some((p) => p.id === targetId) || (room.deadPlayers || []).includes(targetId)) {
    return { ok: false, reason: "invalid_target", message: "Mục tiêu không còn sống." };
  }

  const targetIsWolf = isWolfAlignedPlayer(room, targetId);
  const backlash = !targetIsWolf;

  state.activeActorId = null;
  if (!state.usedPlayerIds.includes(actorId)) {
    state.usedPlayerIds.push(actorId);
  }

  // Stop any voting/discussion/trial timers; day ends right here without voting.
  if (room.dayDiscussionTimer) {
    clearTimeout(room.dayDiscussionTimer);
    room.dayDiscussionTimer = null;
  }
  if (room.dayTimer) {
    clearTimeout(room.dayTimer);
    room.dayTimer = null;
  }
  clearTrialState(room);
  room.dayVoters = [];
  room.dayVotes = {};
  room.dayLocked = {};
  room.dayDeadline = null;
  // Keep dayDiscussionDeadline paused during the scissor animation so the timer displays cleanly.
  room.dayPaused = true;
  room.dayPausedType = "discussion";
  room.dayRemainingMs = SCISSOR_NIGHT_COUNTDOWN_MS;

  const eliminatedIds: string[] = [];
  const causesByTarget: Record<string, EliminationCause[]> = {};
  const loveLinkDeaths: { sourceId: string; targetId: string }[] = [];

  markEliminatedWithLoveChain(
    ctx,
    roomId,
    room,
    targetId,
    { type: "scissor_throw", actorId },
    "day",
    { eliminatedIds, causesByTarget, loveLinkDeaths },
  );

  if (backlash && !(room.deadPlayers || []).includes(actorId)) {
    markEliminatedWithLoveChain(
      ctx,
      roomId,
      room,
      actorId,
      { type: "scissor_backlash" },
      "day",
      { eliminatedIds, causesByTarget, loveLinkDeaths },
    );
  }

  appendLogEntry(room, {
    type: "scissor_throw",
    phase: "day",
    actorId,
    targetId,
    targetIsWolf,
    backlash,
  });

  while (loveLinkDeaths.length) {
    const death = loveLinkDeaths.shift()!;
    appendLogEntry(room, {
      type: "love_link_death",
      phase: "day",
      sourceId: death.sourceId,
      targetId: death.targetId,
    });
  }

  appendLogEntry(room, {
    type: "eliminated",
    phase: "day",
    targetIds: eliminatedIds,
    causesByTarget,
  });

  appendGameEvent(room, {
    type: "SCISSOR_THROW",
    phase: "day",
    actorIds: [actorId],
    targetIds: [targetId],
    metadata: {
      targetIsWolf,
      backlash,
      eliminatedIds,
    },
  });

  resolveHunterShotsForDeaths(ctx, roomId, room, eliminatedIds, "day");

  ctx.io.to(roomId).emit("scissorThrown", {
    actorId,
    targetId,
    targetIsWolf,
    backlash,
    timestamp: Date.now(),
  });
  ctx.io.to(roomId).emit("roomUpdated", toPublicRoom(room));

  if (room.hostId) emitGameLogToSocket(roomId, room.hostId);

  clearScissorTimers(room);
  const animDelayMs = backlash ? SCISSOR_ANIM_BACKLASH_TOTAL_MS : SCISSOR_ANIM_HIT_MS;
  room.scissorTransitionTimer = setTimeout(() => {
    const r = ctx.rooms[roomId];
    if (!r || r.gameOver || r.phase !== "day") return;
    r.scissorTransitionTimer = null;

    const rState = ensureScissorState(r);
    const deadline = Date.now() + SCISSOR_NIGHT_COUNTDOWN_MS;
    rState.nightTransitionDeadline = deadline;
    r.dayPaused = false;
    r.dayPausedType = null;
    r.dayRemainingMs = null;
    r.dayDiscussionDeadline = deadline;

    ctx.io.to(roomId).emit("dayDiscussionStarted", { deadline });
    ctx.io.to(roomId).emit("roomUpdated", toPublicRoom(r));

    r.scissorNightTimer = setTimeout(() => {
      const current = ctx.rooms[roomId];
      if (!current || current.gameOver || current.phase !== "day") return;
      if (current.scissorState?.nightTransitionDeadline !== deadline) return;
      current.scissorNightTimer = null;
      current.scissorState.nightTransitionDeadline = null;

      deps.checkAndEndGame(roomId, "after_scissor_throw");
      if (current.gameOver) return;
      deps.enterNextNight(roomId);
    }, SCISSOR_NIGHT_COUNTDOWN_MS);
  }, animDelayMs);

  return { ok: true };
}
