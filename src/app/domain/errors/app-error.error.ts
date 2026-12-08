export enum ErrorCategory {
  Validation = 'Validation',
  Authentication = 'Authentication',
  Authorization = 'Authorization',
  NotFound = 'NotFound',
  Network = 'Network',
  Server = 'Server',
  Unknown = 'Unknown',
}

export class AppError extends Error {
  constructor(
    readonly category: ErrorCategory,
    readonly userMessage: string,
  ) {
    super(userMessage);
    this.name = 'AppError';
  }
}
