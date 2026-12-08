import { Observable } from 'rxjs';
import { AuditEntry } from '../entities/audit-entry.entity';

export abstract class AuditLogRepository {
  /** 同步寫入，不需訂閱。 */
  abstract add(entry: AuditEntry): void;
  abstract watchAll(): Observable<readonly AuditEntry[]>;
}
