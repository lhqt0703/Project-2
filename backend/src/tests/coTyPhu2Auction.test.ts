import test from "node:test";
import assert from "node:assert/strict";
import { startCoTyPhu2Round } from "../coTyPhu2.js";
import { coTyPhu2AuctionAction } from "../coTyPhu2Auction.js";
import type { Room } from "../serverTypes.js";

function createAuctionRoom(): Room {
  const room: Room = {
    id: "test-auction-room",
    name: "Phòng Test Đấu Giá",
    hostId: "player-a",
    phase: "lobby",
    gameMode: "co_ty_phu_2",
    players: [
      { id: "player-a", name: "Người A", isHost: true, isReady: true, joinedAt: 1 },
      { id: "player-b", name: "Người B", isHost: false, isReady: true, joinedAt: 2 },
      { id: "player-c", name: "Người C", isHost: false, isReady: true, joinedAt: 3 },
    ],
    messages: [],
    activityLogs: [],
    actionTimers: {},
    roundTimer: null,
    gameOver: false,
    hasPlayedMatch: false,
  };
  startCoTyPhu2Round(room);
  return room;
}

test("Đấu giá: kiểm tra đủ tổng tài sản mới được mở đấu giá", () => {
  const room = createAuctionRoom();
  const state = room.coTyPhu2State!;

  // Người B sở hữu ô 10 có giá 2000
  const debtLand = state.lands.find(l => l.tile === 10)!;
  debtLand.ownerId = "player-b";
  debtLand.value = 2000;

  // Người A có 500 tiền mặt, sở hữu ô 4 có giá 1800 -> Tổng tài sản = 2300 >= 2000
  state.balances["player-a"] = 500;
  const ownedLand = state.lands.find(l => l.tile === 4)!;
  ownedLand.ownerId = "player-a";
  ownedLand.value = 1800;

  const result = coTyPhu2AuctionAction(room, "player-a", { action: "start", tile: 10 });
  assert.equal(result.ok, true);
  assert.ok(state.auction);
  assert.equal(state.auction.sellerId, "player-a");
  assert.equal(state.auction.status, "selecting");
});

test("Đấu giá: configure chọn ô, giảm giá 30%, tính giá khởi điểm chuẩn", () => {
  const room = createAuctionRoom();
  const state = room.coTyPhu2State!;

  const debtLand = state.lands.find(l => l.tile === 10)!;
  debtLand.ownerId = "player-b";
  debtLand.value = 2000;

  state.balances["player-a"] = 500;
  const ownedLand = state.lands.find(l => l.tile === 17)!;
  ownedLand.ownerId = "player-a";
  ownedLand.level = 3;
  // Cấp 3: 100 + 3600 = 3700. Thêm permanent bonus 100% (+1.0) -> tổng 7400
  ownedLand.permanentBonusRate = 1.0;
  ownedLand.value = 7400;

  coTyPhu2AuctionAction(room, "player-a", { action: "start", tile: 10 });
  const auctionId = state.auction!.id;

  // Chọn ô 17, giảm 30% -> 7400 * (1 - 0.3) = 5180
  const configRes = coTyPhu2AuctionAction(room, "player-a", {
    action: "configure",
    auctionId,
    tile: 17,
    discount: 30,
    mode: "free",
  });
  assert.equal(configRes.ok, true);
  assert.equal(state.auction!.tile, 17);
  assert.equal(state.auction!.discount, 30);
  assert.equal(state.auction!.startingPrice, 5180);
  assert.equal(state.auction!.status, "open");
});

test("Đấu giá tự do/vòng: người thắng trả tiền và nhận quyền sở hữu đất", () => {
  const room = createAuctionRoom();
  const state = room.coTyPhu2State!;

  const debtLand = state.lands.find(l => l.tile === 10)!;
  debtLand.ownerId = "player-b";
  debtLand.value = 2000;

  state.balances["player-a"] = 500;
  state.balances["player-c"] = 10000;

  const land17 = state.lands.find(l => l.tile === 17)!;
  land17.ownerId = "player-a";
  land17.level = 3;
  land17.permanentBonusRate = 1.0;
  land17.value = 7400;

  coTyPhu2AuctionAction(room, "player-a", { action: "start", tile: 10 });
  const auctionId = state.auction!.id;

  coTyPhu2AuctionAction(room, "player-a", {
    action: "configure",
    auctionId,
    tile: 17,
    discount: 30,
    mode: "free",
  });

  // Người C thắng đấu giá ngoài đời và nhập 5500 tỷ trên máy
  const bidRes = coTyPhu2AuctionAction(room, "player-c", {
    action: "bid",
    auctionId,
    amount: 5500,
  });
  assert.equal(bidRes.ok, true);
  assert.equal(state.auction!.status, "finished");
  assert.equal(state.auction!.winnerId, "player-c");
  assert.equal(state.balances["player-c"], 10000 - 5500); // 4500
  assert.equal(state.balances["player-a"], 500 + 5500); // 6000
  assert.equal(land17.ownerId, "player-c");
});

test("Đấu giá kín: chốt giá bí mật, người bán công bố, người trả cao nhất thắng", () => {
  const room = createAuctionRoom();
  const state = room.coTyPhu2State!;

  const debtLand = state.lands.find(l => l.tile === 10)!;
  debtLand.ownerId = "player-b";
  debtLand.value = 2000;

  state.balances["player-a"] = 500;
  state.balances["player-b"] = 8000;
  state.balances["player-c"] = 10000;

  const land17 = state.lands.find(l => l.tile === 17)!;
  land17.ownerId = "player-a";
  land17.level = 3;
  land17.value = 3700;

  coTyPhu2AuctionAction(room, "player-a", { action: "start", tile: 10 });
  const auctionId = state.auction!.id;

  coTyPhu2AuctionAction(room, "player-a", {
    action: "configure",
    auctionId,
    tile: 17,
    discount: 15,
    mode: "sealed",
  });

  // B đặt 4000
  const bidB = coTyPhu2AuctionAction(room, "player-b", { action: "bid", auctionId, amount: 4000 });
  assert.equal(bidB.ok, true);

  // C đặt 6000
  const bidC = coTyPhu2AuctionAction(room, "player-c", { action: "bid", auctionId, amount: 6000 });
  assert.equal(bidC.ok, true);

  // Người A công bố kết quả
  const revealRes = coTyPhu2AuctionAction(room, "player-a", { action: "reveal", auctionId });
  assert.equal(revealRes.ok, true);
  assert.equal(state.auction!.winnerId, "player-c");
  assert.equal(state.balances["player-c"], 10000 - 6000);
  assert.equal(state.balances["player-a"], 500 + 6000);
  assert.equal(land17.ownerId, "player-c");
});
