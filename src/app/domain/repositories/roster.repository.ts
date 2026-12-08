import { Observable } from 'rxjs';
import { DutySummary } from '../entities/duty-summary.entity';
import { MonthRoster } from '../entities/roster-day.entity';

export abstract class RosterRepository {
  abstract getMonth(month: string): Observable<MonthRoster>;
  abstract getDutySummary(staffId: string, month: string): Observable<DutySummary>;
}
