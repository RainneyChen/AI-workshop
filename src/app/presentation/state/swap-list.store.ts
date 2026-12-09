import { DestroyRef, Injectable, Signal, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ProcessSwapActionUseCase } from '../../application/use-cases/process-swap-action.use-case';
import { Duty } from '../../domain/entities/duty.entity';
import { SwapRequest } from '../../domain/entities/swap-request.entity';
import { DutyRepository } from '../../domain/repositories/duty.repository';
import { SwapRepository } from '../../domain/repositories/swap.repository';
import { RuleViolation } from '../../domain/rules/rule-violation.entity';
import { SwapAction } from '../../domain/swap/swap-action.vo';
import { TransitionError, isAwaitingActor } from '../../domain/swap/swap-state-machine';
import { SwapStatus } from '../../domain/value-objects/swap-status.vo';
import { SWAP_ACTION_LABELS, SWAP_STATUS_LABELS } from '../../shared/constants/labels';
import { CurrentUserStore } from './current-user.store';
import { StaffStore } from './staff.store';
import { SwapListItem, toSwapListItem } from './swap-list-item';

export type SwapListPhase = 'loading' | 'ready';

export interface SwapFeedback {
  readonly swapId: string;
  readonly kind: 'SUCCESS' | 'ERROR';
  readonly title: string;
  readonly violations: readonly RuleViolation[];
}

/** 建立時間由新到舊，相同時編號由大到小（編號數字已補零，字串比較即可）。 */
function compareNewestFirst(a: SwapRequest, b: SwapRequest): number {
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? 1 : -1;
  if (a.id !== b.id) return a.id < b.id ? 1 : -1;
  return 0;
}

function transitionErrorTitle(swapId: string, error: TransitionError): string {
  switch (error) {
    case TransitionError.NOT_ALLOWED_ACTOR:
      return `${swapId}：目前身分不能執行這個操作`;
    case TransitionError.INVALID_STATE:
      return `${swapId}：這筆申請目前的狀態不能執行這個操作`;
  }
}

/** 換班清單頁狀態；由頁面元件 providers 提供，每次進入頁面都是全新的篩選與結果。 */
@Injectable()
export class SwapListStore {
  private readonly swapRepository = inject(SwapRepository);
  private readonly dutyRepository = inject(DutyRepository);
  private readonly processSwapAction = inject(ProcessSwapActionUseCase);
  private readonly staffStore = inject(StaffStore);
  private readonly currentUser = inject(CurrentUserStore);
  private readonly destroyRef = inject(DestroyRef);

  private readonly swaps = signal<readonly SwapRequest[]>([]);
  private readonly duties = signal<readonly Duty[]>([]);
  private swapsReceived = false;
  private dutiesReceived = false;
  private lastActorId = this.currentUser.staffId();

  readonly statusFilter = signal<SwapStatus | null>(null);
  /** 只看待我處理 */
  readonly onlyMine = signal(false);
  readonly feedback = signal<SwapFeedback | null>(null);
  readonly phase = signal<SwapListPhase>('loading');
  readonly identityReady: Signal<boolean> = computed(() => this.currentUser.staffId() !== null);

  readonly items: Signal<readonly SwapListItem[]> = computed(() => {
    const actorId = this.currentUser.staffId();
    const status = this.statusFilter();
    const onlyMine = this.onlyMine();
    const duties = this.duties();
    const nameOf = (id: string): string => this.staffStore.nameOf(id);
    return this.swaps()
      .filter((swap) => status === null || swap.status === status)
      .filter((swap) => !onlyMine || isAwaitingActor(swap, actorId))
      .sort(compareNewestFirst)
      .map((swap) => toSwapListItem(swap, duties, nameOf, actorId));
  });

  constructor() {
    effect(() => {
      const actorId = this.currentUser.staffId();
      if (actorId === this.lastActorId) return;
      this.lastActorId = actorId;
      this.feedback.set(null);
    });
  }

  load(): void {
    this.swapRepository
      .watchAll()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((swaps) => {
        this.swaps.set(swaps);
        this.swapsReceived = true;
        this.updatePhase();
      });
    this.dutyRepository
      .watchAll()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((duties) => {
        this.duties.set(duties);
        this.dutiesReceived = true;
        this.updatePhase();
      });
  }

  setFilter(status: SwapStatus | null): void {
    this.statusFilter.set(status);
    this.feedback.set(null);
  }

  setOnlyMine(value: boolean): void {
    this.onlyMine.set(value);
    this.feedback.set(null);
  }

  perform(swapId: string, action: SwapAction): void {
    const actorId = this.currentUser.staffId();
    if (actorId === null) return;

    const result = this.processSwapAction.execute(swapId, action, actorId);
    if (result.ok) {
      this.feedback.set({
        swapId,
        kind: 'SUCCESS',
        title: `已${SWAP_ACTION_LABELS[action]} ${swapId}`,
        violations: [],
      });
      return;
    }

    switch (result.kind) {
      case 'RULES':
        this.feedback.set({
          swapId,
          kind: 'ERROR',
          title: `無法${SWAP_ACTION_LABELS[SwapAction.APPROVE]} ${swapId}，狀態維持${SWAP_STATUS_LABELS[SwapStatus.PENDING_CHIEF]}`,
          violations: result.violations,
        });
        return;
      case 'TRANSITION':
        this.feedback.set({
          swapId,
          kind: 'ERROR',
          title: transitionErrorTitle(swapId, result.error),
          violations: [],
        });
        return;
      case 'NOT_FOUND':
        this.feedback.set({ swapId, kind: 'ERROR', title: `找不到申請 ${swapId}`, violations: [] });
        return;
    }
  }

  private updatePhase(): void {
    if (this.swapsReceived && this.dutiesReceived) {
      this.phase.set('ready');
    }
  }
}
