import { Injectable, signal } from '@angular/core';
import { Staff } from '../../domain/entities/staff.entity';

@Injectable({ providedIn: 'root' })
export class StaffStore {
  readonly staff = signal<readonly Staff[]>([]);

  load(): void {
    throw new Error('not implemented');
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  nameOf(id: string): string {
    throw new Error('not implemented');
  }
}
