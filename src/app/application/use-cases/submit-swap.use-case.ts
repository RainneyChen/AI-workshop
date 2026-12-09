import { Injectable, inject } from '@angular/core';
import { BASE_DATE } from '../../core/config/app-settings';
import { SwapDraft } from '../../domain/entities/swap-draft.entity';
import { nextSwapId } from '../../domain/entities/swap-id';
import { SwapRequest } from '../../domain/entities/swap-request.entity';
import { AuditLogRepository } from '../../domain/repositories/audit-log.repository';
import { DutyRepository } from '../../domain/repositories/duty.repository';
import { StaffRepository } from '../../domain/repositories/staff.repository';
import { SwapRepository } from '../../domain/repositories/swap.repository';
import { evaluateSwap } from '../../domain/rules/evaluate-swap';
import { RuleViolation } from '../../domain/rules/rule-violation.entity';
import { AuditAction } from '../../domain/value-objects/audit-action.vo';
import { SwapStatus } from '../../domain/value-objects/swap-status.vo';
import { Clock } from '../services/clock';

export type SubmitSwapResult =
  | { readonly ok: true; readonly swap: SwapRequest }
  | { readonly ok: false; readonly violations: readonly RuleViolation[] };

function twoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

@Injectable({ providedIn: 'root' })
export class SubmitSwapUseCase {
  private readonly staffRepository = inject(StaffRepository);
  private readonly dutyRepository = inject(DutyRepository);
  private readonly swapRepository = inject(SwapRepository);
  private readonly auditLogRepository = inject(AuditLogRepository);
  private readonly clock = inject(Clock);
  private readonly baseDate = inject(BASE_DATE);

  execute(input: SwapDraft & { readonly reason: string }): SubmitSwapResult {
    const state = { staff: this.staffRepository.getAll(), duties: this.dutyRepository.getAll() };
    const violations = evaluateSwap(state, input, this.baseDate);
    if (violations.length > 0) {
      return { ok: false, violations };
    }

    const now = this.clock.now();
    const createdAt = `${this.baseDate} ${twoDigits(now.getHours())}:${twoDigits(now.getMinutes())}`;
    const swap: SwapRequest = {
      id: nextSwapId(this.swapRepository.getAll().map((existing) => existing.id)),
      type: input.type,
      requesterId: input.requesterId,
      targetId: input.targetId,
      dutyId: input.dutyId,
      dutyBackId: input.dutyBackId,
      status: SwapStatus.PENDING_TARGET,
      createdAt,
      reason: input.reason.trim(),
    };

    this.swapRepository.add(swap);
    this.auditLogRepository.add({
      at: createdAt,
      actorId: swap.requesterId,
      swapId: swap.id,
      action: AuditAction.CREATE,
      before: null,
      after: SwapStatus.PENDING_TARGET,
      dutyChanges: [],
    });
    return { ok: true, swap };
  }
}
