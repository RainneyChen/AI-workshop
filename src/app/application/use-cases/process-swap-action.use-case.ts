import { Injectable } from '@angular/core';
import { SwapRequest } from '../../domain/entities/swap-request.entity';
import { RuleViolation } from '../../domain/rules/rule-violation.entity';
import { SwapAction } from '../../domain/swap/swap-action.vo';
import { TransitionError } from '../../domain/swap/swap-state-machine';

export type ProcessSwapResult =
  | { readonly ok: true; readonly swap: SwapRequest }
  | { readonly ok: false; readonly kind: 'NOT_FOUND' }
  | { readonly ok: false; readonly kind: 'TRANSITION'; readonly error: TransitionError }
  | { readonly ok: false; readonly kind: 'RULES'; readonly violations: readonly RuleViolation[] };

@Injectable({ providedIn: 'root' })
export class ProcessSwapActionUseCase {
  execute(swapId: string, action: SwapAction, actorId: string): ProcessSwapResult {
    throw new Error(`not implemented: ${swapId} ${action} ${actorId}`);
  }
}
