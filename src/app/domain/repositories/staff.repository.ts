import { Observable } from 'rxjs';
import { Staff } from '../entities/staff.entity';

export abstract class StaffRepository {
  abstract list(): Observable<readonly Staff[]>;
  /** 目前醫師清單的快照；資料層未初始化時為空陣列。 */
  abstract getAll(): readonly Staff[];
}
