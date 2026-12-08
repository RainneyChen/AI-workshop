export enum DayOfWeek {
  SUNDAY = 'SUNDAY',
  MONDAY = 'MONDAY',
  TUESDAY = 'TUESDAY',
  WEDNESDAY = 'WEDNESDAY',
  THURSDAY = 'THURSDAY',
  FRIDAY = 'FRIDAY',
  SATURDAY = 'SATURDAY',
}

/** 與 Date#getUTCDay() 的 0–6 對應。 */
const DAYS_BY_UTC_INDEX: readonly DayOfWeek[] = [
  DayOfWeek.SUNDAY,
  DayOfWeek.MONDAY,
  DayOfWeek.TUESDAY,
  DayOfWeek.WEDNESDAY,
  DayOfWeek.THURSDAY,
  DayOfWeek.FRIDAY,
  DayOfWeek.SATURDAY,
];

/** 'YYYY-MM-DD' 是星期幾（以 UTC 計算，不受時區影響）。 */
export function dayOfWeekOf(date: string): DayOfWeek {
  const [year, month, day] = date.split('-').map(Number);
  return DAYS_BY_UTC_INDEX[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
}
