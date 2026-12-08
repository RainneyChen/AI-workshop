import { TestBed } from '@angular/core/testing';
import { CURRENT_STAFF_STORAGE_KEY, CurrentUserStore } from './current-user.store';

const KNOWN_IDS: readonly string[] = ['R1-1', 'R1-2'];

function createStore(): CurrentUserStore {
  TestBed.resetTestingModule();
  return TestBed.inject(CurrentUserStore);
}

describe('CurrentUserStore', () => {
  beforeEach(() => sessionStorage.clear());
  afterEach(() => sessionStorage.clear());

  it('set 後寫入 sessionStorage，新建 store 讀回同一個 id', () => {
    const store = createStore();
    store.set('R1-1');

    expect(sessionStorage.getItem(CURRENT_STAFF_STORAGE_KEY)).toBe('R1-1');
    expect(store.staffId()).toBe('R1-1');

    const reloaded = createStore();
    reloaded.setKnownStaffIds(KNOWN_IDS);

    expect(reloaded.staffId()).toBe('R1-1');
  });

  it('sessionStorage 內的 id 不在醫師清單 → staffId 為 null', () => {
    sessionStorage.setItem(CURRENT_STAFF_STORAGE_KEY, 'X-9');
    const store = createStore();
    store.setKnownStaffIds(KNOWN_IDS);

    expect(store.staffId()).toBeNull();
  });
});
