import { SEED_DUTIES, SEED_STAFF, SEED_SWAPS } from '../../testing/seed-fixtures';
import { Duty } from '../entities/duty.entity';
import { SwapRequest } from '../entities/swap-request.entity';
import { ScheduleState } from '../rules/schedule-state.entity';
import { applySwap } from '../swap/apply-swap';
import { SwapStatus } from '../value-objects/swap-status.vo';
import { SwapType } from '../value-objects/swap-type.vo';
import { ConsistencyIssue, IssueType, checkConsistency } from './check-consistency';

const BASE_DATE = '2026-12-07';
const NO_RECORDS: ReadonlySet<string> = new Set<string>();

function seedSwap(id: string): SwapRequest {
  const swap = SEED_SWAPS.find((s) => s.id === id);
  if (swap === undefined) {
    throw new Error(`種子資料沒有 ${id}`);
  }
  return swap;
}

function withStatus(swaps: readonly SwapRequest[], id: string, status: SwapStatus): SwapRequest[] {
  return swaps.map((s) => (s.id === id ? { ...s, status } : s));
}

function makeSwap(overrides: Partial<SwapRequest> & Pick<SwapRequest, 'id'>): SwapRequest {
  return {
    type: SwapType.COVER,
    requesterId: 'R1-1',
    targetId: 'R1-2',
    dutyId: 'D017',
    dutyBackId: null,
    status: SwapStatus.PENDING_TARGET,
    createdAt: '2026-12-06 09:00',
    reason: '測試',
    ...overrides,
  };
}

function run(
  duties: readonly Duty[],
  swaps: readonly SwapRequest[],
  systemApproved: ReadonlySet<string> = NO_RECORDS,
  seedDuties: readonly Duty[] = SEED_DUTIES,
): readonly ConsistencyIssue[] {
  return checkConsistency({ staff: SEED_STAFF, duties }, swaps, BASE_DATE, systemApproved, seedDuties);
}

/** 'SW01|CONSECUTIVE_DUTY|2026-12-09,2026-12-10' */
function summarize(issues: readonly ConsistencyIssue[]): string[] {
  return issues.map((i) => `${i.swapId}|${i.type}|${i.dates.join(',')}`);
}

function issuesOf(issues: readonly ConsistencyIssue[], swapId: string): ConsistencyIssue[] {
  return issues.filter((i) => i.swapId === swapId);
}

function affectedSwapCount(issues: readonly ConsistencyIssue[]): number {
  return new Set(issues.map((i) => i.swapId)).size;
}

const SEED_EXPECTED = [
  'SW01|CONSECUTIVE_DUTY|2026-12-09,2026-12-10',
  'SW01|CONSECUTIVE_DUTY|2026-12-17,2026-12-18',
  'SW03|CONSECUTIVE_DUTY|2026-12-11,2026-12-12',
  'SW03|CONSECUTIVE_DUTY|2026-12-14,2026-12-15',
  'SW04|CONSECUTIVE_DUTY|2026-12-11,2026-12-12',
  'SW08|APPROVED_NOT_APPLIED|2026-12-09,2026-12-16',
  'SW09|CONSECUTIVE_DUTY|2026-12-14,2026-12-15',
  'SW10|DUTY_NOT_FOUND|',
  'SW11|CROSS_LINE|2026-12-11',
  'SW11|CONSECUTIVE_DUTY|2026-12-11,2026-12-12',
  'SW11|CONSECUTIVE_DUTY|2026-12-14,2026-12-15',
  'SW12|PAST_DATE|2026-12-01',
  'SW12|CONSECUTIVE_DUTY|2026-12-01,2026-12-02',
];

describe('checkConsistency：種子資料', () => {
  it('恰好 13 筆、涉及 8 筆申請，依申請編號、類型、日期排序', () => {
    const issues = run(SEED_DUTIES, SEED_SWAPS);

    expect(summarize(issues)).toEqual(SEED_EXPECTED);
    expect(affectedSwapCount(issues)).toBe(8);
  });

  it('申請清單順序顛倒，結果相同（排序由函式決定）', () => {
    const issues = run(SEED_DUTIES, [...SEED_SWAPS].reverse());

    expect(summarize(issues)).toEqual(SEED_EXPECTED);
  });

  it('SW02、SW05（已拒絕）、SW06（已撤回）、SW07（已反映）沒有問題；SW03、SW09 沒有月上限問題', () => {
    const issues = run(SEED_DUTIES, SEED_SWAPS);

    for (const id of ['SW02', 'SW05', 'SW06', 'SW07']) {
      expect(issuesOf(issues, id)).toEqual([]);
    }
    expect(issues.some((i) => i.description.includes('超過上限'))).toBe(false);
  });

  it('說明文字：SW10 含 D999；SW08 含 D031 與 D017；R2-2 既有連班含「換班前就存在」', () => {
    const issues = run(SEED_DUTIES, SEED_SWAPS);

    expect(issuesOf(issues, 'SW10')[0].description).toContain('D999');
    const sw08 = issuesOf(issues, 'SW08')[0].description;
    expect(sw08).toContain('D031');
    expect(sw08).toContain('D017');
    for (const id of ['SW03', 'SW09', 'SW11']) {
      const existing = issuesOf(issues, id).find((i) => i.dates.join(',') === '2026-12-14,2026-12-15');
      expect(existing?.description).toContain('換班前就存在');
    }
  });

  it('每筆問題帶出申請目前狀態', () => {
    const issues = run(SEED_DUTIES, SEED_SWAPS);

    expect(issuesOf(issues, 'SW01')[0].swapStatus).toBe(SwapStatus.PENDING_TARGET);
    expect(issuesOf(issues, 'SW03')[0].swapStatus).toBe(SwapStatus.PENDING_CHIEF);
    expect(issuesOf(issues, 'SW08')[0].swapStatus).toBe(SwapStatus.APPROVED);
  });
});

describe('checkConsistency：班表改變後動態比對', () => {
  it('套用 SW02 並核准（系統核准）→ 仍 13 筆、8 筆申請；SW01 剩一筆、SW03 三筆、SW02 不出現', () => {
    const applied = applySwap(SEED_DUTIES, seedSwap('SW02')).duties;
    const swaps = withStatus(SEED_SWAPS, 'SW02', SwapStatus.APPROVED);

    const issues = run(applied, swaps, new Set(['SW02']));

    expect(issues.length).toBe(13);
    expect(affectedSwapCount(issues)).toBe(8);
    expect(summarize(issuesOf(issues, 'SW01'))).toEqual(['SW01|CONSECUTIVE_DUTY|2026-12-17,2026-12-18']);
    expect(summarize(issuesOf(issues, 'SW03'))).toEqual([
      'SW03|CONSECUTIVE_DUTY|2026-12-10,2026-12-11',
      'SW03|CONSECUTIVE_DUTY|2026-12-11,2026-12-12',
      'SW03|CONSECUTIVE_DUTY|2026-12-14,2026-12-15',
    ]);
    expect(issuesOf(issues, 'SW02')).toEqual([]);
  });

  it('目前班表套用 SW08、種子班表不變 → 13 筆、9 筆申請；SW01 變持有人不符；SW08 仍未反映', () => {
    const applied = applySwap(SEED_DUTIES, seedSwap('SW08')).duties;

    const issues = run(applied, SEED_SWAPS);

    expect(issues.length).toBe(13);
    expect(affectedSwapCount(issues)).toBe(9);
    const sw01 = issuesOf(issues, 'SW01');
    expect(sw01.length).toBe(1);
    expect(sw01[0].type).toBe(IssueType.OWNER_MISMATCH);
    expect(sw01[0].dates).toEqual(['2026-12-09']);
    expect(sw01[0].description).toContain('D017');
    expect(summarize(issuesOf(issues, 'SW02'))).toEqual(['SW02|CONSECUTIVE_DUTY|2026-12-09,2026-12-10']);
    expect(summarize(issuesOf(issues, 'SW08'))).toEqual(['SW08|APPROVED_NOT_APPLIED|2026-12-09,2026-12-16']);
    const counts = Object.fromEntries(
      ['SW03', 'SW04', 'SW09', 'SW10', 'SW11', 'SW12'].map((id) => [id, issuesOf(issues, id).length]),
    );
    expect(counts).toEqual({ SW03: 2, SW04: 1, SW09: 1, SW10: 1, SW11: 3, SW12: 2 });
  });

  it('種子 SW07 連鎖：R2-2 的 D029 與 R1-2 的 D033 互換並系統核准後，SW07 仍沒有問題', () => {
    const e = makeSwap({
      id: 'SW13',
      type: SwapType.SWAP,
      requesterId: 'R2-2',
      targetId: 'R1-2',
      dutyId: 'D029',
      dutyBackId: 'D033',
      status: SwapStatus.APPROVED,
    });
    const applied = applySwap(SEED_DUTIES, e).duties;

    const issues = run(applied, [...SEED_SWAPS, e], new Set(['SW13']));

    expect(issuesOf(issues, 'SW07')).toEqual([]);
    expect(issuesOf(issues, 'SW13')).toEqual([]);
  });

  it('連鎖核准：SW02 與 SW13 都是系統核准 → 都不出現；沒有核准紀錄 → SW02 出現 APPROVED_NOT_APPLIED', () => {
    const c = makeSwap({
      id: 'SW13',
      type: SwapType.SWAP,
      requesterId: 'R2-1',
      targetId: 'R1-2',
      dutyId: 'D019',
      dutyBackId: 'D049',
      status: SwapStatus.APPROVED,
    });
    const afterSw02 = applySwap(SEED_DUTIES, seedSwap('SW02')).duties;
    const applied = applySwap(afterSw02, c).duties;
    const swaps = [...withStatus(SEED_SWAPS, 'SW02', SwapStatus.APPROVED), c];

    const withRecords = run(applied, swaps, new Set(['SW02', 'SW13']));
    const withoutRecords = run(applied, swaps);

    expect(issuesOf(withRecords, 'SW02')).toEqual([]);
    expect(issuesOf(withRecords, 'SW13')).toEqual([]);
    expect(issuesOf(withoutRecords, 'SW02').map((i) => i.type)).toEqual([IssueType.APPROVED_NOT_APPLIED]);
  });

  it('種子資料但 SW08 在 systemApprovedSwapIds → SW08 略過，共 12 筆', () => {
    const issues = run(SEED_DUTIES, SEED_SWAPS, new Set(['SW08']));

    expect(issues.length).toBe(12);
    expect(issuesOf(issues, 'SW08')).toEqual([]);
  });
});

describe('checkConsistency：班位持有人不符', () => {
  const sw13 = makeSwap({
    id: 'SW13',
    requesterId: 'R1-2',
    targetId: 'R1-1',
    dutyId: 'D041',
    status: SwapStatus.APPROVED,
  });
  const sw14 = makeSwap({
    id: 'SW14',
    type: SwapType.SWAP,
    requesterId: 'R1-2',
    targetId: 'R1-1',
    dutyId: 'D041',
    dutyBackId: 'D025',
  });

  it('SW13（代班 D041 給 R1-1）核准後，SW14 只有一筆 OWNER_MISMATCH（12-21、含 D041）', () => {
    const applied = applySwap(SEED_DUTIES, sw13).duties;

    const issues = run(applied, [sw13, sw14], new Set(['SW13']));

    expect(summarize(issues)).toEqual(['SW14|OWNER_MISMATCH|2026-12-21']);
    expect(issues[0].description).toContain('D041');
  });

  it('SW13 尚未套用（種子班表）→ SW14 沒有任何問題', () => {
    const issues = run(SEED_DUTIES, [sw13, sw14], new Set(['SW13']));

    expect(issuesOf(issues, 'SW14')).toEqual([]);
  });

  it('互換的 duty_back 目前持有人不是對象 → OWNER_MISMATCH（日期為該班位）', () => {
    const swap = makeSwap({
      id: 'SW20',
      type: SwapType.SWAP,
      requesterId: 'R1-1',
      targetId: 'R1-2',
      dutyId: 'D017',
      dutyBackId: 'D035',
    });

    const issues = run(SEED_DUTIES, [swap]);

    expect(summarize(issues)).toEqual(['SW20|OWNER_MISMATCH|2026-12-18']);
    expect(issues[0].description).toContain('D035');
  });
});

describe('checkConsistency：進行中申請的基本錯誤只回報該類問題', () => {
  it('對象不存在 R9-9 → 只有 STAFF_NOT_FOUND（含 R9-9、dates 為空）', () => {
    const swap = makeSwap({ id: 'SW20', targetId: 'R9-9' });

    const issues = run(SEED_DUTIES, [swap]);

    expect(issues.length).toBe(1);
    expect(issues[0].type).toBe(IssueType.STAFF_NOT_FOUND);
    expect(issues[0].description).toContain('R9-9');
    expect(issues[0].dates).toEqual([]);
  });

  it('申請人等於對象 → 只有 SAME_STAFF（dates 為空）', () => {
    const swap = makeSwap({ id: 'SW20', targetId: 'R1-1' });

    const issues = run(SEED_DUTIES, [swap]);

    expect(summarize(issues)).toEqual(['SW20|SAME_STAFF|']);
  });

  it('同一筆同時有 STAFF_NOT_FOUND 與 DUTY_NOT_FOUND → STAFF_NOT_FOUND 排在前', () => {
    const swap = makeSwap({ id: 'SW20', targetId: 'R9-9', dutyId: 'D999' });

    const issues = run(SEED_DUTIES, [swap]);

    expect(issues.map((i) => i.type)).toEqual([IssueType.STAFF_NOT_FOUND, IssueType.DUTY_NOT_FOUND]);
  });
});

describe('checkConsistency：已核准且沒有核准紀錄的申請（比對種子班表）', () => {
  const approvedCover = makeSwap({
    id: 'SW20',
    requesterId: 'R1-1',
    targetId: 'R1-2',
    dutyId: 'D017',
    status: SwapStatus.APPROVED,
  });

  it('種子班表中 duty 仍屬於申請人 → APPROVED_NOT_APPLIED', () => {
    const issues = run(SEED_DUTIES, [approvedCover]);

    expect(summarize(issues)).toEqual(['SW20|APPROVED_NOT_APPLIED|2026-12-09']);
  });

  it('目前班表已改由對象持有、種子班表未改 → 仍為 APPROVED_NOT_APPLIED', () => {
    const current = SEED_DUTIES.map((d) => (d.dutyId === 'D017' ? { ...d, staffId: 'R1-2' } : d));

    const issues = run(current, [approvedCover]);

    expect(summarize(issues)).toEqual(['SW20|APPROVED_NOT_APPLIED|2026-12-09']);
  });

  it('duty 不在種子班表 → 只有 DUTY_NOT_FOUND，沒有 APPROVED_NOT_APPLIED', () => {
    const swap = { ...approvedCover, dutyId: 'D999' };

    const issues = run(SEED_DUTIES, [swap]);

    expect(issues.length).toBe(1);
    expect(issues[0].type).toBe(IssueType.DUTY_NOT_FOUND);
    expect(issues[0].description).toContain('D999');
  });

  it('日期為基準日以前、但已反映在種子班表 → 沒有問題（不套用過去的班等規則）', () => {
    const seedReflected = SEED_DUTIES.map((d) => (d.dutyId === 'D001' ? { ...d, staffId: 'R1-1' } : d));
    const swap = makeSwap({
      id: 'SW20',
      requesterId: 'R1-2',
      targetId: 'R1-1',
      dutyId: 'D001',
      status: SwapStatus.APPROVED,
    });

    const issues = run(seedReflected, [swap], NO_RECORDS, seedReflected);

    expect(issues).toEqual([]);
  });
});

describe('checkConsistency：不修改輸入', () => {
  it('呼叫前後 state、swaps、systemApprovedSwapIds、seedDuties 內容不變', () => {
    const duties = SEED_DUTIES.map((d) => ({ ...d }));
    const swaps = SEED_SWAPS.map((s) => ({ ...s }));
    const seedDuties = SEED_DUTIES.map((d) => ({ ...d }));
    const approved = new Set(['SW08']);
    const state: ScheduleState = { staff: SEED_STAFF, duties };
    const before = structuredClone({ duties, swaps, seedDuties, approved: Array.from(approved) });

    checkConsistency(state, swaps, BASE_DATE, approved, seedDuties);

    expect({ duties, swaps, seedDuties, approved: Array.from(approved) }).toEqual(before);
    expect(state).toEqual({ staff: SEED_STAFF, duties });
  });
});
