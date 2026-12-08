# 設計文件：US-2 換班申請與規則

## 概觀

- 專案位置：專案根目錄 `d:\code\AI-workshop`，純前端，資料層沿用 US-1 的 `ScheduleDataStore`（見 #[[file:.kiro/specs/us1-roster-view/design.md]]）。
- **規則只寫一份**：`domain/rules/` 的 `evaluateSwap` 是純函式，US-2 申請、US-3 核准時重新檢查、US-6 一致性檢查都呼叫它。連續值班偵測 `findConsecutiveDutyPairs` 另外匯出：`evaluateSwap` 用它檢查換班後每位當事人的整份個人班表（不論連續是換班前就存在或換班造成），US-4 統計也用它。
- 規則相關常數（月上限 8 班）放在 domain，因為它是業務規則，domain 不能依賴 `core/`。基準日是執行環境設定，放 `core/config/app-settings.ts`，以參數傳進 domain 函式。

### 技術選擇

| 決策 | 選擇 | 理由 |
|---|---|---|
| 規則回傳 | `RuleViolation[]`，不丟例外 | 需求 3.1 要一次列出全部違規；呼叫端自己決定怎麼處理。 |
| 違規說明文字 | domain 產生中文 `message`，另附結構化的 `code` 與 `dates` | 畫面直接顯示；測試與 US-6 用 `code` 與 `dates` 判斷，不比對文字。 |
| 讀寫介面 | repository 另提供同步的 `getAll()`，寫入方法（`SwapRepository.add`、`AuditLogRepository.add`）也是同步，回傳 `void` | 資料在記憶體 signal 裡；用例需要「這一刻」的快照做規則檢查。US-1 現有的 `AuditLogRepository.add` 回傳冷的 `Observable<void>`（`defer`），不訂閱就不會寫入；用例若當普通函式呼叫，異動紀錄會靜默遺失，而用假 repository 的測試仍會通過。所以本 spec 把它改成同步（任務 3）。前提：呼叫前資料層必須已初始化；`getAll()` 在未初始化時回空陣列，`evaluateSwap` 會因此對每個班號回報 `DUTY_NOT_FOUND`。申請頁以既有的 `watchAll()` / `list()` 等到載入完成才進入 `ready`，所以不另加防護。 |
| 申請頁開啟時的身分 | 頁首身分下拉鎖定（`disabled`） | 表單綁定開啟時的身分與班位；切換身分會讓表單處於半套狀態，鎖定比事後導回更單純。 |
| 申請頁狀態 | `SwapRequestStore` 由頁面元件 `providers` 提供 | 每次進入頁面都是全新表單，不用手動重設。 |
| 時間 | `Clock` 抽象類別 + `SystemClock` | 測試可固定時間；建立時間為「基準日 + 實際時間」。 |

## 架構

```mermaid
flowchart TD
  subgraph presentation
    CAL[CalendarGridComponent<br/>自己的班位可點擊]
    PG[SwapRequestPageComponent]
    SS[SwapRequestStore]
    ST[StaffStore]
    CU[CurrentUserStore]
  end
  subgraph application
    SUB[SubmitSwapUseCase]
    CLK[Clock 抽象類別]
  end
  subgraph domain
    EV[evaluateSwap<br/>五條規則]
    CD[findConsecutiveDutyPairs]
    ID[nextSwapId]
    R1[DutyRepository]
    R2[SwapRepository]
    R3[StaffRepository / AuditLogRepository]
  end
  subgraph infrastructure
    I[Duty / Swap / Staff / AuditLog RepositoryImpl]
    D[ScheduleDataStore]
    SC[SystemClock]
  end
  CAL --> PG
  PG --> SS
  SS --> SUB & CU & ST
  SUB --> EV & ID & CLK
  SUB --> R1 & R2 & R3
  EV --> CD
  I -.implements.-> R1 & R2 & R3
  I --> D
  SC -.implements.-> CLK
```

## 資料夾結構（相對 US-1 的新增與異動）

```
src/app/
  core/config/app-settings.ts          # 新增 BASE_DATE（InjectionToken，預設 '2026-12-07'）
  domain/
    rules/
      duty-rules.constants.ts          # MONTHLY_DUTY_LIMIT = 8
      rule-code.vo.ts                  # RuleCode enum
      rule-violation.entity.ts         # RuleViolation
      schedule-state.entity.ts         # ScheduleState = { staff, duties }
      consecutive-duty.ts              # findConsecutiveDutyPairs
      evaluate-swap.ts                 # evaluateSwap
    entities/swap-draft.entity.ts      # SwapDraft
    entities/swap-id.ts                # nextSwapId
    repositories/duty.repository.ts    # getAll / watchAll
    repositories/swap.repository.ts    # getAll / watchAll / add（add 同步，回傳 void）
    repositories/staff.repository.ts   # 新增 getAll()
    repositories/audit-log.repository.ts  # 異動（US-1 既有）：add 由 Observable<void> 改為同步 void；watchAll 不變
    value-objects/line.vo.ts           # LINE_LABELS 移到此處，shared/constants/labels.ts 改為 re-export
  application/
    services/clock.ts                  # abstract class Clock { now(): Date }
    use-cases/submit-swap.use-case.ts
  infrastructure/
    services/system-clock.ts
    repositories/duty / swap .repository.impl.ts；staff.repository.impl.ts 補 getAll
    repositories/audit-log.repository.impl.ts  # 異動：add 同步寫入 ScheduleDataStore.audit，不再用 defer
  presentation/
    state/staff.store.ts, swap-request.store.ts
    pages/swap-request/swap-request-page.component.*
    components/calendar-grid/          # 異動：班位按鈕
    layouts/main-layout/               # 異動：醫師清單改由 StaffStore 提供；在 /swap/new 時鎖定身分下拉
  testing/seed-fixtures.ts             # 測試用：由 data/*.json 產生的 62 班位、8 位醫師、12 筆申請（已 Prettier 格式化）
scripts/generate-seed-fixtures.mjs     # 產生上述檔案，結尾執行 prettier --write
```

## 領域模型

```ts
export enum RuleCode {
  DUTY_NOT_FOUND = 'DUTY_NOT_FOUND',
  NOT_DUTY_OWNER = 'NOT_DUTY_OWNER',
  CROSS_LINE = 'CROSS_LINE',
  PAST_DATE = 'PAST_DATE',
  CONSECUTIVE_DUTY = 'CONSECUTIVE_DUTY',
  MONTHLY_LIMIT_EXCEEDED = 'MONTHLY_LIMIT_EXCEEDED',
}

export interface RuleViolation {
  readonly code: RuleCode;
  readonly message: string;                  // 中文說明，含姓名、日期（M/D）、班號
  readonly dates: readonly string[];         // 'YYYY-MM-DD'，由小到大；班號不存在時為空；持有人不符時為該班位日期
}

export interface ScheduleState { readonly staff: readonly Staff[]; readonly duties: readonly Duty[]; }

interface SwapDraftBase {
  readonly requesterId: string;
  readonly targetId: string;
  readonly dutyId: string;
}

// 以 type 區分：互換一定有 dutyBackId，代班一定是 null，不存在互相矛盾的組合。
export type SwapDraft =
  | (SwapDraftBase & { readonly type: SwapType.SWAP; readonly dutyBackId: string })
  | (SwapDraftBase & { readonly type: SwapType.COVER; readonly dutyBackId: null });

export const MONTHLY_DUTY_LIMIT = 8;
```

`SwapRequest`（US-1 已定義）以 `type`、`dutyId`、`dutyBackId` 欄位相容 `SwapDraft`，可直接傳給 `evaluateSwap`。但 US-1 的 `SwapRequest` 不是 union（`dutyBackId: string | null`），US-3 核准與 US-6 檢查從 repository 取出的 `SwapRequest` 在型別上不能直接傳入。因此 `swap-draft.entity.ts` 另匯出 `toSwapDraft(swap: SwapRequest): SwapDraft`：互換取 `dutyBackId`，代班固定為 `null`；若互換的 `dutyBackId` 為 `null`（種子與本用例產生的資料都不會出現，只可能是手動改壞的 `localStorage`），不丟例外，以空字串帶入，讓規則 1 回報為不存在的班號。US-1 的 `SwapRequest` 不改。US-3、US-6 呼叫 `evaluateSwap` 前先經過 `toSwapDraft`。申請人等於對象在畫面上由 `SwapRequestStore.targetOptions` 排除；`evaluateSwap` 仍在步驟 0 檢查一次（`SAME_STAFF`），擋下被改壞的 `localStorage` 資料。

月上限檢查（步驟 8）只數複本中該醫師「與被接手班位同年月」的班位（`date.slice(0, 7)` 相同），其他月份不計入。

### 連續值班偵測

```ts
// 某位醫師全部班位中，相差 ≤ 1 天的成對班位；日期由小到大，每對只出現一次。
export interface DutyPair { readonly first: Duty; readonly second: Duty; }
export function findConsecutiveDutyPairs(duties: readonly Duty[], staffId: string): readonly DutyPair[];
```

相差 0 天（同一天兩個班位）也算衝突。12/14、12/15、12/16 三天連續回兩對：(14, 15)、(15, 16)。

### evaluateSwap 的流程

`evaluateSwap(state, draft, baseDate): readonly RuleViolation[]`，不修改 `state`。

0. **當事人**：`requesterId`、`targetId` 不在 `state.staff` 的，依申請人、對象順序各產生一筆 `STAFF_NOT_FOUND`（`dates` 為空）；`requesterId === targetId` 產生一筆 `SAME_STAFF`（`dates` 為空）。
1. **班號存在**：找 `dutyId`；互換時也找 `dutyBackId`。找不到的每個班號產生一筆 `DUTY_NOT_FOUND`。
2. **持有人**：`duty.staffId !== requesterId` 產生 `NOT_DUTY_OWNER`；互換時 `dutyBack.staffId !== targetId` 也產生。
3. 步驟 0～2 有任何違規就直接回傳（依產生順序：`STAFF_NOT_FOUND`、`SAME_STAFF`、`DUTY_NOT_FOUND`、`NOT_DUTY_OWNER`），不做後續檢查。
4. **跨線別**：`target` 的線別必須等於 `duty.line`；互換時 `requester` 的線別必須等於 `dutyBack.line`。日期欄放該班位日期。
5. **過去日期**：每個涉及的班位，`date <= baseDate`（字串比較，格式固定；基準日當天也算過去）產生 `PAST_DATE`。
6. **套用到複本**：複本中 `duty` 的持有人改為 `target`；互換時 `dutyBack` 改為 `requester`。
7. **連續值班**：在步驟 6 的複本（換班生效後的班表）中，對申請人與對象兩位當事人（代班也兩位都檢查），各自呼叫 `findConsecutiveDutyPairs(複本班位, 他的編號)`，他個人班表中每一對相差 ≤ 1 天的班位產生一筆 `CONSECUTIVE_DUTY`，日期為兩個班位日期由小到大。判斷的是整份個人班表，不論連續是換班前就存在還是換班造成的：當事人換班後只要還有任何連續，就不能送出，要先處理掉既有的連班（總醫師的規定）。因為看的是換班後的班表，他換出去的班位已不在其中（例如 A 的 12/9 與 B 的 12/10 互換，換完 A 只有 12/10、B 只有 12/9，都沒有連班，所以通過）。違規訊息區分兩種：這一對含新取得的班位 → 「換班後會在…連續值班」；兩個班位都是他原有的 → 「換班後仍有…連續值班（換班前就存在，請先換掉其中一班）」。兩者的 `code` 相同。
8. **月超過 8 班**：只檢查代班的 target（同月份互換不改變總數）。複本中 target 在 `duty` 同年月的班位數 `> MONTHLY_DUTY_LIMIT` 產生 `MONTHLY_LIMIT_EXCEEDED`，訊息中的月份取自 `duty.date`。

回傳順序固定為步驟 4、5、7、8 產生的順序；同一規則內依 `dates[0]`（沒有日期的排在前）遞增，日期相同時維持產生順序。這與 US-6 的排序一致，也讓測試與畫面穩定。例如 `SW01` 的兩筆 `CONSECUTIVE_DUTY`，R1-2（12/9、12/10）排在 R1-1（12/17、12/18）前面。

### 訊息格式

| 規則 | message 範例 |
|---|---|
| `STAFF_NOT_FOUND` | `醫師 R9-9 不存在` |
| `SAME_STAFF` | `申請人與對象不能是同一人（住院醫師R1-1（虛構））` |
| `DUTY_NOT_FOUND` | `班號 D999 不存在` |
| `NOT_DUTY_OWNER` | `班號 D019 目前屬於 住院醫師R1-2（虛構），不是 住院醫師R1-1（虛構）` |
| `CROSS_LINE` | `住院醫師R3-1（虛構）屬於二線，不能接手 12/11 的一線班位` |
| `PAST_DATE` | `12/5 是今天（12/7）或更早的班，不能換班` |
| `CONSECUTIVE_DUTY`（含新取得的班位） | `住院醫師R1-2（虛構）換班後會在 12/9 與 12/10 連續值班` |
| `CONSECUTIVE_DUTY`（換班前就存在） | `住院醫師R2-2（虛構）換班後仍有 12/14 與 12/15 連續值班（換班前就存在，請先換掉其中一班）` |
| `MONTHLY_LIMIT_EXCEEDED` | `住院醫師R2-1（虛構）換班後 12 月會值 9 班，超過上限 8 班` |

同一天衝突時，`CONSECUTIVE_DUTY` 訊息為「12/10 同一天值兩個班」（換班前就存在的則為「仍有 12/10 同一天值兩個班（換班前就存在，請先換掉其中一班）」）。線別文字取自 `LINE_LABELS`（移到 domain，見資料夾結構）。

## 申請用例

```ts
export type SubmitSwapResult =
  | { readonly ok: true; readonly swap: SwapRequest }
  | { readonly ok: false; readonly violations: readonly RuleViolation[] };

@Injectable({ providedIn: 'root' })
export class SubmitSwapUseCase {
  execute(input: SwapDraft & { readonly reason: string }): SubmitSwapResult;
}
```

流程：以 `StaffRepository.getAll()`、`DutyRepository.getAll()` 組 `ScheduleState` → `evaluateSwap(state, input, baseDate)` → 有違規就回 `{ ok: false }`，什麼都不寫 → 否則：

1. `id = nextSwapId(swapRepository.getAll().map(s => s.id))`。
2. `createdAt = `${BASE_DATE} ${HH:mm}``，HH:mm 來自 `Clock.now()` 的本地時間。
3. `swapRepository.add({ ..., status: PENDING_TARGET, reason: input.reason.trim() })`（同步，回傳 `void`）。
4. `auditLogRepository.add({ at: createdAt, actorId: requesterId, swapId: id, action: CREATE, before: null, after: PENDING_TARGET, dutyChanges: [] })`（同步，回傳 `void`）。

`reason` 的長度上限（`REASON_MAX_LENGTH = 200`，`trim()` 後計算）由 `SwapRequestStore.canSubmit` 與輸入欄 `maxlength` 把關；用例不重複檢查。常數放 `domain/rules/duty-rules.constants.ts`。

`nextSwapId(ids)`：取所有 `SW` 後面的數字的最大值加 1，補零到兩位；沒有任何編號時為 `SW01`。

## 狀態

### StaffStore（root）

`staff = signal<readonly Staff[]>`、`load()`（呼叫 `ListStaffUseCase`，載入後呼叫 `CurrentUserStore.setKnownStaffIds`）、`nameOf(id)`（找不到時回傳 id）。`MainLayoutComponent` 在 `ngOnInit` 呼叫 `load()`，身分下拉改讀這裡。原因：直接開 `/swap/new` 時，`RosterStore` 還沒載入，原本的醫師清單是空的。

### SwapRequestStore（頁面層級）

```ts
export type SwapRequestPhase = 'loading' | 'ready' | 'unavailable' | 'submitted';
export enum UnavailableReason { NO_IDENTITY, DUTY_UNAVAILABLE }

export class SwapRequestStore {
  readonly phase = signal<SwapRequestPhase>('loading');
  readonly unavailableReason = signal<UnavailableReason | null>(null);
  readonly duty = signal<Duty | null>(null);                 // 要換出的班位
  readonly type = signal<SwapType>(SwapType.SWAP);
  readonly targetId = signal<string | null>(null);
  readonly dutyBackId = signal<string | null>(null);
  readonly reason = signal('');
  readonly violations = signal<readonly RuleViolation[]>([]);
  readonly submittedSwap = signal<SwapRequest | null>(null);

  readonly targetOptions = computed(() => /* 除申請人外的全部醫師 */);
  readonly dutyBackOptions = computed(() => /* targetId 持有的班位，依日期排序 */);
  readonly canSubmit = computed(() => /* type、targetId、(SWAP 時 dutyBackId)、reason.trim() 皆有值且長度 ≤ REASON_MAX_LENGTH（200），且 phase === 'ready' */);

  init(dutyId: string | null): void;     // 等資料載入後檢查身分與班位歸屬
  setType(type: SwapType): void;
  setTarget(id: string | null): void;    // 同時清除 dutyBackId
  setDutyBack(id: string | null): void;
  setReason(text: string): void;
  submit(): void;                        // canSubmit 為 false 時忽略
}
```

- `init`：`CurrentUserStore.staffId()` 為 `null` 或 `CHIEF_ID`（`core/config/app-settings.ts`，US-1 任務 11 已提供）→ `unavailable(NO_IDENTITY)`；班位不存在或 `staffId` 不是目前身分 → `unavailable(DUTY_UNAVAILABLE)`；否則 `ready`。身分只在 `init` 檢查一次，因為申請頁開啟期間身分下拉被鎖定（見「畫面」）；這個檢查處理的是直接開網址的情況。
- `submit`：呼叫 `SubmitSwapUseCase`；`ok` 時設 `submittedSwap`、`phase = 'submitted'`、清空 `violations`；否則設 `violations`，保留表單。
- `dutyBackOptions` 的資料來自 `DutyRepository.watchAll()` 的最新值。store 以 `inject(DestroyRef)` 搭配 `takeUntilDestroyed` 取消訂閱（store 由頁面元件 `providers` 提供，生命週期隨元件）。

## 畫面

### 月曆入口（CalendarGridComponent 異動）

- 新增 `input` `selectableStaffId: string | null`（目前身分，`null` 或總醫師時傳 `null`）與 `output` `dutySelected: string`（班號）。
- `SlotView` 新增 `dutyId`、`selectable`。`selectable` 為真時，班位以 `<button type="button">` 呈現，`aria-label` 為「申請換班：12月9日 一線，住院醫師R1-1（虛構）」（包含畫面上的醫師姓名，符合 WCAG 2.5.3 Label in Name，語音控制說出畫面文字也能觸發），樣式加底線與「✎」前綴（不只靠顏色），並有焦點外框；否則維持原樣。
- `RosterCalendarPageComponent` 傳入 `selectableStaffId`，接到 `dutySelected` 後 `router.navigate(['/swap/new'], { queryParams: { dutyId } })`。

### 申請頁

```
┌──────────────────────────────────────────────────────┐
│ 申請換班                                   [取消]     │
│ 申請人：住院醫師R1-1（虛構）  （固定，不可更改）        │
│ 要換出的班位：12/9（三）一線                           │
│ 類型：(•) 互換  ( ) 代班                               │
│ 對象：[住院醫師R1-2（虛構） ▼]                         │
│ 對方要換給我的班位：[12/7（一）一線 ▼]   ← 只有互換      │
│ 原因：[____________________]  *必填                    │
│ [送出申請]                                             │
│ ⚠ 違規清單（role="alert"）                             │
│   ・連續值班：住院醫師R1-2… 12/9 與 12/10               │
└──────────────────────────────────────────────────────┘
```

送出成功後整個表單換成確認區：「已送出申請 SW13，目前狀態：待對方同意」與「回月曆」連結。

原因欄位的輸入欄設 `maxlength="200"`，並顯示字數（例如「12 / 200」），讓上限在畫面上有文字呈現。

### 申請頁鎖定身分

`MainLayoutComponent` 以 `Router` 目前網址（`NavigationEnd` 轉成 signal，路徑為 `/swap/new` 開頭）判斷是否在申請頁。在申請頁時：

- 頁首身分下拉設為 `disabled`。
- 下拉旁顯示文字「申請中，無法切換身分」（`id` 供下拉以 `aria-describedby` 參照），不只靠灰色。
- 離開申請頁（取消、回月曆、送出後按連結）後恢復。

不做「身分變更就導回月曆」，因為身分已被鎖定。這是純顯示接線，由 checkpoint 在瀏覽器驗證，不另寫 TDD 測試。

## 路由

`/swap/new` 在 `MainLayout` 之下，lazy load。以 `ActivatedRoute.snapshot.queryParamMap.get('dutyId')` 取班號，只在 `ngOnInit` 讀一次（申請頁沒有任何站內連結會在同一元件上改變 `dutyId`，所以不需訂閱 `queryParamMap`）。

## 測試策略

TDD，只用範例測試。期望值都已用種子資料逐筆計算確認。`testing/seed-fixtures.ts` 由 `data/*.json` 以腳本產生（內容與種子一致，換班申請的中文值已轉成 enum），baseDate 一律用 `'2026-12-07'`。注意三點：

- 該檔位於 `src/`，`format:check` 與 lint 都會掃到，`.prettierignore` 沒排除，所以腳本結尾要執行 `prettier --write` 讓輸出符合格式。
- `tsconfig.app.json` 只排除 `*.spec.ts`，該檔會被 app 編譯納入（不會進 bundle，因為沒有被 import）；可接受，不另改 tsconfig。
- 腳本重做了一份中文轉 enum 的對映，與 `seed.mapper` 重複。以一個小 spec（`seed-fixtures.spec.ts`）斷言 8 位醫師、62 個班位、12 筆申請，並與 `seed.mapper` 對同一份 JSON 的結果完全一致，避免對映漂移。US-3 到 US-6 也依賴這份檔案。

| 對象 | 測試案例 | 必要性 |
|---|---|---|
| `seed-fixtures` | 8 位醫師、62 個班位、12 筆申請；與 `seed.mapper` 對 `data/*.json` 的結果相同 | 必要（TDD，小） |
| `findConsecutiveDutyPairs` | R2-2 → 一對（12/14、12/15）；R4-1 → 一對（12/20、12/21）；R1-1 → 空；12/14、12/15、12/16 三天 → 兩對；同一天兩個班位 → 一對（日期相同） | 必要（TDD） |
| `evaluateSwap` | ①`SW02`（R1-2 的 D019 與 R2-1 的 D037 互換）→ 空 ②R2-2 把 D039（12/20）代班給 R1-1 → 只有 `CONSECUTIVE_DUTY`（12/14、12/15）：R2-2 換班後個人班表仍有既有的連班，換班前就存在也擋，訊息含「換班前就存在」③`SW11`（R2-2 把 D021 代班給 R3-1）→ 依序 `CROSS_LINE`（日期 12/11）、`CONSECUTIVE_DUTY`（12/11、12/12，R3-1 新造成）、`CONSECUTIVE_DUTY`（12/14、12/15，R2-2 既有）④R1-1 的 D009（12/5）與 R1-2 的 D013（12/7）互換 → 兩筆 `PAST_DATE`，依日期遞增：12/5、12/7（基準日當天也不可換）⑤R1-1 的 D009 與 R2-2 的 D039 互換 → `PAST_DATE`（12/5）、R2-2 的 `CONSECUTIVE_DUTY`（12/4、12/5，新造成）、R2-2 的 `CONSECUTIVE_DUTY`（12/14、12/15，既有）⑥R1-1 的 D017（12/9）與 R1-2 的 D041（12/21）互換 → 只有 R1-2 的 `CONSECUTIVE_DUTY`（12/9、12/10）；R1-1 換入 12/21 與他的 12/18、12/24 都相差 3 天，不衝突 ⑦`SW01` → 兩筆 `CONSECUTIVE_DUTY`，依 `dates[0]` 遞增：R1-2（12/9、12/10）在前、R1-1（12/17、12/18）在後 ⑧`SW10`（D999）→ 只有 `DUTY_NOT_FOUND` ⑨R1-1 代班 D019（持有人是 R1-2）→ 只有 `NOT_DUTY_OWNER`，`dates` 為 `['2026-12-10']` ⑩R1-1 把 D017 代班給 R2-1（已有 8 班）→ 只有 `MONTHLY_LIMIT_EXCEEDED`，訊息含 9 ⑪`SW12` → `PAST_DATE`（12/1）與 R1-1 的 `CONSECUTIVE_DUTY`（12/1、12/2）⑫小型自訂班表：接手人在同一天已有另一線班位 → `CONSECUTIVE_DUTY`，日期為兩個相同日期 ⑬呼叫前後 `state` 不變 ⑮R1-2 把 D013（12/7，基準日當天）代班給 R1-1 → 只有 `PAST_DATE`（12/7）⑯R1-1 的 D017（12/9）與 R1-2 的 D019（12/10）互換 → 空（雙方換出去的班位不算衝突：R1-1 換入 12/10 時 12/9 已不是他的班；R1-2 換入 12/9 與他的 12/7 相差 2 天）⑰R1-2 把 D041（12/21）代班給 R1-1 → 空（R1-1 有 7 班，換入後 8 班；12/21 與他的 12/18、12/24 都相差 3 天；雙方換班後的個人班表都沒有連班）⑱R2-2 的 D029（12/15）與 R1-2 的 D033（12/17）互換 → 空（R2-2 先換掉 12/15 就解除了 12/14、12/15 的連班，換班後個人班表沒有連班；R1-2 換入 12/15 與他的 12/10、12/21 都不衝突）⑭`toSwapDraft`：`SW01`（互換）→ `type` 為 `SWAP`、`dutyBackId` 為 `D033`；`SW03`（代班）→ `COVER`、`dutyBackId` 為 `null` | 必要（TDD） |
| `nextSwapId` | `['SW01', 'SW12']` → `SW13`；`[]` → `SW01` | 必要（TDD） |
| `SubmitSwapUseCase`（假 repository，`add` 為同步介面；固定時鐘 2026-12-07 14:32） | 通過：新增一筆 `SW13`、狀態 `PENDING_TARGET`、`createdAt` 為 `2026-12-07 14:32`、原因去除前後空白、寫入一筆 `CREATE` 異動（`before` 為 `null`、`after` 為 `PENDING_TARGET`）、班表不變；違規：回 `ok: false`、`swapRepository.add` 與 `auditLogRepository.add` 都沒被呼叫 | 必要（TDD） |
| `SwapRequestStore`（mock `SubmitSwapUseCase`） | 身分為 `null` → `unavailable(NO_IDENTITY)`；班號不存在或屬於別人 → `unavailable(DUTY_UNAVAILABLE)`；`targetOptions` 不含申請人（7 人）；對象選 R1-2 → `dutyBackOptions` 為 R1-2 的 8 個班位且日期遞增；換對象會清除 `dutyBackId`；互換需要 `dutyBackId`、代班不需要才能 `canSubmit`；原因只有空白時 `canSubmit` 為 false；原因 200 字 → true、201 字 → false；`submit` 成功 → `phase = 'submitted'`；違規 → 保留表單且 `violations` 有值 | 必要（TDD） |
| `StaffStore` | `load` 後 `setKnownStaffIds` 被呼叫；`nameOf` 找不到時回傳 id | 必要（TDD，小） |
| `AuditLogRepositoryImpl.add`（US-1 既有，改同步） | 呼叫 `add(entry)` 後不需訂閱，`watchAll()` 就看得到該筆；沿用既有 spec 檔更新（若沒有，併入 `schedule-data.store.spec.ts` 或新增一個小檔） | 必要（TDD，小） |
| Repository 實作（其餘）、`SystemClock`、頁面接線、身分鎖定 | 由 checkpoint 在瀏覽器驗證 | 不另寫 |
| 元件（grid 按鈕數量、申請頁表單） | TestBed | 選填 `*` |
| E2E（Playwright） | R1-2 申請 12/21 代班給 R1-1 成功；R2-2 申請 12/20 代班給 R1-1 顯示既有連班 12/14、12/15；R1-1 的 12/9 與 R1-2 的 12/7 互換顯示過去日期 12/7 與連續值班 12/9、12/10 | 選填 `*` |

## 與規範的差異（需 Tech Lead 知悉）

- 規則只在前端執行，沒有伺服端驗證，僅限示範。
- 表單欄位以 Signals 管理，未使用 Angular Reactive Forms。欄位少（4 個），且需求 2.4 的連動用 signal 更直接。
- `AuditLogRepository.add` 由 US-1 的 `Observable<void>` 改為同步 `void`（US-1 已完成，由本 spec 任務 3 修改）。`watchAll()` 維持 Observable。`SwapRepository` 的 `add` 同樣同步；US-3 新增的 `update` 沿用同步介面。
