import { useState } from "react";
import { clientId, emitSocketAction } from "../socket";
import {
  CO_TY_PHU_2_START_PRICE, CO_TY_PHU_2_COMPLETION_PRICE, CO_TY_PHU_2_LEVEL_VALUES,
  CO_TY_PHU_2_ORGANIZER_TILE, CO_TY_PHU_2_ORGANIZER_BONUSES,
  type CoTyPhu2State,
} from "../../../backend/src/shared/coTyPhu2";
import "./CoTyPhu2LandPanel.css";

const money = (value: number) => `${value.toLocaleString("vi-VN")} tỷ`;

export default function CoTyPhu2LandPanel({ roomId, state, players, selectedTile, onClose }: {
  roomId: string;
  state: CoTyPhu2State | undefined;
  players: { id: string; name: string }[];
  selectedTile: number;
  onClose: () => void;
}) {
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const land = state?.lands.find(({ tile }) => tile === selectedTile);
  const position = state?.positions[clientId];
  const isOrganizerTile = selectedTile === CO_TY_PHU_2_ORGANIZER_TILE;
  const isSpecialTile = selectedTile === 1 || isOrganizerTile;
  const isOwner = land?.ownerId === clientId;
  const isMaxLevel = (land?.level ?? 0) >= 4;
  const canUpgrade = isOwner && !isMaxLevel && position !== undefined && position !== selectedTile;
  const canClaimOrganizer = isOrganizerTile && position !== undefined && position !== CO_TY_PHU_2_ORGANIZER_TILE;

  const organizer = state?.organizerId ? players.find(({ id }) => id === state.organizerId) : null;
  const currentBonusRate = (state?.organizerTier && state.organizerTier > 0)
    ? (CO_TY_PHU_2_ORGANIZER_BONUSES[state.organizerTier] ?? 0)
    : 0;
  const nextBonusRate = CO_TY_PHU_2_ORGANIZER_BONUSES[Math.min(4, (state?.organizerTier ?? 0) + 1)] ?? 0;
  const isOrganizerLand = Boolean(land?.ownerId && land.ownerId === state?.organizerId);

  const buy = async () => {
    setPending(true);
    const result = await emitSocketAction("coTyPhu2BuyLand", { roomId, tile: selectedTile });
    setPending(false);
    setNotice(result.ok ? "" : result.reason === "disconnected"
      ? "Lệnh mua chưa được gửi vì mất kết nối lúc bấm. Vui lòng thử lại."
      : result.message ?? "Chưa xác nhận được thao tác mua đất.");
  };

  const upgrade = async () => {
    setPending(true);
    const result = await emitSocketAction("coTyPhu2UpgradeLand", { roomId, tile: selectedTile });
    setPending(false);
    setNotice(result.ok ? "" : result.reason === "disconnected"
      ? "Lệnh nâng cấp chưa được gửi vì mất kết nối lúc bấm. Vui lòng thử lại."
      : result.message ?? "Chưa xác nhận được thao tác nâng cấp đất.");
  };

  const claimOrganizer = async () => {
    setPending(true);
    const result = await emitSocketAction("coTyPhu2ClaimOrganizer", { roomId });
    setPending(false);
    setNotice(result.ok ? "" : result.reason === "disconnected"
      ? "Lệnh nhận quyền chưa được gửi vì mất kết nối lúc bấm. Vui lòng thử lại."
      : result.message ?? "Chưa xác nhận được thao tác nhận quyền tổ chức.");
  };

  return <aside className="ctp2-land-panel" aria-label="Thông tin ô đất">
    <button className="ctp2-land-close" onClick={onClose} aria-label="Đóng thông tin ô đất">×</button>
    <details open>
      <summary>
        {selectedTile === 1
          ? "Ô 01 · Nâng cấp đất"
          : isOrganizerTile
            ? `Ô ${selectedTile} · Nhận quyền tổ chức`
            : `Ô ${selectedTile} · Cấp ${land?.level ?? 0}/4`}
      </summary>
      {selectedTile === 1 ? (
        <p>Đi qua hoặc dừng ở ô 1: toàn bộ đất của bạn tăng 1 cấp, tối đa cấp 4.</p>
      ) : isOrganizerTile ? (
        <>
          <p>Người nắm quyền: <strong>{organizer?.name ?? "Chưa có ai"}</strong></p>
          <p>Mức tăng hiện tại: <strong>{currentBonusRate > 0 ? `+${currentBonusRate * 100}%` : "Chưa kích hoạt"}</strong></p>
          <p>Mức nhận lần tới: <strong>+{nextBonusRate * 100}%</strong> giá trị cho toàn bộ đất bạn sở hữu.</p>
          <ol>
            <li>Lần 1: +50% giá trị tất cả đất</li>
            <li>Lần 2: +100% giá trị tất cả đất</li>
            <li>Lần 3: +200% giá trị tất cả đất</li>
            <li>Lần 4+: +400% giá trị tất cả đất</li>
          </ol>
          <small className="ctp2-organizer-note">
            Nếu người khác vào ô này, quyền tổ chức sẽ chuyển giao sang người đó với mốc thưởng kế tiếp.
          </small>
        </>
      ) : (
        <>
          <p>{land?.ownerId ? `Chủ đất: ${players.find(({ id }) => id === land.ownerId)?.name ?? land.ownerId}` : "Chưa có chủ"}</p>
          <p>Giá mua: {money(CO_TY_PHU_2_START_PRICE)} · Hoàn thành: {money(CO_TY_PHU_2_COMPLETION_PRICE)}</p>
          <p>
            Giá trị hiện tại: <strong>{money(land?.value ?? CO_TY_PHU_2_START_PRICE)}</strong>
            {isOrganizerLand && currentBonusRate > 0 && (
              <span className="ctp2-land-bonus-tag"> (+{currentBonusRate * 100}% Quyền tổ chức)</span>
            )}
          </p>
          <ol>{CO_TY_PHU_2_LEVEL_VALUES.slice(1).map((value, index) => <li key={index}>Cấp {index + 1}: {money(value)}</li>)}</ol>
        </>
      )}
    </details>
    {state && <>
      {position !== undefined && <p>Bạn ở ô {position} · Số dư: {money(state.balances[clientId] ?? 0)}</p>}
      <div className="ctp2-land-actions">
        {isOrganizerTile && (
          <>
            <button
              className="ctp2-land-organizer-btn"
              disabled={pending || !canClaimOrganizer}
              onClick={claimOrganizer}
            >
              Nhận quyền tổ chức (+{nextBonusRate * 100}%)
            </button>
            {position === CO_TY_PHU_2_ORGANIZER_TILE && (
              <span className="ctp2-max-level-text">Bạn đang ở ô 37 rồi</span>
            )}
          </>
        )}
        {!isSpecialTile && !land?.ownerId && (
          <button
            disabled={pending || position === undefined || (state.balances[clientId] ?? 0) < CO_TY_PHU_2_START_PRICE}
            onClick={buy}
          >
            Mua ô {selectedTile}
          </button>
        )}
        {!isSpecialTile && canUpgrade && (
          <button
            className="ctp2-land-upgrade-btn"
            disabled={pending}
            onClick={upgrade}
          >
            Nâng cấp ô {selectedTile}
          </button>
        )}
        {!isSpecialTile && isOwner && isMaxLevel && (
          <span className="ctp2-max-level-text">Ô đất đã đạt cấp tối đa (Cấp 4)</span>
        )}
      </div>
    </>}
    {notice && <p role="status">{notice}</p>}
  </aside>;
}

