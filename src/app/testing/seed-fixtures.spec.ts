import rosterJson from '../../../data/roster.json';
import staffJson from '../../../data/staff.json';
import swapsJson from '../../../data/swaps_seed.json';
import { mapSeedData } from '../infrastructure/seed/seed.mapper';
import { SEED_DUTIES, SEED_STAFF, SEED_SWAPS } from './seed-fixtures';

describe('seed-fixtures', () => {
  it('有 8 位醫師、62 個班位、12 筆申請', () => {
    expect(SEED_STAFF).toHaveLength(8);
    expect(SEED_DUTIES).toHaveLength(62);
    expect(SEED_SWAPS).toHaveLength(12);
  });

  it('與 seed.mapper 對同一份 data/*.json 的結果完全一致', () => {
    const mapped = mapSeedData({ staff: staffJson, duties: rosterJson, swaps: swapsJson });

    expect(SEED_STAFF).toEqual(mapped.staff);
    expect(SEED_DUTIES).toEqual(mapped.duties);
    expect(SEED_SWAPS).toEqual(mapped.swaps);
  });
});
