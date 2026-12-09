import { TestBed } from '@angular/core/testing';
import { Subject, of } from 'rxjs';
import { ListStaffUseCase } from '../../application/use-cases/list-staff.use-case';
import { Duty } from '../../domain/entities/duty.entity';
import { Staff } from '../../domain/entities/staff.entity';
import { DutyRepository } from '../../domain/repositories/duty.repository';
import { applySwap } from '../../domain/swap/apply-swap';
import { Line } from '../../domain/value-objects/line.vo';
import { LoggerService } from '../../infrastructure/services/logger.service';
import { SEED_DUTIES, SEED_STAFF, SEED_SWAPS } from '../../testing/seed-fixtures';
import { StatisticsRowView, StatisticsStore } from './statistics.store';

function duty(dutyId: string, date: string, staffId: string, line: Line = Line.FIRST): Duty {
  return { dutyId, date, line, staffId };
}

/** 同一位醫師在 2026-12 的指定日期各一個一線班位。 */
function dutiesOn(staffId: string, days: readonly number[], idPrefix: string): Duty[] {
  return days.map((day, index) => duty(`${idPrefix}${index + 1}`, `2026-12-${String(day).padStart(2, '0')}`, staffId));
}

describe('StatisticsStore', () => {
  let staffSubjects: Subject<readonly Staff[]>[];
  let dutySubjects: Subject<readonly Duty[]>[];
  let logger: { error: ReturnType<typeof vi.fn> };

  function createStore(): StatisticsStore {
    TestBed.configureTestingModule({
      providers: [
        StatisticsStore,
        {
          provide: ListStaffUseCase,
          useValue: {
            execute: () => {
              const subject = new Subject<readonly Staff[]>();
              staffSubjects.push(subject);
              return subject;
            },
          },
        },
        {
          provide: DutyRepository,
          useValue: {
            getAll: () => [],
            watchAll: () => {
              const subject = new Subject<readonly Duty[]>();
              dutySubjects.push(subject);
              return subject;
            },
            update: () => undefined,
            seedDuties: () => of(SEED_DUTIES),
          } satisfies DutyRepository,
        },
        { provide: LoggerService, useValue: logger },
      ],
    });
    return TestBed.inject(StatisticsStore);
  }

  /** 推送給最近一次 load() 建立的來源。 */
  function pushStaff(staff: readonly Staff[]): void {
    staffSubjects[staffSubjects.length - 1].next(staff);
  }

  function pushDuties(duties: readonly Duty[]): void {
    dutySubjects[dutySubjects.length - 1].next(duties);
  }

  function loadedStore(staff: readonly Staff[], duties: readonly Duty[]): StatisticsStore {
    const store = createStore();
    store.load();
    pushStaff(staff);
    pushDuties(duties);
    return store;
  }

  function rowOf(store: StatisticsStore, staffId: string): StatisticsRowView {
    const row = store.rows().find((candidate) => candidate.staffId === staffId);
    if (row === undefined) {
      throw new Error(`找不到醫師 ${staffId} 的統計列`);
    }
    return row;
  }

  beforeEach(() => {
    staffSubjects = [];
    dutySubjects = [];
    logger = { error: vi.fn() };
  });

  describe('載入狀態', () => {
    it('只推送醫師清單、班表尚未推送 → status 仍為 loading', () => {
      const store = createStore();

      store.load();
      pushStaff(SEED_STAFF);

      expect(store.status()).toBe('loading');
    });

    it('班表來源 error → status 為 error 並記錄；再呼叫 load() 並推送資料 → ready', () => {
      const store = createStore();
      store.load();
      pushStaff(SEED_STAFF);
      dutySubjects[0].error(new Error('boom'));

      expect(store.status()).toBe('error');
      expect(logger.error).toHaveBeenCalled();

      store.load();
      expect(store.status()).toBe('loading');
      pushStaff(SEED_STAFF);
      pushDuties(SEED_DUTIES);

      expect(store.status()).toBe('ready');
      expect(store.totalDuties()).toBe(62);
    });
  });

  describe('種子資料', () => {
    it('load 後 status 為 ready、averageText 為 7.75、totalDuties 為 62', () => {
      const store = loadedStore(SEED_STAFF, SEED_DUTIES);

      expect(store.status()).toBe('ready');
      expect(store.averageText()).toBe('7.75');
      expect(store.totalDuties()).toBe(62);
    });

    it('R1-2 的 diffText 為 +0.25、R1-1 為 -0.75', () => {
      const store = loadedStore(SEED_STAFF, SEED_DUTIES);

      expect(rowOf(store, 'R1-2').diffText).toBe('+0.25');
      expect(rowOf(store, 'R1-1').diffText).toBe('-0.75');
    });

    it('R2-2 的 flagTexts 為 [連續值班 12/14、12/15]；R1-2 的 flagTexts 為空陣列', () => {
      const store = loadedStore(SEED_STAFF, SEED_DUTIES);

      expect(rowOf(store, 'R2-2').flagTexts).toEqual(['連續值班 12/14、12/15']);
      expect(rowOf(store, 'R1-2').flagTexts).toEqual([]);
    });
  });

  describe('標示文字', () => {
    it('同一天兩班 → 連續值班 12/10 同一天兩班', () => {
      const duties = [duty('X1', '2026-12-10', 'R1-1', Line.FIRST), duty('X2', '2026-12-10', 'R1-1', Line.SECOND)];

      const store = loadedStore(SEED_STAFF, duties);

      expect(rowOf(store, 'R1-1').flagTexts).toEqual(['連續值班 12/10 同一天兩班']);
    });

    it('連續三天 → 逐組列出，不合併成區間', () => {
      const store = loadedStore(SEED_STAFF, dutiesOn('R1-1', [14, 15, 16], 'X'));

      expect(rowOf(store, 'R1-1').flagTexts).toEqual(['連續值班 12/14、12/15；12/15、12/16']);
    });

    it('9 班（不連續）→ 含 超過 8 班', () => {
      const store = loadedStore(SEED_STAFF, dutiesOn('R1-1', [1, 3, 5, 7, 9, 11, 13, 15, 17], 'X'));

      expect(rowOf(store, 'R1-1').totalCount).toBe(9);
      expect(rowOf(store, 'R1-1').flagTexts).toEqual(['超過 8 班']);
    });

    it('9 班且有連班 → 順序固定為 超過 8 班、連續值班', () => {
      const store = loadedStore(SEED_STAFF, dutiesOn('R1-1', [1, 3, 5, 7, 9, 11, 13, 15, 16], 'X'));

      expect(rowOf(store, 'R1-1').flagTexts).toEqual(['超過 8 班', '連續值班 12/15、12/16']);
    });
  });

  describe('與平均差距', () => {
    it('平均與個人相等 → diffText 為 0.00（不是 -0.00）', () => {
      const staff = [SEED_STAFF[0], SEED_STAFF[2]];
      const duties = [...dutiesOn('R1-1', [1, 3, 5, 7], 'A'), ...dutiesOn('R2-1', [2, 4, 6, 8], 'B')];

      const store = loadedStore(staff, duties);

      expect(store.averageText()).toBe('4.00');
      expect(rowOf(store, 'R1-1').diffText).toBe('0.00');
      expect(rowOf(store, 'R2-1').diffText).toBe('0.00');
    });
  });

  describe('班表變動', () => {
    it('推送套用 SW02 後的班表 → R1-2 假日班數變 1、R2-1 變 3，其餘列不變', () => {
      const store = loadedStore(SEED_STAFF, SEED_DUTIES);
      const before = new Map(store.rows().map((row) => [row.staffId, row]));
      expect(before.get('R1-2')?.holidayCount).toBe(0);
      expect(before.get('R2-1')?.holidayCount).toBe(4);

      const sw02 = SEED_SWAPS.find((swap) => swap.id === 'SW02');
      if (sw02 === undefined) {
        throw new Error('種子資料缺少 SW02');
      }
      pushDuties(applySwap(SEED_DUTIES, sw02).duties);

      expect(rowOf(store, 'R1-2').holidayCount).toBe(1);
      expect(rowOf(store, 'R2-1').holidayCount).toBe(3);
      for (const row of store.rows()) {
        expect(row.totalCount).toBe(before.get(row.staffId)?.totalCount);
        if (row.staffId !== 'R1-2' && row.staffId !== 'R2-1') {
          expect(row.holidayCount).toBe(before.get(row.staffId)?.holidayCount);
        }
      }
    });
  });
});
