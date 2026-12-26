# Lưu trữ: Vai trò "Linh sói" (Spirit Wolf)

> **Ngày lưu trữ:** 2026-12-26
> **Lý do:** Tạm gỡ bỏ toàn bộ chức năng liên quan đến vai trò **Linh sói** khỏi codebase để dọn gọn, nhưng giữ lại tài liệu và tài nguyên nhằm phục vụ việc phát triển lại trong tương lai.

## 1. Tổng quan vai trò
- **Tên vai trò (role string):** `"Linh sói"` (một số nơi có normalize về `"linh sói"` hoặc alias `"spirit_wolf"`).
- **Nhóm phe hiển thị:** Vai trò lai (Hybrid) — được xếp cùng nhóm `"Bán sói"`, `"Tay Buôn"`, `"Thiên Sứ"`, `"Song Trùng"` trong `RoleSelect.tsx` và dùng nền `"Nền lai"` trong `rolePortraitAssets.ts`.
- **Emoji / màu sắc:** `👻`, màu hiển thị nhóm Sói `#ef4444`.
- **Thứ tự lượt đêm (`nightActionOrder`):** Nằm ngay sau `"Phù thủy"` và trước `"Thợ săn"`:
  `[..., "Phù thủy", "Linh sói", "Thợ săn", "Tiên tri", ...]`

## 2. Cơ chế hoạt động (Gameplay)
- Khi **Phù thủy** dùng bình độc lên một mục tiêu thuộc phe Sói (`spiritWolfPendingPoisonedWolfId`), nếu **Linh sói** còn sống và chưa đưa ra quyết định trong đêm đó (`!spiritWolfDecisionMade`):
  - Server mở cửa sổ quyết định kéo dài **10 giây** (`SPIRIT_WOLF_DECISION_MS = 10_000`).
  - Trong chế độ đêm tuần tự, server chèn lượt `"Linh sói"` vào `nightTurnOrderSnapshot` qua `ensureUpcomingSpiritWolfTurn` / `insertSpiritWolfIntoNightOrder`.
  - Server emit `spiritWolfDecisionNeeded` kèm `{ targetId, deadline }` riêng cho socket của Linh sói.
  - Client hiển thị `ConfirmModal` hỏi: *"Phù thủy vừa dùng bình độc lên `<targetName>` (phe Sói). Bạn có muốn CỨU không?"* (`Cứu` / `Không cứu`).
  - Client gửi `spiritWolfDecide` với `{ roomId, save: boolean }`.
  - Server ghi nhận quyết định (`spiritWolfDecisionMade = true`, `spiritWolfChoseSave = save`), ghi log `{ type: "spirit_wolf_decision", phase: "night", actorId, saved, timedOut? }`, emit `spiritWolfDecisionRecorded` (`{ saved }`).
  - Nếu hết giờ mà không chọn (`timedOut = true`), mặc định là **không cứu** (`saved = false`).
- **Liên kết phe Sói:** Có các cờ `daNghichState.spiritWolfWolfAligned` và `daNghichState.spiritWolfWolfAlignedPending`. Hàm `isWolfAlignedPlayer(room, playerId)` kiểm tra cờ này để xác định Linh sói có đang thuộc phe Sói hay không.

## 3. Tài nguyên đã lưu trữ trong thư mục này
- [`useSpiritWolfRole.tsx`](./useSpiritWolfRole.tsx): React hook quản lý modal xác nhận cứu/không cứu của Linh sói.
- [`assets/`](./assets/):
  - `C Linh Sói.avif`
  - `C Linh Sói.png`
  - `F Linh Sói.avif`
  - `F Linh Sói.png`

## 4. State & Types đã gỡ bỏ
### Backend (`backend/src/serverTypes.ts`) & Frontend (`frontend/src/context/RoomContext.tsx`)
- `NightActionRole` có thêm `"Linh sói"`.
- `DEFAULT_GAME_RULES.nightActionOrder` có `"Linh sói"`.
- `daNghichState`:
  - `spiritWolfWolfAligned?: boolean`
  - `spiritWolfWolfAlignedPending?: boolean`
  - `spiritWolfDecisionDeadline?: number | null`
  - `spiritWolfDecisionRemainingMs?: number | null`
- `Room` (backend):
  - `spiritWolfId?: string | null`
  - `spiritWolfDecisionMade?: boolean`
  - `spiritWolfChoseSave?: boolean`
  - `spiritWolfPendingPoisonedWolfId?: string | null`
  - `spiritWolfDecisionTimer?: NodeJS.Timeout | null`
- `GameLogEntry`:
  - `{ type: "spirit_wolf_decision"; phase: GameLogEntryPhase; actorId?: string | null; saved: boolean; timedOut?: boolean }`

### Socket Events (`frontend/src/pages/gameRoles/socketEvents.ts`)
- Server -> Client:
  - `spiritWolfDecisionNeeded`: `{ targetId: string; deadline?: number | null }`
  - `spiritWolfDecisionRecorded`: `{ saved: boolean }`
- Client -> Server:
  - `spiritWolfDecide`: `{ roomId: string; save: boolean }`

## 5. Danh sách file đã dọn bỏ Linh sói
### Backend
- `backend/src/coffeeRoles.ts`: danh sách role.
- `backend/src/serverTypes.ts`: types, `nightActionOrder`, `GameLogEntry`.
- `backend/src/roomState.ts`: `SPIRIT_WOLF_ROLE`, `getSpiritWolfId`, `isSpiritWolfAlive`, `clearSpiritWolfDecisionTimer`, điều kiện trong `isWolfAlignedPlayer`, reset state/timer.
- `backend/src/lifecycle.ts`: khởi tạo/reset state Linh sói khi bắt đầu/kết thúc ván.
- `backend/src/serverEmitters.ts`: `emitSpiritWolfDecisionNeeded`, tiến trình lượt đêm & ẩn field `spiritWolfDecisionTimer` / `spiritWolfPendingPoisonedWolfId`.
- `backend/src/nightFlow.ts`: `SPIRIT_WOLF_DECISION_MS`, `shouldIncludeSpiritWolfTurn`, `ensureUpcomingSpiritWolfTurn`, `insertSpiritWolfIntoNightOrder`, `finishSpiritWolfTurn`, `startSpiritWolfDecisionWindow`.
- `backend/src/socketHandlers.ts`: handler `spiritWolfDecide`, tương tác với bình độc Phù thủy và các nhánh chuyển lượt đêm.
- `backend/src/scoring/eventMapper.ts`: lý do tính điểm có nhắc đến `"Linh sói/Thiên sứ"`.

### Frontend
- `frontend/src/pages/gameRoles/useSpiritWolfRole.tsx` *(đã chuyển vào thư mục lưu trữ này)*.
- `frontend/src/pages/gameRoles/socketEvents.ts`: payload types.
- `frontend/src/pages/gameRoles/useGameSocketSync.ts`: state & listener `spiritWolfDecisionNeeded` / `spiritWolfDecisionRecorded`.
- `frontend/src/context/RoomContext.tsx`: union types, `nightActionOrder`, `daNghichState`.
- `frontend/src/pages/GameDaNghich.tsx`: gắn hook `useSpiritWolfRole` và hiển thị modal / trạng thái.
- `frontend/src/pages/RoleSelect.tsx`: danh sách role, màu role, nhóm role lai.
- `frontend/src/pages/Room.tsx`: `NIGHT_ACTION_ROLE_ORDER`, thứ tự sắp xếp role.
- `frontend/src/components/ActiveRolesModal.tsx`: màu role.
- `frontend/src/components/GameLogPanel.tsx`: case `"spirit_wolf_decision"`.
- `frontend/src/components/GameRulesModal.tsx`: mapping tên role.
- `frontend/src/components/ScoreboardModal.tsx`: emoji & label `"Linh Sói"`.
- `frontend/src/components/VillagerVictoryAnimation.tsx`: normalize tên role.
- `frontend/src/components/PlayerPositions.tsx`: hiển thị trạng thái / màu liên quan Linh sói.
- `frontend/src/utils/gameEndHelper.ts`: kiểm tra `role === "spirit_wolf"`.
- `frontend/src/utils/rolePortraitAssets.ts`: `HYBRID_ROLE_NAMES`.
- `frontend/src/constants/mock8GameLogs.ts`: mock log `spirit_wolf_decision`.
- `frontend/src/constants/scannedIcons.ts`: snippet icon `spirit_wolf`.
