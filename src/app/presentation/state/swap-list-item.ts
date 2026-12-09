import { Duty } from '../../domain/entities/duty.entity';
import { SwapRequest } from '../../domain/entities/swap-request.entity';
import { availableActions } from '../../domain/swap/swap-state-machine';
import { SwapAction } from '../../domain/swap/swap-action.vo';
import { dayOfWeekOf } from '../../domain/value-objects/day-of-week.vo';
import { SwapStatus } from '../../domain/value-objects/swap-status.vo';
import { DAY_OF_WEEK_LABELS, LINE_LABELS, SWAP_STATUS_LABELS, SWAP_TYPE_LABELS } from '../../shared/constants/labels';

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

function describeDuty(dutyId: string, duties: readonly Duty[]): string {
  const duty = duties.find((candidate) => candidate.dutyId === dutyId);
  if (duty === undefined) {
    return `班號 ${dutyId} 不存在`;
  }
  const [, month, day] = duty.date.split('-').map(Number);
  return `${month}/${day}（${DAY_OF_WEEK_LABELS[dayOfWeekOf(duty.date)]}）${LINE_LABELS[duty.line]}`;
}

export function toSwapListItem(
  swap: SwapRequest,
  duties: readonly Duty[],
  nameOf: (id: string) => string,
  actorId: string | null,
): SwapListItem {
  return {
    id: swap.id,
    typeLabel: SWAP_TYPE_LABELS[swap.type],
    requesterName: nameOf(swap.requesterId),
    targetName: nameOf(swap.targetId),
    dutyText: describeDuty(swap.dutyId, duties),
    dutyBackText: swap.dutyBackId === null ? null : describeDuty(swap.dutyBackId, duties),
    reason: swap.reason,
    createdAt: swap.createdAt,
    status: swap.status,
    statusLabel: SWAP_STATUS_LABELS[swap.status],
    actions: availableActions(swap, actorId),
  };
}
