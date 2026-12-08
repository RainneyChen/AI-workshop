import { DayOfWeek, dayOfWeekOf } from './day-of-week.vo';

/** 週六、週日為假日。date 格式 'YYYY-MM-DD'。 */
export function isHoliday(date: string): boolean {
  const dayOfWeek = dayOfWeekOf(date);
  return dayOfWeek === DayOfWeek.SATURDAY || dayOfWeek === DayOfWeek.SUNDAY;
}
