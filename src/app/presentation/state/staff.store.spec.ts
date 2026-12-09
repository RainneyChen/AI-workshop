import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ListStaffUseCase } from '../../application/use-cases/list-staff.use-case';
import { SEED_STAFF } from '../../testing/seed-fixtures';
import { CurrentUserStore } from './current-user.store';
import { StaffStore } from './staff.store';

describe('StaffStore', () => {
  let setKnownStaffIds: ReturnType<typeof vi.fn<CurrentUserStore['setKnownStaffIds']>>;
  let store: StaffStore;

  beforeEach(() => {
    setKnownStaffIds = vi.fn<CurrentUserStore['setKnownStaffIds']>();
    TestBed.configureTestingModule({
      providers: [
        { provide: ListStaffUseCase, useValue: { execute: () => of(SEED_STAFF) } },
        { provide: CurrentUserStore, useValue: { setKnownStaffIds } },
      ],
    });
    store = TestBed.inject(StaffStore);
  });

  it('load() 後 staff() 有 8 位，並以 8 個編號呼叫 setKnownStaffIds', () => {
    store.load();

    expect(store.staff()).toHaveLength(8);
    expect(setKnownStaffIds).toHaveBeenCalledTimes(1);
    expect(setKnownStaffIds).toHaveBeenCalledWith(SEED_STAFF.map((member) => member.id));
  });

  it('nameOf：找得到回傳姓名，找不到回傳編號本身', () => {
    store.load();

    expect(store.nameOf('R1-1')).toBe('住院醫師R1-1（虛構）');
    expect(store.nameOf('X')).toBe('X');
  });

  it('nameOf：CHIEF 回傳「總醫師（CHIEF）」', () => {
    store.load();

    expect(store.nameOf('CHIEF')).toBe('總醫師（CHIEF）');
  });
});
