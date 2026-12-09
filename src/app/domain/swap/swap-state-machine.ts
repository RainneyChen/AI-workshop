import { SwapRequest } from '../entities/swap-request.entity';
import { CHIEF_ID } from '../value-objects/chief.vo';
import { SwapStatus } from '../value-objects/swap-status.vo';
import { SwapAction } from './swap-action.vo';

export enum TransitionError {
  INVALID_STATE = 'INVALID_STATE',
  NOT_ALLOWED_ACTOR = 'NOT_ALLOWED_ACTOR',
}

export type TransitionResult =
  { readonly ok: true; readonly status: SwapStatus } | { readonly ok: false; readonly error: TransitionError };

enum ActorRole {
  REQUESTER = 'REQUESTER',
  TARGET = 'TARGET',
  CHIEF = 'CHIEF',
}

interface TransitionRule {
  readonly action: SwapAction;
  readonly role: ActorRole;
  readonly next: SwapStatus;
}

/** 轉換表：目前狀態 → 可執行的動作（依顯示順序）。終態沒有列，代表任何動作都不允許。 */
const TRANSITION_TABLE: Readonly<Partial<Record<SwapStatus, readonly TransitionRule[]>>> = {
  [SwapStatus.PENDING_TARGET]: [
    { action: SwapAction.AGREE, role: ActorRole.TARGET, next: SwapStatus.PENDING_CHIEF },
    { action: SwapAction.REJECT, role: ActorRole.TARGET, next: SwapStatus.REJECTED },
    { action: SwapAction.WITHDRAW, role: ActorRole.REQUESTER, next: SwapStatus.WITHDRAWN },
  ],
  [SwapStatus.PENDING_CHIEF]: [
    { action: SwapAction.APPROVE, role: ActorRole.CHIEF, next: SwapStatus.APPROVED },
    { action: SwapAction.REJECT, role: ActorRole.CHIEF, next: SwapStatus.REJECTED },
    { action: SwapAction.WITHDRAW, role: ActorRole.REQUESTER, next: SwapStatus.WITHDRAWN },
  ],
};

function hasRole(swap: SwapRequest, actorId: string, role: ActorRole): boolean {
  switch (role) {
    case ActorRole.REQUESTER:
      return swap.requesterId === actorId;
    case ActorRole.TARGET:
      return swap.targetId === actorId;
    case ActorRole.CHIEF:
      return actorId === CHIEF_ID;
  }
}

export function transition(swap: SwapRequest, action: SwapAction, actorId: string): TransitionResult {
  const rule = TRANSITION_TABLE[swap.status]?.find((r) => r.action === action);
  if (!rule) {
    return { ok: false, error: TransitionError.INVALID_STATE };
  }
  if (!hasRole(swap, actorId, rule.role)) {
    return { ok: false, error: TransitionError.NOT_ALLOWED_ACTOR };
  }
  return { ok: true, status: rule.next };
}

export function availableActions(swap: SwapRequest, actorId: string | null): readonly SwapAction[] {
  if (actorId === null) {
    return [];
  }
  const rules = TRANSITION_TABLE[swap.status] ?? [];
  return rules.filter((r) => hasRole(swap, actorId, r.role)).map((r) => r.action);
}

export function isAwaitingActor(swap: SwapRequest, actorId: string | null): boolean {
  const actions = availableActions(swap, actorId);
  return actions.includes(SwapAction.AGREE) || actions.includes(SwapAction.APPROVE);
}
