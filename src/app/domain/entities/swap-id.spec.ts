import { nextSwapId } from './swap-id';

describe('nextSwapId', () => {
  it('現有最大編號加 1', () => {
    expect(nextSwapId(['SW01', 'SW12'])).toBe('SW13');
  });

  it('沒有任何申請 → SW01', () => {
    expect(nextSwapId([])).toBe('SW01');
  });

  it('以數字（不是字串）比較最大值，超過兩位也可', () => {
    expect(nextSwapId(['SW99', 'SW100', 'SW03'])).toBe('SW101');
  });
});
