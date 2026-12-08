import { DayOfWeek } from '../value-objects/day-of-week.vo';
import { RosterDay } from './roster-day.entity';

/** null = 月初/月底補位 */
export type CalendarCell = RosterDay | null;

const DAYS_PER_WEEK = 7;

/** 週日為第一欄的欄位索引。 */
const COLUMN_INDEX: Readonly<Record<DayOfWeek, number>> = {
  [DayOfWeek.SUNDAY]: 0,
  [DayOfWeek.MONDAY]: 1,
  [DayOfWeek.TUESDAY]: 2,
  [DayOfWeek.WEDNESDAY]: 3,
  [DayOfWeek.THURSDAY]: 4,
  [DayOfWeek.FRIDAY]: 5,
  [DayOfWeek.SATURDAY]: 6,
};

/** 將整月的日資料排成週列（週日為第一欄），前後以 null 補滿 7 格。 */
export function buildCalendarWeeks(days: readonly RosterDay[]): CalendarCell[][] {
  if (days.length === 0) {
    return [];
  }

  const leading = COLUMN_INDEX[days[0].dayOfWeek];
  const cells: CalendarCell[] = [...Array<CalendarCell>(leading).fill(null), ...days];
  const trailing = (DAYS_PER_WEEK - (cells.length % DAYS_PER_WEEK)) % DAYS_PER_WEEK;
  cells.push(...Array<CalendarCell>(trailing).fill(null));

  const weeks: CalendarCell[][] = [];
  for (let i = 0; i < cells.length; i += DAYS_PER_WEEK) {
    weeks.push(cells.slice(i, i + DAYS_PER_WEEK));
  }
  return weeks;
}
