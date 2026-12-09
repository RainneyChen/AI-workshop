import { Clock } from './clock';

function twoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

/** 'YYYY-MM-DD HH:mm'：日期取基準日，時間取時鐘的實際時分。 */
export function nowText(clock: Clock, baseDate: string): string {
  const now = clock.now();
  return `${baseDate} ${twoDigits(now.getHours())}:${twoDigits(now.getMinutes())}`;
}
