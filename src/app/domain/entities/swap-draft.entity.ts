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

/**
 * 把已儲存的申請轉成規則檢查用的草稿。
 * 互換的 dutyBackId 為 null（只可能是被改壞的 localStorage）時以空字串帶入，讓規則檢查回報班號不存在。
 */
export function toSwapDraft(swap: SwapRequest): SwapDraft {
  const base: SwapDraftBase = { requesterId: swap.requesterId, targetId: swap.targetId, dutyId: swap.dutyId };
  if (swap.type === SwapType.SWAP) {
    return { ...base, type: SwapType.SWAP, dutyBackId: swap.dutyBackId ?? '' };
  }
  return { ...base, type: SwapType.COVER, dutyBackId: null };
}
