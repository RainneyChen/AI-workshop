import { SwapDraft } from '../entities/swap-draft.entity';
import { ScheduleState } from './schedule-state.entity';
import { RuleViolation } from './rule-violation.entity';

/** 檢查換班草稿是否違反規則；不修改 state，回傳全部違規（依規則順序）。 */
export function evaluateSwap(
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  state: ScheduleState,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  draft: SwapDraft,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  baseDate: string,
): readonly RuleViolation[] {
  throw new Error('not implemented');
}
