import { Observable } from 'rxjs';
import { Staff } from '../entities/staff.entity';

export abstract class StaffRepository {
  abstract list(): Observable<readonly Staff[]>;
}
