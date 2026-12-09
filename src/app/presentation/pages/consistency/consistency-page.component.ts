import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ConsistencyStore } from '../../state/consistency.store';

@Component({
  selector: 'app-consistency-page',
  templateUrl: './consistency-page.component.html',
  styleUrl: './consistency-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConsistencyPageComponent {
  protected readonly store = inject(ConsistencyStore);

  protected readonly errorMessage = '載入一致性檢查資料失敗，請稍後再試。';
}
