import { Injectable, Injector, inject } from '@angular/core';
import { Observable, map, shareReplay, switchMap } from 'rxjs';
import { Duty } from '../../domain/entities/duty.entity';
import { DutyRepository } from '../../domain/repositories/duty.repository';
import { SeedDataLoader } from '../seed/seed-data.loader';
import { ScheduleDataStore } from '../storage/schedule-data.store';
import { watchSignal } from '../storage/watch-signal';

@Injectable()
export class DutyRepositoryImpl extends DutyRepository {
  private readonly data = inject(ScheduleDataStore);
  private readonly injector = inject(Injector);
  private readonly seedLoader = inject(SeedDataLoader);

  getAll(): readonly Duty[] {
    return this.data.duties();
  }

  watchAll(): Observable<readonly Duty[]> {
    return this.data.initialize().pipe(switchMap(() => watchSignal(this.injector, () => this.data.duties())));
  }

  update(duties: readonly Duty[]): void {
    const replacements = new Map(duties.map((duty) => [duty.dutyId, duty]));
    this.data.duties.update((current) => current.map((duty) => replacements.get(duty.dutyId) ?? duty));
  }

  /** shareReplay(1) 預設不快取錯誤（resetOnError），重試時會重新讀取。 */
  private readonly seedDuties$: Observable<readonly Duty[]> = this.seedLoader.load().pipe(
    map((seed) => seed.duties),
    shareReplay(1),
  );

  seedDuties(): Observable<readonly Duty[]> {
    return this.seedDuties$;
  }
}
