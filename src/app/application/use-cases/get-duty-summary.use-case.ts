import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ROSTER_MONTH } from '../../core/config/app-settings';
import { DutySummary } from '../../domain/entities/duty-summary.entity';
import { RosterRepository } from '../../domain/repositories/roster.repository';

@Injectable({ providedIn: 'root' })
export class GetDutySummaryUseCase {
  private readonly repository = inject(RosterRepository);

  execute(staffId: string, month: string = ROSTER_MONTH): Observable<DutySummary> {
    return this.repository.getDutySummary(staffId, month);
  }
}
