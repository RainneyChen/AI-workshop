const SWAP_ID_PATTERN = /^SW(\d+)$/;
const MIN_DIGITS = 2;

/** 依現有申請編號產生下一個編號（`SW` + 最大數字加 1，至少兩位）。 */
export function nextSwapId(ids: readonly string[]): string {
  const max = ids.reduce((current, id) => {
    const match = SWAP_ID_PATTERN.exec(id);
    return match === null ? current : Math.max(current, Number(match[1]));
  }, 0);
  return `SW${String(max + 1).padStart(MIN_DIGITS, '0')}`;
}
