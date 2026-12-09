import { Injectable, inject, signal } from '@angular/core';
import { take } from 'rxjs';
import { ListStaffUseCase } from '../../application/use-cases/list-staff.use-case';
import { Staff } from '../../domain/entities/staff.entity';
import { LoggerService } from '../../infrastructure/services/logger.service';
import { CurrentUserStore } from './current-user.store';

/** 醫師清單；申請頁與頁首身分下拉共用，不必先載入月曆。 */
@Injectable({ providedIn: 'root' })
export class StaffStore {
  private readonly listStaff = inject(ListStaffUseCase);
  private readonly currentUser = inject(CurrentUserStore);
  private readonly logger = inject(LoggerService);

  readonly staff = signal<readonly Staff[]>([]);

  load(): void {
    this.listStaff
      .execute()
      .pipe(take(1))
      .subscribe({
        next: (staff) => {
          this.staff.set(staff);
          this.currentUser.setKnownStaffIds(staff.map((member) => member.id));
        },
        error: () => this.logger.error('載入醫師清單失敗'),
      });
  }

  /** 找不到時回傳 id 本身。 */
  nameOf(id: string): string {
    return this.staff().find((member) => member.id === id)?.name ?? id;
  }
}
