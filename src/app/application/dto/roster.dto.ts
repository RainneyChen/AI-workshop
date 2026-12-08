/** 後端 duties 陣列中的單筆班位。`line` 為後端原始字串。 */
export interface DutySlotDto {
  readonly dutyId: string;
  readonly line: string;
  readonly staffId: string;
  readonly staffName: string;
}

/** 後端單日班表。`dayOfWeek` 為 java.time.DayOfWeek 名稱。 */
export interface RosterDayDto {
  /** 'YYYY-MM-DD' */
  readonly date: string;
  readonly dayOfWeek: string;
  readonly holiday: boolean;
  readonly holidayName: string | null;
  readonly duties: readonly DutySlotDto[];
}

/** GET /api/roster?month=YYYY-MM 回應。 */
export interface MonthRosterDto {
  readonly month: string;
  readonly days: readonly RosterDayDto[];
}
