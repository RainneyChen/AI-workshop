import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';
import { StatisticsStore } from '../../state/statistics.store';

@Component({
  selector: 'app-statistics-page',
  providers: [StatisticsStore],
  templateUrl: './statistics-page.component.html',
  styleUrl: './statistics-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatisticsPageComponent implements OnInit {
  protected readonly store = inject(StatisticsStore);

  protected readonly errorMessage = '載入統計資料失敗，請稍後再試。';

  ngOnInit(): void {
    this.store.load();
  }
}
