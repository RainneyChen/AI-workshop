import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  OnInit,
  afterNextRender,
  computed,
  inject,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Duty } from '../../../domain/entities/duty.entity';
import { REASON_MAX_LENGTH } from '../../../domain/rules/duty-rules.constants';
import { RuleViolation } from '../../../domain/rules/rule-violation.entity';
import { dayOfWeekOf } from '../../../domain/value-objects/day-of-week.vo';
import { SwapType } from '../../../domain/value-objects/swap-type.vo';
import {
  DAY_OF_WEEK_LABELS,
  LINE_LABELS,
  RULE_CODE_LABELS,
  SWAP_STATUS_LABELS,
  SWAP_TYPE_LABELS,
} from '../../../shared/constants/labels';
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
  private readonly injector = inject(Injector);

  private readonly violationList = viewChild<ElementRef<HTMLElement>>('violationList');
  private readonly confirmation = viewChild<ElementRef<HTMLElement>>('confirmation');

  protected readonly UnavailableReason = UnavailableReason;
  protected readonly SwapType = SwapType;
  protected readonly reasonMaxLength = REASON_MAX_LENGTH;
  protected readonly swapTypes: readonly SwapType[] = [SwapType.SWAP, SwapType.COVER];
  protected readonly swapTypeLabels = SWAP_TYPE_LABELS;

  protected readonly requesterName = computed(() => {
    const staffId = this.currentUser.staffId();
    return staffId === null ? '' : this.staffStore.nameOf(staffId);
  });

  /** 例如「12/9（三）一線」。 */
  protected readonly dutyLabel = computed(() => {
    const duty = this.store.duty();
    return duty === null ? '' : this.dutyText(duty);
  });

  protected readonly submittedStatusLabel = computed(() => {
    const swap = this.store.submittedSwap();
    return swap === null ? '' : SWAP_STATUS_LABELS[swap.status];
  });

  ngOnInit(): void {
    this.store.init(this.route.snapshot.queryParamMap.get('dutyId'));
  }

  protected dutyText(duty: Duty): string {
    return `${this.monthDay(duty.date)}（${DAY_OF_WEEK_LABELS[dayOfWeekOf(duty.date)]}）${LINE_LABELS[duty.line]}`;
  }

  protected ruleName(violation: RuleViolation): string {
    return RULE_CODE_LABELS[violation.code];
  }

  /** 例如「12/9、12/10」；同一天的兩個班位只列一次。 */
  protected datesText(violation: RuleViolation): string {
    return [...new Set(violation.dates)].map((date) => this.monthDay(date)).join('、');
  }

  protected onTypeChange(type: SwapType): void {
    this.store.setType(type);
  }

  protected onTargetChange(event: Event): void {
    this.store.setTarget((event.target as HTMLSelectElement).value || null);
  }

  protected onDutyBackChange(event: Event): void {
    this.store.setDutyBack((event.target as HTMLSelectElement).value || null);
  }

  protected onReasonInput(event: Event): void {
    this.store.setReason((event.target as HTMLTextAreaElement).value);
  }

  protected onSubmit(event: Event): void {
    event.preventDefault();
    this.store.submit();
    // 送出後焦點移到確認訊息（成功）或違規清單（違規），等畫面更新後再移。
    afterNextRender(
      () => {
        const target = this.store.phase() === 'submitted' ? this.confirmation() : this.violationList();
        target?.nativeElement.focus();
      },
      { injector: this.injector },
    );
  }

  private monthDay(date: string): string {
    return `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;
  }
}
