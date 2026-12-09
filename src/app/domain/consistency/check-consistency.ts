import { Duty } from '../entities/duty.entity';
import { SwapRequest } from '../entities/swap-request.entity';
import { ScheduleState } from '../rules/schedule-state.entity';
import { SwapStatus } from '../value-objects/swap-status.vo';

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

/**
 * 比對班表與全部換班申請，回傳問題清單（不修改輸入）。
 * 進行中的申請對照目前班表；非系統核准的已核准申請對照種子班表。
 */
export function checkConsistency(
  _state: ScheduleState,
  _swaps: readonly SwapRequest[],
  _baseDate: string,
  _systemApprovedSwapIds: ReadonlySet<string>,
  _seedDuties: readonly Duty[],
): readonly ConsistencyIssue[] {
  throw new Error('not implemented');
}
