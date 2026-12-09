import { DutyChange } from '../entities/audit-entry.entity';
import { Duty } from '../entities/duty.entity';
import { SwapRequest } from '../entities/swap-request.entity';

export interface ApplySwapResult {
  readonly duties: readonly Duty[];
  readonly changes: readonly DutyChange[];
}

/**
 * 互換：dutyId 給對象、dutyBackId 給申請人；代班：dutyId 給對象。
 * 回傳新陣列，不修改輸入；changes 依 dutyId、dutyBackId 的順序。
 */
export function applySwap(duties: readonly Duty[], swap: SwapRequest): ApplySwapResult {
  const newOwners = new Map<string, string>([[swap.dutyId, swap.targetId]]);
  if (swap.dutyBackId !== null) {
    newOwners.set(swap.dutyBackId, swap.requesterId);
  }

  const changes: DutyChange[] = [];
  for (const [dutyId, toStaffId] of newOwners) {
    const duty = duties.find((d) => d.dutyId === dutyId);
    if (duty) {
      changes.push({ dutyId, date: duty.date, line: duty.line, fromStaffId: duty.staffId, toStaffId });
    }
  }

  const updated = duties.map((d) => {
    const owner = newOwners.get(d.dutyId);
    return owner === undefined ? d : { ...d, staffId: owner };
  });
  return { duties: updated, changes };
}
