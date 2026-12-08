import { RuleCode } from './rule-code.vo';

export interface RuleViolation {
  readonly code: RuleCode;
  /** 中文說明，含姓名、日期（M/D）、班號。 */
  readonly message: string;
  /** 'YYYY-MM-DD'，由小到大；班號不存在時為空；持有人不符時為該班位日期。 */
  readonly dates: readonly string[];
}
