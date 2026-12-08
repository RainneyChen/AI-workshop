import { ChangeDetectionStrategy, Component, OnInit, computed, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { dayOfWeekOf } from '../../../domain/value-objects/day-of-week.vo';
import { DAY_OF_WEEK_LABELS, LINE_LABELS } from '../../../shared/constants/labels';
import { CurrentUserStore } from '../../state/current-user.store';
import { StaffStore } from '../../state/staff.store';
import { SwapRequestStore, UnavailableReason } from '../../state/swap-request.store';

@Component({
  selector: 'app-swap-request-page',
  imports: [RouterLink],
  providers: [SwapRequestStore],
  templateUrl: './swap-request-page.component.html',
  styleUrl: './swap-request-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SwapRequestPageComponent implements OnInit {
  protected readonly store = inject(SwapRequestStore);
  private readonly route = inject(ActivatedRoute);
  private readonly currentUser = inject(CurrentUserStore);
  private readonly staffStore = inject(StaffStore);

  protected readonly UnavailableReason = UnavailableReason;

  protected readonly requesterName = computed(() => {
    const staffId = this.currentUser.staffId();
    return staffId === null ? '' : this.staffStore.nameOf(staffId);
  });

  /** 例如「12/9（三）一線」。 */
  protected readonly dutyLabel = computed(() => {
    const duty = this.store.duty();
    if (duty === null) return '';
    const month = Number(duty.date.slice(5, 7));
    const day = Number(duty.date.slice(8, 10));
    return `${month}/${day}（${DAY_OF_WEEK_LABELS[dayOfWeekOf(duty.date)]}）${LINE_LABELS[duty.line]}`;
  });

  ngOnInit(): void {
    this.store.init(this.route.snapshot.queryParamMap.get('dutyId'));
  }
}
