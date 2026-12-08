import { Line } from '../value-objects/line.vo';

export interface Staff {
  readonly id: string;
  readonly name: string;
  readonly level: string;
  readonly line: Line;
}
