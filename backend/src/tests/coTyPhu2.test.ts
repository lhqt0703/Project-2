import assert from "node:assert/strict";
import test from "node:test";
import { buyCoTyPhu2Land, claimCoTyPhu2Organizer, moveCoTyPhu2Player, startCoTyPhu2Round, upgradeCoTyPhu2Land } from "../coTyPhu2.js";
import { CO_TY_PHU_2_LEVEL_VALUES } from "../shared/coTyPhu2.js";
import type { Room } from "../serverTypes.js";

function setup() {
  const room: Room = { id: "ctp2", hostId: "a", gameMode: "co_ty_phu_2", players: [{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "c", name: "C" }] };
  startCoTyPhu2Round(room);
  return { room, state: room.coTyPhu2State! };
}

test("46 ô đất giá 100, ô 1 và ô 37 đặc biệt không thể mua; mua đất giữ cấp 0 giá trị 100", () => {
  const { room, state } = setup();
  assert.equal(state.lands.length, 46);
  assert.ok(state.lands.every(land => land.tile !== 1 && land.tile !== 37 && land.level === 0 && land.value === 100));
  assert.equal(buyCoTyPhu2Land(room, "a", 1).ok, false);
  assert.equal(buyCoTyPhu2Land(room, "a", 37).ok, false);
  assert.deepEqual(buyCoTyPhu2Land(room, "a", 2), { ok: true });
  assert.equal(state.positions.a, 2);
  assert.deepEqual(state.lands[0], { tile: 2, ownerId: "a", level: 0, value: 100 });
  assert.equal(state.balances.a, 9_900);
  assert.equal(buyCoTyPhu2Land(room, "a", 2).ok, false);
  assert.equal(state.balances.a, 9_900);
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

  // 4. B di chuyển sang ô 5 (từ 37 đến 5 đi qua ô 1 nên ô 4 của B tăng lên cấp 1)
  buyCoTyPhu2Land(room, "b", 5);
  assert.equal(state.positions.b, 5);
  const landB5 = state.lands.find(({ tile }) => tile === 5)!;
  const claim4 = claimCoTyPhu2Organizer(room, "b");
  assert.equal(claim4.ok, true);
  assert.equal(state.positions.b, 37);
  assert.equal(state.organizerId, "b");
  assert.equal(state.organizerTier, 4);
  // Ô 4 của B đã lên cấp 1 (gốc 600), hưởng mốc 4 (+400% = x5.0): 600 * 5 = 3000
  assert.equal(landB.value, 3000);
  // Ô 5 của B mới mua sau khi qua ô 1 là cấp 0 (gốc 100), hưởng mốc 4: 100 * 5 = 500
  assert.equal(landB5.value, 500);

  // 5. Người chơi C mua đất ô 6, sau đó nhận quyền tổ chức lần 5
  buyCoTyPhu2Land(room, "c", 6);
  const landC = state.lands.find(({ tile }) => tile === 6)!;
  const claim5 = claimCoTyPhu2Organizer(room, "c");
  assert.equal(claim5.ok, true);
  assert.equal(state.positions.c, 37);
  assert.equal(state.organizerId, "c");
  // Mốc tối đa vẫn là 4 (+400%)
  assert.equal(state.organizerTier, 4);
  // Đất của B mất buff về gốc: ô 4 cấp 1 về 600, ô 5 cấp 0 về 100
  assert.equal(landB.value, 600);
  assert.equal(landB5.value, 100);
  // Đất của C được buff mốc 4 (+400%): 100 * 5 = 500
  assert.equal(landC.value, 500);
});

