import { AppError, ErrorCategory } from '../../domain/errors/app-error.error';
import { Line } from '../../domain/value-objects/line.vo';
import { SwapStatus } from '../../domain/value-objects/swap-status.vo';
import { SwapType } from '../../domain/value-objects/swap-type.vo';
import { DutySeedDto, RawSeedData, StaffSeedDto, SwapSeedDto } from './seed.dto';
import { mapSeedData } from './seed.mapper';

const STAFF: readonly StaffSeedDto[] = [
  { id: 'R1-1', name: '住院醫師R1-1（虛構）', level: 'R1', line: '一線' },
  { id: 'R3-1', name: '住院醫師R3-1（虛構）', level: 'R3', line: '二線' },
];

const DUTIES: readonly DutySeedDto[] = [
  { id: 'D001', date: '2026-12-01', line: '一線', staff: 'R1-1' },
  { id: 'D002', date: '2026-12-01', line: '二線', staff: 'R3-1' },
];

const SWAP: SwapSeedDto = {
  id: 'SW01',
  type: '互換',
  requester: 'R1-1',
  target: 'R3-1',
  duty: 'D001',
  duty_back: 'D002',
  status: '待總醫師核准',
  created_at: '2026-12-03 08:30',
  reason: '參加研討會',
};

function raw(overrides: Partial<RawSeedData> = {}): RawSeedData {
  return { staff: STAFF, duties: DUTIES, swaps: [SWAP], ...overrides };
}

describe('mapSeedData', () => {
  it('中文線別轉為 Line，班位欄位轉為 Duty', () => {
    const { staff, duties } = mapSeedData(raw());

    expect(staff.map((s) => s.line)).toEqual([Line.FIRST, Line.SECOND]);
    expect(duties[0]).toEqual({ dutyId: 'D001', date: '2026-12-01', line: Line.FIRST, staffId: 'R1-1' });
    expect(duties[1].line).toBe(Line.SECOND);
  });

  it('換班申請：互換 → SWAP、待總醫師核准 → PENDING_CHIEF，欄位改為 camelCase', () => {
    const [swap] = mapSeedData(raw()).swaps;

    expect(swap).toEqual({
      id: 'SW01',
      type: SwapType.SWAP,
      requesterId: 'R1-1',
      targetId: 'R3-1',
      dutyId: 'D001',
      dutyBackId: 'D002',
      status: SwapStatus.PENDING_CHIEF,
      createdAt: '2026-12-03 08:30',
      reason: '參加研討會',
    });
  });

  it('代班與五種狀態都能轉換', () => {
    const statuses: readonly [string, SwapStatus][] = [
      ['待對方同意', SwapStatus.PENDING_TARGET],
      ['待總醫師核准', SwapStatus.PENDING_CHIEF],
      ['已核准', SwapStatus.APPROVED],
      ['已拒絕', SwapStatus.REJECTED],
      ['已撤回', SwapStatus.WITHDRAWN],
    ];

    for (const [text, expected] of statuses) {
      const [swap] = mapSeedData(raw({ swaps: [{ ...SWAP, type: '代班', status: text }] })).swaps;
      expect(swap.type).toBe(SwapType.COVER);
      expect(swap.status).toBe(expected);
    }
  });

  it('duty_back 為 null 時保持 null', () => {
    const [swap] = mapSeedData(raw({ swaps: [{ ...SWAP, type: '代班', duty_back: null }] })).swaps;

    expect(swap.dutyBackId).toBeNull();
  });

  it('換班的 duty 為不存在的 D999 時原樣載入，不丟錯', () => {
    const [swap] = mapSeedData(raw({ swaps: [{ ...SWAP, duty: 'D999' }] })).swaps;

    expect(swap.dutyId).toBe('D999');
  });

  it('未知線別丟 AppError(Unknown)', () => {
    const bad = raw({ duties: [{ ...DUTIES[0], line: '三線' }] });

    expect(() => mapSeedData(bad)).toThrow(AppError);
    try {
      mapSeedData(bad);
    } catch (error) {
      expect((error as AppError).category).toBe(ErrorCategory.Unknown);
    }
  });

  it('未知狀態丟 AppError', () => {
    expect(() => mapSeedData(raw({ swaps: [{ ...SWAP, status: '處理中' }] }))).toThrow(AppError);
  });

  it('未知類型丟 AppError', () => {
    expect(() => mapSeedData(raw({ swaps: [{ ...SWAP, type: '調班' }] }))).toThrow(AppError);
  });

  it('班位指向不存在的醫師丟 AppError', () => {
    expect(() => mapSeedData(raw({ duties: [{ ...DUTIES[0], staff: 'X-9' }] }))).toThrow(AppError);
  });
});
