import { Duty } from '../entities/duty.entity';

/** 某位醫師相差 ≤ 1 個日曆日的一對班位；first 的日期不晚於 second。 */
export interface DutyPair {
  readonly first: Duty;
  readonly second: Duty;
}

/** 某位醫師全部班位中，相差 ≤ 1 天的成對班位（含同一天），日期由小到大，每對只出現一次。 */
export function findConsecutiveDutyPairs(_duties: readonly Duty[], _staffId: string): readonly DutyPair[] {
  throw new Error('not implemented');
}
