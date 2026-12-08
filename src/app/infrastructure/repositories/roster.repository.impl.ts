import { Injectable, Injector, inject } from '@angular/core';
import { Observable, switchMap } from 'rxjs';
import { buildMonthRoster } from '../../domain/entities/month-roster.builder';
import { MonthRoster } from '../../domain/entities/roster-day.entity';
import { RosterRepository } from '../../domain/repositories/roster.repository';
import { ScheduleDataStore } from '../storage/schedule-data.store';
import { watchSignal } from '../storage/watch-signal';

@Injectable()
export class RosterRepositoryImpl extends RosterRepository {
  private readonly data = inject(ScheduleDataStore);
  private readonly injector = inject(Injector);

  watchMonth(month: string): Observable<MonthRoster> {
    return this.data
      .initialize()
      .pipe(
        switchMap(() =>
          watchSignal(this.injector, () => buildMonthRoster(month, this.data.duties(), this.data.staff())),
        ),
      );
  }
}
