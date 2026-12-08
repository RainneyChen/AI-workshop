import { SwapStatus } from '../value-objects/swap-status.vo';
import { SwapType } from '../value-objects/swap-type.vo';

export interface SwapRequest {
  readonly id: string;
  readonly type: SwapType;
  readonly requesterId: string;
  readonly targetId: string;
  readonly dutyId: string;
  /** 代班為 null */
  readonly dutyBackId: string | null;
  readonly status: SwapStatus;
  /** 'YYYY-MM-DD HH:mm' */
  readonly createdAt: string;
  readonly reason: string;
}
