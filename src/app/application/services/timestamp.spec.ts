import { Clock } from './clock';
import { nowText } from './timestamp';

function clockAt(hours: number, minutes: number): Clock {
  return { now: () => new Date(2026, 11, 7, hours, minutes) };
}

describe('nowText', () => {
  it('基準日加上時鐘的本地時分：14:05 → "2026-12-07 14:05"', () => {
    expect(nowText(clockAt(14, 5), '2026-12-07')).toBe('2026-12-07 14:05');
  });

  it('個位數的時與分補零：09:03 → "2026-12-07 09:03"', () => {
    expect(nowText(clockAt(9, 3), '2026-12-07')).toBe('2026-12-07 09:03');
  });
});
