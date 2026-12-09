import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { SubmitSwapUseCase } from '../../application/use-cases/submit-swap.use-case';
import { CHIEF_ID } from '../../core/config/app-settings';
import { SwapRequest } from '../../domain/entities/swap-request.entity';
import { DutyRepository } from '../../domain/repositories/duty.repository';
import { RuleCode } from '../../domain/rules/rule-code.vo';
import { RuleViolation } from '../../domain/rules/rule-violation.entity';
import { SwapStatus } from '../../domain/value-objects/swap-status.vo';
import { SwapType } from '../../domain/value-objects/swap-type.vo';
import { SEED_DUTIES, SEED_STAFF } from '../../testing/seed-fixtures';
import { CurrentUserStore } from './current-user.store';
import { StaffStore } from './staff.store';
import { SwapRequestStore, UnavailableReason } from './swap-request.store';

const NEW_SWAP: SwapRequest = {
  id: 'SW13',
  type: SwapType.SWAP,
  requesterId: 'R1-1',
  targetId: 'R1-2',
  dutyId: 'D017',
  dutyBackId: 'D019',
  status: SwapStatus.PENDING_TARGET,
  createdAt: '2026-12-07 14:32',
  reason: '補休',
};

const VIOLATIONS: readonly RuleViolation[] = [
  { code: RuleCode.CONSECUTIVE_DUTY, message: '連續值班 A', dates: ['2026-12-09', '2026-12-10'] },
  { code: RuleCode.CONSECUTIVE_DUTY, message: '連續值班 B', dates: ['2026-12-17', '2026-12-18'] },
];

describe('SwapRequestStore', () => {
  let currentStaffId: ReturnType<typeof signal<string | null>>;
  let execute: ReturnType<typeof vi.fn<SubmitSwapUseCase['execute']>>;

  function createStore(): SwapRequestStore {
    TestBed.configureTestingModule({
      providers: [
        SwapRequestStore,
        { provide: SubmitSwapUseCase, useValue: { execute } },
        {
          provide: DutyRepository,
          useValue: {
            getAll: () => SEED_DUTIES,
            watchAll: () => of(SEED_DUTIES),
            update: () => undefined,
            seedDuties: () => of(SEED_DUTIES),
          } satisfies DutyRepository,
        },
        {
          provide: StaffStore,
          useValue: { staff: signal(SEED_STAFF), nameOf: (id: string): string => id },
        },
        {
          provide: CurrentUserStore,
          useValue: {
            staffId: currentStaffId.asReadonly(),
            residentId: computed(() => (currentStaffId() === CHIEF_ID ? null : currentStaffId())),
          },
        },
      ],
    });
    return TestBed.inject(SwapRequestStore);
  }

  /** R1-1 要換出 D017，對象選 R1-2。 */
  function readyStore(): SwapRequestStore {
    const store = createStore();
    store.init('D017');
    return store;
  }

  beforeEach(() => {
    currentStaffId = signal<string | null>('R1-1');
    execute = vi.fn<SubmitSwapUseCase['execute']>();
  });

  describe('init', () => {
    it('身分為 null → unavailable，原因為 NO_IDENTITY', () => {
      currentStaffId.set(null);
      const store = createStore();

      store.init('D017');

      expect(store.phase()).toBe('unavailable');
      expect(store.unavailableReason()).toBe(UnavailableReason.NO_IDENTITY);
    });

    it('身分為總醫師 → unavailable，原因為 NO_IDENTITY', () => {
      currentStaffId.set(CHIEF_ID);
      const store = createStore();

      store.init('D017');

      expect(store.phase()).toBe('unavailable');
      expect(store.unavailableReason()).toBe(UnavailableReason.NO_IDENTITY);
    });

    it.each([
      ['不存在的班號 D999', 'D999'],
      ['屬於 R1-2 的 D019', 'D019'],
    ])('%s → unavailable，原因為 DUTY_UNAVAILABLE', (_label, dutyId) => {
      const store = createStore();

      store.init(dutyId);

      expect(store.phase()).toBe('unavailable');
      expect(store.unavailableReason()).toBe(UnavailableReason.DUTY_UNAVAILABLE);
    });

    it('init(D017) → ready；要換出的班位為 D017，targetOptions 有 7 位且不含 R1-1', () => {
      const store = readyStore();

      expect(store.phase()).toBe('ready');
      expect(store.duty()?.dutyId).toBe('D017');
      const targetIds = store.targetOptions().map((member) => member.id);
      expect(targetIds).toHaveLength(7);
      expect(targetIds).not.toContain('R1-1');
    });
  });

  describe('表單連動', () => {
    it('setTarget(R1-2) → dutyBackOptions 為 R1-2 的 8 個班位且日期遞增；換成 R2-1 會清除 dutyBackId', () => {
      const store = readyStore();

      store.setTarget('R1-2');

      const expectedIds = SEED_DUTIES.filter((duty) => duty.staffId === 'R1-2')
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((duty) => duty.dutyId);
      expect(store.dutyBackOptions().map((duty) => duty.dutyId)).toEqual(expectedIds);
      expect(expectedIds).toHaveLength(8);

      store.setDutyBack('D019');
      expect(store.dutyBackId()).toBe('D019');

      store.setTarget('R2-1');
      expect(store.dutyBackId()).toBeNull();
    });
  });

  describe('canSubmit', () => {
    it('互換：未選對方班位為 false；選了班位但原因只有空白為 false；原因「補休」為 true', () => {
      const store = readyStore();
      store.setTarget('R1-2');
      store.setReason('補休');
      expect(store.canSubmit()).toBe(false);

      store.setDutyBack('D019');
      store.setReason('  ');
      expect(store.canSubmit()).toBe(false);

      store.setReason('補休');
      expect(store.canSubmit()).toBe(true);
    });

    it('切成代班後不需要對方班位也為 true', () => {
      const store = readyStore();
      store.setTarget('R1-2');
      store.setReason('補休');

      store.setType(SwapType.COVER);

      expect(store.canSubmit()).toBe(true);
    });

    it('原因 200 字為 true，201 字為 false', () => {
      const store = readyStore();
      store.setType(SwapType.COVER);
      store.setTarget('R1-2');

      store.setReason('字'.repeat(200));
      expect(store.canSubmit()).toBe(true);

      store.setReason('字'.repeat(201));
      expect(store.canSubmit()).toBe(false);
    });
  });

  describe('submit', () => {
    it('成功 → 以表單內容呼叫用例，phase 為 submitted，submittedSwap 有值', () => {
      execute.mockReturnValue({ ok: true, swap: NEW_SWAP });
      const store = readyStore();
      store.setTarget('R1-2');
      store.setDutyBack('D019');
      store.setReason('補休');

      store.submit();

      expect(execute).toHaveBeenCalledTimes(1);
      expect(execute).toHaveBeenCalledWith({
        type: SwapType.SWAP,
        requesterId: 'R1-1',
        targetId: 'R1-2',
        dutyId: 'D017',
        dutyBackId: 'D019',
        reason: '補休',
      });
      expect(store.phase()).toBe('submitted');
      expect(store.submittedSwap()).toEqual(NEW_SWAP);
      expect(store.violations()).toEqual([]);
    });

    it('違規 → phase 仍為 ready，violations 筆數等於回傳筆數，原因保留', () => {
      execute.mockReturnValue({ ok: false, violations: VIOLATIONS });
      const store = readyStore();
      store.setTarget('R1-2');
      store.setDutyBack('D019');
      store.setReason('補休');

      store.submit();

      expect(store.phase()).toBe('ready');
      expect(store.violations()).toHaveLength(2);
      expect(store.reason()).toBe('補休');
      expect(store.submittedSwap()).toBeNull();
    });
  });
});
