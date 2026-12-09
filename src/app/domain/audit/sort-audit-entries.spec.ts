import { AuditEntry } from '../entities/audit-entry.entity';
import { AuditAction } from '../value-objects/audit-action.vo';
import { SwapStatus } from '../value-objects/swap-status.vo';
import { sortAuditEntries } from './sort-audit-entries';

function entry(swapId: string, at: string): AuditEntry {
  return {
    at,
    actorId: 'R1-2',
    swapId,
    action: AuditAction.CREATE,
    before: null,
    after: SwapStatus.PENDING_TARGET,
    dutyChanges: [],
  };
}

describe('sortAuditEntries', () => {
  it('時間倒退：先寫入 23:50（A）、後寫入 09:00（B）→ 順序為 B、A（不看 at）', () => {
    const a = entry('A', '2026-12-07 23:50');
    const b = entry('B', '2026-12-07 09:00');

    const sorted = sortAuditEntries([a, b]);

    expect(sorted.map((e) => e.swapId)).toEqual(['B', 'A']);
  });

  it('同一時間：先寫入 C、後寫入 D（皆為 15:00）→ 順序為 D、C', () => {
    const c = entry('C', '2026-12-07 15:00');
    const d = entry('D', '2026-12-07 15:00');

    const sorted = sortAuditEntries([c, d]);

    expect(sorted.map((e) => e.swapId)).toEqual(['D', 'C']);
  });

  it('呼叫後輸入陣列的內容與順序未被修改', () => {
    const a = entry('A', '2026-12-07 23:50');
    const b = entry('B', '2026-12-07 09:00');
    const c = entry('C', '2026-12-07 15:00');
    const input: readonly AuditEntry[] = [a, b, c];

    const sorted = sortAuditEntries(input);

    expect(sorted.map((e) => e.swapId)).toEqual(['C', 'B', 'A']);
    expect(input).toEqual([a, b, c]);
    expect(input[0]).toBe(a);
    expect(input[1]).toBe(b);
    expect(input[2]).toBe(c);
  });

  it('空陣列 → 空', () => {
    expect(sortAuditEntries([])).toEqual([]);
  });
});
