import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Staff } from '../../domain/entities/staff.entity';
import { StaffRepository } from '../../domain/repositories/staff.repository';

@Injectable({ providedIn: 'root' })
export class ListStaffUseCase {
  private readonly repository = inject(StaffRepository);

  execute(): Observable<readonly Staff[]> {
    return this.repository.list();
  }
}
