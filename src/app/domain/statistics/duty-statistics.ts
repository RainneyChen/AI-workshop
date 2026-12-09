import { Duty } from '../entities/duty.entity';
import { Staff } from '../entities/staff.entity';
import { DutyPair } from '../rules/consecutive-duty';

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
  void staff;
  void duties;
  void month;
  throw new Error('not implemented');
}
