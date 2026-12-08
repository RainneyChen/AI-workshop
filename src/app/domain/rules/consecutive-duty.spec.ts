import { SEED_DUTIES } from '../../testing/seed-fixtures';
import { Duty } from '../entities/duty.entity';
import { Line } from '../value-objects/line.vo';
import { findConsecutiveDutyPairs } from './consecutive-duty';

function duty(dutyId: string, date: string, line: Line = Line.FIRST, staffId = 'R1-1'): Duty {
  return { dutyId, date, line, staffId };
}

function dateRanges(staffId: string, duties: readonly Duty[] = SEED_DUTIES): string[][] {
  return findConsecutiveDutyPairs(duties, staffId).map((pair) => [pair.first.date, pair.second.date]);
}

describe('findConsecutiveDutyPairs（種子資料）', () => {
  it('R2-2 有一對連班：12/14、12/15', () => {
    expect(dateRanges('R2-2')).toEqual([['2026-12-14', '2026-12-15']]);
  });

  it('R4-1 有一對連班：12/20、12/21', () => {
    expect(dateRanges('R4-1')).toEqual([['2026-12-20', '2026-12-21']]);
  });

  it('R1-1 沒有連班', () => {
    expect(dateRanges('R1-1')).toEqual([]);
  });

  it('其他 6 位醫師都沒有連班', () => {
    for (const staffId of ['R1-1', 'R1-2', 'R2-1', 'R3-1', 'R3-2', 'R4-2']) {
      expect(findConsecutiveDutyPairs(SEED_DUTIES, staffId), staffId).toEqual([]);
    }
  });
});

describe('findConsecutiveDutyPairs（自訂班表）', () => {
  it('12/14、12/15、12/16 三天連續 → 兩對：(14, 15)、(15, 16)', () => {
    const duties = [duty('A', '2026-12-14'), duty('B', '2026-12-15'), duty('C', '2026-12-16')];

    expect(dateRanges('R1-1', duties)).toEqual([
      ['2026-12-14', '2026-12-15'],
      ['2026-12-15', '2026-12-16'],
    ]);
  });

  it('同一天兩個班位（一線與二線）→ 一對，兩個日期相同', () => {
    const duties = [duty('A', '2026-12-10', Line.FIRST), duty('B', '2026-12-10', Line.SECOND)];

    expect(dateRanges('R1-1', duties)).toEqual([['2026-12-10', '2026-12-10']]);
  });

  it('只看指定醫師的班位，別人的班位不算', () => {
    const duties = [duty('A', '2026-12-10'), duty('B', '2026-12-11', Line.FIRST, 'R1-2')];

    expect(dateRanges('R1-1', duties)).toEqual([]);
  });
});
