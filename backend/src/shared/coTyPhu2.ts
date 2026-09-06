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
export const CO_TY_PHU_2_ORGANIZER_BONUSES = [0, 0.5, 1.0, 2.0, 4.0] as const;

export type LandLevel = 0 | 1 | 2 | 3 | 4;
export type CoTyPhu2Result = { ok: true } | { ok: false; message: string };
export interface CoTyPhu2Land {
  tile: number;
  ownerId: string | null;
  level: LandLevel;
  value: number;
}
export interface CoTyPhu2State {
  lands: CoTyPhu2Land[];
  positions: Record<string, number>;
  balances: Record<string, number>;
  organizerId?: string | null;
  organizerTier?: number;
}
