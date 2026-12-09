import { Injectable, Injector, inject } from '@angular/core';
import { Observable, switchMap } from 'rxjs';
import { Duty } from '../../domain/entities/duty.entity';
import { DutyRepository } from '../../domain/repositories/duty.repository';
import { ScheduleDataStore } from '../storage/schedule-data.store';
import { watchSignal } from '../storage/watch-signal';

@Injectable()
export class DutyRepositoryImpl extends DutyRepository {
  private readonly data = inject(ScheduleDataStore);
  private readonly injector = inject(Injector);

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

  seedDuties(): Observable<readonly Duty[]> {
    throw new Error('not implemented');
  }
}
