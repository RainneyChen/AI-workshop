import { DayOfWeek } from '../value-objects/day-of-week.vo';
import { Line } from '../value-objects/line.vo';
import { calculateDutySummary } from './duty-summary.calculator';
import { DutySlot, RosterDay } from './roster-day.entity';
import { Staff } from './staff.entity';

const R1_1: Staff = { id: 'R1-1', name: '住院醫師R1-1（虛構）', level: 'R1', line: Line.FIRST };
const R3_1: Staff = { id: 'R3-1', name: '住院醫師R3-1（虛構）', level: 'R3', line: Line.SECOND };
const NO_DUTY: Staff = { id: 'R4-2', name: '住院醫師R4-2（虛構）', level: 'R4', line: Line.SECOND };

function slot(dutyId: string, line: Line, staff: Staff): DutySlot {
  return { dutyId, line, staffId: staff.id, staffName: staff.name };
}

function day(date: string, dayOfWeek: DayOfWeek, holiday: boolean, duties: RosterDay['duties']): RosterDay {
  return { date, dayOfWeek, holiday, holidayName: null, duties };
}

const DAYS: readonly RosterDay[] = [
  day('2026-12-01', DayOfWeek.TUESDAY, false, {
    [Line.FIRST]: slot('D1', Line.FIRST, R1_1),
    [Line.SECOND]: slot('D2', Line.SECOND, R3_1),
  }),
  day('2026-12-05', DayOfWeek.SATURDAY, true, { [Line.FIRST]: slot('D3', Line.FIRST, R1_1) }),
  day('2026-12-10', DayOfWeek.THURSDAY, false, { [Line.FIRST]: slot('D4', Line.FIRST, R1_1) }),
  day('2026-12-11', DayOfWeek.FRIDAY, false, {}),
];

describe('calculateDutySummary', () => {
  it('R1-1 有 3 個班位、其中 1 個在假日 12/5 → 總 3、假日 1', () => {
    const summary = calculateDutySummary(DAYS, R1_1);

    expect(summary).toEqual({
      staffId: 'R1-1',
      staffName: '住院醫師R1-1（虛構）',
      totalCount: 3,
      holidayCount: 1,
    });
  });

  it('不計入其他醫師的班位', () => {
    const summary = calculateDutySummary(DAYS, R3_1);

    expect(summary.totalCount).toBe(1);
    expect(summary.holidayCount).toBe(0);
  });

  it('沒有班位的醫師 → 0 / 0', () => {
    const summary = calculateDutySummary(DAYS, NO_DUTY);

    expect(summary.totalCount).toBe(0);
    expect(summary.holidayCount).toBe(0);
  });
});
