import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CO_TY_PHU_2_CARDS, type CoTyPhu2CardReceipt, type CoTyPhu2Transaction } from "../../../backend/src/shared/coTyPhu2";
import { coTyPhu2CardImages } from "../constants/coTyPhu2Cards";
import { clientId, emitSocketAction } from "../socket";
import logIcon from "../assets/CTP/log.svg";
import "./CoTyPhu2Cards.css";

export function CoTyPhu2CardDraw({ roomId, tile, canReceive, onClose }: {
  roomId: string; tile: number; canReceive: boolean; onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const sending = useRef(false);
  const [code, setCode] = useState("");
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const validNumber = /^-?\d+$/.test(code);
  const card = validNumber ? CO_TY_PHU_2_CARDS.find(card => card.code === Number(code)) : undefined;

  useLayoutEffect(() => {
    dialogRef.current?.showModal();
    inputRef.current?.focus();
  }, []);

  const confirm = async () => {
    if (!card || !canReceive || sending.current) return;
    sending.current = true;
    setPending(true);
    const result = await emitSocketAction("coTyPhu2ReceiveCard", { roomId, tile, code: card.code });
    sending.current = false;
    setPending(false);
    if (result.ok) onClose();
    else setNotice(result.message ?? "Chưa xác nhận được thẻ. Vui lòng thử lại.");
  };

  return <dialog ref={dialogRef} className="ctp2-card-dialog" aria-labelledby="ctp2-draw-title"
    onCancel={event => { event.preventDefault(); if (!pending) onClose(); }}>
    <form onSubmit={event => { event.preventDefault(); void confirm(); }}>
      <h2 id="ctp2-draw-title">Ô {tile} · Bốc thẻ bài</h2>
      <label htmlFor="ctp2-card-code">Nhập mã trên thẻ bạn vừa bốc</label>
      <input ref={inputRef} id="ctp2-card-code" type="text" inputMode="numeric" autoFocus autoComplete="off"
        placeholder="00–99" value={code} disabled={pending} maxLength={16}
        onChange={event => { setCode(event.target.value.trim()); setNotice(""); }} />
      {card ? <figure>
        <img className="ctp2-card-preview" src={coTyPhu2CardImages[card.code]} alt={card.name} />
        <figcaption>{String(card.code).padStart(2, "0")} · {card.name}</figcaption>
      </figure> : <p role="status">{code ? `Mã thẻ chưa được khai báo. Hiện có ${CO_TY_PHU_2_CARDS.map(card => String(card.code).padStart(2, "0")).join(", ")}.` : "Thẻ sẽ hiện ở đây khi bạn nhập mã."}</p>}
      {!canReceive && <p role="status">Bạn cần tham gia ván và di chuyển khỏi ô này trước khi bốc lại.</p>}
      {notice && <p role="alert">{notice}</p>}
      <div className="ctp2-card-actions">
        <button type="submit" disabled={!card || !canReceive || pending}>{pending ? "Đang xác nhận…" : "Xác nhận"}</button>
        <button type="button" disabled={pending} onClick={onClose}>Hủy</button>
      </div>
    </form>
  </dialog>;
}

export default function CoTyPhu2Cards({ roomId, receipts = [], transactions = [] }: { roomId: string; receipts?: CoTyPhu2CardReceipt[]; transactions?: CoTyPhu2Transaction[] }) {
  const [showHistory, setShowHistory] = useState(false);
  const [raisedId, setRaisedId] = useState<string | null>(null);
  const [viewedCard, setViewedCard] = useState<CoTyPhu2CardReceipt | null>(null);
  const historyRef = useRef<HTMLDialogElement>(null);
  const previewRef = useRef<HTMLDialogElement>(null);
  const raisedCardRef = useRef<HTMLDivElement>(null);
  const sending = useRef(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const dragStart = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const [drag, setDrag] = useState<{ id: string; x: number; y: number; over: boolean } | null>(null);
  const mine = receipts.filter(receipt => receipt.playerId === clientId && receipt.usedAt === undefined);
  const history = receipts.flatMap(receipt => [
    { receipt, at: receipt.receivedAt, used: false },
    ...(receipt.usedAt === undefined ? [] : [{ receipt, at: receipt.usedAt, used: true }]),
  ]).sort((a, b) => b.at - a.at);
  const money = (value: number) => `${value.toLocaleString("vi-VN")} tỷ`;
  const transactionHistory = transactions.map(transaction => {
    const ownPayment = transaction.payerId === clientId;
    const ownReceipt = transaction.receiverId === clientId;
    const text = ownPayment ? `Đã trả ${money(transaction.amount)} cho ${transaction.receiverName} ở ô ${transaction.tile}`
      : ownReceipt ? `Đã nhận được ${money(transaction.amount)} từ ${transaction.payerName} ở ô ${transaction.tile}`
        : `${transaction.payerName} đã chuyển ${money(transaction.amount)} cho ${transaction.receiverName} ở ô ${transaction.tile}`;
    return { transaction, text: text + (transaction.bankrupt ? ` · ${ownPayment ? "Bạn" : transaction.payerName} đã phá sản.` : "") };
  });

  const activateCard = async (receipt: CoTyPhu2CardReceipt) => {
    if (sending.current) return;
    sending.current = true;
    setPending(true);
    setNotice("");
    const result = await emitSocketAction("coTyPhu2UseCard", { roomId, receiptId: receipt.id });
    sending.current = false;
    setPending(false);
    if (result.ok) { setRaisedId(null); setViewedCard(null); }
    else setNotice(result.message ?? "Chưa xác nhận được việc sử dụng thẻ.");
  };

  useEffect(() => {
    if (raisedId === null) return;
    const lowerCardOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !raisedCardRef.current?.contains(event.target)) {
        setRaisedId(null);
      }
    };
    document.addEventListener("pointerdown", lowerCardOutside, true);
    return () => document.removeEventListener("pointerdown", lowerCardOutside, true);
  }, [raisedId]);

  useEffect(() => {
    if (showHistory) historyRef.current?.showModal();
  }, [showHistory]);
  useEffect(() => {
    if (viewedCard) previewRef.current?.showModal();
  }, [viewedCard]);

  return <>
    <button className="ctp2-history-toggle" title="Lịch sử diễn biến" aria-label="Lịch sử diễn biến"
      aria-haspopup="dialog" onClick={() => setShowHistory(true)}><img src={logIcon} alt="" /></button>
    {showHistory && <dialog ref={historyRef} className="ctp2-card-dialog ctp2-history-dialog"
      aria-labelledby="ctp2-history-title" onCancel={() => setShowHistory(false)}>
      <header><h2 id="ctp2-history-title">Lịch sử diễn biến</h2>
        <button onClick={() => setShowHistory(false)} aria-label="Đóng lịch sử">×</button></header>
      {receipts.length === 0 && transactionHistory.length === 0 ? <p>Chưa có diễn biến.</p> : <ol className="ctp2-history-list">
        {history.map(({ receipt, at, used }) => <li key={`${receipt.id}-${used}`}>
          <time dateTime={new Date(at).toISOString()}>{new Date(at).toLocaleTimeString("vi-VN")}</time>
          <span><strong>{receipt.playerName}</strong> đã {used ? "sử dụng" : "nhận"} thẻ <button className="ctp2-card-link"
            onClick={() => setViewedCard(receipt)}>{receipt.cardName}</button> tại ô {used ? receipt.usedTile : receipt.tile}.
            {used && " Giá trị +1000% trong 3 lượt; hết hiệu ứng thành phố về cấp 0."}</span>
        </li>)}
      </ol>}
      {transactionHistory.length > 0 && <section className="ctp2-transaction-history"><h3>Giao dịch đất</h3><ol className="ctp2-history-list">
        {[...transactionHistory].reverse().map(({ transaction, text }) => <li key={transaction.id}>
          <time dateTime={new Date(transaction.createdAt).toISOString()}>{new Date(transaction.createdAt).toLocaleTimeString("vi-VN")}</time><span>{text}</span>
        </li>)}
      </ol></section>}
    </dialog>}
    {mine.length > 0 && <div className="ctp2-card-hand" aria-label="Thẻ bài của bạn">
      <div className="ctp2-card-row">
        {mine.map((receipt, index) => <div className="ctp2-card-slot" key={receipt.id}
          ref={raisedId === receipt.id ? raisedCardRef : undefined}
          style={{ zIndex: drag?.id === receipt.id ? 1000 : mine.length - index }}>
          {raisedId === receipt.id && CO_TY_PHU_2_CARDS.find(card => card.code === receipt.code)?.usable &&
            <button className="ctp2-use-card" disabled={pending} onClick={() => void activateCard(receipt)}>{pending ? "Đang sử dụng…" : "Sử dụng"}</button>}
          <button className={`ctp2-hand-card${raisedId === receipt.id ? " is-raised" : ""}`}
            style={drag?.id === receipt.id ? { transform: `translate(${drag.x}px, ${drag.y}px)`, transition: "none" } : undefined}
            onPointerDown={event => {
              if (pending || !CO_TY_PHU_2_CARDS.find(card => card.code === receipt.code)?.usable || event.button !== 0) return;
              suppressClick.current = false;
              dragStart.current = { x: event.clientX, y: event.clientY, moved: false };
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={event => {
              const start = dragStart.current;
              if (!start) return;
              const x = event.clientX - start.x, y = event.clientY - start.y;
              if (!start.moved && Math.hypot(x, y) < 10) return;
              start.moved = true;
              setRaisedId(receipt.id);
              setDrag({
                id: receipt.id, x, y, over: event.clientX >= innerWidth * .25 && event.clientX <= innerWidth * .75
                  && event.clientY >= innerHeight * .2 && event.clientY <= innerHeight * .7
              });
            }}
            onPointerUp={event => {
              const moved = dragStart.current?.moved;
              dragStart.current = null;
              suppressClick.current = Boolean(moved);
              setDrag(null);
              if (moved && event.clientX >= innerWidth * .25 && event.clientX <= innerWidth * .75
                && event.clientY >= innerHeight * .2 && event.clientY <= innerHeight * .7) void activateCard(receipt);
            }}
            onPointerCancel={() => { dragStart.current = null; setDrag(null); suppressClick.current = true; }}
            aria-label={`${receipt.cardName} · ${raisedId === receipt.id ? "Xem toàn màn hình" : "Nâng thẻ lên"}`}
            aria-pressed={raisedId === receipt.id}
            onClick={() => {
              if (suppressClick.current) { suppressClick.current = false; return; }
              if (raisedId === receipt.id) setViewedCard(receipt);
              else setRaisedId(receipt.id);
            }}>
            <img src={coTyPhu2CardImages[receipt.code]} alt={receipt.cardName} draggable={false} />
          </button>
        </div>)}
      </div>
    </div>}
    {drag && <div className={`ctp2-card-drop-zone${drag.over ? " is-over" : ""}`}>Thả để sử dụng thẻ</div>}
    {notice && <div className="ctp2-card-notice" role="alert">{notice}<button onClick={() => setNotice("")} aria-label="Đóng thông báo">×</button></div>}
    {viewedCard && <dialog ref={previewRef} className="ctp2-card-dialog ctp2-card-full"
      aria-label={viewedCard.cardName} onCancel={() => setViewedCard(null)}>
      <button className="ctp2-card-full-close" onClick={() => setViewedCard(null)} aria-label="Đóng thẻ">×</button>
      <img src={coTyPhu2CardImages[viewedCard.code]} alt={viewedCard.cardName} />
    </dialog>}
  </>;
}
