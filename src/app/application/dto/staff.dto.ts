/** GET /api/staff 回應的單筆醫師。`line` 為後端原始字串，由 repository 驗證後轉成 enum。 */
export interface StaffDto {
  readonly id: string;
  readonly name: string;
  readonly level: string;
  readonly line: string;
}
