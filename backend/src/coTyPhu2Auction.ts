import { randomUUID } from "node:crypto";
import type { Room } from "./serverTypes.js";
import { getCoTyPhu2PurchasePrice, type CoTyPhu2Result } from "./shared/coTyPhu2.js";
import { payCoTyPhu2Rent, recalculateCoTyPhu2LandValues } from "./coTyPhu2.js";

// Giá kín không nằm trong Room: mọi đường phát room/reconnect đều không thể làm lộ giá trước khi công bố.
const sealedBids = new WeakMap<Room, { auctionId: string; bids: Record<string, number> }>();

export function coTyPhu2AuctionAction(room: Room, playerId: string, input: Record<string, unknown>): CoTyPhu2Result {
  const state = room.coTyPhu2State;
  const fail = (message: string): CoTyPhu2Result => ({ ok: false, message });
  if (!state || room.gameMode !== "co_ty_phu_2" || room.phase !== "playing" || room.gameOver
    || state.bankruptPlayerIds?.includes(playerId) || !room.players.some(p => p.id === playerId)) {
    return fail("Bạn không thể thao tác trong ván này.");
  }

  if (input.action === "start" || input.action === "quit") {
    if (state.auction && state.auction.status !== "finished") return fail("Phòng đang có phiên đấu giá.");
    const debt = state.lands.find(l => l.tile === input.tile);
    const cash = state.balances[playerId] ?? 0;
    const totalAssets = cash + state.lands.filter(l => l.ownerId === playerId).reduce((sum, l) => sum + l.value, 0);
    if (!debt?.ownerId || debt.ownerId === playerId || state.positions[playerId] === debt.tile || cash >= debt.value) {
      return fail("Khoản thanh toán không còn hợp lệ.");
    }
    if (input.action === "quit") {
      return payCoTyPhu2Rent(room, playerId, debt.tile, true);
    }
    if (totalAssets < debt.value) {
      return fail("Tổng tài sản của bạn không đủ để thanh toán nợ này.");
    }
    state.auction = {
      id: randomUUID(),
      sellerId: playerId,
      debtTile: debt.tile,
      tile: null,
      discount: 15,
      startingPrice: 0,
      mode: "free",
      status: "selecting",
      bidderIds: room.players.filter(p => p.id !== playerId && !state.bankruptPlayerIds?.includes(p.id)).map(p => p.id),
      lockedIds: [],
    };
    return { ok: true };
  }

  const auction = state.auction;
  if (!auction || input.auctionId !== auction.id) return fail("Phiên đấu giá đã thay đổi.");
  const seller = auction.sellerId === playerId;

  if (input.action === "close") {
    if (!seller) return fail("Chỉ người mở đấu giá mới có quyền đóng phiên.");
    delete state.auction;
    sealedBids.delete(room);
    return { ok: true };
  }

  if (input.action === "configure") {
    if (!seller) return fail("Chỉ người bán mới có quyền thiết lập ô đất đấu giá.");
    const tileNum = typeof input.tile === "number" ? input.tile : auction.tile;
    const land = state.lands.find(l => l.tile === tileNum && l.ownerId === playerId);
    if (!land) return fail("Ô đất không thuộc quyền sở hữu của bạn.");
    const discount = typeof input.discount === "number" && Number.isFinite(input.discount)
      ? Math.max(0, Math.min(100, Math.round(input.discount)))
      : auction.discount;
    const mode = ["free", "round", "sealed"].includes(String(input.mode))
      ? (input.mode as typeof auction.mode)
      : auction.mode;

    auction.tile = land.tile;
    auction.discount = discount;
    auction.mode = mode;
    auction.startingPrice = Math.round(getCoTyPhu2PurchasePrice(land) * (1 - discount / 100));
    auction.status = "open";
    auction.bidderIds = room.players.filter(p => p.id !== playerId && !state.bankruptPlayerIds?.includes(p.id)).map(p => p.id);
    auction.lockedIds = [];
    delete auction.results;
    delete auction.winnerId;

    if (mode === "sealed") {
      sealedBids.set(room, { auctionId: auction.id, bids: {} });
    } else {
      sealedBids.delete(room);
    }
    return { ok: true };
  }

  const land = state.lands.find(l => l.tile === auction.tile);
  if (auction.status !== "open" || !land || land.ownerId !== auction.sellerId) {
    return fail("Phiên đấu giá không còn mở hoặc ô đất không hợp lệ.");
  }

  const settle = (winnerId: string, amount: number): CoTyPhu2Result => {
    if ((state.balances[winnerId] ?? 0) < amount) return fail("Người thắng không đủ tiền mặt để thanh toán.");
    state.balances[winnerId] = (state.balances[winnerId] ?? 0) - amount;
    state.balances[auction.sellerId] = (state.balances[auction.sellerId] ?? 0) + amount;
    land.ownerId = winnerId;
    auction.winnerId = winnerId;
    auction.status = "finished";
    const payer = room.players.find(p => p.id === winnerId)!;
    const receiver = room.players.find(p => p.id === auction.sellerId)!;
    (state.transactions ??= []).push({
      id: randomUUID(),
      payerId: winnerId,
      payerName: payer.name,
      receiverId: receiver.id,
      receiverName: receiver.name,
      amount,
      tile: land.tile,
      createdAt: Date.now(),
    });
    recalculateCoTyPhu2LandValues(state);
    return { ok: true };
  };

  if (input.action === "bid") {
    if (!auction.bidderIds.includes(playerId)) return fail("Bạn không thuộc danh sách người tham gia đấu giá này.");
    const amount = Number(input.amount);
    if (!Number.isSafeInteger(amount) || amount < 0) return fail("Số tiền đấu giá không hợp lệ.");
    if (amount > (state.balances[playerId] ?? 0)) return fail("Số tiền đấu giá vượt quá số tiền bạn đang có.");

    if (auction.mode !== "sealed") {
      if (amount < auction.startingPrice) return fail(`Số tiền phải đạt tối thiểu giá khởi điểm (${auction.startingPrice.toLocaleString("vi-VN")} tỷ).`);
      return settle(playerId, amount);
    }

    // Đấu giá kín
    if (auction.lockedIds.includes(playerId)) return fail("Bạn đã chốt giá rồi.");
    if (amount > 0 && amount < auction.startingPrice) {
      return fail(`Giá đấu phải từ giá khởi điểm (${auction.startingPrice.toLocaleString("vi-VN")} tỷ) trở lên hoặc chọn bỏ qua (0 tỷ).`);
    }
    const privateState = sealedBids.get(room);
    if (!privateState || privateState.auctionId !== auction.id) return fail("Không tìm thấy phiên giá kín.");
    privateState.bids[playerId] = amount;
    auction.lockedIds.push(playerId);
    return { ok: true };
  }

  if (input.action === "reveal") {
    if (!seller || auction.mode !== "sealed") return fail("Chỉ người bán trong chế độ Đấu giá kín mới có thể công bố kết quả.");
    const privateState = sealedBids.get(room);
    if (!privateState || privateState.auctionId !== auction.id) return fail("Không tìm thấy dữ liệu giá kín.");
    auction.results = { ...privateState.bids };
    let best = 0;
    for (const [id, bid] of Object.entries(auction.results)) {
      if (auction.bidderIds.includes(id) && bid > best) {
        best = bid;
      }
    }
    const winners = auction.bidderIds.filter(id => (auction.results?.[id] ?? 0) === best && best >= auction.startingPrice);
    if (winners.length === 1) {
      return settle(winners[0]!, best);
    }
    auction.status = "finished";
    return { ok: true };
  }

  return fail("Thao tác không hợp lệ.");
}

