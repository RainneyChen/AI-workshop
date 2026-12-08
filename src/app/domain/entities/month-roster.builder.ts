import { Staff } from './staff.entity';
import { Duty } from './duty.entity';
import { MonthRoster } from './roster-day.entity';

/** 補滿 month（'YYYY-MM'）每一天，並把班位依線別放進當天。 */
export function buildMonthRoster(month: string, duties: readonly Duty[], staff: readonly Staff[]): MonthRoster {
  throw new Error('not implemented');
}
