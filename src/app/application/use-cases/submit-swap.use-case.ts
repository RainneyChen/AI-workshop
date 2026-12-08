import { Injectable } from '@angular/core';
import { SwapDraft } from '../../domain/entities/swap-draft.entity';
import { SwapRequest } from '../../domain/entities/swap-request.entity';
import { RuleViolation } from '../../domain/rules/rule-violation.entity';

export type SubmitSwapResult =
  | { readonly ok: true; readonly swap: SwapRequest }
  | { readonly ok: false; readonly violations: readonly RuleViolation[] };

@Injectable({ providedIn: 'root' })
export class SubmitSwapUseCase {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  execute(input: SwapDraft & { readonly reason: string }): SubmitSwapResult {
    throw new Error('not implemented');
  }
}
