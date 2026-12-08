import { Observable } from 'rxjs';
import { AuditEntry } from '../entities/audit-entry.entity';

export abstract class AuditLogRepository {
  abstract add(entry: AuditEntry): Observable<void>;
  abstract watchAll(): Observable<readonly AuditEntry[]>;
}
