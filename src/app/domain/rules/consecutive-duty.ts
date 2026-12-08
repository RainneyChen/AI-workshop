import { Duty } from '../entities/duty.entity';

/** 某位醫師相差 ≤ 1 個日曆日的一對班位；first 的日期不晚於 second。 */
export interface DutyPair {
  readonly first: Duty;
  readonly second: Duty;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function toDayNumber(date: string): number {
  const [year, month, day] = date.split('-').map(Number);
  return Date.UTC(year, month - 1, day) / MS_PER_DAY;
}

function compareDuties(a: Duty, b: Duty): number {
  if (a.date !== b.date) {
    return a.date < b.date ? -1 : 1;
  }
  if (a.line !== b.line) {
    return a.line < b.line ? -1 : 1;
  }
  return a.dutyId < b.dutyId ? -1 : a.dutyId > b.dutyId ? 1 : 0;
}

/** 某位醫師全部班位中，相差 ≤ 1 天的成對班位（含同一天），日期由小到大，每對只出現一次。 */
export function findConsecutiveDutyPairs(duties: readonly Duty[], staffId: string): readonly DutyPair[] {
  const own = duties.filter((duty) => duty.staffId === staffId).sort(compareDuties);
  const pairs: DutyPair[] = [];
  for (let i = 0; i < own.length; i++) {
    for (let j = i + 1; j < own.length; j++) {
      if (toDayNumber(own[j].date) - toDayNumber(own[i].date) > 1) {
        break;
      }
      pairs.push({ first: own[i], second: own[j] });
    }
  }
  return pairs;
}
