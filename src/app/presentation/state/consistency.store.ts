import { Injectable, computed, inject, signal } from '@angular/core';
import { Subscription, combineLatest } from 'rxjs';
import { BASE_DATE } from '../../core/config/app-settings';
import { AuditEntry } from '../../domain/entities/audit-entry.entity';
import { Duty } from '../../domain/entities/duty.entity';
import { Staff } from '../../domain/entities/staff.entity';
import { SwapRequest } from '../../domain/entities/swap-request.entity';
import { checkConsistency } from '../../domain/consistency/check-consistency';
import { AuditLogRepository } from '../../domain/repositories/audit-log.repository';
import { DutyRepository } from '../../domain/repositories/duty.repository';
import { StaffRepository } from '../../domain/repositories/staff.repository';
import { SwapRepository } from '../../domain/repositories/swap.repository';
import { AuditAction } from '../../domain/value-objects/audit-action.vo';
import { LoggerService } from '../../infrastructure/services/logger.service';
import { ISSUE_TYPE_LABELS, SWAP_STATUS_LABELS } from '../../shared/constants/labels';

export type ConsistencyStatus = 'loading' | 'ready' | 'error';

export interface ConsistencyIssueView {
  /** `${swapId}-${index}` */
  readonly key: string;
  readonly swapId: string;
  readonly statusLabel: string;
  readonly typeLabel: string;
  readonly description: string;
  /** 例如 ['12/9', '12/10'] */
  readonly dateTexts: readonly string[];
}

interface ConsistencyInputs {
  readonly staff: readonly Staff[];
  readonly duties: readonly Duty[];
  readonly swaps: readonly SwapRequest[];
  readonly audit: readonly AuditEntry[];
  readonly seedDuties: readonly Duty[];
}

/** 'YYYY-MM-DD' → 'M/D' */
function toMonthDay(date: string): string {
  const [, month, day] = date.split('-').map(Number);
  return `${month}/${day}`;
}

/** 一致性檢查狀態；root 層級，導覽列在每一頁都需要問題數量。 */
@Injectable({ providedIn: 'root' })
export class ConsistencyStore {
  private readonly staffRepository = inject(StaffRepository);
  private readonly dutyRepository = inject(DutyRepository);
  private readonly swapRepository = inject(SwapRepository);
  private readonly auditLogRepository = inject(AuditLogRepository);
  private readonly baseDate = inject(BASE_DATE);
  private readonly logger = inject(LoggerService);

  private readonly inputs = signal<ConsistencyInputs | null>(null);
  private subscription: Subscription | null = null;

  readonly status = signal<ConsistencyStatus>('loading');

  readonly issues = computed<readonly ConsistencyIssueView[]>(() => {
    const inputs = this.inputs();
    if (inputs === null) return [];

    const systemApprovedSwapIds = new Set(
      inputs.audit.filter((entry) => entry.action === AuditAction.APPROVE).map((entry) => entry.swapId),
    );
    const issues = checkConsistency(
      { staff: inputs.staff, duties: inputs.duties },
      inputs.swaps,
      this.baseDate,
      systemApprovedSwapIds,
      inputs.seedDuties,
    );
    return issues.map((issue, index) => ({
      key: `${issue.swapId}-${index}`,
      swapId: issue.swapId,
      statusLabel: SWAP_STATUS_LABELS[issue.swapStatus],
      typeLabel: ISSUE_TYPE_LABELS[issue.type],
      description: issue.description,
      dateTexts: issue.dates.map(toMonthDay),
    }));
  });
  readonly issueCount = computed<number>(() => this.issues().length);
  readonly affectedSwapCount = computed<number>(() => new Set(this.issues().map((issue) => issue.swapId)).size);
  readonly navLabel = computed<string>(() =>
    this.status() === 'ready' && this.issueCount() > 0 ? `一致性檢查（${this.issueCount()}）` : '一致性檢查',
  );
  readonly navAriaLabel = computed<string>(() =>
    this.status() === 'ready' && this.issueCount() > 0 ? `一致性檢查，${this.issueCount()} 筆問題` : '一致性檢查',
  );

  /** 已訂閱且未失敗時忽略；status 為 error 時重新訂閱（重試）。 */
  load(): void {
    if (this.subscription !== null && this.status() !== 'error') return;

    this.subscription?.unsubscribe();
    this.status.set('loading');
    this.subscription = combineLatest({
      staff: this.staffRepository.list(),
      duties: this.dutyRepository.watchAll(),
      swaps: this.swapRepository.watchAll(),
      audit: this.auditLogRepository.watchAll(),
      seedDuties: this.dutyRepository.seedDuties(),
    }).subscribe({
      next: (inputs) => {
        this.inputs.set(inputs);
        this.status.set('ready');
      },
      error: () => {
        this.inputs.set(null);
        this.status.set('error');
        this.logger.error('載入一致性檢查資料失敗');
      },
    });
  }
}
