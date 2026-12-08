import { DayOfWeek } from '../value-objects/day-of-week.vo';
import { Line } from '../value-objects/line.vo';

export interface DutySlot {
  readonly dutyId: string;
  readonly line: Line;
  readonly staffId: string;
  readonly staffName: string;
}

export interface RosterDay {
  /** 'YYYY-MM-DD' */
  readonly date: string;
  readonly dayOfWeek: DayOfWeek;
  readonly holiday: boolean;
  readonly holidayName: string | null;
  /** 由 DTO 陣列轉成依線別索引 */
  readonly duties: Readonly<Partial<Record<Line, DutySlot>>>;
}

export interface MonthRoster {
  readonly month: string;
  readonly days: readonly RosterDay[];
}
