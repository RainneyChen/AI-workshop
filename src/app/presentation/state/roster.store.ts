import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { EMPTY, Subscription, catchError, forkJoin, switchMap, tap } from 'rxjs';
import { GetDutySummaryUseCase } from '../../application/use-cases/get-duty-summary.use-case';
import { GetMonthRosterUseCase } from '../../application/use-cases/get-month-roster.use-case';
import { ListStaffUseCase } from '../../application/use-cases/list-staff.use-case';
import { buildCalendarWeeks } from '../../domain/entities/calendar-month.entity';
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
  private readonly getMonthRoster = inject(GetMonthRosterUseCase);
  private readonly getDutySummary = inject(GetDutySummaryUseCase);
  private readonly currentUser = inject(CurrentUserStore);
  private loadSubscription: Subscription | null = null;

  readonly roster = signal<MonthRoster | null>(null);
  readonly staff = signal<readonly Staff[]>([]);
  readonly status = signal<RosterStatus>('idle');
  readonly error = signal<AppError | null>(null);
  /** null = 全部 */
  readonly viewerStaffId = signal<string | null>(null);
  readonly onlyMine = signal(false);
  readonly summary = signal<DutySummary | null>(null);
  /** 統計請求失敗時為 true，UI 顯示「統計暫時無法取得」。 */
  readonly summaryError = signal(false);

  readonly effectiveStaffId = computed(() => (this.onlyMine() ? this.currentUser.staffId() : this.viewerStaffId()));
  readonly weeks = computed(() => buildCalendarWeeks(this.roster()?.days ?? []));

  constructor() {
    toObservable(this.effectiveStaffId)
      .pipe(
        tap(() => {
          this.summary.set(null);
          this.summaryError.set(false);
        }),
        switchMap((staffId) =>
          staffId === null
            ? EMPTY
            : this.getDutySummary.execute(staffId).pipe(
                catchError(() => {
                  this.summaryError.set(true);
                  return EMPTY;
                }),
              ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((summary) => this.summary.set(summary));

    effect(() => {
      if (this.currentUser.staffId() === null && this.onlyMine()) {
        this.onlyMine.set(false);
      }
    });
  }

  /** 平行取得 staff 與 roster；失敗設 error。 */
  load(): void {
    this.loadSubscription?.unsubscribe();
    this.status.set('loading');
    this.error.set(null);
    this.loadSubscription = forkJoin({
      staff: this.listStaff.execute(),
      roster: this.getMonthRoster.execute(),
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
