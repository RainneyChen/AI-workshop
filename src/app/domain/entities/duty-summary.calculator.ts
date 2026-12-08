import { DutySummary } from './duty-summary.entity';
import { RosterDay } from './roster-day.entity';
import { Staff } from './staff.entity';

/** 計算指定醫師在 days 中的總班數與假日班數。 */
export function calculateDutySummary(days: readonly RosterDay[], staff: Staff): DutySummary {
  let totalCount = 0;
  let holidayCount = 0;

  for (const day of days) {
    const ownSlots = Object.values(day.duties).filter((slot) => slot.staffId === staff.id).length;
    totalCount += ownSlots;
    if (day.holiday) {
      holidayCount += ownSlots;
    }
  }

  return { staffId: staff.id, staffName: staff.name, totalCount, holidayCount };
}
