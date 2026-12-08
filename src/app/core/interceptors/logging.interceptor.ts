import { HttpErrorResponse, HttpEventType, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { tap } from 'rxjs';
import { LoggerService } from '../../infrastructure/services/logger.service';

export const loggingInterceptor: HttpInterceptorFn = (req, next) => {
  const logger = inject(LoggerService);
  const startedAt = performance.now();

  const logResult = (status: number): void => {
    const elapsedMs = Math.round(performance.now() - startedAt);
    logger.debug(`${req.method} ${req.urlWithParams} → ${status}（${elapsedMs} ms）`);
  };

  return next(req).pipe(
    tap({
      next: (event) => {
        if (event.type === HttpEventType.Response) {
          logResult(event.status);
        }
      },
      error: (error: unknown) => logResult(error instanceof HttpErrorResponse ? error.status : -1),
    }),
  );
};
