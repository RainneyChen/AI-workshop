import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { errorInterceptor } from './core/interceptors/error.interceptor';
import { loadingInterceptor } from './core/interceptors/loading.interceptor';
import { loggingInterceptor } from './core/interceptors/logging.interceptor';
import { AuditLogRepository } from './domain/repositories/audit-log.repository';
import { RosterRepository } from './domain/repositories/roster.repository';
import { StaffRepository } from './domain/repositories/staff.repository';
import { AuditLogRepositoryImpl } from './infrastructure/repositories/audit-log.repository.impl';
import { RosterRepositoryImpl } from './infrastructure/repositories/roster.repository.impl';
import { StaffRepositoryImpl } from './infrastructure/repositories/staff.repository.impl';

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
  ],
};
