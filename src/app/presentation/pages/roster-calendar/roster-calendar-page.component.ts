import { ChangeDetectionStrategy, Component, OnInit, computed, inject } from '@angular/core';
import { ROSTER_MONTH } from '../../../core/config/app-settings';
import { CalendarGridComponent } from '../../components/calendar-grid/calendar-grid.component';
import { DutySummaryCardComponent } from '../../components/duty-summary-card/duty-summary-card.component';
import { ViewerToolbarComponent } from '../../components/viewer-toolbar/viewer-toolbar.component';
import { CurrentUserStore } from '../../state/current-user.store';
import { RosterStore } from '../../state/roster.store';

@Component({
  selector: 'app-roster-calendar-page',
  imports: [ViewerToolbarComponent, CalendarGridComponent, DutySummaryCardComponent],
  templateUrl: './roster-calendar-page.component.html',
  styleUrl: './roster-calendar-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RosterCalendarPageComponent implements OnInit {
  protected readonly store = inject(RosterStore);
  protected readonly currentUser = inject(CurrentUserStore);

  protected readonly title = computed(() => {
    const [year, month] = (this.store.roster()?.month ?? ROSTER_MONTH).split('-');
    return `${Number(year)} 年 ${Number(month)} 月班表`;
  });

  protected readonly isLoading = computed(() => this.store.status() === 'idle' || this.store.status() === 'loading');

  ngOnInit(): void {
    this.store.load();
  }
}
