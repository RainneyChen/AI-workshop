# 設計文件：US-2 換班申請與規則

## 概觀

- 專案位置：專案根目錄 `d:\code\AI-workshop`，純前端，資料層沿用 US-1 的 `ScheduleDataStore`（見 #[[file:.kiro/specs/us1-roster-view/design.md]]）。
- **規則只寫一份**：`domain/rules/` 的 `evaluateSwap` 是純函式，US-2 申請、US-3 核准時重新檢查、US-6 一致性檢查都呼叫它。連續值班偵測 `findConsecutiveDutyPairs` 另外匯出，US-4 統計也用。
- 規則相關常數（月上限 8 班）放在 domain，因為它是業務規則，domain 不能依賴 `core/`。基準日是執行環境設定，放 `core/config/app-settings.ts`，以參數傳進 domain 函式。

### 技術選擇

| 決策 | 選擇 | 理由 |
|---|---|---|
| 規則回傳 | `RuleViolation[]`，不丟例外 | 需求 3.1 要一次列出全部違規；呼叫端自己決定怎麼處理。 |
| 違規說明文字 | domain 產生中文 `message`，另附結構化的 `code` 與 `dates` | 畫面直接顯示；測試與 US-6 用 `code` 與 `dates` 判斷，不比對文字。 |
| 讀寫介面 | repository 另提供同步的 `getAll()`，寫入方法也是同步 | 資料在記憶體 signal 裡；用例需要「這一刻」的快照做規則檢查。呼叫前資料層必須已初始化，頁面 store 以既有的 `watchAll()` / `list()` 等到載入完成。 |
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
      consecutive-duty.ts              # findConflictingDuties、findConsecutiveDutyPairs
      evaluate-swap.ts                 # evaluateSwap
    entities/swap-draft.entity.ts      # SwapDraft
    entities/swap-id.ts                # nextSwapId
    repositories/duty.repository.ts    # getAll / watchAll
    repositories/swap.repository.ts    # getAll / watchAll / add
    repositories/staff.repository.ts   # 新增 getAll()
    value-objects/line.vo.ts           # LINE_LABELS 移到此處，shared/constants/labels.ts 改為 re-export
  application/
    services/clock.ts                  # abstract class Clock { now(): Date }
    use-cases/submit-swap.use-case.ts
  infrastructure/
    services/system-clock.ts
    repositories/duty / swap .repository.impl.ts；staff.repository.impl.ts 補 getAll
  presentation/
    state/staff.store.ts, swap-request.store.ts
    pages/swap-request/swap-request-page.component.*
    components/calendar-grid/          # 異動：班位按鈕
    layouts/main-layout/               # 異動：醫師清單改由 StaffStore 提供
  testing/seed-fixtures.ts             # 測試用：由 data/*.json 產生的 62 班位、8 位醫師、12 筆申請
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

export interface SwapDraft {
  readonly type: SwapType;
  readonly requesterId: string;
  readonly targetId: string;
  readonly dutyId: string;
  readonly dutyBackId: string | null;        // 代班為 null
}

export const MONTHLY_DUTY_LIMIT = 8;
```

`SwapRequest`（US-1 已定義）以 `dutyId`、`dutyBackId` 欄位相容 `SwapDraft`，可直接傳給 `evaluateSwap`。

### 連續值班偵測

```ts
// 回傳 duty 與 others 之中，日期相差 ≤ 1 天、且 dutyId 不同的班位。
export function findConflictingDuties(duty: Duty, others: readonly Duty[]): readonly Duty[];
// 某位醫師全部班位中，相差 ≤ 1 天的成對班位；日期由小到大，每對只出現一次。
export interface DutyPair { readonly first: Duty; readonly second: Duty; }
export function findConsecutiveDutyPairs(duties: readonly Duty[], staffId: string): readonly DutyPair[];
```

相差 0 天（同一天兩個班位）也算衝突。12/14、12/15、12/16 三天連續回兩對：(14, 15)、(15, 16)。

### evaluateSwap 的流程

`evaluateSwap(state, draft, baseDate): readonly RuleViolation[]`，不修改 `state`。

1. **班號存在**：找 `dutyId`；互換時也找 `dutyBackId`。找不到的每個班號產生一筆 `DUTY_NOT_FOUND`。
2. **持有人**：`duty.staffId !== requesterId` 產生 `NOT_DUTY_OWNER`；互換時 `dutyBack.staffId !== targetId` 也產生。
3. 步驟 1、2 有任何違規就直接回傳，不做後續檢查。
4. **跨線別**：`target` 的線別必須等於 `duty.line`；互換時 `requester` 的線別必須等於 `dutyBack.line`。日期欄放該班位日期。
5. **過去日期**：每個涉及的班位，`date < baseDate`（字串比較，格式固定）產生 `PAST_DATE`。
6. **套用到複本**：複本中 `duty` 的持有人改為 `target`；互換時 `dutyBack` 改為 `requester`。
7. **連續值班**：對「新取得班位的人」（代班只有 target；互換是雙方各自新取得的那一個），在複本中用 `findConflictingDuties(新班位, 他的其他班位)`，每個衝突產生一筆 `CONSECUTIVE_DUTY`，日期為兩個班位日期由小到大。
8. **月超過 8 班**：只檢查代班的 target（互換不改變總數）。複本中 target 的班位數 `> MONTHLY_DUTY_LIMIT` 產生 `MONTHLY_LIMIT_EXCEEDED`。

回傳順序固定為步驟 4、5、7、8 產生的順序，同一規則內依日期排序，讓測試與畫面穩定。

### 訊息格式

| 規則 | message 範例 |
|---|---|
| `DUTY_NOT_FOUND` | `班號 D999 不存在` |
| `NOT_DUTY_OWNER` | `班號 D019 目前屬於 住院醫師R1-2（虛構），不是 住院醫師R1-1（虛構）` |
| `CROSS_LINE` | `住院醫師R3-1（虛構）屬於二線，不能接手 12/11 的一線班位` |
| `PAST_DATE` | `12/5 已經過去，不能換班（今天是 12/7）` |
| `CONSECUTIVE_DUTY` | `住院醫師R1-2（虛構）換班後會在 12/9 與 12/10 連續值班` |
| `MONTHLY_LIMIT_EXCEEDED` | `住院醫師R2-1（虛構）換班後 12 月會值 9 班，超過上限 8 班` |

同一天衝突時，`CONSECUTIVE_DUTY` 訊息為「12/10 同一天值兩個班」。線別文字取自 `LINE_LABELS`（移到 domain，見資料夾結構）。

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
3. `swapRepository.add({ ..., status: PENDING_TARGET, reason: input.reason.trim() })`。
4. `auditLogRepository.add({ at: createdAt, actorId: requesterId, swapId: id, action: CREATE, before: null, after: PENDING_TARGET, dutyChanges: [] })`。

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
  readonly canSubmit = computed(() => /* type、targetId、(SWAP 時 dutyBackId)、reason.trim() 皆有值，且 phase === 'ready' */);

  init(dutyId: string | null): void;     // 等資料載入後檢查身分與班位歸屬
  setType(type: SwapType): void;
  setTarget(id: string | null): void;    // 同時清除 dutyBackId
  setDutyBack(id: string | null): void;
  setReason(text: string): void;
  submit(): void;                        // canSubmit 為 false 時忽略
}
```

- `init`：`CurrentUserStore.staffId()` 為 `null` 或 `CHIEF`（US-3 加入後）→ `unavailable(NO_IDENTITY)`；班位不存在或 `staffId` 不是目前身分 → `unavailable(DUTY_UNAVAILABLE)`；否則 `ready`。
- `submit`：呼叫 `SubmitSwapUseCase`；`ok` 時設 `submittedSwap`、`phase = 'submitted'`、清空 `violations`；否則設 `violations`，保留表單。
- `dutyBackOptions` 的資料來自 `DutyRepository.watchAll()` 的最新值。

## 畫面

### 月曆入口（CalendarGridComponent 異動）

- 新增 `input` `selectableStaffId: string | null`（目前身分，`null` 或總醫師時傳 `null`）與 `output` `dutySelected: string`（班號）。
- `SlotView` 新增 `dutyId`、`selectable`。`selectable` 為真時，班位以 `<button type="button">` 呈現，`aria-label` 為「申請換班：12月9日 一線」，樣式加底線與「✎」前綴（不只靠顏色），並有焦點外框；否則維持原樣。
- `RosterCalendarPageComponent` 傳入 `selectableStaffId`，接到 `dutySelected` 後 `router.navigate(['/swap/new'], { queryParams: { dutyId } })`。

### 申請頁

```
┌──────────────────────────────────────────────────────┐
│ 申請換班                                   [取消]     │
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

## 路由

`/swap/new` 在 `MainLayout` 之下，lazy load。以 `ActivatedRoute.snapshot.queryParamMap.get('dutyId')` 取班號。

## 測試策略

TDD，只用範例測試。期望值都已用種子資料逐筆計算確認。`testing/seed-fixtures.ts` 由 `data/*.json` 以腳本產生（內容與種子一致，換班申請的中文值已轉成 enum），baseDate 一律用 `'2026-12-07'`。

| 對象 | 測試案例 | 必要性 |
|---|---|---|
| `findConsecutiveDutyPairs` | R2-2 → 一對（12/14、12/15）；R4-1 → 一對（12/20、12/21）；R1-1 → 空；12/14、12/15、12/16 三天 → 兩對；同一天兩個班位 → 一對（日期相同） | 必要（TDD） |
| `evaluateSwap` | ①`SW02`（R1-2 的 D019 與 R2-1 的 D037 互換）→ 空 ②R2-2 把 D039（12/20）代班給 R1-1 → 空（既有連續值班 12/14、12/15 不擋）③`SW11`（R2-2 把 D021 代班給 R3-1）→ `CROSS_LINE`（日期 12/11）與 `CONSECUTIVE_DUTY`（12/11、12/12）④R1-1 的 D009（12/5）與 R1-2 的 D013（12/7）互換 → 只有 `PAST_DATE`（12/5；12/7 是基準日，可換）⑤R1-1 的 D009 與 R2-2 的 D039 互換 → `PAST_DATE`（12/5）與 R2-2 的 `CONSECUTIVE_DUTY`（12/4、12/5）⑥R1-1 的 D017（12/9）與 R1-2 的 D013（12/7）互換 → 只有 R1-2 的 `CONSECUTIVE_DUTY`（12/9、12/10）⑦`SW01` → 兩筆 `CONSECUTIVE_DUTY`：R1-1（12/17、12/18）與 R1-2（12/9、12/10）⑧`SW10`（D999）→ 只有 `DUTY_NOT_FOUND` ⑨R1-1 代班 D019（持有人是 R1-2）→ 只有 `NOT_DUTY_OWNER`，`dates` 為 `['2026-12-10']` ⑩R1-1 把 D017 代班給 R2-1（已有 8 班）→ 只有 `MONTHLY_LIMIT_EXCEEDED`，訊息含 9 ⑪`SW12` → `PAST_DATE`（12/1）與 R1-1 的 `CONSECUTIVE_DUTY`（12/1、12/2）⑫小型自訂班表：接手人在同一天已有另一線班位 → `CONSECUTIVE_DUTY`，日期為兩個相同日期 ⑬呼叫前後 `state` 不變 | 必要（TDD） |
| `nextSwapId` | `['SW01', 'SW12']` → `SW13`；`[]` → `SW01` | 必要（TDD） |
| `SubmitSwapUseCase`（假 repository、固定時鐘 2026-12-07 14:32） | 通過：新增一筆 `SW13`、狀態 `PENDING_TARGET`、`createdAt` 為 `2026-12-07 14:32`、原因去除前後空白、寫入一筆 `CREATE` 異動（`before` 為 `null`、`after` 為 `PENDING_TARGET`）、班表不變；違規：回 `ok: false`、`swapRepository.add` 與 `auditLogRepository.add` 都沒被呼叫 | 必要（TDD） |
| `SwapRequestStore`（mock `SubmitSwapUseCase`） | 身分為 `null` → `unavailable(NO_IDENTITY)`；班號不存在或屬於別人 → `unavailable(DUTY_UNAVAILABLE)`；`targetOptions` 不含申請人（7 人）；對象選 R1-2 → `dutyBackOptions` 為 R1-2 的 8 個班位且日期遞增；換對象會清除 `dutyBackId`；互換需要 `dutyBackId`、代班不需要才能 `canSubmit`；原因只有空白時 `canSubmit` 為 false；`submit` 成功 → `phase = 'submitted'`；違規 → 保留表單且 `violations` 有值 | 必要（TDD） |
| `StaffStore` | `load` 後 `setKnownStaffIds` 被呼叫；`nameOf` 找不到時回傳 id | 必要（TDD，小） |
| Repository 實作、`SystemClock`、頁面接線 | 由 checkpoint 在瀏覽器驗證 | 不另寫 |
| 元件（grid 按鈕數量、申請頁表單） | TestBed | 選填 `*` |
| E2E（Playwright） | R2-2 申請 12/20 代班給 R1-1 成功；R1-1 的 12/9 與 R1-2 的 12/7 互換顯示連續值班與日期 | 選填 `*` |

## 與規範的差異（需 Tech Lead 知悉）

- 規則只在前端執行，沒有伺服端驗證，僅限示範。
- 表單欄位以 Signals 管理，未使用 Angular Reactive Forms。欄位少（4 個），且需求 2.4 的連動用 signal 更直接。
