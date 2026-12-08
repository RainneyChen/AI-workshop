import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { errorInterceptor } from './core/interceptors/error.interceptor';
import { loadingInterceptor } from './core/interceptors/loading.interceptor';
import { loggingInterceptor } from './core/interceptors/logging.interceptor';
import { Clock } from './application/services/clock';
import { AuditLogRepository } from './domain/repositories/audit-log.repository';
import { DutyRepository } from './domain/repositories/duty.repository';
import { RosterRepository } from './domain/repositories/roster.repository';
import { StaffRepository } from './domain/repositories/staff.repository';
import { SwapRepository } from './domain/repositories/swap.repository';
import { AuditLogRepositoryImpl } from './infrastructure/repositories/audit-log.repository.impl';
import { DutyRepositoryImpl } from './infrastructure/repositories/duty.repository.impl';
import { RosterRepositoryImpl } from './infrastructure/repositories/roster.repository.impl';
import { StaffRepositoryImpl } from './infrastructure/repositories/staff.repository.impl';
import { SwapRepositoryImpl } from './infrastructure/repositories/swap.repository.impl';
import { SystemClock } from './infrastructure/services/system-clock';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    // 順序由外到內：logging 最靠近網路，才能看到原始 HttpErrorResponse 的狀態碼；error 再轉成 AppError。
    // 種子檔（data/*.json）仍透過 HttpClient 讀取。
    provideHttpClient(withInterceptors([loadingInterceptor, errorInterceptor, loggingInterceptor])),
    { provide: StaffRepository, useClass: StaffRepositoryImpl },
    { provide: RosterRepository, useClass: RosterRepositoryImpl },
    { provide: AuditLogRepository, useClass: AuditLogRepositoryImpl },
    { provide: DutyRepository, useClass: DutyRepositoryImpl },
    { provide: SwapRepository, useClass: SwapRepositoryImpl },
    { provide: Clock, useClass: SystemClock },
  ],
};
