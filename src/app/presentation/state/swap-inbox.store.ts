import { DestroyRef, Injectable, Signal, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SwapRequest } from '../../domain/entities/swap-request.entity';
import { SwapRepository } from '../../domain/repositories/swap.repository';
import { isAwaitingActor } from '../../domain/swap/swap-state-machine';
import { CurrentUserStore } from './current-user.store';

/** 導覽列「待我處理」數量；root 層級，隨應用程式存活。 */
@Injectable({ providedIn: 'root' })
export class SwapInboxStore {
  private readonly swapRepository = inject(SwapRepository);
  private readonly currentUser = inject(CurrentUserStore);
  private readonly destroyRef = inject(DestroyRef);

  private readonly swaps = signal<readonly SwapRequest[]>([]);

  readonly pendingCount: Signal<number> = computed(() => {
    const actorId = this.currentUser.staffId();
    return this.swaps().filter((swap) => isAwaitingActor(swap, actorId)).length;
  });

  load(): void {
    this.swapRepository
      .watchAll()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((swaps) => this.swaps.set(swaps));
  }
}
