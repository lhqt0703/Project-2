import { useState, useEffect } from "react";
import { clientId, emitSocketAction } from "../socket";
import {
  CO_TY_PHU_2_START_PRICE, CO_TY_PHU_2_COMPLETION_PRICE, CO_TY_PHU_2_LEVEL_VALUES,
  CO_TY_PHU_2_ORGANIZER_TILE, CO_TY_PHU_2_ORGANIZER_BONUSES,
  type CoTyPhu2State, type CoTyPhu2AuctionMode,
  getCoTyPhu2PurchasePrice,
} from "../../../backend/src/shared/coTyPhu2";
import "./CoTyPhu2LandPanel.css";

const money = (value: number) => `${value.toLocaleString("vi-VN")} tỷ`;

export default function CoTyPhu2LandPanel({
  roomId,
  state,
  players,
  selectedTile,
  onClose,
  onSelectTile,
  onInsufficientCash,
}: {
  roomId: string;
  state: CoTyPhu2State | undefined;
  players: { id: string; name: string }[];
  selectedTile: number;
  onClose: () => void;
  onSelectTile?: (tile: number) => void;
  onInsufficientCash?: (debtTile: number, ownerName: string) => void;
}) {
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const [customDiscount, setCustomDiscount] = useState("");
  const [bidAmount, setBidAmount] = useState("");

  const land = state?.lands.find(({ tile }) => tile === selectedTile);
  const bankrupt = state?.bankruptPlayerIds?.includes(clientId) ?? false;
  const purchasePrice = land ? getCoTyPhu2PurchasePrice(land) : CO_TY_PHU_2_START_PRICE;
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

  const auction = state?.auction;
  const isThisAuctionTile = Boolean(auction && auction.tile === selectedTile);
  const isAuctionSeller = Boolean(auction && auction.sellerId === clientId);
  const myBalance = state?.balances[clientId] ?? 0;
  const landOwnerName = players.find(({ id }) => id === land?.ownerId)?.name ?? "Chủ đất";

  // Tính khoảng tiền còn thiếu dựa trên ô nợ và tiền của người bán
  const debtLand = auction ? state?.lands.find(l => l.tile === auction.debtTile) : undefined;
  const debtValue = debtLand?.value ?? 0;
  const sellerCash = auction ? (state?.balances[auction.sellerId] ?? 0) : 0;
  const missingCash = Math.max(0, debtValue - sellerCash);

  useEffect(() => {
    if (auction?.discount !== undefined && ![15, 30, 50].includes(auction.discount)) {
      setCustomDiscount(String(auction.discount));
    }
  }, [auction?.discount]);

  useEffect(() => {
    if (auction?.startingPrice) {
      setBidAmount(String(auction.startingPrice));
    }
  }, [auction?.startingPrice]);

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

  const payRent = async () => {
    if (!land) return;
    const totalAssets = myBalance + (state?.lands.filter(l => l.ownerId === clientId).reduce((sum, l) => sum + l.value, 0) ?? 0);
    if (myBalance < land.value && totalAssets >= land.value) {
      onInsufficientCash?.(selectedTile, landOwnerName);
      return;
    }
    setPending(true);
    const result = await emitSocketAction("coTyPhu2PayRent", { roomId, tile: selectedTile });
    setPending(false);
    setNotice(result.ok ? "" : result.message ?? "Chưa xác nhận được thao tác trả tiền.");
  };

  const sendAuctionAction = async (action: string, extra: Record<string, unknown> = {}) => {
    if (pending || !auction) return;
    setPending(true);
    const result = await emitSocketAction("coTyPhu2Auction", { roomId, auctionId: auction.id, action, ...extra });
    setPending(false);
    if (!result.ok) {
      setNotice(result.message ?? "Thao tác đấu giá không thành công.");
    } else {
      setNotice("");
    }
  };

  const configureAuction = (discount: number, mode = auction?.mode ?? "free") => {
    void sendAuctionAction("configure", { tile: selectedTile, discount, mode });
  };

  const closeAuction = async () => {
    if (!auction) return;
    const debtTile = auction.debtTile;
    await sendAuctionAction("close");
    if (debtTile && onSelectTile) {
      onSelectTile(debtTile);
    }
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
          <p>Giá mua: {money(purchasePrice)} · Hoàn thành: {money(CO_TY_PHU_2_COMPLETION_PRICE)}</p>
          <p>
            Giá trị hiện tại: <strong>{money(land?.value ?? CO_TY_PHU_2_START_PRICE)}</strong>
            {isOrganizerLand && currentBonusRate > 0 && (
              <span className="ctp2-land-bonus-tag"> (+{currentBonusRate * 100}% Quyền tổ chức)</span>
            )}
          </p>
          <ol>{CO_TY_PHU_2_LEVEL_VALUES.slice(1).map((value, index) => <li key={index}>Cấp {index + 1}: {money(value)}</li>)}</ol>
          {land?.allIn && <p role="status">Tất tay · +1000% · Còn {land.allIn.remainingTurns} lượt của chủ thẻ. Hết hiệu ứng: thành phố về cấp 0.</p>}
        </>
      )}
    </details>

    {isThisAuctionTile && auction && (
      <div className="ctp2-auction-box">
        <div className="ctp2-auction-header">
          <span>Đấu giá ô {selectedTile}</span>
          <span>{players.find(p => p.id === auction.sellerId)?.name ?? "Người bán"}</span>
        </div>

        {/* Mục Khoảng tiền còn thiếu */}
        <div className="ctp2-auction-debt-info">
          <span>
            Khoảng tiền còn thiếu:{" "}
            <strong className={missingCash === 0 ? "is-sufficient" : "is-missing"}>
              {missingCash === 0 ? "0 tỷ (Đã đủ tiền trả nợ)" : money(missingCash)}
            </strong>
          </span>
          <small>
            (Cần trả {money(debtValue)} ở ô {auction.debtTile} · Hiện có {money(sellerCash)})
          </small>
        </div>


        {/* Mục Giảm */}
        <div className="ctp2-auction-row">
          <span>Giảm: {isAuctionSeller ? "" : <strong>{auction.discount}%</strong>}</span>
          {isAuctionSeller && (
            <div className="ctp2-discount-group">
              {[15, 30, 50].map((percent) => (
                <button
                  key={percent}
                  type="button"
                  className={`ctp2-discount-btn${auction.discount === percent ? " is-active" : ""}`}
                  disabled={pending}
                  onClick={() => configureAuction(percent)}
                >
                  {percent}%
                </button>
              ))}
              <span className="ctp2-discount-custom">
                <input
                  type="number"
                  min="0"
                  max="100"
                  placeholder="...%"
                  className="ctp2-discount-input"
                  value={customDiscount}
                  disabled={pending}
                  onChange={(e) => setCustomDiscount(e.target.value)}
                  onBlur={() => {
                    const num = Number(customDiscount);
                    if (!Number.isNaN(num) && num >= 0 && num <= 100) {
                      configureAuction(num);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      const num = Number(customDiscount);
                      if (!Number.isNaN(num) && num >= 0 && num <= 100) {
                        configureAuction(num);
                      }
                    }
                  }}
                />
                %
              </span>
            </div>
          )}
        </div>

        {/* Mục Giá khởi điểm */}
        <div className="ctp2-auction-row ctp2-auction-price">
          <span>Giá khởi điểm: <strong>{money(auction.startingPrice)}</strong></span>
        </div>

        {/* Mục Hình thức đấu giá */}
        <div className="ctp2-auction-row">
          <span>Hình thức: {isAuctionSeller ? (
            <select
              className="ctp2-auction-select"
              value={auction.mode}
              disabled={pending}
              onChange={(e) => configureAuction(auction.discount, e.target.value as CoTyPhu2AuctionMode)}
            >
              <option value="free">Đấu giá tự do</option>
              <option value="round">Đấu giá theo vòng</option>
              <option value="sealed">Đấu giá kín</option>
            </select>
          ) : (
            <strong>
              {{ free: "Đấu giá tự do", round: "Đấu giá theo vòng", sealed: "Đấu giá kín" }[auction.mode]}
            </strong>
          )}</span>
        </div>

        {/* Khu vực thao tác đặt giá / công bố kết quả */}
        {auction.status === "open" && (
          <>
            {(auction.mode === "free" || auction.mode === "round") && (
              <>
                {!isAuctionSeller && !bankrupt && (
                  <form
                    className="ctp2-auction-bid-form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void sendAuctionAction("bid", { amount: Number(bidAmount) });
                    }}
                  >
                    <label htmlFor="ctp2-bid-amount">Nhập số tiền thắng ngoài đời (tỷ):</label>
                    <input
                      id="ctp2-bid-amount"
                      type="number"
                      min={auction.startingPrice}
                      max={myBalance}
                      step="1"
                      required
                      value={bidAmount}
                      onChange={(e) => setBidAmount(e.target.value)}
                      disabled={pending}
                    />
                    <button className="ctp2-auction-bid-btn" disabled={pending}>
                      Xác nhận thắng & Thanh toán
                    </button>
                  </form>
                )}
                {isAuctionSeller && (
                  <p className="ctp2-auction-status-msg">
                    Đang diễn ra đấu giá ngoài đời. Người chơi thắng ngoài đời sẽ tự nhập số tiền họ đã trả và xác nhận ở phía họ.
                  </p>
                )}
              </>
            )}

            {auction.mode === "sealed" && (
              <>
                {!isAuctionSeller && !bankrupt && (
                  auction.lockedIds.includes(clientId) ? (
                    <p className="ctp2-auction-status-msg">✓ Bạn đã chốt giá bí mật. Đang chờ người bán công bố kết quả.</p>
                  ) : (
                    <form
                      className="ctp2-auction-bid-form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void sendAuctionAction("bid", { amount: Number(bidAmount) });
                      }}
                    >
                      <label htmlFor="ctp2-sealed-bid">Nhập giá bí mật (tỷ):</label>
                      <input
                        id="ctp2-sealed-bid"
                        type="number"
                        min={auction.startingPrice}
                        max={myBalance}
                        step="1"
                        required
                        value={bidAmount}
                        onChange={(e) => setBidAmount(e.target.value)}
                        disabled={pending}
                      />
                      <div className="ctp2-auction-bid-actions">
                        <button className="ctp2-auction-bid-btn" disabled={pending}>
                          Chốt giá bí mật
                        </button>
                        <button
                          type="button"
                          className="ctp2-auction-skip-btn"
                          disabled={pending}
                          onClick={() => void sendAuctionAction("bid", { amount: 0 })}
                        >
                          Bỏ qua
                        </button>
                      </div>
                    </form>
                  )
                )}
                {isAuctionSeller && (
                  <div className="ctp2-auction-bid-form">
                    <p className="ctp2-auction-status-msg">
                      Đã chốt giá: <strong>{auction.lockedIds.length}/{auction.bidderIds.length}</strong> người chơi.
                    </p>
                    <button
                      className="ctp2-auction-bid-btn"
                      disabled={pending || auction.lockedIds.length === 0}
                      onClick={() => void sendAuctionAction("reveal")}
                    >
                      Công bố kết quả
                    </button>
                  </div>
                )}
              </>
            )}
          </>
        )}

        {auction.results && (
          <div className="ctp2-auction-row">
            <span>Kết quả giá kín:</span>
            <ul className="ctp2-auction-results-list">
              {Object.entries(auction.results).map(([id, val]) => (
                <li key={id}>
                  {players.find(p => p.id === id)?.name ?? id}: {val ? money(val) : "Bỏ qua"}
                </li>
              ))}
            </ul>
          </div>
        )}

        {isAuctionSeller && auction.status === "open" && (
          <button
            type="button"
            disabled={pending}
            onClick={closeAuction}
            style={{ marginTop: 4, opacity: 0.85, fontSize: "11px" }}
          >
            Hủy phiên đấu giá · Quay lại ô {auction.debtTile}
          </button>
        )}

        {auction.status === "finished" && (
          <div className="ctp2-auction-winner-box">
            {auction.winnerId ? (
              <p>
                🎉 <strong>{players.find(p => p.id === auction.winnerId)?.name ?? auction.winnerId}</strong> đã thắng đấu giá ô {selectedTile} và nhận quyền sở hữu!
              </p>
            ) : (
              <p>Chưa có người thắng đấu giá.</p>
            )}
            {isAuctionSeller && (
              <button
                style={{ marginTop: 6 }}
                disabled={pending}
                onClick={closeAuction}
              >
                Đóng phiên đấu giá · Quay lại ô {auction.debtTile}
              </button>
            )}
          </div>
        )}

      </div>
    )}

    {state && <>
      {position !== undefined && <p>Bạn ở ô {position} · Số dư: {money(myBalance)}</p>}
      {bankrupt && <p role="status">Bạn đã phá sản và không thể tiếp tục giao dịch.</p>}
      {!bankrupt && !isThisAuctionTile && <div className="ctp2-land-actions">
        {land?.ownerId && !isOwner && <button disabled={pending || position === undefined || position === selectedTile}
          onClick={payRent}>Đến ô {selectedTile} · Trả {money(land.value)}</button>}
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
            disabled={pending || position === undefined || myBalance < purchasePrice}
            onClick={buy}
          >
            Mua ô {selectedTile} · {money(purchasePrice)}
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
      </div>}
    </>}
    {notice && <p role="status">{notice}</p>}
  </aside>;
}

