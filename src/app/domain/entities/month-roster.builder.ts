import { dayOfWeekOf } from '../value-objects/day-of-week.vo';
import { isHoliday } from '../value-objects/holiday-calendar.vo';
import { Line } from '../value-objects/line.vo';
import { Duty } from './duty.entity';
import { DutySlot, MonthRoster, RosterDay } from './roster-day.entity';
import { Staff } from './staff.entity';

/** 補滿 month（'YYYY-MM'）每一天，並把班位依線別放進當天。 */
export function buildMonthRoster(month: string, duties: readonly Duty[], staff: readonly Staff[]): MonthRoster {
  const [year, monthNumber] = month.split('-').map(Number);
  const dayCount = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const staffNames = new Map(staff.map((member) => [member.id, member.name]));

  const slotsByDate = new Map<string, Partial<Record<Line, DutySlot>>>();
  for (const duty of duties) {
    const slots = slotsByDate.get(duty.date) ?? {};
    slots[duty.line] = {
      dutyId: duty.dutyId,
      line: duty.line,
      staffId: duty.staffId,
      staffName: staffNames.get(duty.staffId) ?? duty.staffId,
    };
    slotsByDate.set(duty.date, slots);
  }

  const days: RosterDay[] = Array.from({ length: dayCount }, (_, index) => {
    const date = `${month}-${String(index + 1).padStart(2, '0')}`;
    return {
      date,
      dayOfWeek: dayOfWeekOf(date),
      holiday: isHoliday(date),
      duties: slotsByDate.get(date) ?? {},
    };
  });

  return { month, days };
}
