import { Duty } from '../entities/duty.entity';
import { Staff } from '../entities/staff.entity';

/** 規則檢查用的班表快照：全部醫師與全部班位。 */
export interface ScheduleState {
  readonly staff: readonly Staff[];
  readonly duties: readonly Duty[];
}
