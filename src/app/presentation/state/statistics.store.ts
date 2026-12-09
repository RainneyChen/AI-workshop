import { Injectable, computed, signal } from '@angular/core';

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

/** 統計頁狀態；由頁面元件 providers 提供，生命週期隨頁面。 */
@Injectable()
export class StatisticsStore {
  readonly status = signal<StatisticsStatus>('loading');
  readonly totalDuties = computed<number>(() => {
    throw new Error('not implemented');
  });
  readonly averageText = computed<string>(() => {
    throw new Error('not implemented');
  });
  readonly rows = computed<readonly StatisticsRowView[]>(() => {
    throw new Error('not implemented');
  });

  /** 訂閱醫師清單與班表；兩者都到齊後為 ready，任一來源 error 為 error。可重複呼叫（重試）。 */
  load(): void {
    throw new Error('not implemented');
  }
}
