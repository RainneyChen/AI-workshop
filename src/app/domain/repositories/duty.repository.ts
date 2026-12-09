import { Observable } from 'rxjs';
import { Duty } from '../entities/duty.entity';

export abstract class DutyRepository {
  /** 目前班表的快照；資料層未初始化時為空陣列。 */
  abstract getAll(): readonly Duty[];
  abstract watchAll(): Observable<readonly Duty[]>;
  /** 依 dutyId 取代班表中對應的班位；同步寫入。 */
  abstract update(duties: readonly Duty[]): void;
}
