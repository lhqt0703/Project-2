export const CO_TY_PHU_2_TILE_COUNT = 48;
export const CO_TY_PHU_2_START_PRICE = 100;
export const CO_TY_PHU_2_COMPLETION_PRICE = 10_000;
export const CO_TY_PHU_2_LEVEL_VALUES = [
  CO_TY_PHU_2_START_PRICE,
  CO_TY_PHU_2_START_PRICE + CO_TY_PHU_2_COMPLETION_PRICE * 0.05,
  CO_TY_PHU_2_START_PRICE + CO_TY_PHU_2_COMPLETION_PRICE * 0.15,
  CO_TY_PHU_2_START_PRICE + CO_TY_PHU_2_COMPLETION_PRICE * 0.35,
  CO_TY_PHU_2_COMPLETION_PRICE,
] as const;

export const CO_TY_PHU_2_ORGANIZER_TILE = 37;
export const CO_TY_PHU_2_CARD_TILES: readonly number[] = [5, 19, 28, 41];
export const CO_TY_PHU_2_CARDS: readonly { code: number; name: string; usable?: boolean }[] = [
  { code: 1, name: "Tức nước vỡ bờ" },
  { code: 2, name: "Thời tới," },
  { code: 13, name: "Tất tay", usable: true },
  { code: 88, name: "Nhà tù thẳng tiến" },
];

export interface CoTyPhu2CardReceipt {
  id: string;
  playerId: string;
  playerName: string;
  code: number;
  cardName: string;
  tile: number;
  receivedAt: number;
  usedAt?: number;
  usedTile?: number;
}
export interface CoTyPhu2Transaction {
  id: string;
  payerId: string;
  payerName: string;
  receiverId: string;
  receiverName: string;
  amount: number;
  tile: number;
  createdAt: number;
  bankrupt?: boolean;
}
export const CO_TY_PHU_2_ORGANIZER_BONUSES = [0, 0.5, 1.0, 2.0, 4.0] as const;

export type LandLevel = 0 | 1 | 2 | 3 | 4;
export type CoTyPhu2Result = { ok: true } | { ok: false; message: string; reason?: string };
export type CoTyPhu2AuctionMode = "free" | "round" | "sealed";
export interface CoTyPhu2Auction {
  id: string;
  sellerId: string;
  debtTile: number;
  tile: number | null;
  discount: number;
  startingPrice: number;
  mode: CoTyPhu2AuctionMode;
  status: "selecting" | "open" | "finished";
  bidderIds: string[];
  lockedIds: string[];
  results?: Record<string, number>;
  winnerId?: string;
}
export interface CoTyPhu2Land {
  tile: number;
  ownerId: string | null;
  level: LandLevel;
  value: number;
  permanentBonusRate?: number;
  allIn?: { playerId: string; remainingTurns: number; otherPlayerActed: boolean };
}
export interface CoTyPhu2State {
  cardReceipts?: CoTyPhu2CardReceipt[];
  transactions?: CoTyPhu2Transaction[];
  bankruptPlayerIds?: string[];
  auction?: CoTyPhu2Auction;
  lands: CoTyPhu2Land[];
  positions: Record<string, number>;
  balances: Record<string, number>;
  organizerId?: string | null;
  organizerTier?: number;
}

export function getCoTyPhu2PurchasePrice(land: CoTyPhu2Land): number {
  return Math.round((CO_TY_PHU_2_START_PRICE + (land.level === 0 ? 0 : CO_TY_PHU_2_LEVEL_VALUES[land.level]))
    * (1 + (land.permanentBonusRate ?? 0)));
}
