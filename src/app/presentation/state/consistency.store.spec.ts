import { TestBed } from '@angular/core/testing';
import { Subject, defer } from 'rxjs';
import { AuditEntry } from '../../domain/entities/audit-entry.entity';
import { Duty } from '../../domain/entities/duty.entity';
import { Staff } from '../../domain/entities/staff.entity';
import { SwapRequest } from '../../domain/entities/swap-request.entity';
import { AuditLogRepository } from '../../domain/repositories/audit-log.repository';
import { DutyRepository } from '../../domain/repositories/duty.repository';
import { StaffRepository } from '../../domain/repositories/staff.repository';
import { SwapRepository } from '../../domain/repositories/swap.repository';
import { applySwap } from '../../domain/swap/apply-swap';
import { AuditAction } from '../../domain/value-objects/audit-action.vo';
import { CHIEF_ID } from '../../domain/value-objects/chief.vo';
import { SwapStatus } from '../../domain/value-objects/swap-status.vo';
import { LoggerService } from '../../infrastructure/services/logger.service';
import { SEED_DUTIES, SEED_STAFF, SEED_SWAPS } from '../../testing/seed-fixtures';
import { ConsistencyIssueView, ConsistencyStore } from './consistency.store';

/** 每次訂閱建立一個 Subject，方便計算訂閱次數、重試時重新推送。 */
class Feed<T> {
  readonly subjects: Subject<T>[] = [];

  readonly source$ = defer(() => {
    const subject = new Subject<T>();
    this.subjects.push(subject);
    return subject;
  });

  get subscriptions(): number {
    return this.subjects.length;
  }

  get latest(): Subject<T> {
    return this.subjects[this.subjects.length - 1];
  }

  push(value: T): void {
    this.latest.next(value);
  }
}

function seedSwap(id: string): SwapRequest {
  const swap = SEED_SWAPS.find((candidate) => candidate.id === id);
  if (swap === undefined) {
    throw new Error(`種子資料沒有 ${id}`);
  }
  return swap;
}

function withStatus(swaps: readonly SwapRequest[], status: SwapStatus, ids?: readonly string[]): SwapRequest[] {
  return swaps.map((swap) => (ids === undefined || ids.includes(swap.id) ? { ...swap, status } : swap));
}

function approveEntry(swapId: string): AuditEntry {
  return {
    at: '2026-12-06 10:00',
    actorId: CHIEF_ID,
    swapId,
    action: AuditAction.APPROVE,
    before: SwapStatus.PENDING_CHIEF,
    after: SwapStatus.APPROVED,
    dutyChanges: [],
  };
}

describe('ConsistencyStore', () => {
  let staff: Feed<readonly Staff[]>;
  let duties: Feed<readonly Duty[]>;
  let swaps: Feed<readonly SwapRequest[]>;
  let audit: Feed<readonly AuditEntry[]>;
  let seedDuties: Feed<readonly Duty[]>;
  let logger: { error: ReturnType<typeof vi.fn> };

  function createStore(): ConsistencyStore {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: StaffRepository,
          useValue: { list: () => staff.source$, getAll: () => SEED_STAFF } satisfies StaffRepository,
        },
        {
          provide: DutyRepository,
          useValue: {
            getAll: () => [],
            watchAll: () => duties.source$,
            update: () => undefined,
            seedDuties: () => seedDuties.source$,
          } satisfies DutyRepository,
        },
        {
          provide: SwapRepository,
          useValue: {
            getAll: () => [],
            getById: () => undefined,
            watchAll: () => swaps.source$,
            add: () => undefined,
            update: () => undefined,
          } satisfies SwapRepository,
        },
        {
          provide: AuditLogRepository,
          useValue: { add: () => undefined, watchAll: () => audit.source$ } satisfies AuditLogRepository,
        },
        { provide: LoggerService, useValue: logger },
      ],
    });
    return TestBed.inject(ConsistencyStore);
  }

  /** 推送種子資料給最近一次訂閱的五個資料流（異動紀錄為空）。 */
  function pushSeed(): void {
    staff.push(SEED_STAFF);
    duties.push(SEED_DUTIES);
    swaps.push(SEED_SWAPS);
    audit.push([]);
    seedDuties.push(SEED_DUTIES);
  }

  function loadedStore(): ConsistencyStore {
    const store = createStore();
    store.load();
    pushSeed();
    return store;
  }

  function issuesOf(store: ConsistencyStore, swapId: string): readonly ConsistencyIssueView[] {
    return store.issues().filter((issue) => issue.swapId === swapId);
  }

  beforeEach(() => {
    staff = new Feed();
    duties = new Feed();
    swaps = new Feed();
    audit = new Feed();
    seedDuties = new Feed();
    logger = { error: vi.fn() };
  });

  describe('載入狀態與種子資料', () => {
    it('seedDuties 尚未發出時 status 仍為 loading、導覽列只顯示「一致性檢查」', () => {
      const store = createStore();
      store.load();
      staff.push(SEED_STAFF);
      duties.push(SEED_DUTIES);
      swaps.push(SEED_SWAPS);
      audit.push([]);

      expect(store.status()).toBe('loading');
      expect(store.navLabel()).toBe('一致性檢查');
      expect(store.navAriaLabel()).toBe('一致性檢查');
    });

    it('load() 前導覽列為「一致性檢查」；load() 後 ready，13 筆問題、涉及 8 筆申請，導覽列含數量', () => {
      const store = createStore();
      expect(store.navLabel()).toBe('一致性檢查');

      store.load();
      pushSeed();

      expect(store.status()).toBe('ready');
      expect(store.issueCount()).toBe(13);
      expect(store.affectedSwapCount()).toBe(8);
      expect(store.navLabel()).toBe('一致性檢查（13）');
      expect(store.navAriaLabel()).toBe('一致性檢查，13 筆問題');
    });

    it('第一筆為 SW01 的連續值班，帶狀態文字與 12/9、12/10', () => {
      const store = loadedStore();

      const first = store.issues()[0];

      expect(first.swapId).toBe('SW01');
      expect(first.typeLabel).toBe('連續值班');
      expect(first.statusLabel).toBe('待對方同意');
      expect(first.dateTexts).toEqual(['12/9', '12/10']);
    });
  });

  describe('資料流變動時重算', () => {
    it('推送 SW01 改為已拒絕的申請清單 → 11 筆、涉及 7 筆申請', () => {
      const store = loadedStore();

      swaps.push(withStatus(SEED_SWAPS, SwapStatus.REJECTED, ['SW01']));

      expect(store.issueCount()).toBe(11);
      expect(store.affectedSwapCount()).toBe(7);
      expect(issuesOf(store, 'SW01')).toEqual([]);
    });

    it('推送套用 SW08 後的目前班表（種子班表不變）→ 13 筆、涉及 9 筆申請，SW08 仍在，SW01 為班位持有人不符', () => {
      const store = loadedStore();

      duties.push(applySwap(SEED_DUTIES, seedSwap('SW08')).duties);

      expect(store.issueCount()).toBe(13);
      expect(store.affectedSwapCount()).toBe(9);
      expect(issuesOf(store, 'SW08')).toHaveLength(1);
      expect(issuesOf(store, 'SW01').map((issue) => issue.typeLabel)).toEqual(['班位持有人不符']);
    });

    it('全部申請都已拒絕 → 0 筆，導覽列與 aria-label 都只有「一致性檢查」', () => {
      const store = loadedStore();

      swaps.push(withStatus(SEED_SWAPS, SwapStatus.REJECTED));

      expect(store.issueCount()).toBe(0);
      expect(store.affectedSwapCount()).toBe(0);
      expect(store.navLabel()).toBe('一致性檢查');
      expect(store.navAriaLabel()).toBe('一致性檢查');
    });

    it('推送含 SW08 核准紀錄的異動紀錄 → SW08 不再出現、共 12 筆', () => {
      const store = loadedStore();

      audit.push([approveEntry('SW08')]);

      expect(issuesOf(store, 'SW08')).toEqual([]);
      expect(store.issueCount()).toBe(12);
    });
  });

  describe('訂閱與錯誤', () => {
    it('load() 呼叫兩次，五個資料流各只被訂閱一次', () => {
      const store = createStore();

      store.load();
      store.load();

      expect(staff.subscriptions).toBe(1);
      expect(duties.subscriptions).toBe(1);
      expect(swaps.subscriptions).toBe(1);
      expect(audit.subscriptions).toBe(1);
      expect(seedDuties.subscriptions).toBe(1);
    });

    it('seedDuties error → status 為 error、導覽列只有「一致性檢查」；再 load() 重新訂閱，推送資料後 ready、13 筆', () => {
      const store = createStore();
      store.load();
      staff.push(SEED_STAFF);
      duties.push(SEED_DUTIES);
      swaps.push(SEED_SWAPS);
      audit.push([]);

      seedDuties.latest.error(new Error('讀取種子班表失敗'));

      expect(store.status()).toBe('error');
      expect(store.navLabel()).toBe('一致性檢查');
      expect(store.navAriaLabel()).toBe('一致性檢查');
      expect(logger.error).toHaveBeenCalled();

      store.load();

      expect(seedDuties.subscriptions).toBe(2);
      expect(store.status()).toBe('loading');
      pushSeed();
      expect(store.status()).toBe('ready');
      expect(store.issueCount()).toBe(13);
    });
  });
});
