import { Duty } from '../entities/duty.entity';
import { toSwapDraft } from '../entities/swap-draft.entity';
import { SwapRequest } from '../entities/swap-request.entity';
import { RuleCode } from '../rules/rule-code.vo';
import { evaluateSwap } from '../rules/evaluate-swap';
import { ScheduleState } from '../rules/schedule-state.entity';
import { SwapStatus } from '../value-objects/swap-status.vo';
import { SwapType } from '../value-objects/swap-type.vo';

/** 宣告順序即排序順序。 */
export enum IssueType {
  APPROVED_NOT_APPLIED = 'APPROVED_NOT_APPLIED',
  STAFF_NOT_FOUND = 'STAFF_NOT_FOUND',
  SAME_STAFF = 'SAME_STAFF',
  DUTY_NOT_FOUND = 'DUTY_NOT_FOUND',
  OWNER_MISMATCH = 'OWNER_MISMATCH',
  CROSS_LINE = 'CROSS_LINE',
  PAST_DATE = 'PAST_DATE',
  CONSECUTIVE_DUTY = 'CONSECUTIVE_DUTY',
}

export interface ConsistencyIssue {
  readonly swapId: string;
  readonly swapStatus: SwapStatus;
  readonly type: IssueType;
  /** 中文，含姓名與日期 */
  readonly description: string;
  /** 'YYYY-MM-DD'，由小到大 */
  readonly dates: readonly string[];
}

/** RuleCode → IssueType；月超過 8 班不是資料與班表的不一致，丟棄（null）。 */
const ISSUE_TYPE_BY_RULE_CODE: Readonly<Record<RuleCode, IssueType | null>> = {
  [RuleCode.STAFF_NOT_FOUND]: IssueType.STAFF_NOT_FOUND,
  [RuleCode.SAME_STAFF]: IssueType.SAME_STAFF,
  [RuleCode.DUTY_NOT_FOUND]: IssueType.DUTY_NOT_FOUND,
  [RuleCode.NOT_DUTY_OWNER]: IssueType.OWNER_MISMATCH,
  [RuleCode.CROSS_LINE]: IssueType.CROSS_LINE,
  [RuleCode.PAST_DATE]: IssueType.PAST_DATE,
  [RuleCode.CONSECUTIVE_DUTY]: IssueType.CONSECUTIVE_DUTY,
  [RuleCode.MONTHLY_LIMIT_EXCEEDED]: null,
};

const ISSUE_TYPE_ORDER: readonly IssueType[] = Object.values(IssueType);

/** 'YYYY-MM-DD' → 'M/D' */
function formatMonthDay(date: string): string {
  const [, month, day] = date.split('-').map(Number);
  return `${month}/${day}`;
}

function checkInProgressSwap(state: ScheduleState, swap: SwapRequest, baseDate: string): readonly ConsistencyIssue[] {
  const issues: ConsistencyIssue[] = [];
  for (const violation of evaluateSwap(state, toSwapDraft(swap), baseDate)) {
    const type = ISSUE_TYPE_BY_RULE_CODE[violation.code];
    if (type !== null) {
      issues.push({
        swapId: swap.id,
        swapStatus: swap.status,
        type,
        description: violation.message,
        dates: violation.dates,
      });
    }
  }
  return issues;
}

/** 非系統核准的已核准申請：比對種子班表，檢查結果是否已反映。 */
function checkApprovedSwap(
  state: ScheduleState,
  swap: SwapRequest,
  seedDuties: readonly Duty[],
): readonly ConsistencyIssue[] {
  const seedById = new Map<string, Duty>(seedDuties.map((duty) => [duty.dutyId, duty]));
  const nameOf = (staffId: string): string => state.staff.find((staff) => staff.id === staffId)?.name ?? staffId;
  const isSwap = swap.type === SwapType.SWAP;

  const duty = seedById.get(swap.dutyId);
  const dutyBackId = isSwap ? (swap.dutyBackId ?? '') : null;
  const dutyBack = dutyBackId === null ? undefined : seedById.get(dutyBackId);

  const missingIds: string[] = [];
  if (!duty) {
    missingIds.push(swap.dutyId);
  }
  if (dutyBackId !== null && !dutyBack) {
    missingIds.push(dutyBackId);
  }
  if (missingIds.length > 0 || !duty) {
    return missingIds.map((dutyId) => ({
      swapId: swap.id,
      swapStatus: swap.status,
      type: IssueType.DUTY_NOT_FOUND,
      description: `班號 ${dutyId} 不存在`,
      dates: [],
    }));
  }

  // 每個「班位 → 應由誰接手」：對象接手 duty；互換時申請人接手 dutyBack
  const expected: { readonly duty: Duty; readonly newOwnerId: string }[] = [{ duty, newOwnerId: swap.targetId }];
  if (dutyBack) {
    expected.push({ duty: dutyBack, newOwnerId: swap.requesterId });
  }

  const unapplied = expected.filter((entry) => entry.duty.staffId !== entry.newOwnerId);
  if (unapplied.length === 0) {
    return [];
  }

  const description = unapplied
    .map(
      (entry) =>
        `班位 ${entry.duty.dutyId}（${formatMonthDay(entry.duty.date)}）目前屬於 ${nameOf(entry.duty.staffId)}，已核准的申請應由 ${nameOf(entry.newOwnerId)} 接手`,
    )
    .join('；');
  const dates = [...new Set(unapplied.map((entry) => entry.duty.date))].sort();

  return [
    {
      swapId: swap.id,
      swapStatus: swap.status,
      type: IssueType.APPROVED_NOT_APPLIED,
      description,
      dates,
    },
  ];
}

function compareIssues(a: ConsistencyIssue, b: ConsistencyIssue): number {
  if (a.swapId !== b.swapId) {
    return a.swapId < b.swapId ? -1 : 1;
  }
  const typeDiff = ISSUE_TYPE_ORDER.indexOf(a.type) - ISSUE_TYPE_ORDER.indexOf(b.type);
  if (typeDiff !== 0) {
    return typeDiff;
  }
  const dateA = a.dates[0] ?? '';
  const dateB = b.dates[0] ?? '';
  if (dateA !== dateB) {
    return dateA < dateB ? -1 : 1;
  }
  return 0;
}

/**
 * 比對班表與全部換班申請，回傳問題清單（不修改輸入）。
 * 進行中的申請對照目前班表；非系統核准的已核准申請對照種子班表。
 */
export function checkConsistency(
  state: ScheduleState,
  swaps: readonly SwapRequest[],
  baseDate: string,
  systemApprovedSwapIds: ReadonlySet<string>,
  seedDuties: readonly Duty[],
): readonly ConsistencyIssue[] {
  const issues: ConsistencyIssue[] = [];
  for (const swap of swaps) {
    switch (swap.status) {
      case SwapStatus.PENDING_TARGET:
      case SwapStatus.PENDING_CHIEF:
        issues.push(...checkInProgressSwap(state, swap, baseDate));
        break;
      case SwapStatus.APPROVED:
        if (!systemApprovedSwapIds.has(swap.id)) {
          issues.push(...checkApprovedSwap(state, swap, seedDuties));
        }
        break;
      case SwapStatus.REJECTED:
      case SwapStatus.WITHDRAWN:
        break;
    }
  }
  return issues.sort(compareIssues);
}
