import { Duty } from '../entities/duty.entity';
import { Staff } from '../entities/staff.entity';
import { DutyPair, findConsecutiveDutyPairs } from '../rules/consecutive-duty';
import { MONTHLY_DUTY_LIMIT } from '../rules/duty-rules.constants';
import { isHoliday } from '../value-objects/holiday-calendar.vo';

export interface StatisticsRow {
  readonly staffId: string;
  readonly staffName: string;
  readonly totalCount: number;
  readonly holidayCount: number;
  /** 個人總班數 − 全體平均，已捨入到 2 位小數。 */
  readonly diffFromAverage: number;
  /** totalCount 大於每月上限。 */
  readonly overLimit: boolean;
  readonly consecutivePairs: readonly DutyPair[];
}

export interface DutyStatistics {
  readonly totalDuties: number;
  /** 已捨入到 2 位小數；沒有醫師時為 0。 */
  readonly averageCount: number;
  /** 已排序：總班數遞減，相同時醫師編號遞增。 */
  readonly rows: readonly StatisticsRow[];
}

/** 統計指定月份（'YYYY-MM'）的值班數。 */
export function calculateStatistics(staff: readonly Staff[], duties: readonly Duty[], month: string): DutyStatistics {
  const monthDuties = duties.filter((duty) => duty.date.slice(0, 7) === month);

  const counted = staff.map((member) => {
    const own = monthDuties.filter((duty) => duty.staffId === member.id);
    return {
      member,
      totalCount: own.length,
      holidayCount: own.filter((duty) => isHoliday(duty.date)).length,
    };
  });

  const totalDuties = counted.reduce((sum, item) => sum + item.totalCount, 0);
  const rawAverage = staff.length === 0 ? 0 : totalDuties / staff.length;

  const rows = counted
    .map<StatisticsRow>(({ member, totalCount, holidayCount }) => ({
      staffId: member.id,
      staffName: member.name,
      totalCount,
      holidayCount,
      diffFromAverage: round2(totalCount - rawAverage),
      overLimit: totalCount > MONTHLY_DUTY_LIMIT,
      consecutivePairs: findConsecutiveDutyPairs(monthDuties, member.id),
    }))
    .sort((a, b) => b.totalCount - a.totalCount || compareText(a.staffId, b.staffId));

  return { totalDuties, averageCount: round2(rawAverage), rows };
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
