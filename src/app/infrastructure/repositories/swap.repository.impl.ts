import { Injectable, Injector, inject } from '@angular/core';
import { Observable, switchMap } from 'rxjs';
import { SwapRequest } from '../../domain/entities/swap-request.entity';
import { SwapRepository } from '../../domain/repositories/swap.repository';
import { ScheduleDataStore } from '../storage/schedule-data.store';
import { watchSignal } from '../storage/watch-signal';

@Injectable()
export class SwapRepositoryImpl extends SwapRepository {
  private readonly data = inject(ScheduleDataStore);
  private readonly injector = inject(Injector);

  getAll(): readonly SwapRequest[] {
    return this.data.swaps();
  }

  watchAll(): Observable<readonly SwapRequest[]> {
    return this.data.initialize().pipe(switchMap(() => watchSignal(this.injector, () => this.data.swaps())));
  }

  getById(id: string): SwapRequest | undefined {
    return this.data.swaps().find((swap) => swap.id === id);
  }

  add(swap: SwapRequest): void {
    this.data.swaps.update((swaps) => [...swaps, swap]);
  }

  update(swap: SwapRequest): void {
    this.data.swaps.update((swaps) => swaps.map((existing) => (existing.id === swap.id ? swap : existing)));
  }
}
