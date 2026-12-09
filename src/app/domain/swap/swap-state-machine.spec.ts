import { SEED_SWAPS } from '../../testing/seed-fixtures';
import { SwapRequest } from '../entities/swap-request.entity';
import { CHIEF_ID } from '../value-objects/chief.vo';
import { SwapStatus } from '../value-objects/swap-status.vo';
import { SwapAction } from './swap-action.vo';
import { TransitionError, availableActions, isAwaitingActor, transition } from './swap-state-machine';

function seed(id: string): SwapRequest {
  const swap = SEED_SWAPS.find((s) => s.id === id);
  if (swap === undefined) {
    throw new Error(`種子資料沒有 ${id}`);
  }
  return swap;
}

const SW02 = seed('SW02'); // R1-2 → R2-1，待對方同意
const SW03 = seed('SW03'); // R2-2 → R2-1，待總醫師核准
const SW05 = seed('SW05'); // R1-1 → R1-2，已拒絕
const SW06 = seed('SW06'); // R2-2 → R2-1，已撤回
const SW07 = seed('SW07'); // R1-2 → R2-2，已核准

describe('transition', () => {
  describe('合法路徑', () => {
    it('待對方同意：對象同意 → 待總醫師核准', () => {
      expect(transition(SW02, SwapAction.AGREE, 'R2-1')).toEqual({ ok: true, status: SwapStatus.PENDING_CHIEF });
    });

    it('待對方同意：對象拒絕 → 已拒絕', () => {
      expect(transition(SW02, SwapAction.REJECT, 'R2-1')).toEqual({ ok: true, status: SwapStatus.REJECTED });
    });

    it('待對方同意：申請人撤回 → 已撤回', () => {
      expect(transition(SW02, SwapAction.WITHDRAW, 'R1-2')).toEqual({ ok: true, status: SwapStatus.WITHDRAWN });
    });

    it('待總醫師核准：總醫師核准 → 已核准', () => {
      expect(transition(SW03, SwapAction.APPROVE, CHIEF_ID)).toEqual({ ok: true, status: SwapStatus.APPROVED });
    });

    it('待總醫師核准：總醫師拒絕 → 已拒絕', () => {
      expect(transition(SW03, SwapAction.REJECT, CHIEF_ID)).toEqual({ ok: true, status: SwapStatus.REJECTED });
    });

    it('待總醫師核准：申請人撤回 → 已撤回', () => {
      expect(transition(SW03, SwapAction.WITHDRAW, 'R2-2')).toEqual({ ok: true, status: SwapStatus.WITHDRAWN });
    });
  });

  describe('身分不允許（NOT_ALLOWED_ACTOR）', () => {
    const cases: readonly { name: string; swap: SwapRequest; action: SwapAction; actorId: string }[] = [
      { name: '申請人同意自己的申請', swap: SW02, action: SwapAction.AGREE, actorId: 'R1-2' },
      { name: '總醫師在第一關同意', swap: SW02, action: SwapAction.AGREE, actorId: CHIEF_ID },
      { name: '對象撤回', swap: SW02, action: SwapAction.WITHDRAW, actorId: 'R2-1' },
      { name: '對象核准', swap: SW03, action: SwapAction.APPROVE, actorId: 'R2-1' },
      { name: '對象在待總醫師核准時拒絕', swap: SW03, action: SwapAction.REJECT, actorId: 'R2-1' },
    ];

    for (const { name, swap, action, actorId } of cases) {
      it(name, () => {
        expect(transition(swap, action, actorId)).toEqual({ ok: false, error: TransitionError.NOT_ALLOWED_ACTOR });
      });
    }
  });

  describe('狀態不允許（INVALID_STATE）', () => {
    const cases: readonly { name: string; swap: SwapRequest; action: SwapAction; actorId: string }[] = [
      { name: '待對方同意時總醫師核准（不可跳過第一關）', swap: SW02, action: SwapAction.APPROVE, actorId: CHIEF_ID },
      { name: '待總醫師核准時對象同意', swap: SW03, action: SwapAction.AGREE, actorId: 'R2-1' },
      { name: '已核准後申請人撤回', swap: SW07, action: SwapAction.WITHDRAW, actorId: 'R1-2' },
      { name: '已拒絕後申請人撤回', swap: SW05, action: SwapAction.WITHDRAW, actorId: 'R1-1' },
      { name: '已撤回後申請人再撤回', swap: SW06, action: SwapAction.WITHDRAW, actorId: 'R2-2' },
      { name: '終態且操作者不符時仍為狀態不允許', swap: SW07, action: SwapAction.WITHDRAW, actorId: 'R1-1' },
    ];

    for (const { name, swap, action, actorId } of cases) {
      it(name, () => {
        expect(transition(swap, action, actorId)).toEqual({ ok: false, error: TransitionError.INVALID_STATE });
      });
    }
  });
});

describe('availableActions', () => {
  it('SW02（待對方同意）：對象可同意、拒絕', () => {
    expect(availableActions(SW02, 'R2-1')).toEqual([SwapAction.AGREE, SwapAction.REJECT]);
  });

  it('SW02：申請人只能撤回', () => {
    expect(availableActions(SW02, 'R1-2')).toEqual([SwapAction.WITHDRAW]);
  });

  it('SW02：總醫師、無關醫師、未選擇身分都沒有動作', () => {
    expect(availableActions(SW02, CHIEF_ID)).toEqual([]);
    expect(availableActions(SW02, 'R1-1')).toEqual([]);
    expect(availableActions(SW02, null)).toEqual([]);
  });

  it('SW03（待總醫師核准）：總醫師可核准、拒絕；申請人可撤回；對象沒有動作', () => {
    expect(availableActions(SW03, CHIEF_ID)).toEqual([SwapAction.APPROVE, SwapAction.REJECT]);
    expect(availableActions(SW03, 'R2-2')).toEqual([SwapAction.WITHDRAW]);
    expect(availableActions(SW03, 'R2-1')).toEqual([]);
  });

  it('SW07（已核准）：任何人都沒有動作', () => {
    expect(availableActions(SW07, 'R1-2')).toEqual([]);
    expect(availableActions(SW07, 'R2-2')).toEqual([]);
    expect(availableActions(SW07, CHIEF_ID)).toEqual([]);
  });

  it('列出的動作與 transition 允許的動作一致', () => {
    const actors: readonly (string | null)[] = ['R1-1', 'R1-2', 'R2-1', 'R2-2', CHIEF_ID, null];
    for (const swap of [SW02, SW03, SW05, SW06, SW07]) {
      for (const actor of actors) {
        const allowed = Object.values(SwapAction).filter(
          (action) => actor !== null && transition(swap, action, actor).ok,
        );
        expect([...availableActions(swap, actor)].sort()).toEqual([...allowed].sort());
      }
    }
  });
});

describe('isAwaitingActor', () => {
  it('SW02：只有對象 R2-1 為真；申請人、總醫師、無關醫師、未選擇為假', () => {
    expect(isAwaitingActor(SW02, 'R2-1')).toBe(true);
    expect(isAwaitingActor(SW02, 'R1-2')).toBe(false);
    expect(isAwaitingActor(SW02, CHIEF_ID)).toBe(false);
    expect(isAwaitingActor(SW02, 'R1-1')).toBe(false);
    expect(isAwaitingActor(SW02, null)).toBe(false);
  });

  it('SW03：只有總醫師為真', () => {
    expect(isAwaitingActor(SW03, CHIEF_ID)).toBe(true);
    expect(isAwaitingActor(SW03, 'R2-2')).toBe(false);
    expect(isAwaitingActor(SW03, 'R2-1')).toBe(false);
  });

  it('SW07（已核准）：任何人都為假', () => {
    for (const actor of ['R1-2', 'R2-2', CHIEF_ID, null]) {
      expect(isAwaitingActor(SW07, actor)).toBe(false);
    }
  });
});
