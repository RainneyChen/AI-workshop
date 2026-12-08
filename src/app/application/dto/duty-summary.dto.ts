/** GET /api/staff/{staffId}/duty-summary?month=YYYY-MM 回應。 */
export interface DutySummaryDto {
  readonly staffId: string;
  readonly staffName: string;
  readonly month: string;
  readonly totalCount: number;
  readonly holidayCount: number;
}
