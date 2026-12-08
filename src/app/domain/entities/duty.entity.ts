import { Line } from '../value-objects/line.vo';

export interface Duty {
  readonly dutyId: string;
  /** 'YYYY-MM-DD' */
  readonly date: string;
  readonly line: Line;
  readonly staffId: string;
}
