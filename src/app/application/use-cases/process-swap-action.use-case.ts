import { Injectable, inject } from '@angular/core';
import { BASE_DATE } from '../../core/config/app-settings';
import { DutyChange } from '../../domain/entities/audit-entry.entity';
import { toSwapDraft } from '../../domain/entities/swap-draft.entity';
import { SwapRequest } from '../../domain/entities/swap-request.entity';
import { AuditLogRepository } from '../../domain/repositories/audit-log.repository';
import { DutyRepository } from '../../domain/repositories/duty.repository';
import { StaffRepository } from '../../domain/repositories/staff.repository';
import { SwapRepository } from '../../domain/repositories/swap.repository';
import { evaluateSwap } from '../../domain/rules/evaluate-swap';
import { RuleViolation } from '../../domain/rules/rule-violation.entity';
import { applySwap } from '../../domain/swap/apply-swap';
import { SwapAction } from '../../domain/swap/swap-action.vo';
import { TransitionError, transition } from '../../domain/swap/swap-state-machine';
import { AuditAction } from '../../domain/value-objects/audit-action.vo';
import { Clock } from '../services/clock';
import { nowText } from '../services/timestamp';

export type ProcessSwapResult =
  | { readonly ok: true; readonly swap: SwapRequest }
  | { readonly ok: false; readonly kind: 'NOT_FOUND' }
  | { readonly ok: false; readonly kind: 'TRANSITION'; readonly error: TransitionError }
  | { readonly ok: false; readonly kind: 'RULES'; readonly violations: readonly RuleViolation[] };

const AUDIT_ACTION_OF: Readonly<Record<SwapAction, AuditAction>> = {
  [SwapAction.AGREE]: AuditAction.AGREE,
  [SwapAction.REJECT]: AuditAction.REJECT,
  [SwapAction.WITHDRAW]: AuditAction.WITHDRAW,
  [SwapAction.APPROVE]: AuditAction.APPROVE,
};

@Injectable({ providedIn: 'root' })
export class ProcessSwapActionUseCase {
  private readonly staffRepository = inject(StaffRepository);
  private readonly dutyRepository = inject(DutyRepository);
  private readonly swapRepository = inject(SwapRepository);
  private readonly auditLogRepository = inject(AuditLogRepository);
  private readonly clock = inject(Clock);
  private readonly baseDate = inject(BASE_DATE);

  execute(swapId: string, action: SwapAction, actorId: string): ProcessSwapResult {
    const swap = this.swapRepository.getById(swapId);
    if (swap === undefined) {
      return { ok: false, kind: 'NOT_FOUND' };
    }

    const result = transition(swap, action, actorId);
    if (!result.ok) {
      return { ok: false, kind: 'TRANSITION', error: result.error };
    }

    let dutyChanges: readonly DutyChange[] = [];
    if (action === SwapAction.APPROVE) {
      const duties = this.dutyRepository.getAll();
      const state = { staff: this.staffRepository.getAll(), duties };
      const violations = evaluateSwap(state, toSwapDraft(swap), this.baseDate);
      if (violations.length > 0) {
        return { ok: false, kind: 'RULES', violations };
      }
      const applied = applySwap(duties, swap);
      const changedIds = new Set(applied.changes.map((change) => change.dutyId));
      this.dutyRepository.update(applied.duties.filter((duty) => changedIds.has(duty.dutyId)));
      dutyChanges = applied.changes;
    }

    const updated: SwapRequest = { ...swap, status: result.status };
    this.swapRepository.update(updated);
    this.auditLogRepository.add({
      at: nowText(this.clock, this.baseDate),
      actorId,
      swapId: swap.id,
      action: AUDIT_ACTION_OF[action],
      before: swap.status,
      after: result.status,
      dutyChanges,
    });
    return { ok: true, swap: updated };
  }
}
