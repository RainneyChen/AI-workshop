import { Duty } from '../../domain/entities/duty.entity';
import { SwapRequest } from '../../domain/entities/swap-request.entity';
import { SwapAction } from '../../domain/swap/swap-action.vo';
import { SwapStatus } from '../../domain/value-objects/swap-status.vo';

export interface SwapListItem {
  readonly id: string;
  readonly typeLabel: string;
  readonly requesterName: string;
  readonly targetName: string;
  /** 例如「12/9（三）一線」；班號不存在時為「班號 D999 不存在」。 */
  readonly dutyText: string;
  /** 互換才有；代班為 null。 */
  readonly dutyBackText: string | null;
  readonly reason: string;
  readonly createdAt: string;
  readonly status: SwapStatus;
  readonly statusLabel: string;
  readonly actions: readonly SwapAction[];
}

export function toSwapListItem(
  swap: SwapRequest,
  duties: readonly Duty[],
  nameOf: (id: string) => string,
  actorId: string | null,
): SwapListItem {
  void [swap, duties, nameOf, actorId];
  throw new Error('not implemented');
}
