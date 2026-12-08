import { Duty } from '../../domain/entities/duty.entity';
import { Staff } from '../../domain/entities/staff.entity';
import { SwapRequest } from '../../domain/entities/swap-request.entity';

/** data/staff.json 的一筆 */
export interface StaffSeedDto {
  readonly id: string;
  readonly name: string;
  readonly level: string;
  readonly line: string;
}

/** data/roster.json 的一筆 */
export interface DutySeedDto {
  readonly id: string;
  readonly date: string;
  readonly line: string;
  readonly staff: string;
}

/** data/swaps_seed.json 的一筆 */
export interface SwapSeedDto {
  readonly id: string;
  readonly type: string;
  readonly requester: string;
  readonly target: string;
  readonly duty: string;
  readonly duty_back: string | null;
  readonly status: string;
  readonly created_at: string;
  readonly reason: string;
}

export interface RawSeedData {
  readonly staff: readonly StaffSeedDto[];
  readonly duties: readonly DutySeedDto[];
  readonly swaps: readonly SwapSeedDto[];
}

/** 轉成領域物件後的種子資料 */
export interface SeedData {
  readonly staff: readonly Staff[];
  readonly duties: readonly Duty[];
  readonly swaps: readonly SwapRequest[];
}
