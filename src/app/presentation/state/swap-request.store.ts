import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SubmitSwapUseCase } from '../../application/use-cases/submit-swap.use-case';
import { CHIEF_ID } from '../../core/config/app-settings';
import { Duty } from '../../domain/entities/duty.entity';
import { Staff } from '../../domain/entities/staff.entity';
import { SwapDraft } from '../../domain/entities/swap-draft.entity';
import { SwapRequest } from '../../domain/entities/swap-request.entity';
import { DutyRepository } from '../../domain/repositories/duty.repository';
import { REASON_MAX_LENGTH } from '../../domain/rules/duty-rules.constants';
import { RuleViolation } from '../../domain/rules/rule-violation.entity';
import { SwapType } from '../../domain/value-objects/swap-type.vo';
import { CurrentUserStore } from './current-user.store';
import { StaffStore } from './staff.store';

export type SwapRequestPhase = 'loading' | 'ready' | 'unavailable' | 'submitted';

export enum UnavailableReason {
  NO_IDENTITY = 'NO_IDENTITY',
  DUTY_UNAVAILABLE = 'DUTY_UNAVAILABLE',
}

/** 申請頁狀態；由頁面元件 providers 提供，每次進入頁面都是全新表單。 */
@Injectable()
export class SwapRequestStore {
  private readonly submitSwap = inject(SubmitSwapUseCase);
  private readonly dutyRepository = inject(DutyRepository);
  private readonly staffStore = inject(StaffStore);
  private readonly currentUser = inject(CurrentUserStore);
  private readonly destroyRef = inject(DestroyRef);

  private readonly duties = signal<readonly Duty[]>([]);

  readonly phase = signal<SwapRequestPhase>('loading');
  readonly unavailableReason = signal<UnavailableReason | null>(null);
  /** 要換出的班位 */
  readonly duty = signal<Duty | null>(null);
  readonly type = signal<SwapType>(SwapType.SWAP);
  readonly targetId = signal<string | null>(null);
  readonly dutyBackId = signal<string | null>(null);
  readonly reason = signal('');
  readonly violations = signal<readonly RuleViolation[]>([]);
  readonly submittedSwap = signal<SwapRequest | null>(null);

  /** 除申請人外的全部醫師。 */
  readonly targetOptions = computed<readonly Staff[]>(() => {
    const requesterId = this.currentUser.staffId();
    return this.staffStore.staff().filter((member) => member.id !== requesterId);
  });

  /** 所選對象目前持有的班位，依日期遞增。 */
  readonly dutyBackOptions = computed<readonly Duty[]>(() => {
    const targetId = this.targetId();
    if (targetId === null) return [];
    return this.duties()
      .filter((duty) => duty.staffId === targetId)
      .sort((a, b) => a.date.localeCompare(b.date) || a.dutyId.localeCompare(b.dutyId));
  });

  readonly canSubmit = computed<boolean>(() => {
    if (this.phase() !== 'ready' || this.targetId() === null) return false;
    if (this.type() === SwapType.SWAP && this.dutyBackId() === null) return false;
    const reasonLength = this.reason().trim().length;
    return reasonLength > 0 && reasonLength <= REASON_MAX_LENGTH;
  });

  /** 檢查身分與班位歸屬；資料載入後才進入 ready。 */
  init(dutyId: string | null): void {
    const requesterId = this.currentUser.staffId();
    if (requesterId === null || requesterId === CHIEF_ID) {
      this.markUnavailable(UnavailableReason.NO_IDENTITY);
      return;
    }

    let checked = false;
    this.dutyRepository
      .watchAll()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((duties) => {
        this.duties.set(duties);
        if (checked) return;
        checked = true;
        const duty = duties.find((candidate) => candidate.dutyId === dutyId);
        if (duty === undefined || duty.staffId !== requesterId) {
          this.markUnavailable(UnavailableReason.DUTY_UNAVAILABLE);
          return;
        }
        this.duty.set(duty);
        this.phase.set('ready');
      });
  }

  setType(type: SwapType): void {
    this.type.set(type);
  }

  setTarget(id: string | null): void {
    this.targetId.set(id);
    this.dutyBackId.set(null);
  }

  setDutyBack(id: string | null): void {
    this.dutyBackId.set(id);
  }

  setReason(text: string): void {
    this.reason.set(text);
  }

  submit(): void {
    if (!this.canSubmit()) return;
    const requesterId = this.currentUser.staffId();
    const duty = this.duty();
    const targetId = this.targetId();
    const dutyBackId = this.dutyBackId();
    if (requesterId === null || duty === null || targetId === null) return;

    const base = { requesterId, targetId, dutyId: duty.dutyId, reason: this.reason() };
    let draft: SwapDraft & { readonly reason: string };
    if (this.type() === SwapType.SWAP) {
      if (dutyBackId === null) return;
      draft = { ...base, type: SwapType.SWAP, dutyBackId };
    } else {
      draft = { ...base, type: SwapType.COVER, dutyBackId: null };
    }

    const result = this.submitSwap.execute(draft);
    if (result.ok) {
      this.violations.set([]);
      this.submittedSwap.set(result.swap);
      this.phase.set('submitted');
    } else {
      this.violations.set(result.violations);
    }
  }

  private markUnavailable(reason: UnavailableReason): void {
    this.unavailableReason.set(reason);
    this.phase.set('unavailable');
  }
}
