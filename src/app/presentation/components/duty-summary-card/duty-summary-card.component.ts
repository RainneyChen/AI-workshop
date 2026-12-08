import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { DutySummary } from '../../../domain/entities/duty-summary.entity';

@Component({
  selector: 'app-duty-summary-card',
  templateUrl: './duty-summary-card.component.html',
  styleUrl: './duty-summary-card.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DutySummaryCardComponent {
  readonly summary = input<DutySummary | null>(null);
  /** 統計請求失敗。 */
  readonly failed = input(false);
}
