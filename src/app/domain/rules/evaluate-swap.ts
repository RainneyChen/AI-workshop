import { Duty } from '../entities/duty.entity';
import { Staff } from '../entities/staff.entity';
import { SwapDraft } from '../entities/swap-draft.entity';
import { LINE_LABELS } from '../value-objects/line.vo';
import { SwapType } from '../value-objects/swap-type.vo';
import { findConsecutiveDutyPairs } from './consecutive-duty';
import { MONTHLY_DUTY_LIMIT } from './duty-rules.constants';
import { RuleCode } from './rule-code.vo';
import { RuleViolation } from './rule-violation.entity';
import { ScheduleState } from './schedule-state.entity';

/** 'YYYY-MM-DD' → 'M/D' */
function formatMonthDay(date: string): string {
  const [, month, day] = date.split('-').map(Number);
  return `${month}/${day}`;
}

/** 依 dates[0] 遞增排序（沒有日期的排在前），日期相同時維持原順序。 */
function sortByFirstDate(violations: readonly RuleViolation[]): RuleViolation[] {
  return violations
    .map((violation, index) => ({ violation, index }))
    .sort((a, b) => {
      const dateA = a.violation.dates[0] ?? '';
      const dateB = b.violation.dates[0] ?? '';
      if (dateA !== dateB) {
        return dateA < dateB ? -1 : 1;
      }
      return a.index - b.index;
    })
    .map((entry) => entry.violation);
}

/** 檢查換班草稿是否違反規則；不修改 state，回傳全部違規（依規則順序）。 */
export function evaluateSwap(state: ScheduleState, draft: SwapDraft, baseDate: string): readonly RuleViolation[] {
  const staffById = new Map<string, Staff>(state.staff.map((staff) => [staff.id, staff]));
  const dutyById = new Map<string, Duty>(state.duties.map((duty) => [duty.dutyId, duty]));
  const nameOf = (staffId: string): string => staffById.get(staffId)?.name ?? staffId;

  const isSwap = draft.type === SwapType.SWAP;
  const duty = dutyById.get(draft.dutyId);
  const dutyBack = isSwap ? dutyById.get(draft.dutyBackId) : undefined;

  // 規則 0、1、2：當事人、班號存在、持有人（不通過就不再檢查其他規則）
  const basicViolations: RuleViolation[] = [];
  for (const partyId of [draft.requesterId, draft.targetId]) {
    if (!staffById.has(partyId)) {
      basicViolations.push({
        code: RuleCode.STAFF_NOT_FOUND,
        message: `醫師 ${partyId} 不存在`,
        dates: [],
      });
    }
  }
  if (draft.requesterId === draft.targetId) {
    basicViolations.push({
      code: RuleCode.SAME_STAFF,
      message: `申請人與對象不能是同一人（${nameOf(draft.requesterId)}）`,
      dates: [],
    });
  }
  if (!duty) {
    basicViolations.push({
      code: RuleCode.DUTY_NOT_FOUND,
      message: `班號 ${draft.dutyId} 不存在`,
      dates: [],
    });
  }
  if (isSwap && !dutyBack) {
    basicViolations.push({
      code: RuleCode.DUTY_NOT_FOUND,
      message: `班號 ${draft.dutyBackId} 不存在`,
      dates: [],
    });
  }
  if (duty && duty.staffId !== draft.requesterId) {
    basicViolations.push({
      code: RuleCode.NOT_DUTY_OWNER,
      message: `班號 ${duty.dutyId} 目前屬於 ${nameOf(duty.staffId)}，不是 ${nameOf(draft.requesterId)}`,
      dates: [duty.date],
    });
  }
  if (dutyBack && dutyBack.staffId !== draft.targetId) {
    basicViolations.push({
      code: RuleCode.NOT_DUTY_OWNER,
      message: `班號 ${dutyBack.dutyId} 目前屬於 ${nameOf(dutyBack.staffId)}，不是 ${nameOf(draft.targetId)}`,
      dates: [dutyBack.date],
    });
  }
  if (basicViolations.length > 0 || !duty) {
    return basicViolations;
  }

  // 每個「接手人 → 接手的班位」；互換時雙方各一筆，代班只有對象
  const takeovers: { readonly staffId: string; readonly duty: Duty }[] = [{ staffId: draft.targetId, duty }];
  if (dutyBack) {
    takeovers.push({ staffId: draft.requesterId, duty: dutyBack });
  }

  // 規則 3：跨線別
  const crossLine: RuleViolation[] = [];
  for (const takeover of takeovers) {
    const taker = staffById.get(takeover.staffId);
    if (taker && taker.line !== takeover.duty.line) {
      crossLine.push({
        code: RuleCode.CROSS_LINE,
        message: `${taker.name}屬於${LINE_LABELS[taker.line]}，不能接手 ${formatMonthDay(takeover.duty.date)} 的${LINE_LABELS[takeover.duty.line]}班位`,
        dates: [takeover.duty.date],
      });
    }
  }

  // 規則 4：過去日期（基準日當天也算）
  const pastDate: RuleViolation[] = [];
  for (const involved of takeovers) {
    if (involved.duty.date <= baseDate) {
      pastDate.push({
        code: RuleCode.PAST_DATE,
        message: `${formatMonthDay(involved.duty.date)} 是今天（${formatMonthDay(baseDate)}）或更早的班，不能換班`,
        dates: [involved.duty.date],
      });
    }
  }

  // 換班生效後的班表（複本，不動 state）
  const acquiredByStaff = new Map<string, Set<string>>(takeovers.map((t) => [t.staffId, new Set([t.duty.dutyId])]));
  const swappedDuties: readonly Duty[] = state.duties.map((current) => {
    const newOwner = takeovers.find((t) => t.duty.dutyId === current.dutyId)?.staffId;
    return newOwner === undefined ? current : { ...current, staffId: newOwner };
  });

  // 規則 5：連續值班（申請人與對象，看換班後整份個人班表）
  const consecutive: RuleViolation[] = [];
  for (const partyId of [draft.requesterId, draft.targetId]) {
    const acquired = acquiredByStaff.get(partyId);
    const name = nameOf(partyId);
    for (const pair of findConsecutiveDutyPairs(swappedDuties, partyId)) {
      const isNew = !!acquired && (acquired.has(pair.first.dutyId) || acquired.has(pair.second.dutyId));
      const sameDay = pair.first.date === pair.second.date;
      const span = sameDay
        ? `${formatMonthDay(pair.first.date)} 同一天值兩個班`
        : `${formatMonthDay(pair.first.date)} 與 ${formatMonthDay(pair.second.date)} 連續值班`;
      const message = isNew
        ? `${name}換班後會在 ${span}`
        : `${name}換班後仍有 ${span}（換班前就存在，請先換掉其中一班）`;
      consecutive.push({
        code: RuleCode.CONSECUTIVE_DUTY,
        message,
        dates: [pair.first.date, pair.second.date],
      });
    }
  }

  // 規則 6：月超過上限（只有代班的對象會觸發；只算被接手班位同年月的班）
  const monthlyLimit: RuleViolation[] = [];
  if (!isSwap) {
    const yearMonth = duty.date.slice(0, 7);
    const total = swappedDuties.filter(
      (current) => current.staffId === draft.targetId && current.date.slice(0, 7) === yearMonth,
    ).length;
    if (total > MONTHLY_DUTY_LIMIT) {
      const month = Number(duty.date.split('-')[1]);
      monthlyLimit.push({
        code: RuleCode.MONTHLY_LIMIT_EXCEEDED,
        message: `${nameOf(draft.targetId)}換班後 ${month} 月會值 ${total} 班，超過上限 ${MONTHLY_DUTY_LIMIT} 班`,
        dates: [duty.date],
      });
    }
  }

  return [
    ...sortByFirstDate(crossLine),
    ...sortByFirstDate(pastDate),
    ...sortByFirstDate(consecutive),
    ...sortByFirstDate(monthlyLimit),
  ];
}
