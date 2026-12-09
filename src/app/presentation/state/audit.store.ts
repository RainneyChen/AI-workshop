import { Injectable, computed, signal } from '@angular/core';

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

/** 異動紀錄頁狀態；由頁面元件 providers 提供，生命週期隨頁面。 */
@Injectable()
export class AuditStore {
  readonly status = signal<AuditStatus>('loading');
  readonly rows = computed<readonly AuditRowView[]>(() => {
    throw new Error('not implemented');
  });
  readonly exportError = signal(false);
  readonly exporting = signal(false);

  /** 訂閱異動紀錄；可重複呼叫（重試）。 */
  load(): void {
    throw new Error('not implemented');
  }

  /** 匯出中忽略；開始時清除失敗訊息。 */
  exportCsv(): void {
    throw new Error('not implemented');
  }
}
