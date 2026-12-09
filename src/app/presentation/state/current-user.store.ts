import { Injectable, Signal, computed, effect, inject, signal } from '@angular/core';
import { CHIEF_ID } from '../../domain/value-objects/chief.vo';
import { LoggerService } from '../../infrastructure/services/logger.service';

export const CURRENT_STAFF_STORAGE_KEY = 'dutyswap.currentStaffId';

/**
 * 目前身分（示範用，非登入）。
 *
 * 為避免與 RosterStore 循環依賴，本 store 不注入 RosterStore；
 * 醫師清單由 RosterStore 載入後呼叫 `setKnownStaffIds` 提供。
 * 清單尚未提供（null）時，保留 sessionStorage 讀到的值；提供後不在清單內的 id 視為 null（總醫師 CHIEF 除外）。
 */
@Injectable({ providedIn: 'root' })
export class CurrentUserStore {
  private readonly logger = inject(LoggerService);
  private readonly storedStaffId = signal<string | null>(sessionStorage.getItem(CURRENT_STAFF_STORAGE_KEY));
  private readonly knownStaffIds = signal<readonly string[] | null>(null);

  /** 目前身分的 staffId；null 代表「未選擇」。 */
  readonly staffId: Signal<string | null> = computed(() => {
    const id = this.storedStaffId();
    const known = this.knownStaffIds();
    if (id === null || known === null) return id;
    return id === CHIEF_ID || known.includes(id) ? id : null;
  });

  /** 醫師身分的 staffId；總醫師（CHIEF）沒有班位，視為 null。 */
  readonly residentId: Signal<string | null> = computed(() => {
    const id = this.staffId();
    return id === CHIEF_ID ? null : id;
  });

  constructor() {
    effect(() => this.logger.setUserId(this.staffId()));
  }

  set(staffId: string | null): void {
    if (staffId === null) {
      sessionStorage.removeItem(CURRENT_STAFF_STORAGE_KEY);
    } else {
      sessionStorage.setItem(CURRENT_STAFF_STORAGE_KEY, staffId);
    }
    this.storedStaffId.set(staffId);
  }

  setKnownStaffIds(ids: readonly string[]): void {
    this.knownStaffIds.set(ids);
  }
}
