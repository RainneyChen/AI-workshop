import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, Subject } from 'rxjs';
import { GetDutySummaryUseCase } from '../../application/use-cases/get-duty-summary.use-case';
import { GetMonthRosterUseCase } from '../../application/use-cases/get-month-roster.use-case';
import { ListStaffUseCase } from '../../application/use-cases/list-staff.use-case';
import { DutySummary } from '../../domain/entities/duty-summary.entity';
import { MonthRoster, RosterDay } from '../../domain/entities/roster-day.entity';
import { Staff } from '../../domain/entities/staff.entity';
import { AppError, ErrorCategory } from '../../domain/errors/app-error.error';
import { DayOfWeek } from '../../domain/value-objects/day-of-week.vo';
import { Line } from '../../domain/value-objects/line.vo';
import { CurrentUserStore } from './current-user.store';
import { RosterStore } from './roster.store';

const WEEKDAYS: readonly DayOfWeek[] = [
  DayOfWeek.SUNDAY,
  DayOfWeek.MONDAY,
  DayOfWeek.TUESDAY,
  DayOfWeek.WEDNESDAY,
  DayOfWeek.THURSDAY,
  DayOfWeek.FRIDAY,
  DayOfWeek.SATURDAY,
];

const STAFF: readonly Staff[] = [
  { id: 'R1-1', name: '住院醫師R1-1（虛構）', level: 'R1', line: Line.FIRST },
  { id: 'R1-2', name: '住院醫師R1-2（虛構）', level: 'R1', line: Line.FIRST },
];

function buildRoster(): MonthRoster {
  const days: RosterDay[] = Array.from({ length: 31 }, (_, i) => {
    const day = i + 1;
    return {
      date: `2026-12-${String(day).padStart(2, '0')}`,
      dayOfWeek: WEEKDAYS[new Date(Date.UTC(2026, 11, day)).getUTCDay()],
      holiday: false,
      holidayName: null,
      duties: {},
    };
  });
  return { month: '2026-12', days };
}

function summaryOf(staffId: string): DutySummary {
  return { staffId, staffName: `name-${staffId}`, totalCount: 7, holidayCount: 2 };
}

describe('RosterStore', () => {
  let staff$: Subject<readonly Staff[]>;
  let roster$: Subject<MonthRoster>;
  let summary$ByStaffId: Record<string, Subject<DutySummary>>;
  let currentStaffId: ReturnType<typeof signal<string | null>>;

  function createStore(): RosterStore {
    TestBed.configureTestingModule({
      providers: [
        { provide: ListStaffUseCase, useValue: { execute: (): Observable<readonly Staff[]> => staff$ } },
        { provide: GetMonthRosterUseCase, useValue: { execute: (): Observable<MonthRoster> => roster$ } },
        {
          provide: GetDutySummaryUseCase,
          useValue: { execute: (staffId: string): Observable<DutySummary> => summary$ByStaffId[staffId] },
        },
        {
          provide: CurrentUserStore,
          useValue: { staffId: currentStaffId.asReadonly(), setKnownStaffIds: (): void => undefined },
        },
      ],
    });
    return TestBed.inject(RosterStore);
  }

  beforeEach(() => {
    staff$ = new Subject<readonly Staff[]>();
    roster$ = new Subject<MonthRoster>();
    summary$ByStaffId = { 'R1-1': new Subject<DutySummary>(), 'R1-2': new Subject<DutySummary>() };
    currentStaffId = signal<string | null>(null);
  });

  it('load 成功 → status 為 ready，weeks 有 5 週', () => {
    const store = createStore();
    store.load();
    staff$.next(STAFF);
    staff$.complete();
    roster$.next(buildRoster());
    roster$.complete();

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

  it('快速切換 R1-1 再 R1-2，R1-2 先回、R1-1 後回 → 最終 summary 為 R1-2', () => {
    const store = createStore();
    store.selectViewer('R1-1');
    TestBed.tick();
    store.selectViewer('R1-2');
    TestBed.tick();

    summary$ByStaffId['R1-2'].next(summaryOf('R1-2'));
    summary$ByStaffId['R1-1'].next(summaryOf('R1-1'));

    expect(store.summary()?.staffId).toBe('R1-2');
  });

  it('selectViewer(null) → summary 為 null', () => {
    const store = createStore();
    store.selectViewer('R1-1');
    TestBed.tick();
    summary$ByStaffId['R1-1'].next(summaryOf('R1-1'));
    expect(store.summary()?.staffId).toBe('R1-1');

    store.selectViewer(null);
    TestBed.tick();

    expect(store.summary()).toBeNull();
  });
});
