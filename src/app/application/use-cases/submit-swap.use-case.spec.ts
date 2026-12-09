import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { BASE_DATE } from '../../core/config/app-settings';
import { toSwapDraft } from '../../domain/entities/swap-draft.entity';
import { DutyRepository } from '../../domain/repositories/duty.repository';
import { AuditLogRepository } from '../../domain/repositories/audit-log.repository';
import { StaffRepository } from '../../domain/repositories/staff.repository';
import { SwapRepository } from '../../domain/repositories/swap.repository';
import { RuleCode } from '../../domain/rules/rule-code.vo';
import { AuditAction } from '../../domain/value-objects/audit-action.vo';
import { SwapStatus } from '../../domain/value-objects/swap-status.vo';
import { SwapType } from '../../domain/value-objects/swap-type.vo';
import { SEED_DUTIES, SEED_STAFF, SEED_SWAPS } from '../../testing/seed-fixtures';
import { Clock } from '../services/clock';
import { SubmitSwapUseCase } from './submit-swap.use-case';

describe('SubmitSwapUseCase', () => {
  let swapAdd: ReturnType<typeof vi.fn<SwapRepository['add']>>;
  let auditAdd: ReturnType<typeof vi.fn<AuditLogRepository['add']>>;
  let useCase: SubmitSwapUseCase;

  beforeEach(() => {
    swapAdd = vi.fn<SwapRepository['add']>();
    auditAdd = vi.fn<AuditLogRepository['add']>();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: StaffRepository,
          useValue: { list: () => of(SEED_STAFF), getAll: () => SEED_STAFF } satisfies StaffRepository,
        },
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
          provide: SwapRepository,
          useValue: {
            getAll: () => SEED_SWAPS,
            getById: (id: string) => SEED_SWAPS.find((swap) => swap.id === id),
            watchAll: () => of(SEED_SWAPS),
            add: swapAdd,
            update: () => undefined,
          } satisfies SwapRepository,
        },
        {
          provide: AuditLogRepository,
          useValue: { add: auditAdd, watchAll: () => of([]) } satisfies AuditLogRepository,
        },
        { provide: Clock, useValue: { now: () => new Date(2026, 11, 7, 14, 32) } satisfies Clock },
        { provide: BASE_DATE, useValue: '2026-12-07' },
      ],
    });
    useCase = TestBed.inject(SubmitSwapUseCase);
  });

  it('規則通過 → 建立 SW13（待對方同意）並寫入一筆 CREATE 異動，班表不變', () => {
    const dutiesBefore = structuredClone(SEED_DUTIES);

    const result = useCase.execute({
      type: SwapType.COVER,
      requesterId: 'R1-2',
      targetId: 'R1-1',
      dutyId: 'D041',
      dutyBackId: null,
      reason: ' 補休 ',
    });

    const expectedSwap = {
      id: 'SW13',
      type: SwapType.COVER,
      requesterId: 'R1-2',
      targetId: 'R1-1',
      dutyId: 'D041',
      dutyBackId: null,
      status: SwapStatus.PENDING_TARGET,
      createdAt: '2026-12-07 14:32',
      reason: '補休',
    };
    expect(result).toEqual({ ok: true, swap: expectedSwap });
    expect(swapAdd).toHaveBeenCalledTimes(1);
    expect(swapAdd).toHaveBeenCalledWith(expectedSwap);
    expect(auditAdd).toHaveBeenCalledTimes(1);
    expect(auditAdd).toHaveBeenCalledWith({
      at: '2026-12-07 14:32',
      actorId: 'R1-2',
      swapId: 'SW13',
      action: AuditAction.CREATE,
      before: null,
      after: SwapStatus.PENDING_TARGET,
      dutyChanges: [],
    });
    expect(SEED_DUTIES).toEqual(dutiesBefore);
  });

  it('規則不通過（SW01 的內容）→ ok: false，回傳 2 筆連續值班違規，兩個 repository 都不寫入', () => {
    const sw01 = SEED_SWAPS.find((swap) => swap.id === 'SW01');
    if (sw01 === undefined) {
      throw new Error('種子資料沒有 SW01');
    }

    const result = useCase.execute({ ...toSwapDraft(sw01), reason: sw01.reason });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.violations).toHaveLength(2);
      expect(result.violations.every((violation) => violation.code === RuleCode.CONSECUTIVE_DUTY)).toBe(true);
    }
    expect(swapAdd).not.toHaveBeenCalled();
    expect(auditAdd).not.toHaveBeenCalled();
  });
});
