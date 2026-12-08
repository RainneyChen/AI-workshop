import { CHIEF_ID, CHIEF_NAME } from '../../core/config/app-settings';
import { Staff } from '../../domain/entities/staff.entity';

/** 身分下拉的選項：`label` 給人看（姓名），`value` 給系統用（id；「未選擇」為空字串）。 */
export interface IdentityOption {
  readonly value: string;
  readonly label: string;
}

/** 依序回傳「未選擇」、全部醫師、「總醫師（CHIEF）」。 */
export function buildIdentityOptions(staff: readonly Staff[]): readonly IdentityOption[] {
  return [
    { value: '', label: '未選擇' },
    ...staff.map((member) => ({ value: member.id, label: member.name })),
    { value: CHIEF_ID, label: CHIEF_NAME },
  ];
}
