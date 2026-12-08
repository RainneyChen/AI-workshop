import { Injectable, Injector, inject } from '@angular/core';
import { Observable, defer, of, switchMap } from 'rxjs';
import { AuditEntry } from '../../domain/entities/audit-entry.entity';
import { AuditLogRepository } from '../../domain/repositories/audit-log.repository';
import { ScheduleDataStore } from '../storage/schedule-data.store';
import { watchSignal } from '../storage/watch-signal';

@Injectable()
export class AuditLogRepositoryImpl extends AuditLogRepository {
  private readonly data = inject(ScheduleDataStore);
  private readonly injector = inject(Injector);

  add(entry: AuditEntry): Observable<void> {
    return defer(() => {
      this.data.audit.update((entries) => [...entries, entry]);
      return of(undefined);
    });
  }

  watchAll(): Observable<readonly AuditEntry[]> {
    return this.data.initialize().pipe(switchMap(() => watchSignal(this.injector, () => this.data.audit())));
  }
}
