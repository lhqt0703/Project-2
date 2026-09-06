import type { Room } from "./serverTypes.js";
import {
  CO_TY_PHU_2_TILE_COUNT, CO_TY_PHU_2_START_PRICE, CO_TY_PHU_2_LEVEL_VALUES,
  CO_TY_PHU_2_ORGANIZER_TILE, CO_TY_PHU_2_ORGANIZER_BONUSES,
  type CoTyPhu2State, type CoTyPhu2Result, type LandLevel,
} from "./shared/coTyPhu2.js";
import { CO_TY_PHU_DEFAULT_STARTING_MONEY } from "./coTyPhu.js";

export function recalculateCoTyPhu2LandValues(state: CoTyPhu2State): void {
  const bonusRate = CO_TY_PHU_2_ORGANIZER_BONUSES[state.organizerTier ?? 0] ?? 0;
  for (const land of state.lands) {
    const baseValue = CO_TY_PHU_2_LEVEL_VALUES[land.level];
    land.value = (land.ownerId && land.ownerId === state.organizerId)
      ? Math.round(baseValue * (1 + bonusRate))
      : baseValue;
  }
}

export function startCoTyPhu2Round(room: Room): void {
  room.coTyPhu2State = {
    lands: Array.from({ length: CO_TY_PHU_2_TILE_COUNT }, (_, index) => index + 1)
      .filter(tile => tile !== 1 && tile !== CO_TY_PHU_2_ORGANIZER_TILE)
      .map(tile => ({
        tile, ownerId: null, level: 0, value: CO_TY_PHU_2_START_PRICE,
      })),
    positions: Object.fromEntries(room.players.map(({ id }) => [id, 1])),
    balances: Object.fromEntries(room.players.map(({ id }) => [id, CO_TY_PHU_DEFAULT_STARTING_MONEY])),
    organizerId: null,
    organizerTier: 0,
  };
  room.phase = "playing";
  room.gameOver = false;
  room.hasPlayedMatch = true;
}

// Only server-approved movement calls this; clients never supply a step count.
export function moveCoTyPhu2Player(state: CoTyPhu2State, playerId: string, steps: number): void {
  const position = state.positions[playerId];
  if (position === undefined || !Number.isSafeInteger(steps) || steps < 1
    || !Number.isSafeInteger(position - 1 + steps)) return;
  const distance = position - 1 + steps;
  const passes = Math.floor(distance / CO_TY_PHU_2_TILE_COUNT);
  state.positions[playerId] = distance % CO_TY_PHU_2_TILE_COUNT + 1;
  if (passes === 0) return;
  for (const land of state.lands) {
    if (land.ownerId !== playerId) continue;
    land.level = Math.min(4, land.level + passes) as LandLevel;
  }
  recalculateCoTyPhu2LandValues(state);
}

export function buyCoTyPhu2Land(room: Room, playerId: string, tile: unknown): CoTyPhu2Result {
  const state = room.coTyPhu2State;
  if (room.gameMode !== "co_ty_phu_2" || room.phase !== "playing" || room.gameOver || !state
    || !room.players.some(({ id }) => id === playerId)) {
    return { ok: false, message: "Bạn không thể thao tác trong ván này." };
  }
  const land = state.lands.find(land => land.tile === tile);
  if (!land || land.ownerId !== null) {
    return { ok: false, message: "Không thể mua ô này." };
  }
  const balance = state.balances[playerId] ?? 0;
  if (balance < CO_TY_PHU_2_START_PRICE) return { ok: false, message: "Bạn không đủ tiền mua đất." };
  // ponytail: Suy ra đường đi tiến ngắn nhất từ ô đã đứng tới ô mua, không cần lượt chơi.
  const position = state.positions[playerId] ?? 1;
  moveCoTyPhu2Player(state, playerId, (land.tile - position + CO_TY_PHU_2_TILE_COUNT) % CO_TY_PHU_2_TILE_COUNT);
  state.positions[playerId] = land.tile;
  state.balances[playerId] = balance - CO_TY_PHU_2_START_PRICE;
  land.ownerId = playerId;
  land.level = 0;
  recalculateCoTyPhu2LandValues(state);
  return { ok: true };
}

export function upgradeCoTyPhu2Land(room: Room, playerId: string, tile: unknown): CoTyPhu2Result {
  const state = room.coTyPhu2State;
  if (room.gameMode !== "co_ty_phu_2" || room.phase !== "playing" || room.gameOver || !state
    || !room.players.some(({ id }) => id === playerId)) {
    return { ok: false, message: "Bạn không thể thao tác trong ván này." };
  }
  const land = state.lands.find(land => land.tile === tile);
  if (!land || land.ownerId !== playerId) {
    return { ok: false, message: "Bạn không sở hữu ô đất này." };
  }
  if (land.level >= 4) {
    return { ok: false, message: "Ô đất đã đạt cấp tối đa." };
  }
  const position = state.positions[playerId] ?? 1;
  if (position === land.tile) {
    return { ok: false, message: "Bạn đang ở ô này rồi. Hãy đi tiếp vòng mới để nâng cấp." };
  }
  // Di chuyển tới ô đất nâng cấp: nếu qua ô 1, tất cả đất của người chơi (bao gồm ô này) được tăng cấp theo vòng
  const steps = (land.tile - position + CO_TY_PHU_2_TILE_COUNT) % CO_TY_PHU_2_TILE_COUNT;
  moveCoTyPhu2Player(state, playerId, steps);
  state.positions[playerId] = land.tile;
  // Sau đó nâng cấp thêm 1 cấp cho chính ô đất vừa dừng chân (tối đa cấp 4)
  land.level = Math.min(4, land.level + 1) as LandLevel;
  recalculateCoTyPhu2LandValues(state);
  return { ok: true };
}

export function claimCoTyPhu2Organizer(room: Room, playerId: string): CoTyPhu2Result {
  const state = room.coTyPhu2State;
  if (room.gameMode !== "co_ty_phu_2" || room.phase !== "playing" || room.gameOver || !state
    || !room.players.some(({ id }) => id === playerId)) {
    return { ok: false, message: "Bạn không thể thao tác trong ván này." };
  }
  const position = state.positions[playerId] ?? 1;
  if (position === CO_TY_PHU_2_ORGANIZER_TILE) {
    return { ok: false, message: "Bạn đang ở ô này rồi. Hãy di chuyển ô khác trước khi vào lại." };
  }
  const steps = (CO_TY_PHU_2_ORGANIZER_TILE - position + CO_TY_PHU_2_TILE_COUNT) % CO_TY_PHU_2_TILE_COUNT;
  moveCoTyPhu2Player(state, playerId, steps);
  state.positions[playerId] = CO_TY_PHU_2_ORGANIZER_TILE;
  state.organizerTier = Math.min(4, (state.organizerTier ?? 0) + 1);
  state.organizerId = playerId;
  recalculateCoTyPhu2LandValues(state);
  return { ok: true };
}



