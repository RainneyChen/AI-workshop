import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { Subscription, combineLatest } from 'rxjs';
import { ListStaffUseCase } from '../../application/use-cases/list-staff.use-case';
import { WatchMonthRosterUseCase } from '../../application/use-cases/watch-month-roster.use-case';
import { CHIEF_ID, CHIEF_NAME } from '../../core/config/app-settings';
import { buildCalendarWeeks } from '../../domain/entities/calendar-month.entity';
import { calculateDutySummary } from '../../domain/entities/duty-summary.calculator';
import { DutySummary } from '../../domain/entities/duty-summary.entity';
import { MonthRoster } from '../../domain/entities/roster-day.entity';
import { Staff } from '../../domain/entities/staff.entity';
import { AppError, ErrorCategory } from '../../domain/errors/app-error.error';
import { CurrentUserStore } from './current-user.store';

export type RosterStatus = 'idle' | 'loading' | 'ready' | 'error';

const UNKNOWN_ERROR_MESSAGE = '發生未預期的錯誤，請稍後再試。';

@Injectable({ providedIn: 'root' })
export class RosterStore {
  private readonly listStaff = inject(ListStaffUseCase);
  private readonly watchMonthRoster = inject(WatchMonthRosterUseCase);
  private readonly currentUser = inject(CurrentUserStore);
  private loadSubscription: Subscription | null = null;

  readonly roster = signal<MonthRoster | null>(null);
  readonly staff = signal<readonly Staff[]>([]);
  readonly status = signal<RosterStatus>('idle');
  readonly error = signal<AppError | null>(null);
  /** null = 全部 */
  readonly viewerStaffId = signal<string | null>(null);
  readonly onlyMine = signal(false);

  readonly effectiveStaffId = computed(() => (this.onlyMine() ? this.currentUser.staffId() : this.viewerStaffId()));
  readonly weeks = computed(() => buildCalendarWeeks(this.roster()?.days ?? []));
  readonly summary = computed<DutySummary | null>(() => {
    const staffId = this.effectiveStaffId();
    const roster = this.roster();
    if (staffId === CHIEF_ID) {
      return { staffId: CHIEF_ID, staffName: CHIEF_NAME, totalCount: 0, holidayCount: 0 };
    }
    const member = staffId === null ? undefined : this.staff().find((s) => s.id === staffId);
    return member === undefined || roster === null ? null : calculateDutySummary(roster.days, member);
  });

  constructor() {
    effect(() => {
      if (this.currentUser.staffId() === null && this.onlyMine()) {
        this.onlyMine.set(false);
      }
    });
  }

  /** 取得醫師清單並訂閱班表；失敗設 error。重複呼叫會先取消前一次訂閱。 */
  load(): void {
    this.loadSubscription?.unsubscribe();
    this.status.set('loading');
    this.error.set(null);
    this.loadSubscription = combineLatest({
      staff: this.listStaff.execute(),
      roster: this.watchMonthRoster.execute(),
    }).subscribe({
      next: ({ staff, roster }) => {
        this.staff.set(staff);
        this.currentUser.setKnownStaffIds(staff.map((s) => s.id));
        this.roster.set(roster);
        this.status.set('ready');
      },
      error: (err: unknown) => {
        this.error.set(err instanceof AppError ? err : new AppError(ErrorCategory.Unknown, UNKNOWN_ERROR_MESSAGE));
        this.status.set('error');
      },
    });
  }

  selectViewer(staffId: string | null): void {
    this.viewerStaffId.set(staffId);
  }

  /** 目前身分為 null 時忽略。 */
  setOnlyMine(on: boolean): void {
    if (on && this.currentUser.staffId() === null) return;
    this.onlyMine.set(on);
  }
}
