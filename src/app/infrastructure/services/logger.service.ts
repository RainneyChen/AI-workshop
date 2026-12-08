import { Injectable } from '@angular/core';

export enum LogLevel {
  DEBUG = 'DEBUG',
  INFO = 'INFO',
  WARN = 'WARN',
  ERROR = 'ERROR',
  FATAL = 'FATAL',
}

export interface LogEntry {
  readonly timestamp: string;
  readonly level: LogLevel;
  readonly service: string;
  readonly correlationId: string;
  readonly userId: string;
  readonly errorCode: string | null;
  readonly message: string;
}

const SERVICE_NAME = 'dutyswap-web';
const ANONYMOUS_USER = 'anonymous';

@Injectable({ providedIn: 'root' })
export class LoggerService {
  private readonly correlationId = crypto.randomUUID();
  private userId = ANONYMOUS_USER;

  /** 目前身分改變時由身分 store 呼叫；null 表示未選擇。 */
  setUserId(userId: string | null): void {
    this.userId = userId ?? ANONYMOUS_USER;
  }

  debug(message: string): void {
    this.write(LogLevel.DEBUG, message, null);
  }

  info(message: string): void {
    this.write(LogLevel.INFO, message, null);
  }

  warn(message: string, errorCode: string | null = null): void {
    this.write(LogLevel.WARN, message, errorCode);
  }

  error(message: string, errorCode: string | null = null): void {
    this.write(LogLevel.ERROR, message, errorCode);
  }

  fatal(message: string, errorCode: string | null = null): void {
    this.write(LogLevel.FATAL, message, errorCode);
  }

  private write(level: LogLevel, message: string, errorCode: string | null): void {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      service: SERVICE_NAME,
      correlationId: this.correlationId,
      userId: this.userId,
      errorCode,
      message,
    };
    switch (level) {
      case LogLevel.DEBUG:
        console.debug(entry);
        break;
      case LogLevel.INFO:
        console.info(entry);
        break;
      case LogLevel.WARN:
        console.warn(entry);
        break;
      default:
        console.error(entry);
    }
  }
}
