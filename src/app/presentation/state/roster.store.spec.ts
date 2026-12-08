import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, Subject } from 'rxjs';
import { ListStaffUseCase } from '../../application/use-cases/list-staff.use-case';
import { WatchMonthRosterUseCase } from '../../application/use-cases/watch-month-roster.use-case';
import { Duty } from '../../domain/entities/duty.entity';
import { buildMonthRoster } from '../../domain/entities/month-roster.builder';
import { MonthRoster } from '../../domain/entities/roster-day.entity';
import { Staff } from '../../domain/entities/staff.entity';
import { AppError, ErrorCategory } from '../../domain/errors/app-error.error';
import { Line } from '../../domain/value-objects/line.vo';
import { CurrentUserStore } from './current-user.store';
import { RosterStore } from './roster.store';

const STAFF: readonly Staff[] = [
  { id: 'R1-1', name: '住院醫師R1-1（虛構）', level: 'R1', line: Line.FIRST },
  { id: 'R1-2', name: '住院醫師R1-2（虛構）', level: 'R1', line: Line.FIRST },
];

/** R1-1 有 3 個班位，其中 12/5（週六）是假日；R1-2 有 1 個。 */
const DUTIES: readonly Duty[] = [
  { dutyId: 'D1', date: '2026-12-01', line: Line.FIRST, staffId: 'R1-1' },
  { dutyId: 'D2', date: '2026-12-05', line: Line.FIRST, staffId: 'R1-1' },
  { dutyId: 'D3', date: '2026-12-10', line: Line.FIRST, staffId: 'R1-1' },
  { dutyId: 'D4', date: '2026-12-02', line: Line.FIRST, staffId: 'R1-2' },
];

function rosterOf(duties: readonly Duty[]): MonthRoster {
  return buildMonthRoster('2026-12', duties, STAFF);
}

describe('RosterStore', () => {
  let staff$: Subject<readonly Staff[]>;
  let roster$: Subject<MonthRoster>;
  let currentStaffId: ReturnType<typeof signal<string | null>>;

  function createStore(): RosterStore {
    TestBed.configureTestingModule({
      providers: [
        { provide: ListStaffUseCase, useValue: { execute: (): Observable<readonly Staff[]> => staff$ } },
        { provide: WatchMonthRosterUseCase, useValue: { execute: (): Observable<MonthRoster> => roster$ } },
        {
          provide: CurrentUserStore,
          useValue: { staffId: currentStaffId.asReadonly(), setKnownStaffIds: (): void => undefined },
        },
      ],
    });
    return TestBed.inject(RosterStore);
  }

  function loadedStore(): RosterStore {
    const store = createStore();
    store.load();
    staff$.next(STAFF);
    roster$.next(rosterOf(DUTIES));
    return store;
  }

  beforeEach(() => {
    staff$ = new Subject<readonly Staff[]>();
    roster$ = new Subject<MonthRoster>();
    currentStaffId = signal<string | null>(null);
  });

  it('load 成功 → status 為 ready，weeks 有 5 週', () => {
    const store = loadedStore();

    expect(store.status()).toBe('ready');
    expect(store.weeks()).toHaveLength(5);
  });

  it('load 失敗 → status 為 error，error().userMessage 有值', () => {
    const store = createStore();
    store.load();
    roster$.error(new AppError(ErrorCategory.Server, '伺服器暫時無法使用'));

    expect(store.status()).toBe('error');
    expect(store.error()?.userMessage).toBe('伺服器暫時無法使用');
  });

  it('目前身分為 R1-1 時 setOnlyMine(true) → effectiveStaffId 為 R1-1', () => {
    currentStaffId.set('R1-1');
    const store = createStore();
    store.setOnlyMine(true);

    expect(store.onlyMine()).toBe(true);
    expect(store.effectiveStaffId()).toBe('R1-1');
  });

  it('目前身分為 null 時 setOnlyMine(true) 被忽略，onlyMine 仍為 false', () => {
    const store = createStore();
    store.setOnlyMine(true);

    expect(store.onlyMine()).toBe(false);
  });

  it('selectViewer(R1-1) → summary 為總 3、假日 1', () => {
    const store = loadedStore();
    store.selectViewer('R1-1');

    expect(store.summary()).toEqual({
      staffId: 'R1-1',
      staffName: '住院醫師R1-1（虛構）',
      totalCount: 3,
      holidayCount: 1,
    });
  });

  it('watchMonthRoster 再推送少一個班位的班表 → summary 總班數減 1', () => {
    const store = loadedStore();
    store.selectViewer('R1-1');
    expect(store.summary()?.totalCount).toBe(3);

    roster$.next(rosterOf(DUTIES.filter((d) => d.dutyId !== 'D3')));

    expect(store.summary()?.totalCount).toBe(2);
    expect(store.summary()?.holidayCount).toBe(1);
  });

  it('身分為 CHIEF 並 setOnlyMine(true) → effectiveStaffId 為 CHIEF，summary 為「總醫師（CHIEF）」0 / 0', () => {
    currentStaffId.set('CHIEF');
    const store = loadedStore();
    store.setOnlyMine(true);

    expect(store.onlyMine()).toBe(true);
    expect(store.effectiveStaffId()).toBe('CHIEF');
    expect(store.summary()).toEqual({
      staffId: 'CHIEF',
      staffName: '總醫師（CHIEF）',
      totalCount: 0,
      holidayCount: 0,
    });
  });

  it('身分為 CHIEF 時 selectViewer(R1-1) 且未開「只看我的班」→ summary 為 R1-1 的統計', () => {
    currentStaffId.set('CHIEF');
    const store = loadedStore();
    store.selectViewer('R1-1');

    expect(store.summary()).toEqual({
      staffId: 'R1-1',
      staffName: '住院醫師R1-1（虛構）',
      totalCount: 3,
      holidayCount: 1,
    });
  });

  it('不在醫師清單且非 CHIEF 的 id → summary 為 null', () => {
    const store = loadedStore();
    store.selectViewer('X-9');

    expect(store.summary()).toBeNull();
  });

  it('selectViewer(null) 且 onlyMine 為 false → summary 為 null（即使目前身分為 CHIEF）', () => {
    currentStaffId.set('CHIEF');
    const store = loadedStore();
    store.selectViewer('R1-1');
    expect(store.summary()?.staffId).toBe('R1-1');

    store.selectViewer(null);

    expect(store.onlyMine()).toBe(false);
    expect(store.summary()).toBeNull();
  });

  it('selectViewer(null) → summary 為 null', () => {
    const store = loadedStore();
    store.selectViewer('R1-1');
    expect(store.summary()?.staffId).toBe('R1-1');

    store.selectViewer(null);

    expect(store.summary()).toBeNull();
  });
});
