# 設計文件：US-4 值班統計

## 概觀

- 專案位置：專案根目錄 `d:\code\AI-workshop`，純前端。
- 統計是 `domain/statistics/` 裡的純函式 `calculateStatistics(staff, duties)`；`StatisticsStore` 訂閱班位與醫師，用 `computed` 組出畫面用的列。班表變動時自動重算，不需要額外的刷新機制。
- 重用：US-1 的 `isHoliday`（假日只算週六日）、US-2 的 `findConsecutiveDutyPairs` 與 `MONTHLY_DUTY_LIMIT`。**不重用** US-1 的 `calculateDutySummary`：它以 `RosterDay` 為輸入，統計要看全部班位與連續值班，改用 `Duty` 為輸入更直接，兩者的假日判斷都來自 `isHoliday`，所以數字一致。

### 技術選擇

| 決策 | 選擇 | 理由 |
|---|---|---|
| 輸入 | `Duty[]` + `Staff[]` | 連續值班偵測以 `Duty` 為單位；不必先組成月曆再拆開。 |
| 差距的捨入 | domain 內 `Math.round(x * 100) / 100` | 平均值可能是無限小數（例如 62 ÷ 7），先捨入才不會出現浮點誤差；顯示文字再用 `toFixed(2)`。 |
| 排序 | 總班數遞減，相同時醫師編號遞增 | 結果固定，測試與畫面一致。 |
| 文字格式 | `StatisticsStore` 產生 `diffText`、`flagTexts`，頁面只顯示 | 格式有邏輯（正負號、同日），放 store 才能測。 |

## 架構

```mermaid
flowchart TD
  subgraph presentation
    NAV[MainLayout 導覽列：值班統計]
    PG[StatisticsPageComponent]
    ST[StatisticsStore]
  end
  subgraph domain
    CS[calculateStatistics]
    HC[isHoliday（US-1）]
    CD[findConsecutiveDutyPairs（US-2）]
    LM[MONTHLY_DUTY_LIMIT（US-2）]
    R[DutyRepository.watchAll / StaffRepository.list]
  end
  PG --> ST
  ST --> R
  ST --> CS
  CS --> HC & CD & LM
```

不需要新的 use case：store 直接注入既有的 `ListStaffUseCase` 與 `DutyRepository`（US-2 建立的抽象類別）。只做委派的 use case 不另包。

## 資料夾結構（新增與異動）

```
src/app/
  domain/statistics/duty-statistics.ts     # calculateStatistics、StatisticsRow、DutyStatistics
  presentation/
    state/statistics.store.ts
    pages/statistics/statistics-page.component.*
    layouts/main-layout/                   # 異動：導覽列加「值班統計」
  shared/constants/labels.ts               # 不需異動
  app.routes.ts                            # 新增 statistics
```

## 領域模型

```ts
export interface StatisticsRow {
  readonly staffId: string;
  readonly staffName: string;
  readonly totalCount: number;
  readonly holidayCount: number;
  readonly diffFromAverage: number;               // 個人總班數 − 全體平均，已捨入到 2 位小數
  readonly overLimit: boolean;                    // totalCount > MONTHLY_DUTY_LIMIT
  readonly consecutivePairs: readonly DutyPair[]; // findConsecutiveDutyPairs 的結果
}

export interface DutyStatistics {
  readonly totalDuties: number;
  readonly averageCount: number;                  // 已捨入到 2 位小數；沒有醫師時為 0
  readonly rows: readonly StatisticsRow[];        // 已排序
}

export function calculateStatistics(staff: readonly Staff[], duties: readonly Duty[]): DutyStatistics;
```

計算：

1. 每位醫師的 `totalCount` 為持有班位數，`holidayCount` 為其中 `isHoliday(duty.date)` 為真的數量。
2. `totalDuties` 為所有醫師的總班數合計（只計屬於 `staff` 的班位）；`averageCount = staff.length === 0 ? 0 : round2(totalDuties / staff.length)`。
3. `diffFromAverage = round2(totalCount − totalDuties / staff.length)`（用未捨入的平均，避免誤差累積）。
4. 排序：`totalCount` 遞減，相同時 `staffId` 以字串遞增。

## 狀態（StatisticsStore）

```ts
export interface StatisticsRowView {
  readonly staffId: string;
  readonly staffName: string;
  readonly totalCount: number;
  readonly holidayCount: number;
  readonly diffText: string;                 // '+0.25' | '-0.75' | '0.00'
  readonly flagTexts: readonly string[];     // ['超過 8 班', '連續值班 12/14、12/15']
}

@Injectable({ providedIn: 'root' })
export class StatisticsStore {
  readonly status = signal<'loading' | 'ready'>('loading');
  readonly totalDuties = computed(() => this.statistics().totalDuties);
  readonly averageText = computed(() => this.statistics().averageCount.toFixed(2));
  readonly rows = computed<readonly StatisticsRowView[]>(() => /* 由 statistics().rows 轉成文字 */);
  load(): void;     // 訂閱 staff 與 duties；資料到齊後 status 為 ready，之後每次變動只更新 signal
}
```

- `flagTexts`：`overLimit` → `超過 8 班`（數字取 `MONTHLY_DUTY_LIMIT`）；每個 `DutyPair` 轉成日期文字（`M/D`）：兩個日期不同 → `12/14、12/15`，相同 → `12/10 同一天兩班`；有任何 pair 時合併成一則 `連續值班 <各組日期以「；」連接>`。
- `diffText`：`diff > 0` → `+` + `toFixed(2)`；`diff < 0` → `toFixed(2)`（已含負號）；等於 0 → `0.00`。注意 `-0` 要輸出 `0.00`。
- 重複呼叫 `load()` 先取消前一次訂閱。

## 畫面

```
值班統計
全體平均班數：7.75　班位總數：62
┌─────────────────────────────────────────────────────────────────┐
│ 依總班數由多到少排序                                               │
│ 醫師           總班數 假日班數 與平均差距 標示                      │
│ R1-2（虛構）     8      0      +0.25                              │
│ R2-1（虛構）     8      4      +0.25                              │
│ R2-2（虛構）     8      2      +0.25    ⚠ 連續值班 12/14、12/15    │
│ ...                                                              │
└─────────────────────────────────────────────────────────────────┘
```

- `<table>`、`<caption>`「依總班數由多到少排序」、`<th scope="col">`、醫師名稱欄為 `<th scope="row">`。
- 標示欄每則標示一個 `<span>`，前綴「⚠」加 `aria-hidden="true"`，文字完整（螢幕閱讀器讀「超過 8 班」「連續值班 …」）。
- 小螢幕：外層 `overflow-x: auto`。

## 路由與導覽

`/statistics`，`MainLayout` 之下 lazy load；導覽列加「值班統計」。

## 測試策略

TDD，只用範例測試。期望值已用種子資料計算確認。

| 對象 | 測試案例 | 必要性 |
|---|---|---|
| `calculateStatistics` | 種子資料：`totalDuties` 62、`averageCount` 7.75、八列順序 R1-2、R2-1、R2-2、R3-2、R4-1、R4-2、R1-1、R3-1；各列 `diffFromAverage` 前六為 0.25、後兩為 −0.75；`holidayCount`：R2-1 為 4、R1-2 為 0、其餘 2；`overLimit` 全為 false；`consecutivePairs`：R2-2 一對（12/14、12/15）、R4-1 一對（12/20、12/21）、其餘空。自訂：某醫師 9 班 → `overLimit` 為 true、剛好 8 班為 false；某醫師 0 班仍有一列、`totalCount` 為 0；`staff` 為空 → `averageCount` 0、`rows` 空、不是 `NaN`；3 位醫師共 7 班 → 平均 2.33、差距捨入到兩位（例如 3 班者為 0.67）；屬於不在 `staff` 內的醫師的班位不計入 | 必要（TDD） |
| `StatisticsStore`（假 repository，種子資料） | `load` 後 `status` 為 `ready`、`averageText` 為 `'7.75'`、`totalDuties` 為 62；R1-2 的 `diffText` 為 `'+0.25'`、R1-1 為 `'-0.75'`；R2-2 的 `flagTexts` 為 `['連續值班 12/14、12/15']`；R1-2 的 `flagTexts` 為空；自訂同一天兩班 → `'12/10 同一天兩班'`；自訂 9 班 → 含 `'超過 8 班'`；平均與個人相等時 `diffText` 為 `'0.00'`（非 `'-0.00'`）；duties 推送套用 `SW02`（`applySwap`）後的班表 → R1-2 `holidayCount` 變 1、R2-1 變 3、其餘列不變 | 必要（TDD） |
| 導覽列、頁面接線 | 由 checkpoint 在瀏覽器驗證 | 不另寫 |
| 元件（表格結構） | TestBed | 選填 `*` |
| E2E（Playwright） | 統計頁顯示 62 與 7.75、R2-2 標示連續值班 | 選填 `*` |
