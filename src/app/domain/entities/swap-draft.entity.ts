import { SwapType } from '../value-objects/swap-type.vo';
import { SwapRequest } from './swap-request.entity';

interface SwapDraftBase {
  readonly requesterId: string;
  readonly targetId: string;
  readonly dutyId: string;
}

/** 以 type 區分：互換一定有 dutyBackId，代班一定是 null。 */
export type SwapDraft =
  | (SwapDraftBase & { readonly type: SwapType.SWAP; readonly dutyBackId: string })
  | (SwapDraftBase & { readonly type: SwapType.COVER; readonly dutyBackId: null });

/** 把已儲存的申請轉成規則檢查用的草稿。 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function toSwapDraft(swap: SwapRequest): SwapDraft {
  throw new Error('not implemented');
}
