import assert from "node:assert/strict";
import {
  MIRROR_WOLF_ROLE,
  getActiveWolves,
  isOnlyMirrorWolfAlive,
  isWolfAlignedPlayer,
  isWolfRole,
} from "../roomState.js";
import type { Room } from "../serverTypes.js";

function makeRoom(playerRoles: Record<string, string>, deadPlayers: string[] = []): Room {
  return {
    id: "mirror-test",
    hostId: "host",
    phase: "night",
    players: Object.keys(playerRoles).map((id) => ({ id, name: id, connected: true })),
    playerRoles,
    deadPlayers,
    daNghichState: {},
  } as unknown as Room;
}

// 1. Sói gương is recognized as a wolf role (so Kẻ bị nguyền still detects it)
assert.equal(isWolfRole(MIRROR_WOLF_ROLE), true);

const roomWithBoth = makeRoom({
  mirror: MIRROR_WOLF_ROLE,
  wolf: "Sói",
  villager: "Dân làng",
});
assert.equal(isWolfAlignedPlayer(roomWithBoth, "mirror"), true);
assert.equal(isOnlyMirrorWolfAlive(roomWithBoth), false);
assert.deepEqual(getActiveWolves(roomWithBoth), ["mirror", "wolf"]);

// 2. When other wolf dies, Sói gương is the last wolf standing and cannot vote/bite
const roomOnlyMirror = makeRoom(
  {
    mirror: MIRROR_WOLF_ROLE,
    wolf: "Sói",
    villager: "Dân làng",
  },
  ["wolf"],
);
assert.equal(isWolfAlignedPlayer(roomOnlyMirror, "mirror"), true);
assert.equal(isOnlyMirrorWolfAlive(roomOnlyMirror), true);
assert.deepEqual(getActiveWolves(roomOnlyMirror), []);

// 3. Bán sói NOT yet aligned does not count as another living wolf
const roomWithUnalignedBanSoi = makeRoom({
  mirror: MIRROR_WOLF_ROLE,
  ban: "Bán sói",
  villager: "Dân làng",
});
assert.equal(isOnlyMirrorWolfAlive(roomWithUnalignedBanSoi), true);
assert.deepEqual(getActiveWolves(roomWithUnalignedBanSoi), []);

// 4. Bán sói aligned DOES allow Sói gương to vote/bite
const roomWithAlignedBanSoi = makeRoom({
  mirror: MIRROR_WOLF_ROLE,
  ban: "Bán sói",
  villager: "Dân làng",
});
roomWithAlignedBanSoi.daNghichState!.banSoiWolfAligned = true;
roomWithAlignedBanSoi.banSoiId = "ban";
assert.equal(isOnlyMirrorWolfAlive(roomWithAlignedBanSoi), false);
assert.deepEqual(getActiveWolves(roomWithAlignedBanSoi), ["mirror", "ban"]);

console.log("mirrorWolf.test.ts: all assertions passed");
