import { IssueType } from '../../domain/consistency/check-consistency';
import { AuditAction } from '../../domain/value-objects/audit-action.vo';
import { DayOfWeek } from '../../domain/value-objects/day-of-week.vo';
import { RuleCode } from '../../domain/rules/rule-code.vo';
import { SwapAction } from '../../domain/swap/swap-action.vo';
import { SwapStatus } from '../../domain/value-objects/swap-status.vo';
import { SwapType } from '../../domain/value-objects/swap-type.vo';

export { LINE_LABELS } from '../../domain/value-objects/line.vo';

export const DAY_OF_WEEK_LABELS: Readonly<Record<DayOfWeek, string>> = {
  [DayOfWeek.SUNDAY]: '日',
  [DayOfWeek.MONDAY]: '一',
  [DayOfWeek.TUESDAY]: '二',
  [DayOfWeek.WEDNESDAY]: '三',
  [DayOfWeek.THURSDAY]: '四',
  [DayOfWeek.FRIDAY]: '五',
  [DayOfWeek.SATURDAY]: '六',
};

export const SWAP_TYPE_LABELS: Readonly<Record<SwapType, string>> = {
  [SwapType.SWAP]: '互換',
  [SwapType.COVER]: '代班',
};

export const SWAP_STATUS_LABELS: Readonly<Record<SwapStatus, string>> = {
  [SwapStatus.PENDING_TARGET]: '待對方同意',
  [SwapStatus.PENDING_CHIEF]: '待總醫師核准',
  [SwapStatus.APPROVED]: '已核准',
  [SwapStatus.REJECTED]: '已拒絕',
  [SwapStatus.WITHDRAWN]: '已撤回',
};

export const SWAP_ACTION_LABELS: Readonly<Record<SwapAction, string>> = {
  [SwapAction.AGREE]: '同意',
  [SwapAction.REJECT]: '拒絕',
  [SwapAction.WITHDRAW]: '撤回',
  [SwapAction.APPROVE]: '核准',
};

/** 異動紀錄的動作名稱。 */
export const AUDIT_ACTION_LABELS: Readonly<Record<AuditAction, string>> = {
  [AuditAction.CREATE]: '建立',
  [AuditAction.AGREE]: '同意',
  [AuditAction.REJECT]: '拒絕',
  [AuditAction.WITHDRAW]: '撤回',
  [AuditAction.APPROVE]: '核准',
};

/** 違規規則的顯示名稱（說明文字由 domain 的 RuleViolation.message 提供）。 */
export const RULE_CODE_LABELS: Readonly<Record<RuleCode, string>> = {
  [RuleCode.STAFF_NOT_FOUND]: '醫師不存在',
  [RuleCode.SAME_STAFF]: '申請人與對象相同',
  [RuleCode.DUTY_NOT_FOUND]: '班號不存在',
  [RuleCode.NOT_DUTY_OWNER]: '班位持有人不符',
  [RuleCode.CROSS_LINE]: '跨線別',
  [RuleCode.PAST_DATE]: '過去日期',
  [RuleCode.CONSECUTIVE_DUTY]: '連續值班',
  [RuleCode.MONTHLY_LIMIT_EXCEEDED]: '月超過 8 班',
};

/** 一致性檢查的問題類型顯示名稱（說明文字由 domain 的 ConsistencyIssue.description 提供）。 */
export const ISSUE_TYPE_LABELS: Readonly<Record<IssueType, string>> = {
  [IssueType.APPROVED_NOT_APPLIED]: '已核准卻未改班表',
  [IssueType.STAFF_NOT_FOUND]: '醫師不存在',
  [IssueType.SAME_STAFF]: '申請人與對象相同',
  [IssueType.DUTY_NOT_FOUND]: '班號不存在',
  [IssueType.OWNER_MISMATCH]: '班位持有人不符',
  [IssueType.CROSS_LINE]: '跨線別',
  [IssueType.PAST_DATE]: '過去的班',
  [IssueType.CONSECUTIVE_DUTY]: '連續值班',
};
