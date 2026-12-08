import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AuditEntry } from '../../domain/entities/audit-entry.entity';
import { AuditAction } from '../../domain/value-objects/audit-action.vo';
import { SwapStatus } from '../../domain/value-objects/swap-status.vo';
import { SeedDataLoader } from '../seed/seed-data.loader';
import { ScheduleDataStore } from '../storage/schedule-data.store';
import { AuditLogRepositoryImpl } from './audit-log.repository.impl';

const ENTRY: AuditEntry = {
  at: '2026-12-07 14:32',
  actorId: 'R1-2',
  swapId: 'SW13',
  action: AuditAction.CREATE,
  before: null,
  after: SwapStatus.PENDING_TARGET,
  dutyChanges: [],
};

describe('AuditLogRepositoryImpl', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        { provide: SeedDataLoader, useValue: { load: () => of({ staff: [], duties: [], swaps: [] }) } },
        AuditLogRepositoryImpl,
      ],
    });
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('add(entry) 之後不訂閱任何東西，watchAll() 就取得該筆', () => {
    TestBed.inject(ScheduleDataStore).initialize().subscribe();
    const repository = TestBed.inject(AuditLogRepositoryImpl);

    repository.add(ENTRY);

    const received: (readonly AuditEntry[])[] = [];
    repository.watchAll().subscribe((entries) => received.push(entries));
    TestBed.tick();

    expect(received.at(-1)).toEqual([ENTRY]);
  });
});
