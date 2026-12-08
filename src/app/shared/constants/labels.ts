import { DayOfWeek } from '../../domain/value-objects/day-of-week.vo';
import { Line } from '../../domain/value-objects/line.vo';

export const LINE_LABELS: Readonly<Record<Line, string>> = {
  [Line.FIRST]: '一線',
  [Line.SECOND]: '二線',
};

export const DAY_OF_WEEK_LABELS: Readonly<Record<DayOfWeek, string>> = {
  [DayOfWeek.SUNDAY]: '日',
  [DayOfWeek.MONDAY]: '一',
  [DayOfWeek.TUESDAY]: '二',
  [DayOfWeek.WEDNESDAY]: '三',
  [DayOfWeek.THURSDAY]: '四',
  [DayOfWeek.FRIDAY]: '五',
  [DayOfWeek.SATURDAY]: '六',
};
