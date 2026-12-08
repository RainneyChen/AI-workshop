// 由 data/*.json 產生 src/app/testing/seed-fixtures.ts（測試用，使用 domain 型別與 enum）。
// 執行：node scripts/generate-seed-fixtures.mjs
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT = join(root, 'src', 'app', 'testing', 'seed-fixtures.ts');

const LINE = new Map([
  ['一線', 'Line.FIRST'],
  ['二線', 'Line.SECOND'],
]);
const SWAP_TYPE = new Map([
  ['互換', 'SwapType.SWAP'],
  ['代班', 'SwapType.COVER'],
]);
const SWAP_STATUS = new Map([
  ['待對方同意', 'SwapStatus.PENDING_TARGET'],
  ['待總醫師核准', 'SwapStatus.PENDING_CHIEF'],
  ['已核准', 'SwapStatus.APPROVED'],
  ['已拒絕', 'SwapStatus.REJECTED'],
  ['已撤回', 'SwapStatus.WITHDRAWN'],
]);

function readJson(name) {
  return JSON.parse(readFileSync(join(root, 'data', name), 'utf8'));
}

function lookup(table, label) {
  const value = table.get(label);
  if (value === undefined) {
    throw new Error(`未知的值：${label}`);
  }
  return value;
}

const str = (value) => JSON.stringify(value);

const staff = readJson('staff.json');
const duties = readJson('roster.json');
const swaps = readJson('swaps_seed.json');

const staffLines = staff.map(
  (s) => `  { id: ${str(s.id)}, name: ${str(s.name)}, level: ${str(s.level)}, line: ${lookup(LINE, s.line)} },`,
);
const dutyLines = duties.map(
  (d) => `  { dutyId: ${str(d.id)}, date: ${str(d.date)}, line: ${lookup(LINE, d.line)}, staffId: ${str(d.staff)} },`,
);
const swapLines = swaps.map(
  (s) =>
    `  { id: ${str(s.id)}, type: ${lookup(SWAP_TYPE, s.type)}, requesterId: ${str(s.requester)}, ` +
    `targetId: ${str(s.target)}, dutyId: ${str(s.duty)}, dutyBackId: ${s.duty_back === null ? 'null' : str(s.duty_back)}, ` +
    `status: ${lookup(SWAP_STATUS, s.status)}, createdAt: ${str(s.created_at)}, reason: ${str(s.reason)} },`,
);

const content = [
  '// 自動產生，請勿手動編輯。來源：data/*.json；產生指令：node scripts/generate-seed-fixtures.mjs',
  "import { Duty } from '../domain/entities/duty.entity';",
  "import { Staff } from '../domain/entities/staff.entity';",
  "import { SwapRequest } from '../domain/entities/swap-request.entity';",
  "import { Line } from '../domain/value-objects/line.vo';",
  "import { SwapStatus } from '../domain/value-objects/swap-status.vo';",
  "import { SwapType } from '../domain/value-objects/swap-type.vo';",
  '',
  'export const SEED_STAFF: readonly Staff[] = [',
  ...staffLines,
  '];',
  '',
  'export const SEED_DUTIES: readonly Duty[] = [',
  ...dutyLines,
  '];',
  '',
  'export const SEED_SWAPS: readonly SwapRequest[] = [',
  ...swapLines,
  '];',
  '',
].join('\n');

mkdirSync(dirname(OUTPUT), { recursive: true });
writeFileSync(OUTPUT, content, 'utf8');

const prettier = join(root, 'node_modules', 'prettier', 'bin', 'prettier.cjs');
const result = spawnSync(process.execPath, [prettier, '--write', OUTPUT], { stdio: 'inherit' });
if (result.status !== 0) {
  throw new Error('prettier --write 執行失敗');
}

console.log(`已產生 ${OUTPUT}：${staff.length} 位醫師、${duties.length} 個班位、${swaps.length} 筆申請`);
