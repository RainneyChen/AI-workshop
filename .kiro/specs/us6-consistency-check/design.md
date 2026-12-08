# 設計文件：US-6 資料一致性檢查

## 概觀

- 專案位置：專案根目錄 `d:\code\AI-workshop`，純前端。
- 檢查是 `domain/consistency/` 裡的純函式 `checkConsistency(state, swaps, baseDate)`。對進行中的申請呼叫 US-2 的 `evaluateSwap`，只挑出需要的規則代碼（月超過 8 班除外）；對已核准的申請另做「是否已反映在班表」的檢查。**規則不重寫。**
- `ConsistencyStore` 是 root 層級的 store，用 `computed` 由班位、申請、醫師三個資料流算出問題清單。`MainLayout` 在啟動時呼叫 `load()`，所以導覽列的數量在任何頁面都有；檢查頁只讀同一份。班表或申請變動時自動重算。

### 技術選擇

| 決策 | 選擇 | 理由 |
|---|---|---|
| 規則來源 | 呼叫 `evaluateSwap`，依 `RuleCode` 對應問題類型 | 申請、核准、檢查三處用同一套規則，結果不會互相矛盾。 |
| 對應 | `DUTY_NOT_FOUND`、`NOT_DUTY_OWNER`、`CROSS_LINE`、`PAST_DATE`、`CONSECUTIVE_DUTY` 各對應一種問題；`MONTHLY_LIMIT_EXCEEDED` 丟棄 | 需求 1.1、1.5。月上限是換班結果的限制，不是資料與班表的不一致。 |
| 已核准的申請 | 只檢查「已反映」，不套用規則 | 已核准代表歷史事實；用現在的基準日重驗只會製造假警報（例如核准時還沒過去的班）。 |
| 計算時機 | 資料流有值就算，常駐於 root store | 需求 3.2 要求啟動時就有數量；不需要「重新檢查」按鈕。 |
| 排序 | 申請編號 → 問題類型順序 → 第一個相關日期 | 結果固定，測試與畫面一致。 |

## 架構

```mermaid
flowchart TD
  subgraph presentation
    NAV[MainLayout 導覽列：一致性檢查（N）]
    PG[ConsistencyPageComponent]
    ST[ConsistencyStore]
  end
  subgraph domain
    CC[checkConsistency]
    EV[evaluateSwap（US-2）]
    R[DutyRepository / SwapRepository / StaffRepository]
  end
  NAV --> ST
  PG --> ST
  ST --> R
  ST --> CC
  CC --> EV
```

不需要新的 use case，store 直接注入三個 repository（只做委派的 use case 不另包）。

## 資料夾結構（新增與異動）

```
src/app/
  domain/consistency/check-consistency.ts     # IssueType、ConsistencyIssue、checkConsistency
  presentation/
    state/consistency.store.ts
    pages/consistency/consistency-page.component.*
    layouts/main-layout/                      # 異動：導覽列加「一致性檢查」與數量；ngOnInit 呼叫 ConsistencyStore.load()
  shared/constants/labels.ts                  # 新增 ISSUE_TYPE_LABELS
  app.routes.ts                               # 新增 consistency
```

## 領域模型

```ts
export enum IssueType {                       // 宣告順序即排序順序
  APPROVED_NOT_APPLIED = 'APPROVED_NOT_APPLIED',   // 已核准卻未改班表
  DUTY_NOT_FOUND = 'DUTY_NOT_FOUND',                // 班號不存在
  OWNER_MISMATCH = 'OWNER_MISMATCH',                // 班位持有人不符
  CROSS_LINE = 'CROSS_LINE',                        // 跨線別
  PAST_DATE = 'PAST_DATE',                          // 過去的班
  CONSECUTIVE_DUTY = 'CONSECUTIVE_DUTY',            // 連續值班
}

export interface ConsistencyIssue {
  readonly swapId: string;
  readonly swapStatus: SwapStatus;
  readonly type: IssueType;
  readonly description: string;                     // 中文，含姓名與日期
  readonly dates: readonly string[];                // 'YYYY-MM-DD'，由小到大；班號不存在時為空；持有人不符時為該班位日期
}

export function checkConsistency(
  state: ScheduleState,
  swaps: readonly SwapRequest[],
  baseDate: string,
): readonly ConsistencyIssue[];
```

### 流程

對每一筆申請：

| 狀態 | 做法 |
|---|---|
| `PENDING_TARGET`、`PENDING_CHIEF` | `evaluateSwap(state, toSwapDraft(swap), baseDate)`（`toSwapDraft` 由 US-2 提供，把 `SwapRequest` 窄化成 `SwapDraft` union）；每筆違規依代碼對應成 `ConsistencyIssue`（說明與日期直接取違規的 `message`、`dates`），丟棄 `MONTHLY_LIMIT_EXCEEDED` |
| `APPROVED` | 先找 `dutyId`（互換時含 `dutyBackId`）；找不到的每個班號產生一筆 `DUTY_NOT_FOUND`（說明同 `evaluateSwap`：`班號 D999 不存在`），並結束這筆申請；都找到則檢查已反映：互換為「`duty` 持有人 = 對象 且 `dutyBack` 持有人 = 申請人」，代班為「`duty` 持有人 = 對象」；不符產生一筆 `APPROVED_NOT_APPLIED` |
| `REJECTED`、`WITHDRAWN` | 略過 |

`APPROVED_NOT_APPLIED` 的說明：每個未反映的班位一句，用「；」連接，例如  
`班位 D031（12/16）目前屬於 住院醫師R2-1（虛構），已核准的申請應由 住院醫師R1-1（虛構）接手；班位 D017（12/9）目前屬於 住院醫師R1-1（虛構），已核准的申請應由 住院醫師R2-1（虛構）接手`。  
`dates` 為這些班位日期由小到大（去重）。

最後依「申請編號（字串遞增）→ `IssueType` 宣告順序 → `dates[0]`（沒有日期的排在前）」排序，回傳新陣列；不修改輸入。

**同一筆申請的問題互斥性**：`evaluateSwap` 在發現「班號不存在」或「持有人不符」時直接結束，不檢查其他規則（US-2 設計）。所以這兩種問題出現時，該筆申請只會有這類問題，跨線別、過去的班、連續值班要等它解除才會顯示（需求 1.6）。例如把 `SW08` 的結果補進班表後，`D017` 改由 R2-1 持有，`SW01` 的兩筆連續值班改為一筆「班位持有人不符」（日期 12/9）。種子資料的進行中申請持有人都正確，所以種子的 13 筆結果不含這類問題。US-2 的連續值班規則看的是換班後的整份個人班表，包含換班前就存在的連班（R2-2 的 12/14、12/15），所以涉及 R2-2 的進行中申請（`SW03`、`SW09`、`SW11`）都會多一筆「既有連班」的連續值班；這與申請、核准時的結果一致，本 spec 不另外過濾。

**持有人不符的說明**：直接取 `evaluateSwap` 的 `NOT_DUTY_OWNER` 訊息（`班號 D019 目前屬於 住院醫師R1-2（虛構），不是 住院醫師R1-1（虛構）`），`dates` 為該班位日期。

## 狀態（ConsistencyStore）

```ts
export interface ConsistencyIssueView {
  readonly key: string;                       // `${swapId}-${index}`
  readonly swapId: string;
  readonly statusLabel: string;               // SWAP_STATUS_LABELS
  readonly typeLabel: string;                 // ISSUE_TYPE_LABELS
  readonly description: string;
  readonly dateTexts: readonly string[];      // ['12/9', '12/10']
}

@Injectable({ providedIn: 'root' })
export class ConsistencyStore {
  readonly status = signal<'loading' | 'ready'>('loading');
  readonly issues = computed<readonly ConsistencyIssueView[]>(() => /* checkConsistency 後轉成文字 */);
  readonly issueCount = computed(() => this.issues().length);
  readonly affectedSwapCount = computed(() => new Set(issues.map(i => i.swapId)).size);
  readonly navLabel = computed(() => status ready 且 issueCount > 0 ? `一致性檢查（${n}）` : '一致性檢查');
  readonly navAriaLabel = computed(() => issueCount > 0 ? `一致性檢查，${n} 筆問題` : '一致性檢查');
  load(): void;     // 只訂閱一次（已訂閱則忽略）；staff、duties、swaps 三個資料流都有值後 status 為 ready
}
```

`load()` 用 `combineLatest` 訂閱 `StaffRepository.list()`、`DutyRepository.watchAll()`、`SwapRepository.watchAll()`；`BASE_DATE` 取自 token。

## 畫面

```
資料一致性檢查
共 13 筆問題，涉及 8 筆申請。系統只列出問題，不會自動修正。
┌─────┬──────────┬────────────┬──────────────────────────────┬────────────┐
│ 申請 │ 申請狀態  │ 問題類型    │ 說明                          │ 相關日期     │
│ SW01│ 待對方同意 │ 連續值班    │ 住院醫師R1-2（虛構）換班後會在 12/9 與 12/10 連續值班 │ 12/9、12/10 │
│ ...                                                                         │
│ SW08│ 已核准    │ 已核准卻未改班表 │ 班位 D031（12/16）目前屬於 …  │ 12/9、12/16 │
│ ...（類型還有：班號不存在、班位持有人不符、跨線別、過去的班）                  │
└─────┴──────────┴────────────┴──────────────────────────────┴────────────┘
```

- 沒有問題時整個表格換成「沒有發現問題」（`aria-live="polite"`）。
- 沒有任何修正類按鈕。
- 導覽列「一致性檢查（13）」直接顯示 `navLabel`，連結的 `aria-label` 用 `navAriaLabel`。
- 小螢幕：外層 `overflow-x: auto`。

## 路由與導覽

`/consistency`，`MainLayout` 之下 lazy load。`MainLayoutComponent.ngOnInit` 呼叫 `ConsistencyStore.load()`，頁面本身不需要呼叫。

## 測試策略

TDD，只用範例測試。期望值已用種子資料逐筆計算確認。

| 對象 | 測試案例 | 必要性 |
|---|---|---|
| `checkConsistency` | 種子資料 → 恰好 13 筆、涉及 8 筆申請，依序為（申請、類型、`dates`）：`SW01` 連續值班 [12-09, 12-10]、`SW01` 連續值班 [12-17, 12-18]、`SW03` 連續值班 [12-11, 12-12]、`SW03` 連續值班 [12-14, 12-15]（R2-2 既有連班）、`SW04` 連續值班 [12-11, 12-12]、`SW08` 已核准卻未改班表 [12-09, 12-16]、`SW09` 連續值班 [12-14, 12-15]（R2-2 既有連班）、`SW10` 班號不存在 []、`SW11` 跨線別 [12-11]、`SW11` 連續值班 [12-11, 12-12]、`SW11` 連續值班 [12-14, 12-15]、`SW12` 過去的班 [12-01]、`SW12` 連續值班 [12-01, 12-02]；`SW02`、`SW05`、`SW06`、`SW07` 沒有任何問題（`SW05` 若被檢查會連續值班，但它是已拒絕所以略過）；`SW10` 的說明含 `D999`；`SW08` 的說明含 `D031` 與 `D017`；`SW03`、`SW09` 沒有月超過 8 班的問題；`SW03`、`SW09`、`SW11` 中 R2-2 那筆的說明含「換班前就存在」。自訂：對種子班表套用 `SW02`（`applySwap`）並把 `SW02` 的狀態改為 `APPROVED` → 仍為 13 筆、涉及 8 筆申請，但 `SW01` 只剩一筆（R1-1，12/17、12/18）、`SW03` 三筆（12/10 與 12/11、12/11 與 12/12、R2-2 的 12/14 與 12/15），`SW02` 不出現，其餘不變；對種子班表套用 `SW08`（`applySwap`）後 → 共 12 筆、涉及 8 筆申請：`SW01` 一筆 `OWNER_MISMATCH`（`dates` 為 [12-09]，說明含 `D017`，且沒有 `SW01` 的連續值班）、`SW02` 一筆連續值班（R2-1，[12-09, 12-10]；R2-1 因 `SW08` 持有 12/9，`SW02` 又讓他換入 12/10）、`SW03` 兩筆、`SW04` 一筆、`SW09` 一筆、`SW10` 一筆、`SW11` 三筆、`SW12` 兩筆，不含 `SW08`；自訂小申請：`SW13`（已核准，R1-2 把 D041 代班給 R1-1，班表已套用）與 `SW14`（待對方同意，R1-2 的 D041 與 R1-1 的 D025 互換）→ `SW14` 只有一筆 `OWNER_MISMATCH`（`dates` 為 [12-21]、說明含 `D041`），沒有其他類型；`SW14` 在 `SW13` 尚未套用時（班表為種子資料）沒有任何問題；進行中的申請 `duty_back` 持有人不是對象 → `OWNER_MISMATCH`；已核准的代班且 `duty` 持有人仍是申請人 → `APPROVED_NOT_APPLIED`；已核准且 `duty` 不存在 → 只有 `DUTY_NOT_FOUND`；已核准但已過去日期且已反映 → 沒有問題；呼叫前後輸入不變 | 必要（TDD） |
| `ConsistencyStore`（假 repository，種子資料，`Subject` 推送） | `load()` 後 `status` 為 `ready`、`issueCount` 為 13、`affectedSwapCount` 為 8、`navLabel` 為 `一致性檢查（13）`、`navAriaLabel` 為 `一致性檢查，13 筆問題`；推送 `SW01` 改為 `REJECTED` 後 `issueCount` 為 11、`affectedSwapCount` 為 7；推送套用 `SW08` 後班表 → `issueCount` 為 12、`SW08` 不在清單中、`SW01` 的 `typeLabel` 為 `'班位持有人不符'`；全部問題消失時 `navLabel` 為 `一致性檢查`；`dateTexts` 為 `['12/9', '12/10']`；未 ready 前 `navLabel` 為 `一致性檢查`；`load()` 呼叫兩次只訂閱一次 | 必要（TDD） |
| 導覽列、頁面接線 | 由 checkpoint 在瀏覽器驗證 | 不另寫 |
| 元件（表格、空狀態） | TestBed | 選填 `*` |
| E2E（Playwright） | 開啟系統導覽列顯示（13）；檢查頁列出 13 筆 | 選填 `*` |
