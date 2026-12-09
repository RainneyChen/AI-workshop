import { TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';
import { AuditEntry } from '../../domain/entities/audit-entry.entity';
import { Duty } from '../../domain/entities/duty.entity';
import { Staff } from '../../domain/entities/staff.entity';
import { AuditAction } from '../../domain/value-objects/audit-action.vo';
import { Line } from '../../domain/value-objects/line.vo';
import { SwapStatus } from '../../domain/value-objects/swap-status.vo';
import { SeedData } from '../seed/seed.dto';
import { SeedDataLoader } from '../seed/seed-data.loader';
import { ScheduleDataStore } from './schedule-data.store';

const KEY = 'dutyswap.v1';

const STAFF: readonly Staff[] = [{ id: 'R1-1', name: '醫師甲', level: 'R1', line: Line.FIRST }];
const DUTIES: readonly Duty[] = [{ dutyId: 'D001', date: '2026-12-01', line: Line.FIRST, staffId: 'R1-1' }];
const SEED: SeedData = { staff: STAFF, duties: DUTIES, swaps: [] };

const SAVED_DUTIES: readonly Duty[] = [{ dutyId: 'D777', date: '2026-12-09', line: Line.SECOND, staffId: 'R1-1' }];

describe('ScheduleDataStore', () => {
  let load: ReturnType<typeof vi.fn<() => Observable<SeedData>>>;

  function createStore(): ScheduleDataStore {
    load = vi.fn(() => of(SEED));
    TestBed.configureTestingModule({ providers: [{ provide: SeedDataLoader, useValue: { load } }] });
    return TestBed.inject(ScheduleDataStore);
  }

  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('沒有 localStorage 資料 → 讀種子並寫入 localStorage', () => {
    const store = createStore();

    store.initialize().subscribe();
    TestBed.tick();

    expect(load).toHaveBeenCalledTimes(1);
    expect(store.duties()).toEqual(DUTIES);
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    expect(saved.version).toBe(1);
    expect(saved.duties).toEqual(DUTIES);
    expect(saved.staff).toEqual(STAFF);
  });

  it('已有有效資料 → 不呼叫 SeedDataLoader，signal 還原為儲存內容', () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 1, staff: STAFF, duties: SAVED_DUTIES, swaps: [], audit: [] }));
    const store = createStore();

    store.initialize().subscribe();

    expect(load).not.toHaveBeenCalled();
    expect(store.duties()).toEqual(SAVED_DUTIES);
    expect(store.staff()).toEqual(STAFF);
  });

  it('內容不是合法 JSON → 改讀種子', () => {
    localStorage.setItem(KEY, '{not json');
    const store = createStore();

    store.initialize().subscribe();

    expect(load).toHaveBeenCalledTimes(1);
    expect(store.duties()).toEqual(DUTIES);
  });

  it('version 不是 1 → 改讀種子', () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 2, staff: STAFF, duties: SAVED_DUTIES, swaps: [], audit: [] }));
    const store = createStore();

    store.initialize().subscribe();

    expect(load).toHaveBeenCalledTimes(1);
    expect(store.duties()).toEqual(DUTIES);
  });

  it('初始化後修改 duties，下一輪 effect 會寫回 localStorage', () => {
    const store = createStore();
    store.initialize().subscribe();
    TestBed.tick();

    store.duties.set(SAVED_DUTIES);
    TestBed.tick();

    expect(JSON.parse(localStorage.getItem(KEY) ?? 'null').duties).toEqual(SAVED_DUTIES);
  });

  it('修改 duties 後 reset() → 回到種子內容並覆寫 localStorage', () => {
    const store = createStore();
    store.initialize().subscribe();
    store.duties.set(SAVED_DUTIES);
    TestBed.tick();

    store.reset().subscribe();
    TestBed.tick();

    expect(store.duties()).toEqual(DUTIES);
    expect(JSON.parse(localStorage.getItem(KEY) ?? 'null').duties).toEqual(DUTIES);
  });

  it('寫入一筆異動紀錄後 reset() → audit() 為空、localStorage 的 audit 為空陣列', () => {
    const entry: AuditEntry = {
      at: '2026-12-07 10:00',
      actorId: 'R1-1',
      swapId: 'SW13',
      action: AuditAction.CREATE,
      before: null,
      after: SwapStatus.PENDING_TARGET,
      dutyChanges: [],
    };
    const store = createStore();
    store.initialize().subscribe();
    store.audit.set([entry]);
    TestBed.tick();
    expect(JSON.parse(localStorage.getItem(KEY) ?? 'null').audit).toEqual([entry]);

    store.reset().subscribe();
    TestBed.tick();

    expect(store.audit()).toEqual([]);
    expect(JSON.parse(localStorage.getItem(KEY) ?? 'null').audit).toEqual([]);
  });
});
