import { InjectionToken } from '@angular/core';

export const ROSTER_MONTH = '2026-12';

/** localStorage 的 key；日後改資料結構時換版本號。 */
export const SCHEDULE_STORAGE_KEY = 'dutyswap.v1';

/** 總醫師的身分 id；不在醫師清單內，沒有班位。 */
export const CHIEF_ID = 'CHIEF';

/** 總醫師的顯示名稱（全系統統一）。 */
export const CHIEF_NAME = '總醫師（CHIEF）';

/** 基準日：視為「今天」的日期（YYYY-MM-DD），不讀系統時間。 */
export const BASE_DATE = new InjectionToken<string>('BASE_DATE', {
  providedIn: 'root',
  factory: () => '2026-12-07',
});
