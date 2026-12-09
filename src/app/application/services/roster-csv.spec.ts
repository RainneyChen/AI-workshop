import { RosterDay } from '../../domain/entities/roster-day.entity';
import { buildMonthRoster } from '../../domain/entities/month-roster.builder';
import { SwapRequest } from '../../domain/entities/swap-request.entity';
import { applySwap } from '../../domain/swap/apply-swap';
import { DayOfWeek } from '../../domain/value-objects/day-of-week.vo';
import { Line } from '../../domain/value-objects/line.vo';
import { SEED_DUTIES, SEED_STAFF, SEED_SWAPS } from '../../testing/seed-fixtures';
import { buildRosterCsv, csvFilename } from './roster-csv';

const CRLF = '\r\n';

function seedSwap(id: string): SwapRequest {
  const swap = SEED_SWAPS.find((s) => s.id === id);
  if (swap === undefined) {
    throw new Error(`種子資料沒有 ${id}`);
  }
  return swap;
}

function seedDays(): readonly RosterDay[] {
  return buildMonthRoster('2026-12', SEED_DUTIES, SEED_STAFF).days;
}

/** 單一天、一線由指定姓名值班、二線沒有班位。 */
function dayWithFirstLineName(name: string): RosterDay {
  return {
    date: '2026-12-02',
    dayOfWeek: DayOfWeek.WEDNESDAY,
    holiday: false,
    duties: { [Line.FIRST]: { dutyId: 'D900', line: Line.FIRST, staffId: 'X', staffName: name } },
  };
}

describe('buildRosterCsv', () => {
  it('種子班表：開頭為 BOM + 標題列 + CRLF', () => {
    const csv = buildRosterCsv(seedDays());

    expect(csv.startsWith('﻿日期,星期,一線,二線\r\n')).toBe(true);
  });

  it('種子班表：以 CRLF 切開後共 33 段（1 標題 + 31 資料 + 結尾空字串）', () => {
    const lines = buildRosterCsv(seedDays()).split(CRLF);

    expect(lines).toHaveLength(33);
    expect(lines[32]).toBe('');
  });

  it('種子班表：第二列為 12/01，最後一列資料為 12/31', () => {
    const lines = buildRosterCsv(seedDays()).split(CRLF);

    expect(lines[1]).toBe('2026-12-01,星期二,住院醫師R1-2（虛構）,住院醫師R4-1（虛構）');
    expect(lines[31]).toBe('2026-12-31,星期四,住院醫師R1-2（虛構）,住院醫師R3-2（虛構）');
  });

  it('沒有班位的日子 → 一線、二線為空字串', () => {
    const empty: RosterDay = { date: '2026-12-02', dayOfWeek: DayOfWeek.WEDNESDAY, holiday: false, duties: {} };

    const lines = buildRosterCsv([empty]).split(CRLF);

    expect(lines[1]).toBe('2026-12-02,星期三,,');
  });

  it('姓名含逗號 → 以雙引號包起來', () => {
    const lines = buildRosterCsv([dayWithFirstLineName('王,小明')]).split(CRLF);

    expect(lines[1]).toBe('2026-12-02,星期三,"王,小明",');
  });

  it('姓名含雙引號 → 以雙引號包起來，內部雙引號改為兩個', () => {
    const lines = buildRosterCsv([dayWithFirstLineName('他說"好"')]).split(CRLF);

    expect(lines[1]).toBe('2026-12-02,星期三,"他說""好""",');
  });

  it('種子班表套用 SW02 後重組 → 12/10 一線為 R2-1（匯出當下的班表）', () => {
    const { duties } = applySwap(SEED_DUTIES, seedSwap('SW02'));
    const days = buildMonthRoster('2026-12', duties, SEED_STAFF).days;

    const lines = buildRosterCsv(days).split(CRLF);

    expect(lines[10]).toBe('2026-12-10,星期四,住院醫師R2-1（虛構）,住院醫師R4-1（虛構）');
  });
});

describe('csvFilename', () => {
  it("'2026-12' → 'roster-2026-12.csv'", () => {
    expect(csvFilename('2026-12')).toBe('roster-2026-12.csv');
  });
});
