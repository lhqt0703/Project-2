import type { Room } from "./serverTypes.js";
import { randomUUID } from "node:crypto";
import {
  CO_TY_PHU_2_TILE_COUNT, CO_TY_PHU_2_START_PRICE, CO_TY_PHU_2_LEVEL_VALUES,
  CO_TY_PHU_2_ORGANIZER_TILE, CO_TY_PHU_2_ORGANIZER_BONUSES,
  CO_TY_PHU_2_CARD_TILES, CO_TY_PHU_2_CARDS,
  getCoTyPhu2PurchasePrice,
  type CoTyPhu2State, type CoTyPhu2Result, type LandLevel,
} from "./shared/coTyPhu2.js";
import { CO_TY_PHU_DEFAULT_STARTING_MONEY } from "./coTyPhu.js";

export function recalculateCoTyPhu2LandValues(state: CoTyPhu2State): void {
  const bonusRate = CO_TY_PHU_2_ORGANIZER_BONUSES[state.organizerTier ?? 0] ?? 0;
  for (const land of state.lands) {
    const baseValue = Math.round(CO_TY_PHU_2_LEVEL_VALUES[land.level] * (1 + (land.permanentBonusRate ?? 0)));
    land.value = (land.ownerId && land.ownerId === state.organizerId)
      ? Math.round(baseValue * (1 + bonusRate))
      : baseValue;
    if (land.allIn) land.value *= 11;
  }
}

export function startCoTyPhu2Round(room: Room): void {
  room.coTyPhu2State = {
    lands: Array.from({ length: CO_TY_PHU_2_TILE_COUNT }, (_, index) => index + 1)
      .filter(tile => tile !== 1 && tile !== CO_TY_PHU_2_ORGANIZER_TILE && !CO_TY_PHU_2_CARD_TILES.includes(tile))
      .map(tile => ({
        tile, ownerId: null, level: 0, value: CO_TY_PHU_2_START_PRICE,
      })),
    positions: Object.fromEntries(room.players.map(({ id }) => [id, 1])),
    balances: Object.fromEntries(room.players.map(({ id }) => [id, CO_TY_PHU_DEFAULT_STARTING_MONEY])),
    organizerId: null,
    organizerTier: 0,
    cardReceipts: [],
    transactions: [],
    bankruptPlayerIds: [],
  };
  room.phase = "playing";
  room.gameOver = false;
  room.hasPlayedMatch = true;
}

// Only server-approved movement calls this; clients never supply a step count.
export function moveCoTyPhu2Player(state: CoTyPhu2State, playerId: string, steps: number): void {
  const position = state.positions[playerId];
  if (state.bankruptPlayerIds?.includes(playerId) || position === undefined || !Number.isSafeInteger(steps) || steps < 1
    || !Number.isSafeInteger(position - 1 + steps)) return;
  const destroyedTiles = recordCoTyPhu2Action(state, playerId);
  const distance = position - 1 + steps;
  const passes = Math.floor(distance / CO_TY_PHU_2_TILE_COUNT);
  state.positions[playerId] = distance % CO_TY_PHU_2_TILE_COUNT + 1;
  if (passes === 0) return;
  for (const land of state.lands) {
    if (land.ownerId !== playerId || destroyedTiles.has(land.tile)) continue;
    land.level = Math.min(4, land.level + passes) as LandLevel;
  }
  recalculateCoTyPhu2LandValues(state);
}

// ponytail: Không suy đoán xúc xắc; chỉ hành động hợp lệ của người khác mới ngắt lượt liên tiếp.
export function recordCoTyPhu2Action(state: CoTyPhu2State, playerId: string): Set<number> {
  const destroyedTiles = new Set<number>();
  for (const land of state.lands) {
    const effect = land.allIn;
    if (!effect) continue;
    if (effect.playerId !== playerId) effect.otherPlayerActed = true;
    else if (effect.otherPlayerActed) {
      effect.otherPlayerActed = false;
      effect.remainingTurns -= 1;
      if (effect.remainingTurns === 0) {
        destroyedTiles.add(land.tile);
        land.level = 0;
        delete land.allIn;
      }
    }
  }
  recalculateCoTyPhu2LandValues(state);
  return destroyedTiles;
}

export function useCoTyPhu2Card(room: Room, playerId: string, receiptId: unknown): CoTyPhu2Result {
  const state = room.coTyPhu2State;
  if (room.gameMode !== "co_ty_phu_2" || room.phase !== "playing" || room.gameOver || !state || state.bankruptPlayerIds?.includes(playerId)
    || !room.players.some(player => player.id === playerId)) return { ok: false, message: "Bạn không thể sử dụng thẻ trong ván này." };
  const receipt = state.cardReceipts?.find(card => card.id === receiptId && card.playerId === playerId);
  if (!receipt || receipt.usedAt !== undefined || receipt.code !== 13) return { ok: false, message: "Thẻ không khả dụng hoặc đã được sử dụng." };
  const land = state.lands.find(land => land.tile === state.positions[playerId]);
  if (!land || land.ownerId !== playerId) return { ok: false, message: "Bạn phải đứng trên ô đất thuộc sở hữu của mình." };
  if (land.allIn) return { ok: false, message: "Ô đất này đang có hiệu ứng Tất tay." };
  recordCoTyPhu2Action(state, playerId);
  land.allIn = { playerId, remainingTurns: 3, otherPlayerActed: false };
  receipt.usedAt = Date.now();
  receipt.usedTile = land.tile;
  recalculateCoTyPhu2LandValues(state);
  return { ok: true };
}

export function payCoTyPhu2Rent(room: Room, playerId: string, tile: unknown, quit = false): CoTyPhu2Result {
  const state = room.coTyPhu2State;
  if (room.gameMode !== "co_ty_phu_2" || room.phase !== "playing" || room.gameOver || !state || state.bankruptPlayerIds?.includes(playerId)
    || !room.players.some(player => player.id === playerId)) return { ok: false, message: "Bạn không thể thao tác trong ván này." };
  const land = state.lands.find(land => land.tile === tile);
  const position = state.positions[playerId];
  if (!land?.ownerId || land.ownerId === playerId || position === undefined || position === land.tile)
    return { ok: false, message: "Không thể trả tiền tại ô này." };
  const balance = state.balances[playerId] ?? 0;
  const assets = state.lands.filter(owned => owned.ownerId === playerId).reduce((total, owned) => total + owned.value, 0);
  const bankrupt = balance + assets < land.value || (quit && balance < land.value);
  if (balance < land.value && !bankrupt) return { ok: false, reason: "insufficient_cash", message: "Bạn thiếu tiền mặt nhưng tổng tài sản vẫn đủ trả. Cần bổ sung tiền trước khi thanh toán." };
  const amount = bankrupt ? balance : land.value;
  const previousLevels = bankrupt ? new Map(state.lands.filter(owned => owned.ownerId === playerId).map(owned => [owned.tile, owned.level])) : null;
  moveCoTyPhu2Player(state, playerId, (land.tile - position + CO_TY_PHU_2_TILE_COUNT) % CO_TY_PHU_2_TILE_COUNT);
  state.balances[playerId] = balance - amount;
  state.balances[land.ownerId] = (state.balances[land.ownerId] ?? 0) + amount;
  if (bankrupt) {
    (state.bankruptPlayerIds ??= []).push(playerId);
    for (const owned of state.lands) {
      if (owned.ownerId === playerId) {
        owned.ownerId = null;
        owned.level = previousLevels?.get(owned.tile) ?? owned.level;
      }
      if (owned.allIn?.playerId === playerId) delete owned.allIn;
    }
    if (state.organizerId === playerId) state.organizerId = null;
    recalculateCoTyPhu2LandValues(state);
  }
  const payer = room.players.find(player => player.id === playerId)!;
  const receiver = room.players.find(player => player.id === land.ownerId)!;
  state.transactions ??= [];
  state.transactions.push({ id: randomUUID(), payerId: playerId, payerName: payer.name,
    receiverId: receiver.id, receiverName: receiver.name, amount, tile: land.tile, createdAt: Date.now(), bankrupt });
  return { ok: true };
}

export function buyCoTyPhu2Land(room: Room, playerId: string, tile: unknown): CoTyPhu2Result {
  const state = room.coTyPhu2State;
  if (room.gameMode !== "co_ty_phu_2" || room.phase !== "playing" || room.gameOver || !state || state.bankruptPlayerIds?.includes(playerId)
    || !room.players.some(({ id }) => id === playerId)) {
    return { ok: false, message: "Bạn không thể thao tác trong ván này." };
  }
  const land = state.lands.find(land => land.tile === tile);
  if (!land || land.ownerId !== null || CO_TY_PHU_2_CARD_TILES.includes(land.tile)) {
    return { ok: false, message: "Không thể mua ô này." };
  }
  const balance = state.balances[playerId] ?? 0;
  const price = getCoTyPhu2PurchasePrice(land);
  if (balance < price) return { ok: false, message: "Bạn không đủ tiền mua đất." };
  // ponytail: Suy ra đường đi tiến ngắn nhất từ ô đã đứng tới ô mua, không cần lượt chơi.
  const position = state.positions[playerId] ?? 1;
  moveCoTyPhu2Player(state, playerId, (land.tile - position + CO_TY_PHU_2_TILE_COUNT) % CO_TY_PHU_2_TILE_COUNT);
  state.positions[playerId] = land.tile;
  state.balances[playerId] = balance - price;
  land.ownerId = playerId;
  recalculateCoTyPhu2LandValues(state);
  return { ok: true };
}

export function upgradeCoTyPhu2Land(room: Room, playerId: string, tile: unknown): CoTyPhu2Result {
  const state = room.coTyPhu2State;
  if (room.gameMode !== "co_ty_phu_2" || room.phase !== "playing" || room.gameOver || !state || state.bankruptPlayerIds?.includes(playerId)
    || !room.players.some(({ id }) => id === playerId)) {
    return { ok: false, message: "Bạn không thể thao tác trong ván này." };
  }
  const land = state.lands.find(land => land.tile === tile);
  if (!land || land.ownerId !== playerId || CO_TY_PHU_2_CARD_TILES.includes(land.tile)) {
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
  if (room.gameMode !== "co_ty_phu_2" || room.phase !== "playing" || room.gameOver || !state || state.bankruptPlayerIds?.includes(playerId)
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

export function receiveCoTyPhu2Card(room: Room, playerId: string, tile: unknown, code: unknown): CoTyPhu2Result {
  const state = room.coTyPhu2State;
  const player = room.players.find(({ id }) => id === playerId);
  if (room.gameMode !== "co_ty_phu_2" || room.phase !== "playing" || room.gameOver || !state || !player || state.bankruptPlayerIds?.includes(playerId)
    || state.positions[playerId] === undefined) {
    return { ok: false, message: "Bạn không thể nhận thẻ trong ván này." };
  }
  if (typeof tile !== "number" || !CO_TY_PHU_2_CARD_TILES.includes(tile)) {
    return { ok: false, message: "Ô này không phải ô bốc thẻ." };
  }
  const card = CO_TY_PHU_2_CARDS.find(card => card.code === code);
  if (!card) return { ok: false, message: "Mã thẻ này chưa được khai báo." };
  if (state.positions[playerId] === tile) {
    return { ok: false, message: "Bạn đã nhận thẻ ở ô này. Hãy di chuyển trước khi bốc lại." };
  }
  // ponytail: Dùng cùng đường đi tiến ngắn nhất như thao tác mua đất; chưa áp dụng luật trên thẻ.
  moveCoTyPhu2Player(state, playerId, (tile - state.positions[playerId]! + CO_TY_PHU_2_TILE_COUNT) % CO_TY_PHU_2_TILE_COUNT);
  (state.cardReceipts ??= []).push({
    id: randomUUID(), playerId, playerName: player.name, code: card.code, cardName: card.name,
    tile, receivedAt: Date.now(),
  });
  return { ok: true };
}
