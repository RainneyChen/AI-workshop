import { SEED_DUTIES, SEED_STAFF, SEED_SWAPS } from '../../testing/seed-fixtures';
import { Duty } from '../entities/duty.entity';
import { SwapDraft, toSwapDraft } from '../entities/swap-draft.entity';
import { Staff } from '../entities/staff.entity';
import { Line } from '../value-objects/line.vo';
import { SwapType } from '../value-objects/swap-type.vo';
import { evaluateSwap } from './evaluate-swap';
import { RuleCode } from './rule-code.vo';
import { RuleViolation } from './rule-violation.entity';
import { ScheduleState } from './schedule-state.entity';

const BASE_DATE = '2026-12-07';
const SEED_STATE: ScheduleState = { staff: SEED_STAFF, duties: SEED_DUTIES };

function seedDraft(swapId: string): SwapDraft {
  const swap = SEED_SWAPS.find((s) => s.id === swapId);
  if (swap === undefined) {
    throw new Error(`種子資料沒有 ${swapId}`);
  }
  return swap.type === SwapType.SWAP
    ? {
        type: SwapType.SWAP,
        requesterId: swap.requesterId,
        targetId: swap.targetId,
        dutyId: swap.dutyId,
        dutyBackId: swap.dutyBackId ?? '',
      }
    : {
        type: SwapType.COVER,
        requesterId: swap.requesterId,
        targetId: swap.targetId,
        dutyId: swap.dutyId,
        dutyBackId: null,
      };
}

function swapDraft(requesterId: string, dutyId: string, targetId: string, dutyBackId: string): SwapDraft {
  return { type: SwapType.SWAP, requesterId, targetId, dutyId, dutyBackId };
}

function coverDraft(requesterId: string, dutyId: string, targetId: string): SwapDraft {
  return { type: SwapType.COVER, requesterId, targetId, dutyId, dutyBackId: null };
}

function evaluate(draft: SwapDraft, state: ScheduleState = SEED_STATE): readonly RuleViolation[] {
  return evaluateSwap(state, draft, BASE_DATE);
}

/** 只留 code 與 dates，用來斷言規則與順序。 */
function summarize(violations: readonly RuleViolation[]): { code: RuleCode; dates: readonly string[] }[] {
  return violations.map((v) => ({ code: v.code, dates: v.dates }));
}

function nameOf(staffId: string): string {
  return SEED_STAFF.find((s) => s.id === staffId)?.name ?? staffId;
}

describe('evaluateSwap', () => {
  it('① SW02（R1-2 的 D019 與 R2-1 的 D037 互換）→ 通過，沒有違規', () => {
    expect(evaluate(seedDraft('SW02'))).toEqual([]);
  });

  it('② R2-2 把 D039（12/20）代班給 R1-1 → 只有既有連班 12/14、12/15 的 CONSECUTIVE_DUTY', () => {
    const violations = evaluate(coverDraft('R2-2', 'D039', 'R1-1'));

    expect(summarize(violations)).toEqual([{ code: RuleCode.CONSECUTIVE_DUTY, dates: ['2026-12-14', '2026-12-15'] }]);
    expect(violations[0].message).toContain('換班前就存在');
    expect(violations[0].message).toContain(nameOf('R2-2'));
  });

  it('③ SW11 → 依序 CROSS_LINE、R3-1 新造成的連班、R2-2 既有的連班', () => {
    const violations = evaluate(seedDraft('SW11'));

    expect(summarize(violations)).toEqual([
      { code: RuleCode.CROSS_LINE, dates: ['2026-12-11'] },
      { code: RuleCode.CONSECUTIVE_DUTY, dates: ['2026-12-11', '2026-12-12'] },
      { code: RuleCode.CONSECUTIVE_DUTY, dates: ['2026-12-14', '2026-12-15'] },
    ]);
    expect(violations[0].message).toContain(nameOf('R3-1'));
    expect(violations[0].message).toContain('12/11');
  });

  it('④ R1-1 的 D009 與 R1-2 的 D013 互換 → 兩筆 PAST_DATE，依日期遞增（基準日當天也不可換）', () => {
    const violations = evaluate(swapDraft('R1-1', 'D009', 'R1-2', 'D013'));

    expect(summarize(violations)).toEqual([
      { code: RuleCode.PAST_DATE, dates: ['2026-12-05'] },
      { code: RuleCode.PAST_DATE, dates: ['2026-12-07'] },
    ]);
    expect(violations[0].message).toContain('12/5');
    expect(violations[1].message).toContain('12/7');
  });

  it('⑤ R1-1 的 D009 與 R2-2 的 D039 互換 → PAST_DATE、新造成的連班、既有的連班，依序排列', () => {
    const violations = evaluate(swapDraft('R1-1', 'D009', 'R2-2', 'D039'));

    expect(summarize(violations)).toEqual([
      { code: RuleCode.PAST_DATE, dates: ['2026-12-05'] },
      { code: RuleCode.CONSECUTIVE_DUTY, dates: ['2026-12-04', '2026-12-05'] },
      { code: RuleCode.CONSECUTIVE_DUTY, dates: ['2026-12-14', '2026-12-15'] },
    ]);
  });

  it('⑥ R1-1 的 D017（12/9）與 R1-2 的 D041（12/21）互換 → 只有 R1-2 的連班 12/9、12/10', () => {
    const violations = evaluate(swapDraft('R1-1', 'D017', 'R1-2', 'D041'));

    expect(summarize(violations)).toEqual([{ code: RuleCode.CONSECUTIVE_DUTY, dates: ['2026-12-09', '2026-12-10'] }]);
    expect(violations[0].message).toContain(nameOf('R1-2'));
    expect(violations[0].message).toContain('12/9');
  });

  it('⑦ SW01 → 兩筆 CONSECUTIVE_DUTY，依 dates[0] 遞增：12/9、12/10 在前，12/17、12/18 在後', () => {
    const violations = evaluate(seedDraft('SW01'));

    expect(summarize(violations)).toEqual([
      { code: RuleCode.CONSECUTIVE_DUTY, dates: ['2026-12-09', '2026-12-10'] },
      { code: RuleCode.CONSECUTIVE_DUTY, dates: ['2026-12-17', '2026-12-18'] },
    ]);
  });

  it('⑧ SW10 → 只有 DUTY_NOT_FOUND，訊息含 D999', () => {
    const violations = evaluate(seedDraft('SW10'));

    expect(summarize(violations)).toEqual([{ code: RuleCode.DUTY_NOT_FOUND, dates: [] }]);
    expect(violations[0].message).toContain('D999');
  });

  it('⑨ R1-1 代班 D019（持有人 R1-2）給 R2-1 → 只有 NOT_DUTY_OWNER，dates 為該班位日期', () => {
    const violations = evaluate(coverDraft('R1-1', 'D019', 'R2-1'));

    expect(summarize(violations)).toEqual([{ code: RuleCode.NOT_DUTY_OWNER, dates: ['2026-12-10'] }]);
    expect(violations[0].message).toContain('D019');
    expect(violations[0].message).toContain(nameOf('R1-2'));
  });

  it('⑩ R1-1 把 D017 代班給 R2-1（已有 8 班）→ 只有 MONTHLY_LIMIT_EXCEEDED，訊息含 9', () => {
    const violations = evaluate(coverDraft('R1-1', 'D017', 'R2-1'));

    expect(violations.map((v) => v.code)).toEqual([RuleCode.MONTHLY_LIMIT_EXCEEDED]);
    expect(violations[0].message).toContain('9');
    expect(violations[0].message).toContain(nameOf('R2-1'));
  });

  it('⑪ SW12 → PAST_DATE（12/1）與 R1-1 的 CONSECUTIVE_DUTY（12/1、12/2）', () => {
    const violations = evaluate(seedDraft('SW12'));

    expect(summarize(violations)).toEqual([
      { code: RuleCode.PAST_DATE, dates: ['2026-12-01'] },
      { code: RuleCode.CONSECUTIVE_DUTY, dates: ['2026-12-01', '2026-12-02'] },
    ]);
  });

  it('⑫ 接手人同一天已有另一個班位 → CONSECUTIVE_DUTY，兩個日期相同', () => {
    const staff: readonly Staff[] = SEED_STAFF.filter((s) => s.id === 'R1-1' || s.id === 'R1-2');
    const duties: readonly Duty[] = [
      { dutyId: 'X1', date: '2026-12-15', line: Line.FIRST, staffId: 'R1-1' },
      { dutyId: 'X2', date: '2026-12-15', line: Line.SECOND, staffId: 'R1-2' },
    ];

    const violations = evaluate(coverDraft('R1-1', 'X1', 'R1-2'), { staff, duties });

    expect(summarize(violations)).toEqual([{ code: RuleCode.CONSECUTIVE_DUTY, dates: ['2026-12-15', '2026-12-15'] }]);
  });

  it('⑬ 呼叫前後 state 內容不變', () => {
    const before = structuredClone(SEED_STATE);

    evaluate(seedDraft('SW01'));
    evaluate(seedDraft('SW11'));
    evaluate(coverDraft('R1-1', 'D017', 'R2-1'));

    expect(SEED_STATE).toEqual(before);
  });

  it('⑮ R1-2 把 D013（12/7，基準日當天）代班給 R1-1 → 只有 PAST_DATE（12/7）', () => {
    const violations = evaluate(coverDraft('R1-2', 'D013', 'R1-1'));

    expect(summarize(violations)).toEqual([{ code: RuleCode.PAST_DATE, dates: ['2026-12-07'] }]);
    expect(violations[0].message).toContain('12/7');
  });

  it('⑯ R1-1 的 D017（12/9）與 R1-2 的 D019（12/10）互換 → 通過（換完雙方都沒有連班）', () => {
    expect(evaluate(swapDraft('R1-1', 'D017', 'R1-2', 'D019'))).toEqual([]);
  });

  it('⑰ R1-2 把 D041（12/21）代班給 R1-1 → 通過', () => {
    expect(evaluate(coverDraft('R1-2', 'D041', 'R1-1'))).toEqual([]);
  });

  it('⑱ R2-2 的 D029（12/15）與 R1-2 的 D033（12/17）互換 → 通過（先換掉 12/15 就解除既有連班）', () => {
    expect(evaluate(swapDraft('R2-2', 'D029', 'R1-2', 'D033'))).toEqual([]);
  });

  describe('月上限只算被接手班位的同一個月', () => {
    const JAN_DUTY: Duty = { dutyId: 'J01', date: '2027-01-15', line: Line.FIRST, staffId: 'R1-1' };

    it('⑲ R1-1 把 1 月的班代班給 R2-1（12 月已有 8 班、1 月 0 班）→ 通過', () => {
      const state: ScheduleState = { staff: SEED_STAFF, duties: [...SEED_DUTIES, JAN_DUTY] };

      expect(evaluate(coverDraft('R1-1', 'J01', 'R2-1'), state)).toEqual([]);
    });

    it('⑳ R1-2 把 D041（12/21）代班給 R1-1（12 月 7 班，另有 1 月 2 班）→ 通過，1 月的班不計入', () => {
      const janDuties: readonly Duty[] = [
        { dutyId: 'J02', date: '2027-01-10', line: Line.FIRST, staffId: 'R1-1' },
        { dutyId: 'J03', date: '2027-01-20', line: Line.FIRST, staffId: 'R1-1' },
      ];
      const state: ScheduleState = { staff: SEED_STAFF, duties: [...SEED_DUTIES, ...janDuties] };

      expect(evaluate(coverDraft('R1-2', 'D041', 'R1-1'), state)).toEqual([]);
    });

    it('㉑ R2-1 在 1 月已有 8 班，再接手 1 月的班 → MONTHLY_LIMIT_EXCEEDED，訊息為 1 月 9 班', () => {
      const r21Jan: Duty[] = [3, 6, 9, 12, 18, 21, 24, 27].map((day, i) => ({
        dutyId: `JR${i}`,
        date: `2027-01-${String(day).padStart(2, '0')}`,
        line: Line.FIRST,
        staffId: 'R2-1',
      }));
      const state: ScheduleState = { staff: SEED_STAFF, duties: [...SEED_DUTIES, ...r21Jan, JAN_DUTY] };

      const violations = evaluate(coverDraft('R1-1', 'J01', 'R2-1'), state);

      expect(summarize(violations)).toEqual([{ code: RuleCode.MONTHLY_LIMIT_EXCEEDED, dates: ['2027-01-15'] }]);
      expect(violations[0].message).toContain('1 月');
      expect(violations[0].message).toContain('9');
    });
  });

  describe('當事人檢查', () => {
    it('㉒ R1-1 把 D017 代班給自己 → 只有 SAME_STAFF，訊息含姓名', () => {
      const violations = evaluate(coverDraft('R1-1', 'D017', 'R1-1'));

      expect(summarize(violations)).toEqual([{ code: RuleCode.SAME_STAFF, dates: [] }]);
      expect(violations[0].message).toContain(nameOf('R1-1'));
    });

    it('㉓ R1-1 的 D017 與自己的 D003 互換 → 只有 SAME_STAFF', () => {
      const violations = evaluate(swapDraft('R1-1', 'D017', 'R1-1', 'D003'));

      expect(summarize(violations)).toEqual([{ code: RuleCode.SAME_STAFF, dates: [] }]);
    });

    it('㉔ 對象 R9-9 不在人員名單 → 只有 STAFF_NOT_FOUND，訊息含 R9-9', () => {
      const violations = evaluate(coverDraft('R1-1', 'D017', 'R9-9'));

      expect(summarize(violations)).toEqual([{ code: RuleCode.STAFF_NOT_FOUND, dates: [] }]);
      expect(violations[0].message).toContain('R9-9');
    });

    it('㉕ 申請人 X9 不存在、班號 D017 屬於 R1-1 → STAFF_NOT_FOUND 在前、NOT_DUTY_OWNER 在後', () => {
      const violations = evaluate(coverDraft('X9', 'D017', 'R1-2'));

      expect(violations.map((v) => v.code)).toEqual([RuleCode.STAFF_NOT_FOUND, RuleCode.NOT_DUTY_OWNER]);
      expect(violations[0].message).toContain('X9');
    });

    it('㉖ 申請人與對象都不存在 → 兩筆 STAFF_NOT_FOUND，申請人在前', () => {
      const violations = evaluate(coverDraft('X8', 'D999', 'X9'));

      expect(violations.map((v) => v.code)).toEqual([
        RuleCode.STAFF_NOT_FOUND,
        RuleCode.STAFF_NOT_FOUND,
        RuleCode.DUTY_NOT_FOUND,
      ]);
      expect(violations[0].message).toContain('X8');
      expect(violations[1].message).toContain('X9');
    });
  });
});

describe('toSwapDraft', () => {
  it('⑭ SW01（互換）→ type 為 SWAP，dutyBackId 為 D033', () => {
    const swap = SEED_SWAPS.find((s) => s.id === 'SW01');

    expect(swap).toBeDefined();
    const draft = toSwapDraft(swap!);

    expect(draft.type).toBe(SwapType.SWAP);
    expect(draft.dutyBackId).toBe('D033');
  });

  it('⑭ SW03（代班）→ type 為 COVER，dutyBackId 為 null', () => {
    const swap = SEED_SWAPS.find((s) => s.id === 'SW03');

    expect(swap).toBeDefined();
    const draft = toSwapDraft(swap!);

    expect(draft.type).toBe(SwapType.COVER);
    expect(draft.dutyBackId).toBeNull();
  });
});
