import { RosterDay } from '../../domain/entities/roster-day.entity';

/** UTF-8 BOM，讓 Excel 正確辨識中文。 */
export const CSV_BOM = '﻿';

/** 班表 CSV：BOM + 標題列「日期,星期,一線,二線」+ 每天一列，每列（含最後一列）以 CRLF 結尾。 */
export function buildRosterCsv(_days: readonly RosterDay[]): string {
  throw new Error('not implemented');
}

/** '2026-12' → 'roster-2026-12.csv' */
export function csvFilename(_month: string): string {
  throw new Error('not implemented');
}
