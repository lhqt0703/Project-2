import assert from "node:assert/strict";
import { calculateWolfBiteResults } from "../nightFlow.js";
import { ALPHA_WOLF_ROLE, MIRROR_WOLF_ROLE, getActiveWolves, isOnlyMirrorWolfAlive, isWolfRole } from "../roomState.js";
import type { Room } from "../serverTypes.js";

function makeRoom(
  playerRoles: Record<string, string>,
  opts?: { wolfBonusBiteThisNight?: boolean; wolfBonusBiteSmoothTied?: boolean },
): Room {
  return {
    id: "alpha-test",
    hostId: "host",
    phase: "night",
    players: Object.keys(playerRoles).map((id) => ({ id, name: id, connected: true })),
    playerRoles,
    deadPlayers: [],
    daNghichState: {},
    wolfBonusBiteThisNight: opts?.wolfBonusBiteThisNight === true,
    gameRules: {
      twoHeartsFirstTwoNights: false,
      forceWolfBiteFirstNight: false,
      wolfBonusBiteSmoothTied: opts?.wolfBonusBiteSmoothTied === true,
    },
  } as unknown as Room;
}

// 0. Sói đầu đàn is a wolf role and keeps Sói gương active when alive
assert.equal(isWolfRole(ALPHA_WOLF_ROLE), true);
const roomWithMirror = makeRoom({ alpha: ALPHA_WOLF_ROLE, mirror: MIRROR_WOLF_ROLE, A: "Dân làng" });
assert.equal(isOnlyMirrorWolfAlive(roomWithMirror), false);
assert.deepEqual(getActiveWolves(roomWithMirror), ["alpha", "mirror"]);

// 1. User Example 1: 3 wolves (2->A, 1->B) + alpha (->C) => tie A(2) vs C(2) => C
{
  const room = makeRoom({ w1: "Sói", w2: "Sói", w3: "Sói", alpha: ALPHA_WOLF_ROLE });
  const res = calculateWolfBiteResults(
    room,
    { w1: "A", w2: "A", w3: "B", alpha: "C" },
    {},
    ["w1", "w2", "w3", "alpha"],
    room.gameRules,
    () => null,
  );
  assert.equal(res.killedTonight, "C");
}

// 2. User Example 2: 4 wolves (3->A, 1->B) + alpha (->B) => tie A(3) vs B(3) => B
{
  const room = makeRoom({ w1: "Sói", w2: "Sói", w3: "Sói", w4: "Sói", alpha: ALPHA_WOLF_ROLE });
  const res = calculateWolfBiteResults(
    room,
    { w1: "A", w2: "A", w3: "A", w4: "B", alpha: "B" },
    {},
    ["w1", "w2", "w3", "w4", "alpha"],
    room.gameRules,
    () => null,
  );
  assert.equal(res.killedTonight, "B");
}

// 3. User Example 3: 3 wolves (3->A) + alpha (->C) => A(3) > C(2) => A
{
  const room = makeRoom({ w1: "Sói", w2: "Sói", w3: "Sói", alpha: ALPHA_WOLF_ROLE });
  const res = calculateWolfBiteResults(
    room,
    { w1: "A", w2: "A", w3: "A", alpha: "C" },
    {},
    ["w1", "w2", "w3", "alpha"],
    room.gameRules,
    () => null,
  );
  assert.equal(res.killedTonight, "A");
}

// 4. Bonus bite (smooth tied): 1 wolf votes A&B, alpha votes C&D => C(2), D(2) beat A(1), B(1)
{
  const room = makeRoom({ w1: "Sói", alpha: ALPHA_WOLF_ROLE }, { wolfBonusBiteThisNight: true, wolfBonusBiteSmoothTied: true });
  const res = calculateWolfBiteResults(
    room,
    { w1: "A", alpha: "C" },
    { w1: "B", alpha: "D" },
    ["w1", "alpha"],
    room.gameRules,
    () => null,
  );
  assert.deepEqual([res.killedTonight, res.killedTonightExtra].sort(), ["C", "D"]);
}

// 5. Bonus bite (smooth tied): 3-way tie at top with alpha picking 2 of them => alpha's 2 win
{
  const room = makeRoom({ w1: "Sói", w2: "Sói", alpha: ALPHA_WOLF_ROLE }, { wolfBonusBiteThisNight: true, wolfBonusBiteSmoothTied: true });
  // w1: A, B; w2: A, B; alpha: C, D => A:2, B:2, C:2, D:2 (4-way tie)
  const res = calculateWolfBiteResults(
    room,
    { w1: "A", w2: "A", alpha: "C" },
    { w1: "B", w2: "B", alpha: "D" },
    ["w1", "w2", "alpha"],
    room.gameRules,
    () => null,
  );
  assert.deepEqual([res.killedTonight, res.killedTonightExtra].sort(), ["C", "D"]);
}

// 6. Bonus bite (smooth tied): clear #1 (A=3), tie at #2 between B(2) and C(2, alpha) => A & C
{
  const room = makeRoom({ w1: "Sói", w2: "Sói", w3: "Sói", alpha: ALPHA_WOLF_ROLE }, { wolfBonusBiteThisNight: true, wolfBonusBiteSmoothTied: true });
  // w1: A,B; w2: A,B; w3: A; alpha: C => A:3, B:2, C:2
  const res = calculateWolfBiteResults(
    room,
    { w1: "A", w2: "A", w3: "A", alpha: "C" },
    { w1: "B", w2: "B", w3: null, alpha: null },
    ["w1", "w2", "w3", "alpha"],
    room.gameRules,
    () => null,
  );
  assert.equal(res.killedTonight, "A");
  assert.equal(res.killedTonightExtra, "C");
}

// 7. Bonus bite (legacy mode, c >= 2): clear #1 (A=3), tie at #2 between B(2) and C(2, alpha) => A & C
{
  const room = makeRoom({ w1: "Sói", w2: "Sói", w3: "Sói", alpha: ALPHA_WOLF_ROLE }, { wolfBonusBiteThisNight: true, wolfBonusBiteSmoothTied: false });
  const res = calculateWolfBiteResults(
    room,
    { w1: "A", w2: "A", w3: "A", alpha: "C" },
    { w1: "B", w2: "B", w3: null, alpha: null },
    ["w1", "w2", "w3", "alpha"],
    room.gameRules,
    () => null,
  );
  assert.equal(res.killedTonight, "A");
  assert.equal(res.killedTonightExtra, "C");
}

console.log("alphaWolf.test.ts: all assertions passed");
