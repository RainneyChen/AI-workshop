import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, finalize } from 'rxjs';
import { ExportRosterCsvUseCase, RosterCsvFile } from '../../application/use-cases/export-roster-csv.use-case';
import { sortAuditEntries } from '../../domain/audit/sort-audit-entries';
import { AuditEntry, DutyChange } from '../../domain/entities/audit-entry.entity';
import { AuditLogRepository } from '../../domain/repositories/audit-log.repository';
import { AuditAction } from '../../domain/value-objects/audit-action.vo';
import { dayOfWeekOf } from '../../domain/value-objects/day-of-week.vo';
import { FileDownloadService } from '../../infrastructure/services/file-download.service';
import { LoggerService } from '../../infrastructure/services/logger.service';
import {
  AUDIT_ACTION_LABELS,
  DAY_OF_WEEK_LABELS,
  LINE_LABELS,
  SWAP_STATUS_LABELS,
} from '../../shared/constants/labels';
import { StaffStore } from './staff.store';

export type AuditStatus = 'loading' | 'ready' | 'error';

export interface AuditRowView {
  /** `${swapId}-${寫入索引}`（排序前在 watchAll 陣列中的位置） */
  readonly key: string;
  readonly at: string;
  /** 醫師姓名；CHIEF → '總醫師（CHIEF）' */
  readonly actorName: string;
  readonly swapId: string;
  readonly actionLabel: string;
  /** 狀態中文；建立時（before 為 null）為 '（無）' */
  readonly beforeText: string;
  readonly afterText: string;
  /** 例如 '12/10（四）一線：住院醫師R1-2（虛構） → 住院醫師R2-1（虛構）'；只有核准有內容 */
  readonly changeTexts: readonly string[];
}

const NO_STATUS_TEXT = '（無）';

/** 異動紀錄頁狀態；由頁面元件 providers 提供，生命週期隨頁面。 */
@Injectable()
export class AuditStore {
  private readonly auditLog = inject(AuditLogRepository);
  private readonly staffStore = inject(StaffStore);
  private readonly exportRosterCsv = inject(ExportRosterCsvUseCase);
  private readonly fileDownload = inject(FileDownloadService);
  private readonly logger = inject(LoggerService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly entries = signal<readonly AuditEntry[]>([]);
  private subscription: Subscription | null = null;

  readonly status = signal<AuditStatus>('loading');
  readonly rows = computed<readonly AuditRowView[]>(() => {
    const entries = this.entries();
    const writeIndex = new Map<AuditEntry, number>(entries.map((entry, index) => [entry, index]));
    return sortAuditEntries(entries).map((entry) => this.toRowView(entry, writeIndex.get(entry) ?? 0));
  });
  readonly exportError = signal(false);
  readonly exporting = signal(false);

  /** 訂閱異動紀錄；可重複呼叫（重試），重新訂閱前先結束上一次的訂閱。 */
  load(): void {
    this.subscription?.unsubscribe();
    this.status.set('loading');
    this.subscription = this.auditLog
      .watchAll()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (entries) => {
          this.entries.set(entries);
          this.status.set('ready');
        },
        error: (error: unknown) => {
          this.logger.error(`載入異動紀錄失敗：${errorMessage(error)}`);
          this.status.set('error');
        },
      });
  }

  /** 匯出中忽略；開始時清除失敗訊息。 */
  exportCsv(): void {
    if (this.exporting()) {
      return;
    }
    this.exporting.set(true);
    this.exportError.set(false);
    this.exportRosterCsv
      .execute()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.exporting.set(false)),
      )
      .subscribe({
        next: (file) => this.download(file),
        error: (error: unknown) => this.failExport(error),
      });
  }

  private download(file: RosterCsvFile): void {
    try {
      this.fileDownload.download(file.filename, file.content);
    } catch (error: unknown) {
      this.failExport(error);
    }
  }

  private failExport(error: unknown): void {
    this.logger.error(`匯出班表失敗：${errorMessage(error)}`);
    this.exportError.set(true);
  }

  private toRowView(entry: AuditEntry, index: number): AuditRowView {
    return {
      key: `${entry.swapId}-${index}`,
      at: entry.at,
      actorName: this.staffStore.nameOf(entry.actorId),
      swapId: entry.swapId,
      actionLabel: AUDIT_ACTION_LABELS[entry.action],
      beforeText: entry.before === null ? NO_STATUS_TEXT : SWAP_STATUS_LABELS[entry.before],
      afterText: SWAP_STATUS_LABELS[entry.after],
      changeTexts:
        entry.action === AuditAction.APPROVE ? entry.dutyChanges.map((change) => this.formatChange(change)) : [],
    };
  }

  private formatChange(change: DutyChange): string {
    const [, month, day] = change.date.split('-').map(Number);
    const weekday = DAY_OF_WEEK_LABELS[dayOfWeekOf(change.date)];
    const from = this.staffStore.nameOf(change.fromStaffId);
    const to = this.staffStore.nameOf(change.toStaffId);
    return `${month}/${day}（${weekday}）${LINE_LABELS[change.line]}：${from} → ${to}`;
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
