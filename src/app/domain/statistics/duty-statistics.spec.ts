import { SEED_DUTIES, SEED_STAFF } from '../../testing/seed-fixtures';
import { Duty } from '../entities/duty.entity';
import { Staff } from '../entities/staff.entity';
import { Line } from '../value-objects/line.vo';
import { calculateStatistics, DutyStatistics, StatisticsRow } from './duty-statistics';

const MONTH = '2026-12';

function staffOf(id: string): Staff {
  return { id, name: id, level: 'R1', line: Line.FIRST };
}

function duty(dutyId: string, date: string, staffId: string, line: Line = Line.FIRST): Duty {
  return { dutyId, date, line, staffId };
}

/** 產生某醫師在 12 月奇數日（互不相鄰）的 count 個班位，最多 15 個。 */
function spreadDuties(staffId: string, count: number, prefix = staffId): Duty[] {
  return Array.from({ length: count }, (_, i) => {
    const day = String(1 + i * 2).padStart(2, '0');
    return duty(`${prefix}-${i}`, `2026-12-${day}`, staffId);
  });
}

function rowOf(rows: readonly StatisticsRow[], staffId: string): StatisticsRow {
  const row = rows.find((candidate) => candidate.staffId === staffId);
  if (!row) {
    throw new Error(`找不到 ${staffId}`);
  }
  return row;
}

function pairDates(row: StatisticsRow): string[][] {
  return row.consecutivePairs.map((pair) => [pair.first.date, pair.second.date]);
}

describe('calculateStatistics（種子資料）', () => {
  let result: DutyStatistics;

  beforeEach(() => {
    result = calculateStatistics(SEED_STAFF, SEED_DUTIES, MONTH);
  });

  it('總班數 62、平均 7.75', () => {
    expect(result.totalDuties).toBe(62);
    expect(result.averageCount).toBe(7.75);
  });

  it('列順序：8 班者（編號遞增）在前，7 班者在後', () => {
    expect(result.rows.map((row) => row.staffId)).toEqual([
      'R1-2',
      'R2-1',
      'R2-2',
      'R3-2',
      'R4-1',
      'R4-2',
      'R1-1',
      'R3-1',
    ]);
  });

  it('與平均差距：前六列 0.25、後兩列 -0.75', () => {
    expect(result.rows.slice(0, 6).map((row) => row.diffFromAverage)).toEqual([0.25, 0.25, 0.25, 0.25, 0.25, 0.25]);
    expect(result.rows.slice(6).map((row) => row.diffFromAverage)).toEqual([-0.75, -0.75]);
  });

  it('假日班數：R2-1 為 4、R1-2 為 0、其餘六人各 2', () => {
    expect(rowOf(result.rows, 'R2-1').holidayCount).toBe(4);
    expect(rowOf(result.rows, 'R1-2').holidayCount).toBe(0);
    for (const staffId of ['R1-1', 'R2-2', 'R3-1', 'R3-2', 'R4-1', 'R4-2']) {
      expect(rowOf(result.rows, staffId).holidayCount, staffId).toBe(2);
    }
  });

  it('沒有人超過 8 班', () => {
    expect(result.rows.every((row) => !row.overLimit)).toBe(true);
  });

  it('連續值班只有 R2-2（12/14、12/15）與 R4-1（12/20、12/21）各一對', () => {
    expect(pairDates(rowOf(result.rows, 'R2-2'))).toEqual([['2026-12-14', '2026-12-15']]);
    expect(pairDates(rowOf(result.rows, 'R4-1'))).toEqual([['2026-12-20', '2026-12-21']]);
    const others = result.rows.filter((row) => row.staffId !== 'R2-2' && row.staffId !== 'R4-1');
    for (const row of others) {
      expect(row.consecutivePairs, row.staffId).toEqual([]);
    }
  });
});

describe('calculateStatistics（自訂案例）', () => {
  it('9 班 overLimit 為 true；剛好 8 班為 false', () => {
    const staff = [staffOf('A'), staffOf('B')];
    const duties = [...spreadDuties('A', 9), ...spreadDuties('B', 8)];
    const { rows } = calculateStatistics(staff, duties, MONTH);
    expect(rowOf(rows, 'A').totalCount).toBe(9);
    expect(rowOf(rows, 'A').overLimit).toBe(true);
    expect(rowOf(rows, 'B').totalCount).toBe(8);
    expect(rowOf(rows, 'B').overLimit).toBe(false);
  });

  it('0 班的醫師仍有一列，totalCount 為 0', () => {
    const staff = [staffOf('A'), staffOf('B')];
    const { rows } = calculateStatistics(staff, spreadDuties('A', 2), MONTH);
    expect(rows).toHaveLength(2);
    expect(rowOf(rows, 'B').totalCount).toBe(0);
    expect(rowOf(rows, 'B').holidayCount).toBe(0);
  });

  it('staff 為空：averageCount 為 0、rows 空', () => {
    const result = calculateStatistics([], spreadDuties('A', 2), MONTH);
    expect(result.averageCount).toBe(0);
    expect(result.rows).toEqual([]);
    expect(result.totalDuties).toBe(0);
  });

  it('3 位醫師共 7 班（3、2、2）：平均 2.33，班數 3 者差距 0.67', () => {
    const staff = [staffOf('A'), staffOf('B'), staffOf('C')];
    const duties = [
      duty('d1', '2026-12-01', 'A'),
      duty('d2', '2026-12-03', 'A'),
      duty('d3', '2026-12-05', 'A'),
      duty('d4', '2026-12-07', 'B'),
      duty('d5', '2026-12-09', 'B'),
      duty('d6', '2026-12-11', 'C'),
      duty('d7', '2026-12-13', 'C'),
    ];
    const result = calculateStatistics(staff, duties, MONTH);
    expect(result.averageCount).toBe(2.33);
    expect(rowOf(result.rows, 'A').diffFromAverage).toBe(0.67);
  });

  it('持有人不在 staff 內的班位不計入 totalDuties', () => {
    const staff = [staffOf('A')];
    const duties = [...spreadDuties('A', 2), duty('x1', '2026-12-02', 'GHOST'), duty('x2', '2026-12-04', 'GHOST')];
    const result = calculateStatistics(staff, duties, MONTH);
    expect(result.totalDuties).toBe(2);
    expect(result.averageCount).toBe(2);
    expect(result.rows.map((row) => row.staffId)).toEqual(['A']);
  });

  it('其他月份的班位不計入：2027-01 排除，12/31 與 1/1 不構成連續值班', () => {
    const staff = [staffOf('A')];
    const duties = [
      duty('d1', '2026-12-31', 'A'),
      duty('d2', '2027-01-01', 'A'),
      duty('d3', '2027-01-02', 'A'), // 週六，若誤計入會多 1 個假日班
    ];
    const result = calculateStatistics(staff, duties, MONTH);
    const row = rowOf(result.rows, 'A');
    expect(row.totalCount).toBe(1);
    expect(row.holidayCount).toBe(0);
    expect(row.consecutivePairs).toEqual([]);
    expect(result.totalDuties).toBe(1);
  });
});
