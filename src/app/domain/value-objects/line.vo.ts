export enum Line {
  FIRST = 'FIRST',
  SECOND = 'SECOND',
}

export const LINE_LABELS: Readonly<Record<Line, string>> = {
  [Line.FIRST]: '一線',
  [Line.SECOND]: '二線',
};
