import { AuditAction } from '../value-objects/audit-action.vo';
import { Line } from '../value-objects/line.vo';
import { SwapStatus } from '../value-objects/swap-status.vo';

export interface DutyChange {
  readonly dutyId: string;
  readonly date: string;
  readonly line: Line;
  readonly fromStaffId: string;
  readonly toStaffId: string;
}

export interface AuditEntry {
  /** 'YYYY-MM-DD HH:mm' */
  readonly at: string;
  /** 醫師編號或 CHIEF */
  readonly actorId: string;
  readonly swapId: string;
  readonly action: AuditAction;
  /** 建立申請時為 null */
  readonly before: SwapStatus | null;
  readonly after: SwapStatus;
  /** 只有核准時非空 */
  readonly dutyChanges: readonly DutyChange[];
}
