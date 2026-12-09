import { SwapRequest } from '../entities/swap-request.entity';
import { SwapStatus } from '../value-objects/swap-status.vo';
import { SwapAction } from './swap-action.vo';

export enum TransitionError {
  INVALID_STATE = 'INVALID_STATE',
  NOT_ALLOWED_ACTOR = 'NOT_ALLOWED_ACTOR',
}

export type TransitionResult =
  | { readonly ok: true; readonly status: SwapStatus }
  | { readonly ok: false; readonly error: TransitionError };

export function transition(_swap: SwapRequest, _action: SwapAction, _actorId: string): TransitionResult {
  throw new Error('not implemented');
}

export function availableActions(_swap: SwapRequest, _actorId: string | null): readonly SwapAction[] {
  throw new Error('not implemented');
}

export function isAwaitingActor(_swap: SwapRequest, _actorId: string | null): boolean {
  throw new Error('not implemented');
}
