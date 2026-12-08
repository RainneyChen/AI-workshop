import { DayOfWeek } from '../value-objects/day-of-week.vo';
import { Line } from '../value-objects/line.vo';
import { Duty } from './duty.entity';
import { buildMonthRoster } from './month-roster.builder';
import { MonthRoster } from './roster-day.entity';
import { Staff } from './staff.entity';

const STAFF: readonly Staff[] = [
  { id: 'R1-1', name: '住院醫師R1-1（虛構）', level: 'R1', line: Line.FIRST },
  { id: 'R3-1', name: '住院醫師R3-1（虛構）', level: 'R3', line: Line.SECOND },
];

const DUTIES: readonly Duty[] = [
  { dutyId: 'D1', date: '2026-12-01', line: Line.FIRST, staffId: 'R1-1' },
  { dutyId: 'D2', date: '2026-12-01', line: Line.SECOND, staffId: 'R3-1' },
  { dutyId: 'D3', date: '2026-12-05', line: Line.FIRST, staffId: 'R1-1' },
];

describe('buildMonthRoster', () => {
  let roster: MonthRoster;
  const dayOf = (date: string) => roster.days.find((d) => d.date === date);

  beforeAll(() => {
    roster = buildMonthRoster('2026-12', DUTIES, STAFF);
  });

  it('2026-12 回 31 天，且記錄月份', () => {
    expect(roster.month).toBe('2026-12');
    expect(roster.days).toHaveLength(31);
    expect(roster.days[0].date).toBe('2026-12-01');
    expect(roster.days[30].date).toBe('2026-12-31');
  });

  it('12/1 為星期二', () => {
    expect(dayOf('2026-12-01')?.dayOfWeek).toBe(DayOfWeek.TUESDAY);
  });

  it('沒有班位的日子 duties 為空物件', () => {
    expect(dayOf('2026-12-02')?.duties).toEqual({});
  });

  it('同一天的一線、二線依線別索引', () => {
    const duties = dayOf('2026-12-01')?.duties;

    expect(duties?.[Line.FIRST]?.dutyId).toBe('D1');
    expect(duties?.[Line.FIRST]?.staffId).toBe('R1-1');
    expect(duties?.[Line.SECOND]?.dutyId).toBe('D2');
    expect(duties?.[Line.SECOND]?.staffId).toBe('R3-1');
  });

  it('staffName 由醫師清單帶入', () => {
    const duties = dayOf('2026-12-01')?.duties;

    expect(duties?.[Line.FIRST]?.staffName).toBe('住院醫師R1-1（虛構）');
    expect(duties?.[Line.SECOND]?.staffName).toBe('住院醫師R3-1（虛構）');
  });

  it('12/5 holiday 為 true、12/25 為 false', () => {
    expect(dayOf('2026-12-05')?.holiday).toBe(true);
    expect(dayOf('2026-12-25')?.holiday).toBe(false);
  });
});
