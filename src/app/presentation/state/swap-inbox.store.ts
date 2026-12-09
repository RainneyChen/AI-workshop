import { Injectable, Signal, computed } from '@angular/core';

/** 導覽列「待我處理」數量；root 層級，隨應用程式存活。 */
@Injectable({ providedIn: 'root' })
export class SwapInboxStore {
  readonly pendingCount: Signal<number> = computed(() => {
    throw new Error('not implemented');
  });

  load(): void {
    throw new Error('not implemented');
  }
}
