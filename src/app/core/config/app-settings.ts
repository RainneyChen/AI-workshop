import { InjectionToken } from '@angular/core';

export const ROSTER_MONTH = '2026-12';

/** localStorage 的 key；日後改資料結構時換版本號。 */
export const SCHEDULE_STORAGE_KEY = 'dutyswap.v1';

/** 總醫師常數的定義在 domain；這裡重新匯出，讓既有的 import 維持可用。 */
export { CHIEF_ID, CHIEF_NAME } from '../../domain/value-objects/chief.vo';

/** 基準日：視為「今天」的日期（YYYY-MM-DD），不讀系統時間。 */
export const BASE_DATE = new InjectionToken<string>('BASE_DATE', {
  providedIn: 'root',
  factory: () => '2026-12-07',
});
