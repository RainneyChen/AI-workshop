import { isHoliday } from './holiday-calendar.vo';

describe('isHoliday', () => {
  it('週六 2026-12-05 為假日', () => {
    expect(isHoliday('2026-12-05')).toBe(true);
  });

  it('週日 2026-12-06 為假日', () => {
    expect(isHoliday('2026-12-06')).toBe(true);
  });

  it('週一 2026-12-07 不是假日', () => {
    expect(isHoliday('2026-12-07')).toBe(false);
  });

  it('週五 2026-12-25 不是假日', () => {
    expect(isHoliday('2026-12-25')).toBe(false);
  });
});
