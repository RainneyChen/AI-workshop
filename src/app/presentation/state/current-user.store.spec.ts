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

  it('選 CHIEF → staffId 為 CHIEF 並寫入 sessionStorage，新建 store 且醫師清單載入後仍為 CHIEF', () => {
    const store = createStore();
    store.set('CHIEF');
    store.setKnownStaffIds(KNOWN_IDS);

    expect(store.staffId()).toBe('CHIEF');
    expect(sessionStorage.getItem(CURRENT_STAFF_STORAGE_KEY)).toBe('CHIEF');

    const reloaded = createStore();
    reloaded.setKnownStaffIds(KNOWN_IDS);

    expect(reloaded.staffId()).toBe('CHIEF');
  });

  it('residentId：CHIEF 為 null、醫師編號為該編號、未選擇為 null', () => {
    const store = createStore();
    store.setKnownStaffIds(KNOWN_IDS);

    store.set('CHIEF');
    expect(store.residentId()).toBeNull();

    store.set('R1-1');
    expect(store.residentId()).toBe('R1-1');

    store.set(null);
    expect(store.residentId()).toBeNull();
  });

  it('sessionStorage 內的 id 不在醫師清單 → staffId 為 null', () => {
    sessionStorage.setItem(CURRENT_STAFF_STORAGE_KEY, 'X-9');
    const store = createStore();
    store.setKnownStaffIds(KNOWN_IDS);

    expect(store.staffId()).toBeNull();
  });
});
