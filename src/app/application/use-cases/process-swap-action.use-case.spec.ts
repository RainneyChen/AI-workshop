import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { BASE_DATE } from '../../core/config/app-settings';
import { AuditEntry } from '../../domain/entities/audit-entry.entity';
import { Duty } from '../../domain/entities/duty.entity';
import { SwapRequest } from '../../domain/entities/swap-request.entity';
import { AuditLogRepository } from '../../domain/repositories/audit-log.repository';
import { DutyRepository } from '../../domain/repositories/duty.repository';
import { StaffRepository } from '../../domain/repositories/staff.repository';
import { SwapRepository } from '../../domain/repositories/swap.repository';
import { RuleCode } from '../../domain/rules/rule-code.vo';
import { SwapAction } from '../../domain/swap/swap-action.vo';
import { TransitionError } from '../../domain/swap/swap-state-machine';
import { AuditAction } from '../../domain/value-objects/audit-action.vo';
import { CHIEF_ID } from '../../domain/value-objects/chief.vo';
import { Line } from '../../domain/value-objects/line.vo';
import { SwapStatus } from '../../domain/value-objects/swap-status.vo';
import { SwapType } from '../../domain/value-objects/swap-type.vo';
import { SEED_DUTIES, SEED_STAFF, SEED_SWAPS } from '../../testing/seed-fixtures';
import { Clock } from '../services/clock';
import { ProcessSwapActionUseCase } from './process-swap-action.use-case';

function seed(id: string): SwapRequest {
  const swap = SEED_SWAPS.find((s) => s.id === id);
  if (swap === undefined) {
    throw new Error(`種子資料沒有 ${id}`);
  }
  return swap;
}

/** 以記憶體陣列當資料層的假 repository；寫入會真的改變內容，同時以 spy 記錄呼叫。 */
function setup(initial: { duties?: readonly Duty[]; swaps?: readonly SwapRequest[] } = {}) {
  let duties: readonly Duty[] = initial.duties ?? SEED_DUTIES;
  let swaps: readonly SwapRequest[] = initial.swaps ?? SEED_SWAPS;
  const audit: AuditEntry[] = [];

  const dutyUpdate = vi.fn((changed: readonly Duty[]) => {
    duties = duties.map((duty) => changed.find((c) => c.dutyId === duty.dutyId) ?? duty);
  });
  const swapUpdate = vi.fn((swap: SwapRequest) => {
    swaps = swaps.map((existing) => (existing.id === swap.id ? swap : existing));
  });
  const auditAdd = vi.fn((entry: AuditEntry) => {
    audit.push(entry);
  });

  TestBed.configureTestingModule({
    providers: [
      {
        provide: StaffRepository,
        useValue: { list: () => of(SEED_STAFF), getAll: () => SEED_STAFF } satisfies StaffRepository,
      },
      {
        provide: DutyRepository,
        useValue: {
          getAll: () => duties,
          watchAll: () => of(duties),
          update: dutyUpdate,
          seedDuties: () => of(duties),
        } satisfies DutyRepository,
      },
      {
        provide: SwapRepository,
        useValue: {
          getAll: () => swaps,
          getById: (id: string) => swaps.find((swap) => swap.id === id),
          watchAll: () => of(swaps),
          add: () => undefined,
          update: swapUpdate,
        } satisfies SwapRepository,
      },
      {
        provide: AuditLogRepository,
        useValue: { add: auditAdd, watchAll: () => of(audit) } satisfies AuditLogRepository,
      },
      { provide: Clock, useValue: { now: () => new Date(2026, 11, 7, 15, 0) } satisfies Clock },
      { provide: BASE_DATE, useValue: '2026-12-07' },
    ],
  });

  return {
    useCase: TestBed.inject(ProcessSwapActionUseCase),
    duties: () => duties,
    swaps: () => swaps,
    swapById: (id: string) => swaps.find((swap) => swap.id === id),
    dutyOwner: (dutyId: string) => duties.find((duty) => duty.dutyId === dutyId)?.staffId,
    audit,
    spies: { dutyUpdate, swapUpdate, auditAdd },
  };
}

/** 把種子申請改成指定狀態。 */
function withStatus(id: string, status: SwapStatus): readonly SwapRequest[] {
  return SEED_SWAPS.map((swap) => (swap.id === id ? { ...swap, status } : swap));
}

function expectNoWrites(world: ReturnType<typeof setup>): void {
  expect(world.spies.dutyUpdate).not.toHaveBeenCalled();
  expect(world.spies.swapUpdate).not.toHaveBeenCalled();
  expect(world.spies.auditAdd).not.toHaveBeenCalled();
}

describe('ProcessSwapActionUseCase', () => {
  it('①R2-1 同意 SW02 → 待總醫師核准、寫入一筆 AGREE 異動，班表不變', () => {
    const world = setup();

    const result = world.useCase.execute('SW02', SwapAction.AGREE, 'R2-1');

    expect(result).toEqual({ ok: true, swap: { ...seed('SW02'), status: SwapStatus.PENDING_CHIEF } });
    expect(world.swapById('SW02')?.status).toBe(SwapStatus.PENDING_CHIEF);
    expect(world.audit).toEqual([
      {
        at: '2026-12-07 15:00',
        actorId: 'R2-1',
        swapId: 'SW02',
        action: AuditAction.AGREE,
        before: SwapStatus.PENDING_TARGET,
        after: SwapStatus.PENDING_CHIEF,
        dutyChanges: [],
      },
    ]);
    expect(world.duties()).toEqual(SEED_DUTIES);
  });

  it('②總醫師核准 SW02（待總醫師核准）→ 已核准、班位互換，異動 APPROVE 含兩筆 dutyChanges', () => {
    const world = setup({ swaps: withStatus('SW02', SwapStatus.PENDING_CHIEF) });

    const result = world.useCase.execute('SW02', SwapAction.APPROVE, CHIEF_ID);

    expect(result).toEqual({ ok: true, swap: { ...seed('SW02'), status: SwapStatus.APPROVED } });
    expect(world.swapById('SW02')?.status).toBe(SwapStatus.APPROVED);
    expect(world.dutyOwner('D019')).toBe('R2-1');
    expect(world.dutyOwner('D037')).toBe('R1-2');
    expect(world.audit).toEqual([
      {
        at: '2026-12-07 15:00',
        actorId: CHIEF_ID,
        swapId: 'SW02',
        action: AuditAction.APPROVE,
        before: SwapStatus.PENDING_CHIEF,
        after: SwapStatus.APPROVED,
        dutyChanges: [
          { dutyId: 'D019', date: '2026-12-10', line: Line.FIRST, fromStaffId: 'R1-2', toStaffId: 'R2-1' },
          { dutyId: 'D037', date: '2026-12-19', line: Line.FIRST, fromStaffId: 'R2-1', toStaffId: 'R1-2' },
        ],
      },
    ]);
  });

  it('③SW01 改成待總醫師核准後核准 → RULES（兩筆連續值班），班表、申請、異動都沒變', () => {
    const world = setup({ swaps: withStatus('SW01', SwapStatus.PENDING_CHIEF) });

    const result = world.useCase.execute('SW01', SwapAction.APPROVE, CHIEF_ID);

    expect(result.ok).toBe(false);
    if (!result.ok && result.kind === 'RULES') {
      expect(result.violations).toHaveLength(2);
      expect(result.violations.every((violation) => violation.code === RuleCode.CONSECUTIVE_DUTY)).toBe(true);
    } else {
      throw new Error(`預期 kind 為 RULES，實際為 ${JSON.stringify(result)}`);
    }
    expectNoWrites(world);
    expect(world.duties()).toEqual(SEED_DUTIES);
    expect(world.swapById('SW01')?.status).toBe(SwapStatus.PENDING_CHIEF);
    expect(world.audit).toEqual([]);
  });

  it('④R1-1 對 SW02 按同意 → TRANSITION／NOT_ALLOWED_ACTOR，沒有任何寫入', () => {
    const world = setup();

    const result = world.useCase.execute('SW02', SwapAction.AGREE, 'R1-1');

    expect(result).toEqual({ ok: false, kind: 'TRANSITION', error: TransitionError.NOT_ALLOWED_ACTOR });
    expectNoWrites(world);
  });

  it('⑤總醫師對待對方同意的 SW02 按核准 → TRANSITION／INVALID_STATE，沒有任何寫入', () => {
    const world = setup();

    const result = world.useCase.execute('SW02', SwapAction.APPROVE, CHIEF_ID);

    expect(result).toEqual({ ok: false, kind: 'TRANSITION', error: TransitionError.INVALID_STATE });
    expectNoWrites(world);
  });

  it('⑥R1-2 撤回 SW02 → 已撤回、異動 WITHDRAW，班表不變', () => {
    const world = setup();

    const result = world.useCase.execute('SW02', SwapAction.WITHDRAW, 'R1-2');

    expect(result).toEqual({ ok: true, swap: { ...seed('SW02'), status: SwapStatus.WITHDRAWN } });
    expect(world.swapById('SW02')?.status).toBe(SwapStatus.WITHDRAWN);
    expect(world.audit).toEqual([
      {
        at: '2026-12-07 15:00',
        actorId: 'R1-2',
        swapId: 'SW02',
        action: AuditAction.WITHDRAW,
        before: SwapStatus.PENDING_TARGET,
        after: SwapStatus.WITHDRAWN,
        dutyChanges: [],
      },
    ]);
    expect(world.duties()).toEqual(SEED_DUTIES);
  });

  it('⑦對象拒絕 SW02 與總醫師拒絕 SW03 → 已拒絕、異動 REJECT，班表不變', () => {
    const world = setup();

    const byTarget = world.useCase.execute('SW02', SwapAction.REJECT, 'R2-1');
    const byChief = world.useCase.execute('SW03', SwapAction.REJECT, CHIEF_ID);

    expect(byTarget).toEqual({ ok: true, swap: { ...seed('SW02'), status: SwapStatus.REJECTED } });
    expect(byChief).toEqual({ ok: true, swap: { ...seed('SW03'), status: SwapStatus.REJECTED } });
    expect(world.audit.map((entry) => [entry.swapId, entry.actorId, entry.action, entry.before, entry.after])).toEqual([
      ['SW02', 'R2-1', AuditAction.REJECT, SwapStatus.PENDING_TARGET, SwapStatus.REJECTED],
      ['SW03', CHIEF_ID, AuditAction.REJECT, SwapStatus.PENDING_CHIEF, SwapStatus.REJECTED],
    ]);
    expect(world.audit.every((entry) => entry.dutyChanges.length === 0)).toBe(true);
    expect(world.duties()).toEqual(SEED_DUTIES);
  });

  it('⑧不存在的申請 SW99 → NOT_FOUND，沒有任何寫入', () => {
    const world = setup();

    const result = world.useCase.execute('SW99', SwapAction.AGREE, 'R2-1');

    expect(result).toEqual({ ok: false, kind: 'NOT_FOUND' });
    expectNoWrites(world);
  });

  it('⑨兩筆待總醫師核准的申請搶同一個班位：前一筆核准後，後一筆核准 → RULES／NOT_DUTY_OWNER，狀態維持', () => {
    const duties: readonly Duty[] = [{ dutyId: 'D100', date: '2026-12-10', line: Line.FIRST, staffId: 'R1-1' }];
    const swaps: readonly SwapRequest[] = [
      {
        id: 'SW20',
        type: SwapType.COVER,
        requesterId: 'R1-1',
        targetId: 'R1-2',
        dutyId: 'D100',
        dutyBackId: null,
        status: SwapStatus.PENDING_CHIEF,
        createdAt: '2026-12-06 09:00',
        reason: '補休',
      },
      {
        id: 'SW21',
        type: SwapType.COVER,
        requesterId: 'R1-1',
        targetId: 'R2-1',
        dutyId: 'D100',
        dutyBackId: null,
        status: SwapStatus.PENDING_CHIEF,
        createdAt: '2026-12-06 09:05',
        reason: '補休',
      },
    ];
    const world = setup({ duties, swaps });

    const first = world.useCase.execute('SW20', SwapAction.APPROVE, CHIEF_ID);
    expect(first.ok).toBe(true);
    expect(world.dutyOwner('D100')).toBe('R1-2');
    const auditCountAfterFirst = world.audit.length;

    const second = world.useCase.execute('SW21', SwapAction.APPROVE, CHIEF_ID);

    expect(second.ok).toBe(false);
    if (!second.ok && second.kind === 'RULES') {
      expect(second.violations.map((violation) => violation.code)).toEqual([RuleCode.NOT_DUTY_OWNER]);
    } else {
      throw new Error(`預期 kind 為 RULES，實際為 ${JSON.stringify(second)}`);
    }
    expect(world.swapById('SW21')?.status).toBe(SwapStatus.PENDING_CHIEF);
    expect(world.dutyOwner('D100')).toBe('R1-2');
    expect(world.audit).toHaveLength(auditCountAfterFirst);
  });
});
