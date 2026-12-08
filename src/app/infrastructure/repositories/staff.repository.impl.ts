import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { Staff } from '../../domain/entities/staff.entity';
import { StaffRepository } from '../../domain/repositories/staff.repository';
import { ScheduleDataStore } from '../storage/schedule-data.store';

@Injectable()
export class StaffRepositoryImpl extends StaffRepository {
  private readonly data = inject(ScheduleDataStore);

  list(): Observable<readonly Staff[]> {
    return this.data.initialize().pipe(map(() => this.data.staff()));
  }

  getAll(): readonly Staff[] {
    throw new Error('not implemented');
  }
}
