import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, combineLatest } from 'rxjs';
import { ListStaffUseCase } from '../../application/use-cases/list-staff.use-case';
import { ROSTER_MONTH } from '../../core/config/app-settings';
import { Duty } from '../../domain/entities/duty.entity';
import { Staff } from '../../domain/entities/staff.entity';
import { DutyRepository } from '../../domain/repositories/duty.repository';
import { DutyPair } from '../../domain/rules/consecutive-duty';
import { MONTHLY_DUTY_LIMIT } from '../../domain/rules/duty-rules.constants';
import { DutyStatistics, StatisticsRow, calculateStatistics } from '../../domain/statistics/duty-statistics';
import { LoggerService } from '../../infrastructure/services/logger.service';

export type StatisticsStatus = 'loading' | 'ready' | 'error';

export interface StatisticsRowView {
  readonly staffId: string;
  readonly staffName: string;
  readonly totalCount: number;
  readonly holidayCount: number;
  /** '+0.25' | '-0.75' | '0.00' */
  readonly diffText: string;
  /** 例如 ['超過 8 班', '連續值班 12/14、12/15'] */
  readonly flagTexts: readonly string[];
}

const EMPTY_STATISTICS: DutyStatistics = { totalDuties: 0, averageCount: 0, rows: [] };

/** 統計頁狀態；由頁面元件 providers 提供，生命週期隨頁面。 */
@Injectable()
export class StatisticsStore {
  private readonly listStaff = inject(ListStaffUseCase);
  private readonly dutyRepository = inject(DutyRepository);
  private readonly logger = inject(LoggerService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly staff = signal<readonly Staff[]>([]);
  private readonly duties = signal<readonly Duty[]>([]);
  private subscription: Subscription | null = null;

  readonly status = signal<StatisticsStatus>('loading');

  private readonly statistics = computed<DutyStatistics>(() =>
    this.status() === 'ready' ? calculateStatistics(this.staff(), this.duties(), ROSTER_MONTH) : EMPTY_STATISTICS,
  );

  readonly totalDuties = computed<number>(() => this.statistics().totalDuties);
  readonly averageText = computed<string>(() => this.statistics().averageCount.toFixed(2));
  readonly rows = computed<readonly StatisticsRowView[]>(() => this.statistics().rows.map(toRowView));

  /** 訂閱醫師清單與班表；兩者都到齊後為 ready，任一來源 error 為 error。可重複呼叫（重試）。 */
  load(): void {
    this.subscription?.unsubscribe();
    this.status.set('loading');
    this.subscription = combineLatest([this.listStaff.execute(), this.dutyRepository.watchAll()])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ([staff, duties]) => {
          this.staff.set(staff);
          this.duties.set(duties);
          this.status.set('ready');
        },
        error: (error: unknown) => {
          this.logger.error(`載入統計資料失敗：${error instanceof Error ? error.message : String(error)}`);
          this.status.set('error');
        },
      });
  }
}

function toRowView(row: StatisticsRow): StatisticsRowView {
  return {
    staffId: row.staffId,
    staffName: row.staffName,
    totalCount: row.totalCount,
    holidayCount: row.holidayCount,
    diffText: formatDiff(row.diffFromAverage),
    flagTexts: buildFlagTexts(row),
  };
}

function formatDiff(diff: number): string {
  if (diff > 0) return `+${diff.toFixed(2)}`;
  if (diff < 0) return diff.toFixed(2);
  return '0.00';
}

function buildFlagTexts(row: StatisticsRow): readonly string[] {
  const flags: string[] = [];
  if (row.overLimit) {
    flags.push(`超過 ${MONTHLY_DUTY_LIMIT} 班`);
  }
  if (row.consecutivePairs.length > 0) {
    flags.push(`連續值班 ${row.consecutivePairs.map(formatPair).join('；')}`);
  }
  return flags;
}

function formatPair(pair: DutyPair): string {
  const first = formatMonthDay(pair.first.date);
  if (pair.first.date === pair.second.date) {
    return `${first} 同一天兩班`;
  }
  return `${first}、${formatMonthDay(pair.second.date)}`;
}

function formatMonthDay(date: string): string {
  const [, month, day] = date.split('-').map(Number);
  return `${month}/${day}`;
}
