import { Staff } from '../../domain/entities/staff.entity';
import { Line } from '../../domain/value-objects/line.vo';
import { buildIdentityOptions } from './identity-options';

const STAFF: readonly Staff[] = [
  { id: 'R1-1', name: '住院醫師R1-1（虛構）', level: 'R1', line: Line.FIRST },
  { id: 'R1-2', name: '住院醫師R1-2（虛構）', level: 'R1', line: Line.FIRST },
  { id: 'R2-1', name: '住院醫師R2-1（虛構）', level: 'R2', line: Line.FIRST },
  { id: 'R2-2', name: '住院醫師R2-2（虛構）', level: 'R2', line: Line.FIRST },
  { id: 'R3-1', name: '住院醫師R3-1（虛構）', level: 'R3', line: Line.SECOND },
  { id: 'R3-2', name: '住院醫師R3-2（虛構）', level: 'R3', line: Line.SECOND },
  { id: 'R4-1', name: '住院醫師R4-1（虛構）', level: 'R4', line: Line.SECOND },
  { id: 'R4-2', name: '住院醫師R4-2（虛構）', level: 'R4', line: Line.SECOND },
];

describe('buildIdentityOptions', () => {
  it('回傳「未選擇」+ 8 位醫師 + 總醫師，共 10 個，順序固定', () => {
    const options = buildIdentityOptions(STAFF);

    expect(options).toHaveLength(10);
    expect(options[0]).toEqual({ value: '', label: '未選擇' });
    expect(options[9]).toEqual({ value: 'CHIEF', label: '總醫師（CHIEF）' });
  });

  it('醫師選項的文字為姓名、value 為 id', () => {
    const options = buildIdentityOptions(STAFF);

    expect(options[1]).toEqual({ value: 'R1-1', label: '住院醫師R1-1（虛構）' });
    expect(options[8]).toEqual({ value: 'R4-2', label: '住院醫師R4-2（虛構）' });
  });

  it('醫師清單為空時只剩「未選擇」與總醫師', () => {
    expect(buildIdentityOptions([]).map((o) => o.value)).toEqual(['', 'CHIEF']);
  });
});
