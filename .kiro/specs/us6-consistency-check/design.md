# 設計文件：US-6 資料一致性檢查

## 概觀

- 專案位置：專案根目錄 `d:\code\AI-workshop`，純前端。
- 檢查是 `domain/consistency/` 裡的純函式 `checkConsistency(state, swaps, baseDate, systemApprovedSwapIds, seedDuties)`。對進行中的申請以目前班表呼叫 US-2 的 `evaluateSwap`，只挑出需要的規則代碼（月超過 8 班除外）；對沒有核准紀錄的已核准申請，比對種子班表做「是否已反映」的檢查。**規則不重寫。**
- `ConsistencyStore` 是 root 層級的 store，用 `computed` 由班位、申請、醫師、異動紀錄、種子班表五個資料流算出問題清單。`MainLayout` 在啟動時呼叫 `load()`，所以導覽列的數量在任何頁面都有；檢查頁只讀同一份。班表或申請變動時自動重算。

### 技術選擇

| 決策 | 選擇 | 理由 |
|---|---|---|
| 規則來源 | 呼叫 `evaluateSwap`，依 `RuleCode` 對應問題類型 | 申請、核准、檢查三處用同一套規則，結果不會互相矛盾。 |
| 對應 | `STAFF_NOT_FOUND`、`SAME_STAFF`、`DUTY_NOT_FOUND`、`NOT_DUTY_OWNER`、`CROSS_LINE`、`PAST_DATE`、`CONSECUTIVE_DUTY` 各對應一種問題；`MONTHLY_LIMIT_EXCEEDED` 丟棄 | 需求 1.1、1.5。`RuleCode` 的 8 個值都有明確處理方式，不會有漏網的代碼。月上限是換班結果的限制，不是資料與班表的不一致。 |
| 已核准的申請 | 有 `APPROVE` 異動紀錄（系統核准）→ 整筆略過；沒有紀錄（外部匯入，如種子 `SW07`、`SW08`）→ 比對**種子班表**檢查「已反映」，不套用規則 | 已核准代表歷史事實；用現在的基準日重驗只會製造假警報（例如核准時還沒過去的班）。系統核准在同一動作寫入班表（US-3），必定已套用。用「目前班表」判斷會在班位之後再經核准換手時誤報（已用實際程式驗證兩例：核准 `SW02` 後 R2-1 再以 D019 與 R1-2 的 12/25 互換並核准 → `SW02` 被誤列；R2-2 的 D029 與 R1-2 的 D033 互換並核准 → 種子 `SW07` 被誤列）。外部匯入的申請檢查的是初始資料本身，所以比對種子班表。 |
| 種子班表來源 | `DutyRepository` 新增 `seedDuties(): Observable<readonly Duty[]>`（只新增，不改 US-2 既有方法），實作由 `SeedDataLoader.load()` 取 `duties`，以 `shareReplay(1)` 快取 | presentation 不依賴 infrastructure；`ScheduleDataStore` 只保存目前班表，種子班表需另外取得。 |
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
    R[DutyRepository / SwapRepository / StaffRepository / AuditLogRepository]
  end
  NAV --> ST
  PG --> ST
  ST --> R
  ST --> CC
  CC --> EV
```

不需要新的 use case，store 直接注入四個 repository（`DutyRepository` 同時提供目前班表與種子班表）（只做委派的 use case 不另包）。

## 資料夾結構（新增與異動）

```
src/app/
  domain/consistency/check-consistency.ts     # IssueType、ConsistencyIssue、checkConsistency
  presentation/
    state/consistency.store.ts
    pages/consistency/consistency-page.component.*
    layouts/main-layout/                      # 異動：導覽列加「一致性檢查」與數量；ngOnInit 呼叫 ConsistencyStore.load()
  domain/repositories/duty.repository.ts      # 異動：新增 seedDuties()（只新增）
  infrastructure/repositories/duty.repository.impl.ts  # 異動：seedDuties() 由 SeedDataLoader 取 duties，shareReplay(1)
  shared/constants/labels.ts                  # 新增 ISSUE_TYPE_LABELS
  app.routes.ts                               # 新增 consistency
```

## 領域模型

```ts
export enum IssueType {                       // 宣告順序即排序順序
  APPROVED_NOT_APPLIED = 'APPROVED_NOT_APPLIED',   // 已核准卻未改班表
  STAFF_NOT_FOUND = 'STAFF_NOT_FOUND',              // 醫師不存在
  SAME_STAFF = 'SAME_STAFF',                        // 申請人與對象相同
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
  readonly dates: readonly string[];                // 'YYYY-MM-DD'，由小到大；醫師不存在、申請人與對象相同、班號不存在時為空；持有人不符時為該班位日期
}

export function checkConsistency(
  state: ScheduleState,
  swaps: readonly SwapRequest[],
  baseDate: string,
  systemApprovedSwapIds: ReadonlySet<string>,     // 異動紀錄中 action 為 APPROVE 的 swapId；由 store 從 AuditLogRepository 組出
  seedDuties: readonly Duty[],                    // 種子班表（roster.json），只用於非系統核准的已核准申請
): readonly ConsistencyIssue[];
```

### 流程

對每一筆申請：

| 狀態 | 做法 |
|---|---|
| `PENDING_TARGET`、`PENDING_CHIEF` | `evaluateSwap(state, toSwapDraft(swap), baseDate)`（`toSwapDraft` 由 US-2 提供，把 `SwapRequest` 窄化成 `SwapDraft` union）；每筆違規依代碼對應成 `ConsistencyIssue`（說明與日期直接取違規的 `message`、`dates`），丟棄 `MONTHLY_LIMIT_EXCEEDED` |
| `APPROVED` 且 `systemApprovedSwapIds` 含此編號 | 略過（系統核准，結果已在核准時寫入班表） |
| `APPROVED`（其餘） | 以下的「找」「持有人」都在 `seedDuties` 中查。先找 `dutyId`（互換時含 `dutyBackId`）；找不到的每個班號產生一筆 `DUTY_NOT_FOUND`（說明同 `evaluateSwap`：`班號 D999 不存在`），並結束這筆申請；都找到則檢查已反映：互換為「`duty` 持有人 = 對象 且 `dutyBack` 持有人 = 申請人」，代班為「`duty` 持有人 = 對象」；不符產生一筆 `APPROVED_NOT_APPLIED` |
| `REJECTED`、`WITHDRAWN` | 略過 |

`APPROVED_NOT_APPLIED` 的說明：每個未反映的班位一句，用「；」連接，例如  
`班位 D031（12/16）目前屬於 住院醫師R2-1（虛構），已核准的申請應由 住院醫師R1-1（虛構）接手；班位 D017（12/9）目前屬於 住院醫師R1-1（虛構），已核准的申請應由 住院醫師R2-1（虛構）接手`。  
`dates` 為這些班位日期由小到大（去重）。

最後依「申請編號（字串遞增）→ `IssueType` 宣告順序 → `dates[0]`（沒有日期的排在前）」排序，回傳新陣列；不修改輸入。

**同一筆申請的問題互斥性**：`evaluateSwap` 的規則 0 到 2（醫師不存在、申請人與對象相同、班號不存在、持有人不符）任一不通過時，回傳這幾類違規後直接結束，不檢查其他規則（US-2 設計）。所以這四種問題出現時，該筆申請只會有這類問題（可同時有多種），跨線別、過去的班、連續值班要等它解除才會顯示（需求 1.6）。例如把 `SW08` 的結果補進班表後，`D017` 改由 R2-1 持有，`SW01` 的兩筆連續值班改為一筆「班位持有人不符」（日期 12/9）。種子資料的進行中申請持有人都正確，所以種子的 13 筆結果不含這類問題。US-2 的連續值班規則看的是換班後的整份個人班表，包含換班前就存在的連班（R2-2 的 12/14、12/15），所以涉及 R2-2 的進行中申請（`SW03`、`SW09`、`SW11`）都會多一筆「既有連班」的連續值班；這與申請、核准時的結果一致，本 spec 不另外過濾。

**持有人不符的說明**：直接取 `evaluateSwap` 的 `NOT_DUTY_OWNER` 訊息（`班號 D019 目前屬於 住院醫師R1-2（虛構），不是 住院醫師R1-1（虛構）`），`dates` 為該班位日期。

**醫師不存在、申請人與對象相同的說明**：直接取 `evaluateSwap` 的訊息（`醫師 R9-9 不存在`、`申請人與對象不能是同一人（住院醫師R1-1（虛構））`），`dates` 為空。種子資料沒有這兩種情況，只會在 `localStorage` 被手動改壞時出現。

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
  readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  readonly issues = computed<readonly ConsistencyIssueView[]>(() => /* checkConsistency 後轉成文字 */);
  readonly issueCount = computed(() => this.issues().length);
  readonly affectedSwapCount = computed(() => new Set(issues.map(i => i.swapId)).size);
  readonly navLabel = computed(() => status ready 且 issueCount > 0 ? `一致性檢查（${n}）` : '一致性檢查');
  readonly navAriaLabel = computed(() => status ready 且 issueCount > 0 ? `一致性檢查，${n} 筆問題` : '一致性檢查');
  load(): void;     // 已訂閱且未失敗時忽略；status 為 error 時重新訂閱（重試）。五個資料流都有值後 status 為 ready
}
```

- `status`：`load()` 開始（含重試）設為 `loading`；`combineLatest` 五個資料流都發出後為 `ready`；任一資料流 error → `error`，原始錯誤交給 `LoggerService`，畫面不顯示。
- `load()`：store 為 root（導覽列在每一頁都要數量），正常情況只訂閱一次，所以 `MainLayout` 與其他地方重複呼叫不會重複訂閱；只有 `status === 'error'` 時才重新訂閱，供檢查頁的「重試」使用。`seedDuties()` 的 `shareReplay(1)` 不快取錯誤，重試時會重新讀取。
- `navLabel`、`navAriaLabel` 在 `loading`、`error` 時都只有「一致性檢查」。

`load()` 用 `combineLatest` 訂閱 `StaffRepository.list()`、`DutyRepository.watchAll()`、`SwapRepository.watchAll()`、`AuditLogRepository.watchAll()`、`DutyRepository.seedDuties()`；由異動紀錄取 `action === APPROVE` 的 `swapId` 組成 `systemApprovedSwapIds`；`BASE_DATE` 取自 token。

## 畫面

```
資料一致性檢查
共 13 筆問題，涉及 8 筆申請。系統只列出問題，不會自動修正。
┌─────┬──────────┬────────────┬──────────────────────────────┬────────────┐
│ 申請 │ 申請狀態  │ 問題類型    │ 說明                          │ 相關日期     │
│ SW01│ 待對方同意 │ 連續值班    │ 住院醫師R1-2（虛構）換班後會在 12/9 與 12/10 連續值班 │ 12/9、12/10 │
│ ...                                                                         │
│ SW08│ 已核准    │ 已核准卻未改班表 │ 班位 D031（12/16）目前屬於 …  │ 12/9、12/16 │
│ ...（類型還有：醫師不存在、申請人與對象相同、班號不存在、班位持有人不符、跨線別、過去的班）│
└─────┴──────────┴────────────┴──────────────────────────────┴────────────┘
```

- 依 `status` 顯示：`loading` →「載入中」（不顯示表格、統計文字與「沒有發現問題」）；`error` → 一般化錯誤訊息與「重試」按鈕（呼叫 `load()`，同 US-1 月曆頁）；`ready` 且沒有問題 → 整個表格換成「沒有發現問題」（`aria-live="polite"`）；`ready` 且有問題 → 統計文字與表格。
- 沒有任何修正類按鈕。
- 導覽列「一致性檢查（13）」直接顯示 `navLabel`，連結的 `aria-label` 用 `navAriaLabel`；目前頁面標示沿用 US-3（`aria-current="page"`、粗體、底線、前綴「▸」`aria-hidden`）。
- 小螢幕：外層 `overflow-x: auto`。

## 路由與導覽

`/consistency`，`MainLayout` 之下 lazy load。`MainLayoutComponent.ngOnInit` 呼叫 `ConsistencyStore.load()`，頁面本身不需要呼叫。

## 測試策略

TDD，只用範例測試。期望值已用種子資料逐筆計算確認。

| 對象 | 測試案例 | 必要性 |
|---|---|---|
| `checkConsistency`（除另有說明外 `systemApprovedSwapIds` 為空集合、`seedDuties` 為 `SEED_DUTIES`） | 種子資料 → 恰好 13 筆、涉及 8 筆申請，依序為（申請、類型、`dates`）：`SW01` 連續值班 [12-09, 12-10]、`SW01` 連續值班 [12-17, 12-18]、`SW03` 連續值班 [12-11, 12-12]、`SW03` 連續值班 [12-14, 12-15]（R2-2 既有連班）、`SW04` 連續值班 [12-11, 12-12]、`SW08` 已核准卻未改班表 [12-09, 12-16]、`SW09` 連續值班 [12-14, 12-15]（R2-2 既有連班）、`SW10` 班號不存在 []、`SW11` 跨線別 [12-11]、`SW11` 連續值班 [12-11, 12-12]、`SW11` 連續值班 [12-14, 12-15]、`SW12` 過去的班 [12-01]、`SW12` 連續值班 [12-01, 12-02]；`SW02`、`SW05`、`SW06`、`SW07` 沒有任何問題（`SW05` 若被檢查會連續值班，但它是已拒絕所以略過）；`SW10` 的說明含 `D999`；`SW08` 的說明含 `D031` 與 `D017`；`SW03`、`SW09` 沒有月超過 8 班的問題；`SW03`、`SW09`、`SW11` 中 R2-2 那筆的說明含「換班前就存在」。自訂：對種子班表套用 `SW02`（`applySwap`）並把 `SW02` 的狀態改為 `APPROVED` → 仍為 13 筆、涉及 8 筆申請，但 `SW01` 只剩一筆（R1-1，12/17、12/18）、`SW03` 三筆（12/10 與 12/11、12/11 與 12/12、R2-2 的 12/14 與 12/15），`SW02` 不出現，其餘不變；對目前班表套用 `SW08`（`applySwap`），`seedDuties` 維持 `SEED_DUTIES` → 共 13 筆、涉及 9 筆申請：`SW01` 一筆 `OWNER_MISMATCH`（`dates` 為 [12-09]，說明含 `D017`，且沒有 `SW01` 的連續值班）、`SW02` 一筆連續值班（R2-1，[12-09, 12-10]；R2-1 因 `SW08` 持有 12/9，`SW02` 又讓他換入 12/10）、`SW03` 兩筆、`SW04` 一筆、`SW08` 一筆 `APPROVED_NOT_APPLIED`（仍在，比對種子班表）、`SW09` 一筆、`SW10` 一筆、`SW11` 三筆、`SW12` 兩筆；種子 `SW07` 連鎖：目前班表套用 E（R2-2 的 D029 與 R1-2 的 D033 互換），E 為 `APPROVED` 且在 `systemApprovedSwapIds` → `SW07` 沒有問題；同一情境若改用目前班表比對會誤報（設計理由，不另測）；自訂小申請：`SW13`（已核准且在 `systemApprovedSwapIds`，R1-2 把 D041 代班給 R1-1，目前班表已套用）與 `SW14`（待對方同意，R1-2 的 D041 與 R1-1 的 D025 互換）→ `SW14` 只有一筆 `OWNER_MISMATCH`（`dates` 為 [12-21]、說明含 `D041`），沒有其他類型；`SW14` 在 `SW13` 尚未套用時（班表為種子資料）沒有任何問題；進行中的申請 `duty_back` 持有人不是對象 → `OWNER_MISMATCH`；進行中的申請對象為不存在的 `R9-9` → 只有 `STAFF_NOT_FOUND`（說明含 `R9-9`、`dates` 為空），沒有其他類型；進行中的申請申請人等於對象 → 只有 `SAME_STAFF`，沒有其他類型；已核准（無核准紀錄）的代班且 `duty` 在 `seedDuties` 中持有人仍是申請人 → `APPROVED_NOT_APPLIED`；同一筆但目前班表已改由對象持有、`seedDuties` 未改 → 仍為 `APPROVED_NOT_APPLIED`（比對的是種子班表）；已核准（無核准紀錄）且 `duty` 不在 `seedDuties` → 只有 `DUTY_NOT_FOUND`；已核准（無核准紀錄）但已過去日期且已反映在 `seedDuties` → 沒有問題；連鎖核准：對種子班表依序套用 `SW02` 與 C（R2-1 的 D019 與 R1-2 的 12/25 一線互換），兩筆皆 `APPROVED` 且都在 `systemApprovedSwapIds` → `SW02`、C 都不出現；同一班表但 `systemApprovedSwapIds` 為空 → `SW02` 出現 `APPROVED_NOT_APPLIED`（證明略過是由核准紀錄決定）；種子 `SW08` 即使放進 `systemApprovedSwapIds` 也會略過（行為由紀錄決定，不看編號）；呼叫前後所有輸入不變 | 必要（TDD） |
| `ConsistencyStore`（假 repository，種子資料，`Subject` 推送） | `load()` 後 `status` 為 `ready`、`issueCount` 為 13、`affectedSwapCount` 為 8、`navLabel` 為 `一致性檢查（13）`、`navAriaLabel` 為 `一致性檢查，13 筆問題`；推送 `SW01` 改為 `REJECTED` 後 `issueCount` 為 11、`affectedSwapCount` 為 7；推送套用 `SW08` 後的目前班表（種子班表不變）→ `issueCount` 為 13、`affectedSwapCount` 為 9、`SW08` 仍在清單中、`SW01` 的 `typeLabel` 為 `'班位持有人不符'`；全部問題消失時 `navLabel` 為 `一致性檢查`；`dateTexts` 為 `['12/9', '12/10']`；未 ready 前 `navLabel` 為 `一致性檢查`；`load()` 呼叫兩次只訂閱一次；推送含 `SW08` `APPROVE` 紀錄的異動紀錄 → `SW08` 不再出現、`issueCount` 為 12（證明 store 有把異動紀錄傳給 `checkConsistency`）；`seedDuties` 尚未發出時 `status` 仍為 `loading`；`seedDuties` error → `status` 為 `error`、`navLabel` 為 `一致性檢查`；之後呼叫 `load()` → 重新訂閱，推送資料後 `ready`、`issueCount` 為 13 | 必要（TDD） |
| 導覽列、頁面接線 | 由 checkpoint 在瀏覽器驗證 | 不另寫 |
| 元件（表格、空狀態） | TestBed | 選填 `*` |
| E2E（Playwright） | 開啟系統導覽列顯示（13）；檢查頁列出 13 筆 | 選填 `*` |
