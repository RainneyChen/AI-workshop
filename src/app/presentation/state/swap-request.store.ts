import { Injectable, computed, signal } from '@angular/core';
import { Duty } from '../../domain/entities/duty.entity';
import { Staff } from '../../domain/entities/staff.entity';
import { SwapRequest } from '../../domain/entities/swap-request.entity';
import { RuleViolation } from '../../domain/rules/rule-violation.entity';
import { SwapType } from '../../domain/value-objects/swap-type.vo';

export type SwapRequestPhase = 'loading' | 'ready' | 'unavailable' | 'submitted';

export enum UnavailableReason {
  NO_IDENTITY = 'NO_IDENTITY',
  DUTY_UNAVAILABLE = 'DUTY_UNAVAILABLE',
}

@Injectable()
export class SwapRequestStore {
  readonly phase = signal<SwapRequestPhase>('loading');
  readonly unavailableReason = signal<UnavailableReason | null>(null);
  /** 要換出的班位 */
  readonly duty = signal<Duty | null>(null);
  readonly type = signal<SwapType>(SwapType.SWAP);
  readonly targetId = signal<string | null>(null);
  readonly dutyBackId = signal<string | null>(null);
  readonly reason = signal('');
  readonly violations = signal<readonly RuleViolation[]>([]);
  readonly submittedSwap = signal<SwapRequest | null>(null);

  readonly targetOptions = computed<readonly Staff[]>(() => {
    throw new Error('not implemented');
  });
  readonly dutyBackOptions = computed<readonly Duty[]>(() => {
    throw new Error('not implemented');
  });
  readonly canSubmit = computed<boolean>(() => {
    throw new Error('not implemented');
  });

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  init(dutyId: string | null): void {
    throw new Error('not implemented');
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  setType(type: SwapType): void {
    throw new Error('not implemented');
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  setTarget(id: string | null): void {
    throw new Error('not implemented');
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  setDutyBack(id: string | null): void {
    throw new Error('not implemented');
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  setReason(text: string): void {
    throw new Error('not implemented');
  }

  submit(): void {
    throw new Error('not implemented');
  }
}
