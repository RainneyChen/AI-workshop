import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ReplaySubject, of } from 'rxjs';
import { ProcessSwapActionUseCase } from '../../application/use-cases/process-swap-action.use-case';
import { Duty } from '../../domain/entities/duty.entity';
import { SwapRequest } from '../../domain/entities/swap-request.entity';
import { DutyRepository } from '../../domain/repositories/duty.repository';
import { SwapRepository } from '../../domain/repositories/swap.repository';
import { RuleCode } from '../../domain/rules/rule-code.vo';
import { RuleViolation } from '../../domain/rules/rule-violation.entity';
import { SwapAction } from '../../domain/swap/swap-action.vo';
import { TransitionError } from '../../domain/swap/swap-state-machine';
import { CHIEF_ID } from '../../domain/value-objects/chief.vo';
import { SwapStatus } from '../../domain/value-objects/swap-status.vo';
import { SwapType } from '../../domain/value-objects/swap-type.vo';
import { SEED_DUTIES, SEED_STAFF, SEED_SWAPS } from '../../testing/seed-fixtures';
import { CurrentUserStore } from './current-user.store';
import { StaffStore } from './staff.store';
import { SwapListStore } from './swap-list.store';

const VIOLATIONS: readonly RuleViolation[] = [
  { code: RuleCode.CONSECUTIVE_DUTY, message: '連續值班 A', dates: ['2026-12-09', '2026-12-10'] },
  { code: RuleCode.CONSECUTIVE_DUTY, message: '連續值班 B', dates: ['2026-12-17', '2026-12-18'] },
];

function seed(id: string): SwapRequest {
  const swap = SEED_SWAPS.find((s) => s.id === id);
  if (swap === undefined) {
    throw new Error(`種子資料沒有 ${id}`);
  }
  return swap;
}

function customSwap(id: string, createdAt: string): SwapRequest {
  return {
    id,
    type: SwapType.COVER,
    requesterId: 'R1-1',
    targetId: 'R1-2',
    dutyId: 'D017',
    dutyBackId: null,
    status: SwapStatus.PENDING_TARGET,
    createdAt,
    reason: '補休',
  };
}

describe('SwapListStore', () => {
  let currentStaffId: ReturnType<typeof signal<string | null>>;
  let execute: ReturnType<typeof vi.fn<ProcessSwapActionUseCase['execute']>>;
  let swaps$: ReplaySubject<readonly SwapRequest[]>;
  let duties$: ReplaySubject<readonly Duty[]>;

  function createStore(): SwapListStore {
    TestBed.configureTestingModule({
      providers: [
        SwapListStore,
        { provide: ProcessSwapActionUseCase, useValue: { execute } },
        {
          provide: SwapRepository,
          useValue: {
            getAll: () => [],
            getById: () => undefined,
            watchAll: () => swaps$.asObservable(),
            add: () => undefined,
            update: () => undefined,
          } satisfies SwapRepository,
        },
        {
          provide: DutyRepository,
          useValue: {
            getAll: () => [],
            watchAll: () => duties$.asObservable(),
            update: () => undefined,
            seedDuties: () => of(SEED_DUTIES),
          } satisfies DutyRepository,
        },
        {
          provide: StaffStore,
          useValue: {
            staff: signal(SEED_STAFF),
            nameOf: (id: string): string => SEED_STAFF.find((member) => member.id === id)?.name ?? id,
          },
        },
        { provide: CurrentUserStore, useValue: { staffId: currentStaffId.asReadonly() } },
      ],
    });
    return TestBed.inject(SwapListStore);
  }

  /** 建立 store、load，並讓申請與班表都發出資料（預設為種子資料）。 */
  function loadedStore(swaps: readonly SwapRequest[] = SEED_SWAPS): SwapListStore {
    const store = createStore();
    store.load();
    swaps$.next(swaps);
    duties$.next(SEED_DUTIES);
    return store;
  }

  function ids(store: SwapListStore): string[] {
    return store.items().map((item) => item.id);
  }

  function itemOf(store: SwapListStore, id: string) {
    const item = store.items().find((candidate) => candidate.id === id);
    if (item === undefined) {
      throw new Error(`清單沒有 ${id}`);
    }
    return item;
  }

  beforeEach(() => {
    currentStaffId = signal<string | null>(null);
    execute = vi.fn<ProcessSwapActionUseCase['execute']>();
    swaps$ = new ReplaySubject<readonly SwapRequest[]>(1);
    duties$ = new ReplaySubject<readonly Duty[]>(1);
  });

  describe('排序與篩選', () => {
    it('預設全部 12 筆，前三筆依序 SW11、SW10、SW12，最後一筆 SW06', () => {
      const store = loadedStore();

      const all = ids(store);
      expect(all).toHaveLength(12);
      expect(all.slice(0, 3)).toEqual(['SW11', 'SW10', 'SW12']);
      expect(all[all.length - 1]).toBe('SW06');
    });

    it('建立時間相同時編號大的在前', () => {
      const store = loadedStore([customSwap('SW20', '2026-12-07 10:00'), customSwap('SW21', '2026-12-07 10:00')]);

      expect(ids(store)).toEqual(['SW21', 'SW20']);
    });

    it('篩選待總醫師核准只剩 SW04、SW03、SW09（建立時間由新到舊）；setFilter(null) 回到 12 筆', () => {
      const store = loadedStore();

      store.setFilter(SwapStatus.PENDING_CHIEF);
      expect(ids(store)).toEqual(['SW04', 'SW03', 'SW09']);

      store.setFilter(null);
      expect(store.items()).toHaveLength(12);
    });
  });

  describe('清單項目內容', () => {
    it('SW02（互換）：欄位、換出班位與換回班位文字', () => {
      const store = loadedStore();

      const item = itemOf(store, 'SW02');

      expect(item.typeLabel).toBe('互換');
      expect(item.requesterName).toBe('住院醫師R1-2（虛構）');
      expect(item.targetName).toBe('住院醫師R2-1（虛構）');
      expect(item.dutyText).toBe('12/10（四）一線');
      expect(item.dutyBackText).toBe('12/19（六）一線');
      expect(item.status).toBe(SwapStatus.PENDING_TARGET);
      expect(item.statusLabel).toBe('待對方同意');
      expect(item.reason).toBe('家中有事');
      expect(item.createdAt).toBe('2026-12-02 15:46');
    });

    it('代班的 dutyBackText 為 null；班號不存在的 SW10 顯示「班號 D999 不存在」', () => {
      const store = loadedStore();

      expect(itemOf(store, 'SW03').dutyBackText).toBeNull();
      expect(itemOf(store, 'SW10').dutyText).toBe('班號 D999 不存在');
    });
  });

  describe('actions 與身分', () => {
    it('身分 CHIEF：SW03 的 actions 為 [核准, 拒絕]', () => {
      currentStaffId.set(CHIEF_ID);
      const store = loadedStore();

      expect(itemOf(store, 'SW03').actions).toEqual([SwapAction.APPROVE, SwapAction.REJECT]);
      expect(store.identityReady()).toBe(true);
    });

    it('身分 R2-1：SW02 的 actions 為 [同意, 拒絕]', () => {
      currentStaffId.set('R2-1');
      const store = loadedStore();

      expect(itemOf(store, 'SW02').actions).toEqual([SwapAction.AGREE, SwapAction.REJECT]);
    });

    it('身分 null：所有 actions 皆空，identityReady 為 false', () => {
      const store = loadedStore();

      expect(store.items().every((item) => item.actions.length === 0)).toBe(true);
      expect(store.identityReady()).toBe(false);
    });
  });

  describe('perform', () => {
    it('同意成功 → 以目前身分呼叫用例，feedback 為 SUCCESS「已同意 SW02」', () => {
      currentStaffId.set('R2-1');
      execute.mockReturnValue({ ok: true, swap: seed('SW02') });
      const store = loadedStore();

      store.perform('SW02', SwapAction.AGREE);

      expect(execute).toHaveBeenCalledTimes(1);
      expect(execute).toHaveBeenCalledWith('SW02', SwapAction.AGREE, 'R2-1');
      expect(store.feedback()).toEqual({
        swapId: 'SW02',
        kind: 'SUCCESS',
        title: '已同意 SW02',
        violations: [],
      });
    });

    it('核准成功 → 標題「已核准 SW02」', () => {
      currentStaffId.set(CHIEF_ID);
      execute.mockReturnValue({ ok: true, swap: seed('SW02') });
      const store = loadedStore();

      store.perform('SW02', SwapAction.APPROVE);

      expect(execute).toHaveBeenCalledWith('SW02', SwapAction.APPROVE, CHIEF_ID);
      expect(store.feedback()?.kind).toBe('SUCCESS');
      expect(store.feedback()?.title).toBe('已核准 SW02');
    });

    it('RULES（兩筆違規）→ ERROR、「無法核准 SW01，狀態維持待總醫師核准」、violations 長度 2', () => {
      currentStaffId.set(CHIEF_ID);
      execute.mockReturnValue({ ok: false, kind: 'RULES', violations: VIOLATIONS });
      const store = loadedStore();

      store.perform('SW01', SwapAction.APPROVE);

      const feedback = store.feedback();
      expect(feedback?.swapId).toBe('SW01');
      expect(feedback?.kind).toBe('ERROR');
      expect(feedback?.title).toBe('無法核准 SW01，狀態維持待總醫師核准');
      expect(feedback?.violations).toHaveLength(2);
    });

    it.each([
      [TransitionError.NOT_ALLOWED_ACTOR, 'SW02：目前身分不能執行這個操作'],
      [TransitionError.INVALID_STATE, 'SW02：這筆申請目前的狀態不能執行這個操作'],
    ])('TRANSITION／%s → ERROR「%s」', (error, title) => {
      currentStaffId.set('R1-1');
      execute.mockReturnValue({ ok: false, kind: 'TRANSITION', error });
      const store = loadedStore();

      store.perform('SW02', SwapAction.AGREE);

      expect(store.feedback()?.kind).toBe('ERROR');
      expect(store.feedback()?.title).toBe(title);
    });

    it('NOT_FOUND → ERROR「找不到申請 SW99」', () => {
      currentStaffId.set('R1-1');
      execute.mockReturnValue({ ok: false, kind: 'NOT_FOUND' });
      const store = loadedStore();

      store.perform('SW99', SwapAction.AGREE);

      expect(store.feedback()?.kind).toBe('ERROR');
      expect(store.feedback()?.title).toBe('找不到申請 SW99');
    });

    it('身分 null：不呼叫用例，feedback 維持 null', () => {
      const store = loadedStore();

      store.perform('SW02', SwapAction.AGREE);

      expect(execute).not.toHaveBeenCalled();
      expect(store.feedback()).toBeNull();
    });
  });

  describe('feedback 清除', () => {
    function storeWithFeedback(): SwapListStore {
      currentStaffId.set('R2-1');
      execute.mockReturnValue({ ok: true, swap: seed('SW02') });
      const store = loadedStore();
      TestBed.tick();
      store.perform('SW02', SwapAction.AGREE);
      expect(store.feedback()).not.toBeNull();
      return store;
    }

    it('換狀態篩選後為 null', () => {
      const store = storeWithFeedback();

      store.setFilter(SwapStatus.PENDING_CHIEF);

      expect(store.feedback()).toBeNull();
    });

    it('切換「只看待我處理」後為 null', () => {
      const store = storeWithFeedback();

      store.setOnlyMine(true);

      expect(store.feedback()).toBeNull();
    });

    it('切換身分後為 null（等 effect 執行後）', () => {
      const store = storeWithFeedback();

      currentStaffId.set(CHIEF_ID);
      TestBed.tick();

      expect(store.feedback()).toBeNull();
    });
  });

  describe('phase', () => {
    it('尚未發出資料為 loading、items 為空；只有申請發出仍為 loading；班表也發出後為 ready', () => {
      const store = createStore();
      store.load();
      expect(store.phase()).toBe('loading');
      expect(store.items()).toEqual([]);

      swaps$.next(SEED_SWAPS);
      expect(store.phase()).toBe('loading');

      duties$.next(SEED_DUTIES);
      expect(store.phase()).toBe('ready');
      expect(store.items()).toHaveLength(12);
    });
  });

  describe('只看待我處理', () => {
    it('身分 R1-1 → 只剩 SW10、SW12', () => {
      currentStaffId.set('R1-1');
      const store = loadedStore();

      store.setOnlyMine(true);

      expect(ids(store)).toEqual(['SW10', 'SW12']);
    });

    it('身分 R1-2 → 只剩 SW01（自己申請的 SW02、SW09、SW12 不算）', () => {
      currentStaffId.set('R1-2');
      const store = loadedStore();

      store.setOnlyMine(true);

      expect(ids(store)).toEqual(['SW01']);
    });

    it('身分 CHIEF → SW04、SW03、SW09；再篩選待對方同意 → 空', () => {
      currentStaffId.set(CHIEF_ID);
      const store = loadedStore();

      store.setOnlyMine(true);
      expect(ids(store)).toEqual(['SW04', 'SW03', 'SW09']);

      store.setFilter(SwapStatus.PENDING_TARGET);
      expect(store.items()).toEqual([]);
    });

    it('身分 null → 空', () => {
      const store = loadedStore();

      store.setOnlyMine(true);

      expect(store.items()).toEqual([]);
    });
  });
});
