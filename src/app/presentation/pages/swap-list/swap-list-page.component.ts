import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  OnInit,
  afterNextRender,
  inject,
  viewChild,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { RuleViolation } from '../../../domain/rules/rule-violation.entity';
import { SwapAction } from '../../../domain/swap/swap-action.vo';
import { SwapStatus } from '../../../domain/value-objects/swap-status.vo';
import { RULE_CODE_LABELS, SWAP_ACTION_LABELS, SWAP_STATUS_LABELS } from '../../../shared/constants/labels';
import { SwapListItem } from '../../state/swap-list-item';
import { SwapListStore } from '../../state/swap-list.store';

/** 不可逆、需要先確認的動作；「同意」不確認。 */
const CONFIRM_ACTIONS: ReadonlySet<SwapAction> = new Set([SwapAction.REJECT, SwapAction.WITHDRAW, SwapAction.APPROVE]);

const STATUS_FILTERS: readonly SwapStatus[] = [
  SwapStatus.PENDING_TARGET,
  SwapStatus.PENDING_CHIEF,
  SwapStatus.APPROVED,
  SwapStatus.REJECTED,
  SwapStatus.WITHDRAWN,
];

@Component({
  selector: 'app-swap-list-page',
  providers: [SwapListStore],
  templateUrl: './swap-list-page.component.html',
  styleUrl: './swap-list-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SwapListPageComponent implements OnInit {
  protected readonly store = inject(SwapListStore);
  private readonly document = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  private readonly resultArea = viewChild<ElementRef<HTMLElement>>('resultArea');

  protected readonly statusFilters = STATUS_FILTERS;
  protected readonly statusLabels = SWAP_STATUS_LABELS;
  protected readonly actionLabels = SWAP_ACTION_LABELS;

  ngOnInit(): void {
    this.store.load();
  }

  protected onStatusChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.store.setFilter(STATUS_FILTERS.find((status) => status === value) ?? null);
  }

  protected onOnlyMineChange(event: Event): void {
    this.store.setOnlyMine((event.target as HTMLInputElement).checked);
  }

  protected onAction(item: SwapListItem, action: SwapAction): void {
    if (CONFIRM_ACTIONS.has(action)) {
      const message = `確定要${SWAP_ACTION_LABELS[action]} ${item.id} 嗎？此操作無法復原。`;
      if (this.document.defaultView?.confirm(message) !== true) {
        return;
      }
    }
    this.store.perform(item.id, action);
    if (this.store.feedback()?.kind !== 'SUCCESS') {
      return;
    }
    // 成功後焦點移到該列狀態儲存格；該列因篩選消失時移到結果區。
    afterNextRender(
      () => {
        const cell = this.host.nativeElement.querySelector<HTMLElement>(`[id="swap-status-${item.id}"]`);
        (cell ?? this.resultArea()?.nativeElement)?.focus();
      },
      { injector: this.injector },
    );
  }

  protected ruleName(violation: RuleViolation): string {
    return RULE_CODE_LABELS[violation.code];
  }

  /** 例如「12/9、12/10」；同一天的兩個班位只列一次。 */
  protected datesText(violation: RuleViolation): string {
    return [...new Set(violation.dates)]
      .map((date) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`)
      .join('、');
  }
}
