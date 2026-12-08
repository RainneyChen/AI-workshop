import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AppError, ErrorCategory } from '../../domain/errors/app-error.error';
import { LoggerService } from '../../infrastructure/services/logger.service';

const USER_MESSAGES: Readonly<Record<ErrorCategory, string>> = {
  [ErrorCategory.Validation]: '請求內容有誤，請稍後再試。',
  [ErrorCategory.Authentication]: '尚未登入或登入已失效。',
  [ErrorCategory.Authorization]: '您沒有權限執行此操作。',
  [ErrorCategory.NotFound]: '找不到要求的資料。',
  [ErrorCategory.Network]: '無法連線到伺服器，請檢查網路後重試。',
  [ErrorCategory.Server]: '伺服器暫時發生問題，請稍後再試。',
  [ErrorCategory.Unknown]: '發生未預期的錯誤，請稍後再試。',
};

const STATUS_NETWORK = 0;
const STATUS_BAD_REQUEST = 400;
const STATUS_UNAUTHORIZED = 401;
const STATUS_FORBIDDEN = 403;
const STATUS_NOT_FOUND = 404;
const STATUS_SERVER_ERROR_MIN = 500;

function categorize(status: number): ErrorCategory {
  if (status === STATUS_NETWORK) return ErrorCategory.Network;
  if (status === STATUS_BAD_REQUEST) return ErrorCategory.Validation;
  if (status === STATUS_UNAUTHORIZED) return ErrorCategory.Authentication;
  if (status === STATUS_FORBIDDEN) return ErrorCategory.Authorization;
  if (status === STATUS_NOT_FOUND) return ErrorCategory.NotFound;
  if (status >= STATUS_SERVER_ERROR_MIN) return ErrorCategory.Server;
  return ErrorCategory.Unknown;
}

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const logger = inject(LoggerService);

  return next(req).pipe(
    catchError((error: unknown) => {
      const status = error instanceof HttpErrorResponse ? error.status : -1;
      const category = categorize(status);
      logger.error(`${req.method} ${req.urlWithParams} 失敗（status ${status}）`, category);
      return throwError(() => new AppError(category, USER_MESSAGES[category]));
    }),
  );
};
