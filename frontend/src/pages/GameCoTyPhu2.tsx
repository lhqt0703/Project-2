import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { gsap } from "gsap";
import { flushSync } from "react-dom";
import { Draggable } from "gsap/Draggable";
import { useRoomContext } from "../context/RoomContext";
import boardMap from "../assets/CTP/bảnđồ.avif";
import tileImage from "../assets/CTP/ô 1.avif";
import "./GameCoTyPhu2.css";
import CoTyPhu2LandPanel from "../components/CoTyPhu2LandPanel";
import CoTyPhu2Cards, { CoTyPhu2CardDraw } from "../components/CoTyPhu2Cards";
import { clientId } from "../socket";
import { emitSocketAction } from "../socket";
import ConfirmModal from "../components/ConfirmModal";
import {
  CO_TY_PHU_2_TILE_COUNT, CO_TY_PHU_2_START_PRICE,
  CO_TY_PHU_2_ORGANIZER_TILE, CO_TY_PHU_2_ORGANIZER_BONUSES,
  CO_TY_PHU_2_CARD_TILES,
  getCoTyPhu2PurchasePrice,
} from "../../../backend/src/shared/coTyPhu2";

const TILE_COUNT = CO_TY_PHU_2_TILE_COUNT;
const STEPS_PER_EDGE = TILE_COUNT / 4;

gsap.registerPlugin(Draggable);

type TileGridPosition = { x: number; y: number };
type MinimapWindow = { left: number; width: number };

function getTileGridPosition(tileNumber: number): TileGridPosition {
  const vertices = [
    { x: 0, y: 12 },
    { x: -12, y: 0 },
    { x: 0, y: -12 },
    { x: 12, y: 0 },
  ];
  const offset = tileNumber - 1;
  const edge = Math.floor(offset / STEPS_PER_EDGE);
  const step = offset % STEPS_PER_EDGE;
  const start = vertices[edge]!;
  const end = vertices[(edge + 1) % vertices.length]!;
  const progress = step / STEPS_PER_EDGE;

  return {
    x: start.x + (end.x - start.x) * progress,
    y: start.y + (end.y - start.y) * progress,
  };
}

const getTileZIndex = (tileNumber: number) => tileNumber <= 13
  ? 100 + (13 - tileNumber) * 4
  : tileNumber <= 25
    ? 113 - tileNumber
    : 63 + tileNumber;

export default function GameCoTyPhu2() {
  const { room } = useRoomContext();
  const viewportRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const tileRefs = useRef<Array<HTMLDivElement | null>>([]);
  const dragRef = useRef({ pointerId: -1, startX: 0, startScrollLeft: 0, moved: false });
  const [selectedTile, setSelectedTile] = useState<number | null>(null);
  const [debtPrompt, setDebtPrompt] = useState<{ tile: number; owner: string } | null>(null);
  const [quitConfirm, setQuitConfirm] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [minimapWindow, setMinimapWindow] = useState<MinimapWindow>({ left: 0, width: 100 });
  const [layoutNotice, setLayoutNotice] = useState("");
  const isLayoutEditMode = room?.id === "mock-ctp2";

  // Khi có phiên đấu giá chọn ô, tự động mở bảng thông tin ô đó cho tất cả người chơi trong phòng
  useEffect(() => {
    const auction = room?.coTyPhu2State?.auction;
    if (auction && auction.tile !== null && auction.status !== "finished") {
      setSelectedTile(auction.tile);
    }
  }, [room?.coTyPhu2State?.auction?.tile, room?.coTyPhu2State?.auction?.status]);

  const syncMinimap = useCallback(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const maxScroll = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
    setMinimapWindow({
      left: maxScroll ? (viewport.scrollLeft / viewport.scrollWidth) * 100 : 0,
      width: Math.min(100, (viewport.clientWidth / viewport.scrollWidth) * 100),
    });
  }, []);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const observer = new ResizeObserver(syncMinimap);
    observer.observe(viewport);
    requestAnimationFrame(() => {
      viewport.scrollLeft = Math.max(0, (viewport.scrollWidth - viewport.clientWidth) / 2);
      syncMinimap();
    });
    return () => observer.disconnect();
  }, [syncMinimap]);

  useEffect(() => {
    if (!isLayoutEditMode || !boardRef.current) return;
    const tiles = tileRefs.current.filter((tile): tile is HTMLDivElement => tile !== null);
    gsap.set(tiles, { xPercent: -50, yPercent: -50, x: 0, y: 0 });
    const instances = tiles.flatMap((tile, index) => Draggable.create(tile, {
      type: "x,y",
      dragClickables: true,
      dragResistance: 0,
      edgeResistance: 0,
      zIndexBoost: false,
      onPress(this: Draggable) {
        this.pointerEvent.stopPropagation();
      },
      onDragStart() {
        const tileNumber = index + 1;
        setLayoutNotice(`Đang căn ô ${String(tileNumber).padStart(2, "0")}`);
      },
      onDragEnd() {
        setLayoutNotice(`Đã đặt ô ${String(index + 1).padStart(2, "0")}`);
      },
    }));

    return () => {
      instances.forEach((instance) => instance.kill());
      gsap.set(tiles, { clearProps: "transform" });
    };
  }, [isLayoutEditMode]);

  const getCurrentTileCoordinates = useCallback(() => {
    const boardBounds = boardRef.current?.getBoundingClientRect();
    if (!boardBounds) return [];
    return tileRefs.current.flatMap((tile, index) => {
      if (!tile) return [];
      const bounds = tile.getBoundingClientRect();
      const translateX = Number(Number.parseFloat(String(gsap.getProperty(tile, "x"))).toFixed(1));
      const translateY = Number(Number.parseFloat(String(gsap.getProperty(tile, "y"))).toFixed(1));
      const finalCenterX = bounds.left + bounds.width / 2 - boardBounds.left;
      const finalCenterY = bounds.top + bounds.height / 2 - boardBounds.top;
      return [{
        tile: index + 1,
        baseLeftPercent: Number((((finalCenterX - translateX) / boardBounds.width) * 100).toFixed(1)),
        baseTopPercent: Number((((finalCenterY - translateY) / boardBounds.height) * 100).toFixed(1)),
        translateX,
        translateY,
        finalLeftPercent: Number(((finalCenterX / boardBounds.width) * 100).toFixed(1)),
        finalTopPercent: Number(((finalCenterY / boardBounds.height) * 100).toFixed(1)),
      }];
    }).sort((left, right) => left.tile - right.tile);
  }, []);

  const copyTileCoordinates = async () => {
    await navigator.clipboard.writeText(JSON.stringify(getCurrentTileCoordinates(), null, 2));
    setLayoutNotice("Đã sao chép tọa độ của 48 ô");
  };

  const resetTileCoordinates = () => {
    const tiles = tileRefs.current.filter((tile): tile is HTMLDivElement => tile !== null);
    gsap.to(tiles, { x: 0, y: 0, duration: 0.25, ease: "power2.out" });
    setLayoutNotice("Đã trả các ô về vị trí ban đầu");
  };

  const moveBoardFromMinimap = (event: ReactPointerEvent<HTMLDivElement>) => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width));
    viewport.scrollLeft = ratio * viewport.scrollWidth - viewport.clientWidth / 2;
  };

  const beginBoardDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const viewport = viewportRef.current;
    if (!viewport) return;
    dragRef.current = { pointerId: event.pointerId, startX: event.clientX, startScrollLeft: viewport.scrollLeft, moved: false };
    setIsDragging(true);
  };

  const dragBoard = (event: ReactPointerEvent<HTMLDivElement>) => {
    const viewport = viewportRef.current;
    if (!viewport || dragRef.current.pointerId !== event.pointerId) return;
    const delta = event.clientX - dragRef.current.startX;
    if (Math.abs(delta) > 5) {
      dragRef.current.moved = true;
      viewport.setPointerCapture(event.pointerId);
    }
    viewport.scrollLeft = dragRef.current.startScrollLeft - delta;
  };

  const finishBoardDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (dragRef.current.pointerId !== event.pointerId) return;
    dragRef.current.pointerId = -1;
    setIsDragging(false);
  };

  const selectTile = (tileNumber: number, element: HTMLButtonElement) => {
    if (dragRef.current.moved) {
      dragRef.current.moved = false;
      return;
    }
    // Giữ focus trong thao tác chạm để bàn phím điện thoại được phép mở.
    if (CO_TY_PHU_2_CARD_TILES.includes(tileNumber)) flushSync(() => setSelectedTile(tileNumber));
    else setSelectedTile(tileNumber);
    const viewport = viewportRef.current;
    if (!viewport) return;
    const viewportBounds = viewport.getBoundingClientRect();
    const tileBounds = element.getBoundingClientRect();
    const tileCenter = tileBounds.left + tileBounds.width / 2;
    const revealDistance = viewport.clientWidth * 0.42;
    if (tileCenter > viewportBounds.left + viewportBounds.width * 0.68) {
      viewport.scrollBy({ left: revealDistance, behavior: "smooth" });
    } else if (tileCenter < viewportBounds.left + viewportBounds.width * 0.32) {
      viewport.scrollBy({ left: -revealDistance, behavior: "smooth" });
    }
  };

  if (!room || room.gameMode !== "co_ty_phu_2") return null;

  return (
    <main className="ctp2-game-page">
      <section className="ctp2-minimap-zone" aria-label="Bản đồ thu nhỏ của bàn cờ">
        <div
          className="ctp2-minimap"
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            moveBoardFromMinimap(event);
          }}
          onPointerMove={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) moveBoardFromMinimap(event);
          }}
        >
          <img src={boardMap} alt="Minimap Cờ Tỷ Phú 2.0" draggable={false} />
          <span
            className="ctp2-minimap-window"
            style={{ left: `${minimapWindow.left}%`, width: `${minimapWindow.width}%` }}
          />
        </div>
        <span className="ctp2-minimap-hint">Kéo bản đồ nhỏ để di chuyển bàn</span>
      </section>

      <section
        ref={viewportRef}
        className={`ctp2-board-viewport${isDragging ? " is-dragging" : ""}`}
        onScroll={syncMinimap}
        onPointerDown={beginBoardDrag}
        onPointerMove={dragBoard}
        onPointerUp={finishBoardDrag}
        onPointerCancel={finishBoardDrag}
      >
        <div ref={boardRef} className={`ctp2-board${isLayoutEditMode ? " is-layout-editing" : ""}`}>
          <div className="ctp2-board-center" aria-hidden="true" />
          <div className="ctp2-board-watermark" aria-hidden="true">
            <span>CỜ TỶ PHÚ</span>
            <strong>2.0</strong>
            {selectedTile !== null && <small>Ô {String(selectedTile).padStart(2, "0")}</small>}
          </div>
          {Array.from({ length: TILE_COUNT }, (_, index) => {
            const tileNumber = index + 1;
            const position = getTileGridPosition(tileNumber);
            const land = room.coTyPhu2State?.lands.find(({ tile }) => tile === tileNumber);
            const auction = room.coTyPhu2State?.auction;

            let auctionTileClass = "";
            if (auction && auction.status !== "finished") {
              if (land?.ownerId !== auction.sellerId) {
                auctionTileClass = " is-auction-dark";
              } else if (auction.tile !== null && auction.tile !== tileNumber) {
                auctionTileClass = " is-auction-faded";
              }
            }

            const occupants = room.players.filter(({ id }) => !room.coTyPhu2State?.bankruptPlayerIds?.includes(id) && room.coTyPhu2State?.positions[id] === tileNumber);
            const isOrganizerTile = tileNumber === CO_TY_PHU_2_ORGANIZER_TILE;
            const isCardTile = CO_TY_PHU_2_CARD_TILES.includes(tileNumber);
            const isOrganizerLand = Boolean(land?.ownerId && land.ownerId === room.coTyPhu2State?.organizerId);
            const organizerBonusPercent = (room.coTyPhu2State?.organizerTier && room.coTyPhu2State.organizerTier > 0)
              ? (CO_TY_PHU_2_ORGANIZER_BONUSES[room.coTyPhu2State.organizerTier] ?? 0) * 100
              : 0;
            const organizer = room.coTyPhu2State?.organizerId
              ? room.players.find(({ id }) => id === room.coTyPhu2State?.organizerId)
              : null;

            return (
              <div
                key={tileNumber}
                ref={(element) => { tileRefs.current[index] = element; }}
                className={`ctp2-tile${selectedTile === tileNumber ? " is-selected" : ""}${isCardTile ? " is-card-tile" : ""}${isOrganizerTile ? " is-organizer-tile" : ""}${isOrganizerLand ? " is-organizer-land" : ""}${auctionTileClass}`}
                style={{
                  left: `calc(50% + var(--ctp2-tile-step-x) * ${position.x})`,
                  top: `calc(50% + var(--ctp2-tile-step-y) * ${position.y})`,
                  zIndex: getTileZIndex(tileNumber),
                }}
              >
                <img src={tileImage} alt="" draggable={false} />
                <span>{String(tileNumber).padStart(2, "0")}</span>
                <small className="ctp2-tile-status">
                  {tileNumber === 1
                    ? "↑ Cấp"
                    : isOrganizerTile
                      ? (organizer ? `Tổ chức · ${organizer.name}` : "Tổ chức (+50%)")
                      : isCardTile ? "Bốc thẻ"
                      : land?.ownerId
                        ? `C${land.level}${isOrganizerLand && organizerBonusPercent ? ` (+${organizerBonusPercent}%)` : ""} · ${room.players.find(({ id }) => id === land.ownerId)?.name ?? "Chủ đất"}`
                        : `${(land ? getCoTyPhu2PurchasePrice(land) : CO_TY_PHU_2_START_PRICE).toLocaleString("vi-VN")} tỷ`}
                  {occupants.length > 0 && <b>{occupants.map(({ name }) => name).join(", ")}</b>}
                  {land?.allIn && <b className="ctp2-all-in-badge">Tất tay +1000% · {land.allIn.remainingTurns} lượt</b>}
                </small>
                <button
                  className="ctp2-tile-hitbox"
                  aria-label={isOrganizerTile
                    ? `Chọn ô 37: Nhận quyền tổ chức${organizer ? `, hiện do ${organizer.name} nắm (+${organizerBonusPercent}%)` : ""}${occupants.length ? `, ${occupants.map(({ name }) => name).join(", ")}` : ""}`
                    : `Chọn ô ${tileNumber}${isCardTile ? ": Bốc thẻ" : ""}${land?.ownerId ? `, cấp ${land.level}, giá trị ${land.value} tỷ` : ""}${occupants.length ? `, ${occupants.map(({ name }) => name).join(", ")}` : ""}`}
                  aria-pressed={selectedTile === tileNumber}
                  onClick={(event) => {
                    if (auction && auction.status !== "finished") {
                      if (auction.sellerId === clientId && land?.ownerId === clientId) {
                        void emitSocketAction("coTyPhu2Auction", {
                          roomId: room.id,
                          auctionId: auction.id,
                          action: "configure",
                          tile: tileNumber,
                          discount: auction.discount || 15,
                          mode: auction.mode || "free",
                        });
                        selectTile(tileNumber, event.currentTarget);
                      }
                      return;
                    }
                    selectTile(tileNumber, event.currentTarget);
                  }}
                />
              </div>
            );
          })}
        </div>
      </section>

      <section className="ctp2-future-zone" aria-label="Khu vực dành cho tính năng tiếp theo">
        {isLayoutEditMode ? (
          <div className="ctp2-layout-editor">
            <div><strong>Chế độ căn ô</strong><span>{layoutNotice || "Kéo trực tiếp từng ô bằng GSAP Draggable"}</span></div>
            <button onClick={copyTileCoordinates}>Sao chép tọa độ</button>
            <button onClick={resetTileCoordinates}>Đặt lại</button>
          </div>
        ) : (
          <span>CỜ TỶ PHÚ 2.0 · PHÒNG {room.id}</span>
        )}
      </section>
      <CoTyPhu2Cards key={room.id} roomId={room.id} receipts={room.coTyPhu2State?.cardReceipts} transactions={room.coTyPhu2State?.transactions} />
      <ConfirmModal
        open={!!debtPrompt && !quitConfirm}
        title="Thiếu tiền mặt"
        message="Lượng tiền hiện tại bạn còn không đủ để thực hiện giao dịch này. Theo quan sát, bạn nên bắt đầu phiên đấu giá bán một hoặc một số những ô đất bạn đang có hoặc bạn vẫn có thể ngừng cuộc chơi ngay bây giờ"
        confirmText="Xem các ô đất"
        cancelText="Ngừng cuộc chơi"
        onConfirm={() => {
          const prompt = debtPrompt;
          setDebtPrompt(null);
          if (prompt) {
            void emitSocketAction("coTyPhu2Auction", { roomId: room.id, action: "start", tile: prompt.tile });
          }
        }}
        onCancel={() => setQuitConfirm(true)}
      />
      <ConfirmModal
        open={quitConfirm && !!debtPrompt}
        title="Ngừng cuộc chơi?"
        message={`Bạn chắc chứ? Sau khi bạn ngừng cuộc chơi thì toàn bộ ô đất đang thuộc quyền sở hữu của bạn sẽ trở nên vô chủ và toàn bộ số tiền còn lại bạn đang có sẽ được chuyển thanh toán sang cho ${debtPrompt?.owner ?? "chủ đất"}`}
        confirmText="Ngừng cuộc chơi"
        cancelText="Quay lại"
        onConfirm={() => {
          const prompt = debtPrompt;
          setDebtPrompt(null);
          setQuitConfirm(false);
          if (prompt) {
            void emitSocketAction("coTyPhu2Auction", { roomId: room.id, action: "quit", tile: prompt.tile });
          }
        }}
        onCancel={() => setQuitConfirm(false)}
      />
      {selectedTile !== null && (CO_TY_PHU_2_CARD_TILES.includes(selectedTile)
        ? <CoTyPhu2CardDraw key={selectedTile} roomId={room.id} tile={selectedTile}
            canReceive={room.phase === "playing" && !room.gameOver && !room.coTyPhu2State?.bankruptPlayerIds?.includes(clientId) && room.players.some(({ id }) => id === clientId)
              && room.coTyPhu2State?.positions[clientId] !== undefined && room.coTyPhu2State.positions[clientId] !== selectedTile}
            onClose={() => setSelectedTile(null)} />
        : <CoTyPhu2LandPanel
            key={selectedTile}
            roomId={room.id}
            state={room.coTyPhu2State}
            players={room.players}
            selectedTile={selectedTile}
            onClose={() => setSelectedTile(null)}
            onSelectTile={(tile) => setSelectedTile(tile)}
            onInsufficientCash={(debtTile, owner) => setDebtPrompt({ tile: debtTile, owner })}
          />)}
    </main>

  );
}

