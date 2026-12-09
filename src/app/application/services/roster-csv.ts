import { RosterDay } from '../../domain/entities/roster-day.entity';
import { Line } from '../../domain/value-objects/line.vo';
import { DAY_OF_WEEK_LABELS } from '../../shared/constants/labels';

/** UTF-8 BOM，讓 Excel 正確辨識中文。 */
export const CSV_BOM = '﻿';

const CRLF = '\r\n';
const HEADER = ['日期', '星期', '一線', '二線'] as const;

/** 含逗號、雙引號或換行時以雙引號包起來，內部雙引號改為兩個；否則原樣。 */
export function escapeCsvField(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

function toLine(fields: readonly string[]): string {
  return fields.map(escapeCsvField).join(',') + CRLF;
}

/** 班表 CSV：BOM + 標題列「日期,星期,一線,二線」+ 每天一列，每列（含最後一列）以 CRLF 結尾。 */
export function buildRosterCsv(days: readonly RosterDay[]): string {
  const rows = days.map((day) =>
    toLine([
      day.date,
      `星期${DAY_OF_WEEK_LABELS[day.dayOfWeek]}`,
      day.duties[Line.FIRST]?.staffName ?? '',
      day.duties[Line.SECOND]?.staffName ?? '',
    ]),
  );
  return CSV_BOM + toLine(HEADER) + rows.join('');
}

/** '2026-12' → 'roster-2026-12.csv' */
export function csvFilename(month: string): string {
  return `roster-${month}.csv`;
}
