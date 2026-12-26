import assert from "node:assert/strict";
import {
  SCISSOR_MASTER_ROLE,
  clearScissorTimers,
  handleScissorReveal,
  handleScissorThrow,
} from "../scissorMaster.js";
import type { ServerContext } from "../serverContext.js";
import type { Room } from "../serverTypes.js";

function makeMockCtx() {
  const emitted: Array<{ target: string; event: string; payload: unknown }> = [];
  const io = {
    to(target: string) {
      return {
        emit(event: string, payload: unknown) {
          emitted.push({ target, event, payload });
        },
      };
    },
  };
  const ctx = {
    io,
    rooms: {} as Record<string, Room>,
    activeRooms: new Set<string>(),
  } as unknown as ServerContext;
  return { ctx, emitted };
}

function makeRoom(id: string): Room {
  return {
    id,
    hostId: "host",
    phase: "day",
    nightCount: 1,
    players: [
      { id: "host", name: "Host", connected: true },
      { id: "scissor", name: "Kéo thủ P", connected: true },
      { id: "wolf1", name: "Sói 1", connected: true },
      { id: "wolf2", name: "Sói 2", connected: true },
      { id: "villager", name: "Dân 1", connected: true },
    ],
    playerRoles: {
      scissor: SCISSOR_MASTER_ROLE,
      wolf1: "Sói",
      wolf2: "Sói gương",
      villager: "Dân làng",
    },
    publicRevealedRolesByPlayerId: {},
    deadPlayers: [],
    dayDiscussionDeadline: Date.now() + 120_000,
    dayDeadline: null,
    trialStage: "none",
    gameLog: [{ night: 1, at: Date.now(), entries: [] }],
    gameEventLog: [],
    daNghichState: {},
  };
}

// 1. Reveal pauses discussion, reveals badge publicly, logs scissor_reveal
{
  const { ctx, emitted } = makeMockCtx();
  const room = makeRoom("r1");
  ctx.rooms[room.id] = room;

  const res = handleScissorReveal(ctx, room.id, room, "scissor");
  assert.equal(res.ok, true);
  assert.equal(room.publicRevealedRolesByPlayerId?.scissor, SCISSOR_MASTER_ROLE);
  assert.equal(room.dayPaused, true);
  assert.equal(room.dayPausedType, "discussion");
  assert.equal(room.scissorState?.activeActorId, "scissor");
  assert.ok(room.gameLog?.[0]?.entries.some((e) => e.type === "scissor_reveal" && e.phase === "day"));
  assert.ok(emitted.some((e) => e.event === "publicRolesRevealUpdated"));
  clearScissorTimers(room);
}

// 2. Reject reveal after discussion ended (voting active)
{
  const { ctx } = makeMockCtx();
  const room = makeRoom("r2");
  room.dayDiscussionDeadline = null;
  room.dayDeadline = Date.now() + 30_000;
  ctx.rooms[room.id] = room;

  const res = handleScissorReveal(ctx, room.id, room, "scissor");
  assert.equal(res.ok, false);
  if (!res.ok) assert.equal(res.reason, "discussion_ended");
}

// 3. Throw at wolf kills only wolf, logs scissor_throw (targetIsWolf=true, backlash=false), schedules 7s night countdown
{
  const { ctx, emitted } = makeMockCtx();
  const room = makeRoom("r3");
  ctx.rooms[room.id] = room;

  assert.equal(handleScissorReveal(ctx, room.id, room, "scissor").ok, true);
  let endedCalled = false;
  const res = handleScissorThrow(ctx, room.id, room, "scissor", "wolf1", {
    checkAndEndGame: () => { endedCalled = true; },
    enterNextNight: () => {},
  });
  assert.equal(res.ok, true);
  // Game end check is deferred until after the 7s countdown completes.
  assert.equal(endedCalled, false);
  assert.deepEqual(room.deadPlayers, ["wolf1"]);
  assert.equal(room.dayPaused, true);
  assert.equal(room.dayRemainingMs, 7000);
  assert.ok(room.scissorTransitionTimer != null);
  const throwLog = room.gameLog?.[0]?.entries.find((e) => e.type === "scissor_throw");
  assert.ok(throwLog && throwLog.type === "scissor_throw");
  assert.equal(throwLog.targetIsWolf, true);
  assert.equal(throwLog.backlash, false);
  assert.ok(emitted.some((e) => e.event === "scissorThrown"));
  clearScissorTimers(room);
}

// 4. Throw at non-wolf kills target AND triggers backlash killing Kéo thủ
{
  const { ctx, emitted } = makeMockCtx();
  const room = makeRoom("r4");
  ctx.rooms[room.id] = room;

  assert.equal(handleScissorReveal(ctx, room.id, room, "scissor").ok, true);
  const res = handleScissorThrow(ctx, room.id, room, "scissor", "villager", {
    checkAndEndGame: () => {},
    enterNextNight: () => {},
  });
  assert.equal(res.ok, true);
  assert.deepEqual(new Set(room.deadPlayers), new Set(["villager", "scissor"]));
  assert.equal(room.dayRemainingMs, 7000);
  const throwLog = room.gameLog?.[0]?.entries.find((e) => e.type === "scissor_throw");
  assert.ok(throwLog && throwLog.type === "scissor_throw");
  assert.equal(throwLog.targetIsWolf, false);
  assert.equal(throwLog.backlash, true);
  const thrownEvent = emitted.find((e) => e.event === "scissorThrown");
  assert.ok(thrownEvent);
  clearScissorTimers(room);
}

console.log("scissorMaster.test.ts PASSED");
