import { Observable } from 'rxjs';
import { MonthRoster } from '../entities/roster-day.entity';

export abstract class RosterRepository {
  /** 持續推送該月班表；資料變動時推送新值。 */
  abstract watchMonth(month: string): Observable<MonthRoster>;
}
