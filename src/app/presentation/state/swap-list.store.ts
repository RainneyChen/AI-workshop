import { Injectable, Signal, computed, signal } from '@angular/core';
import { RuleViolation } from '../../domain/rules/rule-violation.entity';
import { SwapAction } from '../../domain/swap/swap-action.vo';
import { SwapStatus } from '../../domain/value-objects/swap-status.vo';
import { SwapListItem } from './swap-list-item';

export type SwapListPhase = 'loading' | 'ready';

export interface SwapFeedback {
  readonly swapId: string;
  readonly kind: 'SUCCESS' | 'ERROR';
  readonly title: string;
  readonly violations: readonly RuleViolation[];
}

/** 換班清單頁狀態；由頁面元件 providers 提供，每次進入頁面都是全新的篩選與結果。 */
@Injectable()
export class SwapListStore {
  readonly statusFilter = signal<SwapStatus | null>(null);
  /** 只看待我處理 */
  readonly onlyMine = signal(false);
  readonly items: Signal<readonly SwapListItem[]> = computed(() => {
    throw new Error('not implemented');
  });
  readonly feedback = signal<SwapFeedback | null>(null);
  readonly phase = signal<SwapListPhase>('loading');
  readonly identityReady: Signal<boolean> = computed(() => {
    throw new Error('not implemented');
  });

  load(): void {
    throw new Error('not implemented');
  }

  setFilter(status: SwapStatus | null): void {
    void status;
    throw new Error('not implemented');
  }

  setOnlyMine(value: boolean): void {
    void value;
    throw new Error('not implemented');
  }

  perform(swapId: string, action: SwapAction): void {
    void [swapId, action];
    throw new Error('not implemented');
  }
}
