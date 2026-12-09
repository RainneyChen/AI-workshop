import { SEED_DUTIES, SEED_SWAPS } from '../../testing/seed-fixtures';
import { Duty } from '../entities/duty.entity';
import { SwapRequest } from '../entities/swap-request.entity';
import { Line } from '../value-objects/line.vo';
import { SwapStatus } from '../value-objects/swap-status.vo';
import { SwapType } from '../value-objects/swap-type.vo';
import { applySwap } from './apply-swap';

function seed(id: string): SwapRequest {
  const swap = SEED_SWAPS.find((s) => s.id === id);
  if (swap === undefined) {
    throw new Error(`種子資料沒有 ${id}`);
  }
  return swap;
}

function ownerOf(duties: readonly Duty[], dutyId: string): string | undefined {
  return duties.find((d) => d.dutyId === dutyId)?.staffId;
}

describe('applySwap', () => {
  it('互換 SW02：D019 給 R2-1、D037 給 R1-2，其餘 60 筆不變', () => {
    const result = applySwap(SEED_DUTIES, seed('SW02'));

    expect(result.duties).toHaveLength(62);
    expect(ownerOf(result.duties, 'D019')).toBe('R2-1');
    expect(ownerOf(result.duties, 'D037')).toBe('R1-2');

    const others = result.duties.filter((d) => d.dutyId !== 'D019' && d.dutyId !== 'D037');
    const originalOthers = SEED_DUTIES.filter((d) => d.dutyId !== 'D019' && d.dutyId !== 'D037');
    expect(others).toEqual(originalOthers);

    expect(result.changes).toEqual([
      { dutyId: 'D019', date: '2026-12-10', line: Line.FIRST, fromStaffId: 'R1-2', toStaffId: 'R2-1' },
      { dutyId: 'D037', date: '2026-12-19', line: Line.FIRST, fromStaffId: 'R2-1', toStaffId: 'R1-2' },
    ]);
  });

  it('代班：R2-2 的 D039 給 R1-1，只有這一筆改變', () => {
    const cover: SwapRequest = {
      id: 'SW99',
      type: SwapType.COVER,
      requesterId: 'R2-2',
      targetId: 'R1-1',
      dutyId: 'D039',
      dutyBackId: null,
      status: SwapStatus.PENDING_CHIEF,
      createdAt: '2026-12-07 10:00',
      reason: '測試',
    };

    const result = applySwap(SEED_DUTIES, cover);

    expect(ownerOf(result.duties, 'D039')).toBe('R1-1');
    const changed = result.duties.filter((d, i) => d !== SEED_DUTIES[i] && d.staffId !== SEED_DUTIES[i].staffId);
    expect(changed.map((d) => d.dutyId)).toEqual(['D039']);
    expect(result.changes).toEqual([
      { dutyId: 'D039', date: '2026-12-20', line: Line.FIRST, fromStaffId: 'R2-2', toStaffId: 'R1-1' },
    ]);
  });

  it('不修改輸入的陣列與元素', () => {
    const input: readonly Duty[] = SEED_DUTIES.map((d) => Object.freeze({ ...d }));
    Object.freeze(input);
    const snapshot = JSON.parse(JSON.stringify(input)) as Duty[];

    const result = applySwap(input, seed('SW02'));

    expect(result.duties).not.toBe(input);
    expect(JSON.parse(JSON.stringify(input))).toEqual(snapshot);
  });
});
