import { DutySummary } from './duty-summary.entity';
import { RosterDay } from './roster-day.entity';
import { Staff } from './staff.entity';

/** 計算指定醫師在 days 中的總班數與假日班數。 */
export function calculateDutySummary(days: readonly RosterDay[], staff: Staff): DutySummary {
  throw new Error('not implemented');
}
