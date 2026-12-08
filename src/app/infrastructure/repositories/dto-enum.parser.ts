import { AppError, ErrorCategory } from '../../domain/errors/app-error.error';
import { DayOfWeek } from '../../domain/value-objects/day-of-week.vo';
import { Line } from '../../domain/value-objects/line.vo';

const INVALID_DATA_MESSAGE = '伺服器回傳的資料格式不正確，請稍後再試。';

function parseEnum<T extends string>(enumObject: Record<string, T>, value: string): T {
  const matched = Object.values(enumObject).find((candidate) => candidate === value);
  if (matched === undefined) {
    throw new AppError(ErrorCategory.Unknown, INVALID_DATA_MESSAGE);
  }
  return matched;
}

/** 後端字串轉 Line；未知值丟出 AppError(Unknown)。 */
export function parseLine(value: string): Line {
  return parseEnum(Line, value);
}

/** 後端字串轉 DayOfWeek；未知值丟出 AppError(Unknown)。 */
export function parseDayOfWeek(value: string): DayOfWeek {
  return parseEnum(DayOfWeek, value);
}
