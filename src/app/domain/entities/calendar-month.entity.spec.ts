import { DayOfWeek } from '../value-objects/day-of-week.vo';
import { buildCalendarWeeks } from './calendar-month.entity';
import { RosterDay } from './roster-day.entity';

const WEEKDAYS: readonly DayOfWeek[] = [
  DayOfWeek.SUNDAY,
  DayOfWeek.MONDAY,
  DayOfWeek.TUESDAY,
  DayOfWeek.WEDNESDAY,
  DayOfWeek.THURSDAY,
  DayOfWeek.FRIDAY,
  DayOfWeek.SATURDAY,
];

/** 2026-12 的 31 天假資料（12/1 為星期二）。 */
function buildDecember2026(): RosterDay[] {
  return Array.from({ length: 31 }, (_, i) => {
    const day = i + 1;
    const date = new Date(Date.UTC(2026, 11, day));
    return {
      date: `2026-12-${String(day).padStart(2, '0')}`,
      dayOfWeek: WEEKDAYS[date.getUTCDay()],
      holiday: false,
      holidayName: null,
      duties: {},
    };
  });
}

describe('buildCalendarWeeks', () => {
  const days = buildDecember2026();

  it('2026-12 回 5 週，每週 7 格', () => {
    const weeks = buildCalendarWeeks(days);

    expect(weeks).toHaveLength(5);
    weeks.forEach((week) => expect(week).toHaveLength(7));
  });

  it('第一週 index 0–1 為 null，index 2 為 12/1', () => {
    const [firstWeek] = buildCalendarWeeks(days);

    expect(firstWeek[0]).toBeNull();
    expect(firstWeek[1]).toBeNull();
    expect(firstWeek[2]?.date).toBe('2026-12-01');
  });

  it('最後一週 index 4（星期四）為 12/31，index 5–6 為 null', () => {
    const weeks = buildCalendarWeeks(days);
    const lastWeek = weeks[weeks.length - 1];

    expect(lastWeek[4]?.date).toBe('2026-12-31');
    expect(lastWeek[4]?.dayOfWeek).toBe(DayOfWeek.THURSDAY);
    expect(lastWeek[5]).toBeNull();
    expect(lastWeek[6]).toBeNull();
  });

  it('空陣列回空陣列', () => {
    expect(buildCalendarWeeks([])).toEqual([]);
  });
});
