import { DutyChange } from '../entities/audit-entry.entity';
import { Duty } from '../entities/duty.entity';
import { SwapRequest } from '../entities/swap-request.entity';

export interface ApplySwapResult {
  readonly duties: readonly Duty[];
  readonly changes: readonly DutyChange[];
}

export function applySwap(_duties: readonly Duty[], _swap: SwapRequest): ApplySwapResult {
  throw new Error('not implemented');
}
