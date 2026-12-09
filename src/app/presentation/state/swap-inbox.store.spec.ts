import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import { SwapRequest } from '../../domain/entities/swap-request.entity';
import { SwapRepository } from '../../domain/repositories/swap.repository';
import { CHIEF_ID } from '../../domain/value-objects/chief.vo';
import { SwapStatus } from '../../domain/value-objects/swap-status.vo';
import { SEED_SWAPS } from '../../testing/seed-fixtures';
import { CurrentUserStore } from './current-user.store';
import { SwapInboxStore } from './swap-inbox.store';

describe('SwapInboxStore', () => {
  let currentStaffId: ReturnType<typeof signal<string | null>>;
  let swaps$: BehaviorSubject<readonly SwapRequest[]>;

  function createStore(): SwapInboxStore {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: SwapRepository,
          useValue: {
            getAll: () => swaps$.value,
            getById: (id: string) => swaps$.value.find((swap) => swap.id === id),
            watchAll: () => swaps$.asObservable(),
            add: () => undefined,
            update: () => undefined,
          } satisfies SwapRepository,
        },
        { provide: CurrentUserStore, useValue: { staffId: currentStaffId.asReadonly() } },
      ],
    });
    const store = TestBed.inject(SwapInboxStore);
    store.load();
    return store;
  }

  beforeEach(() => {
    currentStaffId = signal<string | null>(null);
    swaps$ = new BehaviorSubject<readonly SwapRequest[]>(SEED_SWAPS);
  });

  describe('pendingCount（種子資料）', () => {
    it.each([
      ['R1-1', 2],
      ['R1-2', 1],
      ['R2-1', 1],
      ['R3-1', 1],
      ['R2-2', 0],
      [CHIEF_ID, 3],
      [null, 0],
    ])('身分 %s → %s', (staffId, expected) => {
      currentStaffId.set(staffId);
      const store = createStore();

      expect(store.pendingCount()).toBe(expected);
    });
  });

  describe('隨狀態與身分更新', () => {
    it('R2-1 同意 SW02 後（申請變待總醫師核准）：R2-1 → 0、CHIEF → 4', () => {
      currentStaffId.set('R2-1');
      const store = createStore();
      expect(store.pendingCount()).toBe(1);

      swaps$.next(
        SEED_SWAPS.map((swap) => (swap.id === 'SW02' ? { ...swap, status: SwapStatus.PENDING_CHIEF } : swap)),
      );
      expect(store.pendingCount()).toBe(0);

      currentStaffId.set(CHIEF_ID);
      expect(store.pendingCount()).toBe(4);
    });

    it('切換身分後數字跟著變', () => {
      currentStaffId.set('R1-1');
      const store = createStore();
      expect(store.pendingCount()).toBe(2);

      currentStaffId.set('R2-2');
      expect(store.pendingCount()).toBe(0);

      currentStaffId.set(null);
      expect(store.pendingCount()).toBe(0);
    });
  });
});
