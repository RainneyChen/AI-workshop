import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ROSTER_MONTH } from '../../core/config/app-settings';
import { MonthRoster } from '../../domain/entities/roster-day.entity';
import { RosterRepository } from '../../domain/repositories/roster.repository';

@Injectable({ providedIn: 'root' })
export class GetMonthRosterUseCase {
  private readonly repository = inject(RosterRepository);

  execute(month: string = ROSTER_MONTH): Observable<MonthRoster> {
    return this.repository.getMonth(month);
  }
}
