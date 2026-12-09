import { Injectable, computed, signal } from '@angular/core';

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

/** 一致性檢查狀態；root 層級，導覽列在每一頁都需要問題數量。 */
@Injectable({ providedIn: 'root' })
export class ConsistencyStore {
  readonly status = signal<ConsistencyStatus>('loading');

  readonly issues = computed<readonly ConsistencyIssueView[]>(() => {
    throw new Error('not implemented');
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
    throw new Error('not implemented');
  }
}
