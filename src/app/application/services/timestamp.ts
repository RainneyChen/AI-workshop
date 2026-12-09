import { Clock } from './clock';

/** 'YYYY-MM-DD HH:mm'：日期取基準日，時間取時鐘的實際時分。 */
export function nowText(clock: Clock, baseDate: string): string {
  throw new Error(`not implemented: ${clock.now().getTime()} ${baseDate}`);
}
