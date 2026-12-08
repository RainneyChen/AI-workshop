import { Injectable, Injector, inject } from '@angular/core';
import { Observable, switchMap } from 'rxjs';
import { AuditEntry } from '../../domain/entities/audit-entry.entity';
import { AuditLogRepository } from '../../domain/repositories/audit-log.repository';
import { ScheduleDataStore } from '../storage/schedule-data.store';
import { watchSignal } from '../storage/watch-signal';

@Injectable()
export class AuditLogRepositoryImpl extends AuditLogRepository {
  private readonly data = inject(ScheduleDataStore);
  private readonly injector = inject(Injector);

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  add(entry: AuditEntry): void {
    throw new Error('not implemented');
  }

  watchAll(): Observable<readonly AuditEntry[]> {
    return this.data.initialize().pipe(switchMap(() => watchSignal(this.injector, () => this.data.audit())));
  }
}
