import { Injectable, effect, inject, signal } from '@angular/core';
import { Observable, defer, map, of, shareReplay, tap } from 'rxjs';
import { SCHEDULE_STORAGE_KEY } from '../../core/config/app-settings';
import { AuditEntry } from '../../domain/entities/audit-entry.entity';
import { Duty } from '../../domain/entities/duty.entity';
import { Staff } from '../../domain/entities/staff.entity';
import { SwapRequest } from '../../domain/entities/swap-request.entity';
import { SeedData } from '../seed/seed.dto';
import { SeedDataLoader } from '../seed/seed-data.loader';
import { LoggerService } from '../services/logger.service';

const STORAGE_VERSION = 1;

interface PersistedState {
  readonly version: number;
  readonly staff: readonly Staff[];
  readonly duties: readonly Duty[];
  readonly swaps: readonly SwapRequest[];
  readonly audit: readonly AuditEntry[];
}

function isPersistedState(value: unknown): value is PersistedState {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const state = value as Record<string, unknown>;
  return (
    state['version'] === STORAGE_VERSION &&
    Array.isArray(state['staff']) &&
    Array.isArray(state['duties']) &&
    Array.isArray(state['swaps']) &&
    Array.isArray(state['audit'])
  );
}

@Injectable({ providedIn: 'root' })
export class ScheduleDataStore {
  private readonly seedLoader = inject(SeedDataLoader);
  private readonly logger = inject(LoggerService);

  readonly staff = signal<readonly Staff[]>([]);
  readonly duties = signal<readonly Duty[]>([]);
  readonly swaps = signal<readonly SwapRequest[]>([]);
  readonly audit = signal<readonly AuditEntry[]>([]);

  /** 載入完成前不寫回，避免空資料蓋掉 localStorage 內已儲存的內容。 */
  private readonly loaded = signal(false);
  private initialization: Observable<void> | null = null;

  constructor() {
    effect(() => {
      const state = this.snapshot();
      if (this.loaded()) {
        this.write(state);
      }
    });
  }

  /** 同一時間只跑一次；已載入則直接完成。 */
  initialize(): Observable<void> {
    if (this.loaded()) {
      return of(undefined);
    }
    this.initialization ??= defer(() => {
      const restored = this.restore();
      return restored === null ? this.loadFromSeed() : this.apply(restored);
    }).pipe(shareReplay({ bufferSize: 1, refCount: false }));
    return this.initialization;
  }

  /** 清除 localStorage 後從種子重建。 */
  reset(): Observable<void> {
    localStorage.removeItem(SCHEDULE_STORAGE_KEY);
    return this.loadFromSeed();
  }

  private loadFromSeed(): Observable<void> {
    return this.seedLoader.load().pipe(
      tap((seed: SeedData) => this.applyState({ ...seed, audit: [] })),
      map(() => undefined),
    );
  }

  private apply(state: PersistedState): Observable<void> {
    this.applyState(state);
    return of(undefined);
  }

  private applyState(state: Omit<PersistedState, 'version'>): void {
    this.staff.set(state.staff);
    this.duties.set(state.duties);
    this.swaps.set(state.swaps);
    this.audit.set(state.audit);
    this.loaded.set(true);
    this.write(this.snapshot());
  }

  private snapshot(): PersistedState {
    return {
      version: STORAGE_VERSION,
      staff: this.staff(),
      duties: this.duties(),
      swaps: this.swaps(),
      audit: this.audit(),
    };
  }

  private write(state: PersistedState): void {
    localStorage.setItem(SCHEDULE_STORAGE_KEY, JSON.stringify(state));
  }

  private restore(): PersistedState | null {
    const text = localStorage.getItem(SCHEDULE_STORAGE_KEY);
    if (text === null) {
      return null;
    }
    try {
      const parsed: unknown = JSON.parse(text);
      if (isPersistedState(parsed)) {
        return parsed;
      }
    } catch {
      // 落到下面的 warn
    }
    this.logger.warn('localStorage 的班表資料損毀或版本不符，改讀種子檔。', 'STORAGE_INVALID');
    return null;
  }
}
