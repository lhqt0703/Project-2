import assert from "node:assert/strict";
import test from "node:test";
import { buyCoTyPhu2Land, claimCoTyPhu2Organizer, receiveCoTyPhu2Card, moveCoTyPhu2Player, startCoTyPhu2Round, upgradeCoTyPhu2Land, useCoTyPhu2Card, payCoTyPhu2Rent } from "../coTyPhu2.js";
import { CO_TY_PHU_2_LEVEL_VALUES } from "../shared/coTyPhu2.js";
import type { Room } from "../serverTypes.js";

function setup() {
  const room: Room = { id: "ctp2", hostId: "a", gameMode: "co_ty_phu_2", players: [{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "c", name: "C" }] };
  startCoTyPhu2Round(room);
  return { room, state: room.coTyPhu2State! };
}

test("phá sản chuyển tiền còn lại, giải phóng đất giữ cấp và hiệu ứng vĩnh viễn, xóa Tất tay", () => {
  const { room, state } = setup();
  const own = state.lands.find(land => land.tile === 10)!;
  const target = state.lands.find(land => land.tile === 20)!;
  own.ownerId = "a"; own.level = 3; own.value = 100;
  own.permanentBonusRate = 1;
  own.allIn = { playerId: "a", remainingTurns: 3, otherPlayerActed: false };
  target.ownerId = "b"; target.level = 4; target.value = 10_000;
  state.balances.a = 100;
  state.positions.a = 48;
  assert.equal(payCoTyPhu2Rent(room, "a", 20).ok, true);
  assert.equal(state.balances.a, 0);
  assert.equal(state.balances.b, 10_100);
  assert.deepEqual(state.bankruptPlayerIds, ["a"]);
  assert.equal(own.ownerId, null);
  assert.equal(own.level, 3);
  assert.equal(own.allIn, undefined);
  assert.equal(own.permanentBonusRate, 1);
  assert.equal(state.transactions?.[0]?.amount, 100);
  assert.equal(state.transactions?.[0]?.bankrupt, true);
  const before = structuredClone(state);
  assert.equal(payCoTyPhu2Rent(room, "a", 20).ok, false);
  assert.equal(buyCoTyPhu2Land(room, "a", 2).ok, false);
  assert.equal(receiveCoTyPhu2Card(room, "a", 5, 13).ok, false);
  assert.equal(claimCoTyPhu2Organizer(room, "a").ok, false);
  assert.deepEqual(state, before);
  state.balances.c = 7399;
  assert.equal(buyCoTyPhu2Land(room, "c", 10).ok, false);
  state.balances.c = 7400;
  assert.equal(buyCoTyPhu2Land(room, "c", 10).ok, true);
  assert.equal(state.balances.c, 0);
  assert.equal(own.level, 3);
  assert.equal(own.ownerId, "c");
  startCoTyPhu2Round(room);
  assert.deepEqual(room.coTyPhu2State?.bankruptPlayerIds, []);
});

test("thiếu tiền mặt nhưng tổng tài sản đủ hoặc bằng khoản nợ không phá sản", () => {
  const { room, state } = setup();
  const target = state.lands.find(land => land.tile === 20)!;
  target.ownerId = "b"; target.level = 1; target.value = 600;
  state.lands[0]!.ownerId = "a";
  state.lands[0]!.value = 500;
  state.balances.a = 100;
  const before = structuredClone(state);
  assert.equal(payCoTyPhu2Rent(room, "a", 20).ok, false);
  assert.deepEqual(state, before);
});

test("đất vô chủ cấp 3 mua giá 3700, giữ cấp; phá sản tiền 0 vẫn ghi nhận", () => {
  const { room, state } = setup();
  const land = state.lands[0]!;
  land.level = 3;
  state.balances.b = 3700;
  assert.equal(buyCoTyPhu2Land(room, "b", land.tile).ok, true);
  assert.equal(state.balances.b, 0);
  assert.equal(land.level, 3);
  state.balances.a = 0;
  assert.equal(payCoTyPhu2Rent(room, "a", land.tile).ok, true);
  assert.equal(state.transactions?.[0]?.amount, 0);
  assert.ok(state.bankruptPlayerIds?.includes("a"));
});

test("Tất tay: 3 → 2 → 1 → 0, hành động liên tiếp không trừ lượt, giữ chủ và phá thành phố", () => {
  const { room, state } = setup();
  receiveCoTyPhu2Card(room, "a", 5, 13);
  buyCoTyPhu2Land(room, "a", 10);
  const land = state.lands.find(land => land.tile === 10)!;
  land.level = 2;
  const card = state.cardReceipts![0]!;
  assert.equal(useCoTyPhu2Card(room, "a", card.id).ok, true);
  assert.equal(land.value, 17_600);
  assert.equal(land.allIn?.remainingTurns, 3);
  assert.equal(card.usedTile, 10);
  assert.ok(card.usedAt);
  buyCoTyPhu2Land(room, "b", 18);
  buyCoTyPhu2Land(room, "c", 20);
  assert.equal(payCoTyPhu2Rent(room, "a", 18).ok, true);
  assert.equal(land.allIn?.remainingTurns, 2);
  buyCoTyPhu2Land(room, "a", 25);
  assert.equal(land.allIn?.remainingTurns, 2);
  receiveCoTyPhu2Card(room, "b", 28, 1);
  buyCoTyPhu2Land(room, "c", 30);
  receiveCoTyPhu2Card(room, "a", 28, 2);
  assert.equal(land.allIn?.remainingTurns, 1);
  payCoTyPhu2Rent(room, "b", 30);
  claimCoTyPhu2Organizer(room, "c");
  buyCoTyPhu2Land(room, "c", 40);
  payCoTyPhu2Rent(room, "a", 30);
  assert.equal(land.allIn, undefined);
  assert.equal(land.level, 0);
  assert.equal(land.ownerId, "a");
  assert.equal(land.value, 100);
});

test("Tất tay: chặn sai chủ thẻ/đất, dùng lại, dùng chồng, ván kết thúc; không mutate khi từ chối", () => {
  const { room, state } = setup();
  receiveCoTyPhu2Card(room, "a", 5, 13);
  const card = state.cardReceipts![0]!;
  let before = structuredClone(state);
  assert.equal(useCoTyPhu2Card(room, "a", card.id).ok, false);
  assert.equal(useCoTyPhu2Card(room, "b", card.id).ok, false);
  assert.equal(useCoTyPhu2Card(room, "outsider", card.id).ok, false);
  assert.deepEqual(state, before);
  buyCoTyPhu2Land(room, "b", 10);
  state.positions.a = 10;
  before = structuredClone(state);
  assert.equal(useCoTyPhu2Card(room, "a", card.id).ok, false);
  assert.deepEqual(state, before);
  buyCoTyPhu2Land(room, "a", 12);
  assert.equal(useCoTyPhu2Card(room, "a", card.id).ok, true);
  const second = { ...card, id: "second" };
  delete second.usedAt;
  delete second.usedTile;
  state.cardReceipts!.push(second);
  before = structuredClone(state);
  assert.equal(useCoTyPhu2Card(room, "a", card.id).ok, false);
  assert.equal(useCoTyPhu2Card(room, "a", "second").ok, false);
  assert.equal(buyCoTyPhu2Land(room, "b", 12).ok, false);
  assert.deepEqual(state, before);
  buyCoTyPhu2Land(room, "a", 13);
  assert.equal(state.lands.find(land => land.tile === 12)?.allIn?.remainingTurns, 3);
  room.gameOver = true;
  before = structuredClone(state);
  assert.equal(useCoTyPhu2Card(room, "a", "second").ok, false);
  assert.deepEqual(state, before);
});

test("Tất tay hết hạn khi qua ô 1 vẫn về cấp 0; quyền tổ chức còn được áp dụng", () => {
  const { room, state } = setup();
  receiveCoTyPhu2Card(room, "a", 5, 13);
  buyCoTyPhu2Land(room, "a", 10);
  const land = state.lands.find(land => land.tile === 10)!;
  state.organizerId = "a";
  state.organizerTier = 1;
  useCoTyPhu2Card(room, "a", state.cardReceipts![0]!.id);
  assert.equal(land.value, 1650);
  land.allIn!.remainingTurns = 1;
  state.positions.a = 48;
  buyCoTyPhu2Land(room, "b", 18);
  receiveCoTyPhu2Card(room, "a", 5, 1);
  assert.equal(land.level, 0);
  assert.equal(land.allIn, undefined);
  assert.equal(land.value, 150);
});

test("42 ô đất giá 100, sáu ô đặc biệt không thể mua; mua đất giữ cấp 0 giá trị 100", () => {
  const { room, state } = setup();
  assert.equal(state.lands.length, 42);
  assert.ok(state.lands.every(land => ![1, 5, 19, 28, 37, 41].includes(land.tile) && land.level === 0 && land.value === 100));
  assert.equal(buyCoTyPhu2Land(room, "a", 1).ok, false);
  assert.equal(buyCoTyPhu2Land(room, "a", 37).ok, false);
  for (const tile of [5, 19, 28, 41]) assert.equal(buyCoTyPhu2Land(room, "a", tile).ok, false);
  assert.deepEqual(buyCoTyPhu2Land(room, "a", 2), { ok: true });
  assert.equal(state.positions.a, 2);
  assert.deepEqual(state.lands[0], { tile: 2, ownerId: "a", level: 0, value: 100 });
  assert.equal(state.balances.a, 9_900);
  assert.equal(buyCoTyPhu2Land(room, "a", 2).ok, false);
  assert.equal(state.balances.a, 9_900);
});

test("bốc thẻ tại cả bốn ô: lưu đúng người, mã, tên, thứ tự; chặn xác nhận lặp tại chỗ", () => {
  const { room, state } = setup();
  for (const [tile, code] of [[5, 1], [19, 2], [28, 88], [41, 1]]) {
    assert.equal(receiveCoTyPhu2Card(room, "a", tile, code).ok, true);
    assert.equal(state.positions.a, tile);
    assert.equal(receiveCoTyPhu2Card(room, "a", tile, code).ok, false);
  }
  assert.deepEqual(state.cardReceipts?.map(({ code }) => code), [1, 2, 88, 1]);
  assert.deepEqual(state.cardReceipts?.map(({ cardName }) => cardName), ["Tức nước vỡ bờ", "Thời tới,", "Nhà tù thẳng tiến", "Tức nước vỡ bờ"]);
  assert.ok(state.cardReceipts?.every(receipt => receipt.playerId === "a" && receipt.playerName === "A" && receipt.receivedAt > 0));
  assert.equal(new Set(state.cardReceipts?.map(({ id }) => id)).size, 4);
  assert.equal(state.balances.a, 10_000);
  assert.equal(receiveCoTyPhu2Card(room, "b", 5, 2).ok, true);
  assert.equal(state.cardReceipts?.[4]?.playerId, "b");
  room.players[0]!.name = "Đổi tên";
  assert.equal(state.cardReceipts?.[0]?.playerName, "A");
  startCoTyPhu2Round(room);
  assert.deepEqual(room.coTyPhu2State?.cardReceipts, []);
});

test("bốc thẻ sai không đổi state; chặn người ngoài, sai chế độ và ván đã kết thúc", () => {
  const { room, state } = setup();
  const before = structuredClone(state);
  for (const code of [0, 99, -1, 1.5, "01", "1", null, undefined, NaN, Infinity]) {
    assert.equal(receiveCoTyPhu2Card(room, "a", 5, code).ok, false);
  }
  for (const tile of [1, 2, 37, "5", null, 5.5]) assert.equal(receiveCoTyPhu2Card(room, "a", tile, 1).ok, false);
  assert.equal(receiveCoTyPhu2Card(room, "outsider", 5, 1).ok, false);
  room.gameOver = true;
  assert.equal(receiveCoTyPhu2Card(room, "a", 5, 1).ok, false);
  room.gameOver = false;
  room.phase = "lobby";
  assert.equal(receiveCoTyPhu2Card(room, "a", 5, 1).ok, false);
  room.phase = "playing";
  room.gameMode = "co_ty_phu";
  assert.equal(receiveCoTyPhu2Card(room, "a", 5, 1).ok, false);
  assert.deepEqual(state, before);
});

test("đến ô bốc thẻ qua ô 1 nâng đất của đúng người, có thể nhận cùng mã ở vòng tiếp", () => {
  const { room, state } = setup();
  buyCoTyPhu2Land(room, "a", 47);
  buyCoTyPhu2Land(room, "b", 3);
  assert.equal(receiveCoTyPhu2Card(room, "a", 5, 88).ok, true);
  assert.equal(state.lands.find(({ tile }) => tile === 47)?.level, 1);
  assert.equal(state.lands.find(({ tile }) => tile === 3)?.level, 0);
  assert.equal(state.positions.a, 5);
  receiveCoTyPhu2Card(room, "a", 41, 1);
  receiveCoTyPhu2Card(room, "a", 5, 88);
  assert.equal(state.lands.find(({ tile }) => tile === 47)?.level, 2);
  assert.equal(state.cardReceipts?.length, 3);
});

test("chạm hoặc vượt ô 1 nâng tất cả đất của đúng chủ; rời ô 1 không nâng lại", () => {
  for (const [from, steps, destination, expectedLevel] of [[47, 4, 3, 2], [47, 2, 1, 2], [1, 1, 2, 1], [46, 2, 48, 1]]) {
    const { state } = setup();
    state.lands[0] = { tile: 2, ownerId: "a", level: 1, value: 600 };
    state.lands[1] = { tile: 3, ownerId: "a", level: 1, value: 600 };
    state.lands[2] = { tile: 4, ownerId: "b", level: 1, value: 600 };
    state.positions.a = from!;
    moveCoTyPhu2Player(state, "a", steps!);
    assert.equal(state.positions.a, destination);
    assert.equal(state.lands[0].level, expectedLevel);
    assert.equal(state.lands[1].level, expectedLevel);
    assert.equal(state.lands[2].level, 1);
    assert.equal(state.lands[3]!.level, 0);
  }
});

test("giá trị các cấp đúng công thức, đi nhiều vòng vẫn chặn ở cấp 4", () => {
  const { state } = setup();
  state.lands[0] = { tile: 2, ownerId: "a", level: 1, value: 600 };
  assert.deepEqual(CO_TY_PHU_2_LEVEL_VALUES, [100, 600, 1_600, 3_600, 10_000]);
  for (const value of [1_600, 3_600, 10_000, 10_000]) {
    moveCoTyPhu2Player(state, "a", 48);
    assert.equal(state.lands[0].value, value);
  }
  state.lands[0] = { tile: 2, ownerId: "a", level: 1, value: 600 };
  moveCoTyPhu2Player(state, "a", 96);
  assert.equal(state.lands[0].level, 3);
  assert.equal(state.lands[0].value, 3_600);
});

test("mua trực tiếp không cần lượt; chặn ô sai, đất có chủ, thiếu tiền và người ngoài ván", () => {
  const { room, state } = setup();
  assert.equal(buyCoTyPhu2Land(room, "outsider", 2).ok, false);
  for (const tile of [0, 49, 2.5, "2", null, undefined]) {
    assert.equal(buyCoTyPhu2Land(room, "a", tile).ok, false);
  }
  assert.equal(buyCoTyPhu2Land(room, "b", 20).ok, true);
  assert.equal(buyCoTyPhu2Land(room, "b", 21).ok, true);
  assert.equal(state.positions.b, 21);
  assert.equal(buyCoTyPhu2Land(room, "a", 20).ok, false);
  state.balances.a = 99;
  assert.equal(buyCoTyPhu2Land(room, "a", 2).ok, false);
  assert.equal(state.positions.a, 1);
  assert.equal(state.balances.a, 99);
  room.gameOver = true;
  assert.equal(buyCoTyPhu2Land(room, "b", 22).ok, false);
});

test("mua ô số nhỏ hơn suy ra qua ô 1, chỉ nâng đất cũ trước khi nhận đất mới", () => {
  const { room, state } = setup();
  buyCoTyPhu2Land(room, "a", 47);
  buyCoTyPhu2Land(room, "b", 4);
  assert.equal(buyCoTyPhu2Land(room, "a", 3).ok, true);
  assert.equal(state.positions.a, 3);
  assert.equal(state.lands.find(({ tile }) => tile === 47)!.level, 1);
  assert.equal(state.lands.find(({ tile }) => tile === 47)!.value, 600);
  assert.equal(state.lands.find(({ tile }) => tile === 3)!.level, 0);
  assert.equal(state.lands.find(({ tile }) => tile === 4)!.level, 0);
  const before = structuredClone(state);
  assert.equal(buyCoTyPhu2Land(room, "a", 3).ok, false);
  assert.deepEqual(state, before);
});

test("khởi động ván mới xóa đất, cấp và vị trí ván cũ", () => {
  const { room, state } = setup();
  state.lands[0] = { tile: 2, ownerId: "a", level: 4, value: 10_000 };
  state.positions.a = 30;
  startCoTyPhu2Round(room);
  assert.equal(room.coTyPhu2State!.positions.a, 1);
  assert.equal(room.coTyPhu2State!.lands[0]!.ownerId, null);
});

test("nâng cấp đất: qua ô 1 thì đất cũ và đất đích cùng tăng cấp vòng rồi đất đích +1 cấp nữa", () => {
  const { room, state } = setup();
  // 1. Mua ô 3 -> a ở ô 3, đất 3 cấp 0
  buyCoTyPhu2Land(room, "a", 3);
  assert.equal(state.positions.a, 3);
  const land3 = state.lands.find(({ tile }) => tile === 3)!;
  assert.equal(land3.level, 0);

  // Không thể tự nâng cấp tại chỗ khi đang ở ô 3
  assert.equal(upgradeCoTyPhu2Land(room, "a", 3).ok, false);

  // 2. Mua tiếp ô 10 -> a ở ô 10, đất 10 cấp 0
  buyCoTyPhu2Land(room, "a", 10);
  assert.equal(state.positions.a, 10);
  const land10 = state.lands.find(({ tile }) => tile === 10)!;
  assert.equal(land10.level, 0);

  // 3. Mua tiếp ô 47 -> a ở ô 47, đất 47 cấp 0
  buyCoTyPhu2Land(room, "a", 47);
  assert.equal(state.positions.a, 47);
  const land47 = state.lands.find(({ tile }) => tile === 47)!;
  assert.equal(land47.level, 0);

  // Không thể nâng cấp đất người khác hoặc ô chưa có chủ
  assert.equal(upgradeCoTyPhu2Land(room, "a", 15).ok, false);
  buyCoTyPhu2Land(room, "b", 20);
  assert.equal(upgradeCoTyPhu2Land(room, "a", 20).ok, false);

  // 4. Từ ô 47, ấn nâng cấp ô 3:
  // Đi từ 47 qua ô 1 đến 3 -> qua ô 1 nên:
  // - Ô 10 (cấp 0) tăng lên cấp 1
  // - Ô 47 (cấp 0) tăng lên cấp 1
  // - Ô 3 (cấp 0) tăng lên cấp 1 (do qua ô 1) + 1 cấp (do nút nâng cấp) = CẤP 2!
  const balanceBefore = state.balances.a;
  const upgradeResult = upgradeCoTyPhu2Land(room, "a", 3);
  assert.equal(upgradeResult.ok, true);
  assert.equal(state.positions.a, 3);
  assert.equal(state.balances.a, balanceBefore); // Miễn phí
  assert.equal(land3.level, 2);
  assert.equal(land3.value, 1_600);
  assert.equal(land10.level, 1);
  assert.equal(land47.level, 1);

  // 5. Từ ô 3, ấn nâng cấp ô 10:
  // Đi từ 3 đến 10 (không qua ô 1) -> chỉ có ô 10 (cấp 1) được nâng cấp lên CẤP 2!
  // Ô 3 vẫn cấp 2, ô 47 vẫn cấp 1.
  const upgrade10Result = upgradeCoTyPhu2Land(room, "a", 10);
  assert.equal(upgrade10Result.ok, true);
  assert.equal(state.positions.a, 10);
  assert.equal(land10.level, 2);
  assert.equal(land3.level, 2);
  assert.equal(land47.level, 1);

  // Thử nâng cấp tiếp khi đã đạt cấp 4
  land10.level = 4;
  land10.value = 10_000;
  state.positions.a = 5;
  assert.equal(upgradeCoTyPhu2Land(room, "a", 10).ok, false);
});

test("ô 37 nhận quyền tổ chức: tăng giá 50% -> 100% -> 200% -> 400%, chuyển giao quyền lực và qua ô 1 nâng cấp vòng", () => {
  const { room, state } = setup();

  // A mua ô 2, B mua ô 4
  buyCoTyPhu2Land(room, "a", 2);
  buyCoTyPhu2Land(room, "b", 4);
  const landA = state.lands.find(({ tile }) => tile === 2)!;
  const landB = state.lands.find(({ tile }) => tile === 4)!;
  assert.equal(landA.value, 100);
  assert.equal(landB.value, 100);

  // 1. A nhận quyền tổ chức lần 1: di chuyển từ ô 2 đến ô 37
  // Không qua ô 1 (từ 2 đến 37: 35 bước, passes = 0)
  const claim1 = claimCoTyPhu2Organizer(room, "a");
  assert.equal(claim1.ok, true);
  assert.equal(state.positions.a, 37);
  assert.equal(state.organizerId, "a");
  assert.equal(state.organizerTier, 1);
  // Đất của A tăng 50%: 100 * 1.5 = 150
  assert.equal(landA.value, 150);
  // Đất của B không đổi
  assert.equal(landB.value, 100);

  // Đang ở ô 37 không thể bấm nhận tiếp tại chỗ
  assert.equal(claimCoTyPhu2Organizer(room, "a").ok, false);

  // A mua ô 40 -> di chuyển đến 40
  buyCoTyPhu2Land(room, "a", 40);
  assert.equal(state.positions.a, 40);
  const landA40 = state.lands.find(({ tile }) => tile === 40)!;
  // Ô 40 mới mua cũng thuộc A nên hưởng buff 50% -> 150
  assert.equal(landA40.value, 150);

  // 2. A nhận quyền tổ chức lần 2: di chuyển từ ô 40 đến ô 37
  // Đi từ 40 đến 37: (37 - 40 + 48) = 45 bước -> qua ô 1 (passes = 1)!
  // Tất cả đất của A tăng 1 cấp (từ cấp 0 lên cấp 1, gốc = 600)!
  const claim2 = claimCoTyPhu2Organizer(room, "a");
  assert.equal(claim2.ok, true);
  assert.equal(state.positions.a, 37);
  assert.equal(state.organizerId, "a");
  assert.equal(state.organizerTier, 2);
  assert.equal(landA.level, 1);
  assert.equal(landA40.level, 1);
  // Đất A hưởng buff lần 2 (+100% = x2.0): 600 * 2 = 1200
  assert.equal(landA.value, 1200);
  assert.equal(landA40.value, 1200);
  // Đất B vẫn cấp 0, giá gốc 100
  assert.equal(landB.value, 100);

  // 3. B nhận quyền tổ chức lần 3: chuyển quyền từ A sang B!
  // B đang ở ô 4 -> đi đến 37 (33 bước, không qua ô 1)
  const claim3 = claimCoTyPhu2Organizer(room, "b");
  assert.equal(claim3.ok, true);
  assert.equal(state.positions.b, 37);
  assert.equal(state.organizerId, "b");
  assert.equal(state.organizerTier, 3);
  // Đất của A mất buff, quay về giá trị gốc của cấp 1 = 600
  assert.equal(landA.value, 600);
  assert.equal(landA40.value, 600);
  // Đất của B (cấp 0, gốc 100) được buff mốc 3 (+200% = x3.0): 100 * 3 = 300
  assert.equal(landB.value, 300);

  // 4. B di chuyển sang ô 7 (từ 37 đến 7 đi qua ô 1 nên ô 4 của B tăng lên cấp 1)
  buyCoTyPhu2Land(room, "b", 7);
  assert.equal(state.positions.b, 7);
  const landB7 = state.lands.find(({ tile }) => tile === 7)!;
  const claim4 = claimCoTyPhu2Organizer(room, "b");
  assert.equal(claim4.ok, true);
  assert.equal(state.positions.b, 37);
  assert.equal(state.organizerId, "b");
  assert.equal(state.organizerTier, 4);
  // Ô 4 của B đã lên cấp 1 (gốc 600), hưởng mốc 4 (+400% = x5.0): 600 * 5 = 3000
  assert.equal(landB.value, 3000);
  // Ô 5 của B mới mua sau khi qua ô 1 là cấp 0 (gốc 100), hưởng mốc 4: 100 * 5 = 500
  assert.equal(landB7.value, 500);

  // 5. Người chơi C mua đất ô 6, sau đó nhận quyền tổ chức lần 5
  buyCoTyPhu2Land(room, "c", 6);
  const landC = state.lands.find(({ tile }) => tile === 6)!;
  const claim5 = claimCoTyPhu2Organizer(room, "c");
  assert.equal(claim5.ok, true);
  assert.equal(state.positions.c, 37);
  assert.equal(state.organizerId, "c");
  // Mốc tối đa vẫn là 4 (+400%)
  assert.equal(state.organizerTier, 4);
  // Đất của B mất buff về gốc: ô 4 cấp 1 về 600, ô 7 cấp 0 về 100
  assert.equal(landB.value, 600);
  assert.equal(landB7.value, 100);
  // Đất của C được buff mốc 4 (+400%): 100 * 5 = 500
  assert.equal(landC.value, 500);
});
