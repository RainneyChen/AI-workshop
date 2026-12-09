# 設計文件：US-3 同意與核准狀態機

## 概觀

- 專案位置：專案根目錄 `d:\code\AI-workshop`，純前端。沿用 US-1 的資料層與 US-2 的規則引擎（#[[file:.kiro/specs/us2-swap-request/design.md]]）。
- **狀態機是純函式**：`transition` 回傳新狀態或錯誤，不碰資料。`availableActions` 用同一張轉換表算出某身分能做的動作，畫面按鈕與系統允許的動作因此不會不一致（需求 7.5）。
- **一個用例處理四個動作**：`ProcessSwapActionUseCase.execute(swapId, action, actorId)`。四個動作的流程相同（查申請、轉換、寫入、記錄），只有核准多一步規則檢查與班表更新，拆成四個用例只會重複。
- 總醫師常數 `CHIEF_ID`、`CHIEF_NAME` 放 domain，因為狀態機要用它判斷誰能核准。US-1 任務 11 先把兩個常數定義在 `core/config/app-settings.ts`；本 spec 建立 `domain/value-objects/chief.vo.ts` 時，把定義移到 domain，並讓 `app-settings.ts` 改為重新匯出，避免兩處定義。

### 技術選擇

| 決策 | 選擇 | 理由 |
|---|---|---|
| 轉換表 | 單一 `Record` 資料表：狀態 → 動作 → 允許的操作者角色與下一狀態 | 合法路徑一眼看得完；`transition` 與 `availableActions` 都從這張表算，不會分叉。 |
| 錯誤分類 | `TransitionError`：`INVALID_STATE`、`NOT_ALLOWED_ACTOR` | 需求 7.3 要區分原因；狀態不對優先於身分不對（對終態操作一律是狀態不允許）。 |
| 核准失敗 | 回傳 `kind: 'RULES'` 與違規清單，不改任何資料 | 需求 4.5：狀態維持，總醫師可改按拒絕。 |
| 寫入順序 | 驗證全部通過後，才依序寫班表、申請、異動紀錄 | 三個寫入都是同步的記憶體 signal 更新，持久化由 `effect` 在之後一次寫入；驗證在前，所以不會寫到一半失敗。 |
| 身分 | `CurrentUserStore` 新增 `residentId`（醫師編號，總醫師與未選擇時為 `null`） | US-1、US-2 原本用 `staffId` 表示「有班位的身分」；加入總醫師後語意要分開，避免 `CHIEF` 被當成醫師查班位。目前月曆的 `selectableStaffId` 與 `SwapRequestStore.init` 各自判斷一次 `CHIEF_ID`，改讀 `residentId` 是收斂成一處，行為不變。 |
| 時間字串 | 抽出 `nowText(clock, baseDate)`，US-2 的 `SubmitSwapUseCase` 一併改用 | 兩個用例都要「基準日 + 實際時間」，只寫一份。 |

## 架構

```mermaid
flowchart TD
  subgraph presentation
    NAV[MainLayout 導覽列 + 身分下拉]
    PG[SwapListPageComponent]
    SL[SwapListStore]
    CU[CurrentUserStore]
  end
  subgraph application
    PR[ProcessSwapActionUseCase]
    TS[nowText]
  end
  subgraph domain
    SM[transition / availableActions]
    AP[applySwap]
    EV[evaluateSwap（US-2）]
    CH[CHIEF_ID / CHIEF_NAME]
    R[SwapRepository / DutyRepository / AuditLogRepository / StaffRepository]
  end
  NAV --> CU
  PG --> SL
  SL --> PR & CU
  PR --> SM & AP & EV & TS
  PR --> R
  SM --> CH
```

## 資料夾結構（相對 US-2 的新增與異動）

```
src/app/
  domain/
    value-objects/chief.vo.ts            # CHIEF_ID = 'CHIEF'、CHIEF_NAME = '總醫師（CHIEF）'
    swap/
      swap-action.vo.ts                  # SwapAction enum
      swap-state-machine.ts              # transition、availableActions、TransitionError
      apply-swap.ts                      # applySwap
    repositories/swap.repository.ts      # 新增 getById、update
    repositories/duty.repository.ts      # 新增 update
  application/
    services/timestamp.ts                # nowText
    use-cases/process-swap-action.use-case.ts
    use-cases/submit-swap.use-case.ts    # 異動：改用 nowText
  infrastructure/repositories/           # swap / duty impl 補 getById、update
  presentation/
    state/current-user.store.ts          # 異動：新增 residentId（CHIEF 永遠有效已由 US-1 完成）
    state/staff.store.ts                 # 異動：nameOf 對 CHIEF_ID 回傳 CHIEF_NAME（US-5 的異動紀錄頁使用）
    state/swap-list.store.ts, swap-list-item.ts
    state/swap-inbox.store.ts            # root：待我處理數量（導覽列數字）
    layouts/main-layout/                 # 異動：導覽列（身分下拉已由 US-1 提供）
    pages/swap-list/swap-list-page.component.*
  shared/constants/labels.ts             # 新增 SWAP_TYPE_LABELS、SWAP_STATUS_LABELS、SWAP_ACTION_LABELS
```

## 領域模型

```ts
export enum SwapAction { AGREE = 'AGREE', REJECT = 'REJECT', WITHDRAW = 'WITHDRAW', APPROVE = 'APPROVE' }
export enum TransitionError { INVALID_STATE = 'INVALID_STATE', NOT_ALLOWED_ACTOR = 'NOT_ALLOWED_ACTOR' }

export type TransitionResult =
  | { readonly ok: true; readonly status: SwapStatus }
  | { readonly ok: false; readonly error: TransitionError };

export function transition(swap: SwapRequest, action: SwapAction, actorId: string): TransitionResult;
export function availableActions(swap: SwapRequest, actorId: string | null): readonly SwapAction[];
export function isAwaitingActor(swap: SwapRequest, actorId: string | null): boolean;

export function applySwap(duties: readonly Duty[], swap: SwapRequest): { readonly duties: readonly Duty[]; readonly changes: readonly DutyChange[] };
```

### 轉換表

| 目前狀態 | 動作 | 允許的操作者 | 下一狀態 |
|---|---|---|---|
| 待對方同意 | 同意 | 對象 | 待總醫師核准 |
| 待對方同意 | 拒絕 | 對象 | 已拒絕 |
| 待對方同意 | 撤回 | 申請人 | 已撤回 |
| 待總醫師核准 | 核准 | 總醫師 | 已核准 |
| 待總醫師核准 | 拒絕 | 總醫師 | 已拒絕 |
| 待總醫師核准 | 撤回 | 申請人 | 已撤回 |
| 已核准、已拒絕、已撤回 | 任何 | 無 | 無 |

`transition` 判斷順序：表中沒有「狀態 + 動作」這一列（含終態）→ `INVALID_STATE`；有這一列但操作者不符 → `NOT_ALLOWED_ACTOR`。`availableActions(swap, actorId)` 回傳該狀態下操作者符合的動作，順序依表；`actorId` 為 `null` 時回傳空陣列。

`isAwaitingActor(swap, actorId)`：`availableActions(swap, actorId)` 含 `AGREE` 或 `APPROVE` 時為真（需求 2.8 的「待我處理」）。只含 `WITHDRAW` 的申請人不算。「只看待我處理」與導覽列數字共用這一個函式，規則只寫一份。

### applySwap

- 互換：`dutyId` 的持有人改為 `targetId`，`dutyBackId` 的持有人改為 `requesterId`。
- 代班：`dutyId` 的持有人改為 `targetId`。
- 回傳新陣列，不修改輸入；`changes` 每個被改的班位一筆（班號、日期、線別、原持有人、新持有人），互換時順序為 `dutyId`、`dutyBackId`。

## 用例

```ts
export type ProcessSwapResult =
  | { readonly ok: true; readonly swap: SwapRequest }
  | { readonly ok: false; readonly kind: 'NOT_FOUND' }
  | { readonly ok: false; readonly kind: 'TRANSITION'; readonly error: TransitionError }
  | { readonly ok: false; readonly kind: 'RULES'; readonly violations: readonly RuleViolation[] };

@Injectable({ providedIn: 'root' })
export class ProcessSwapActionUseCase {
  execute(swapId: string, action: SwapAction, actorId: string): ProcessSwapResult;
}
```

1. `swapRepository.getById(swapId)`，找不到回 `NOT_FOUND`。
2. `transition(swap, action, actorId)`，失敗回 `TRANSITION`，什麼都不寫。
3. 若動作為 `APPROVE`：以 `StaffRepository.getAll()`、`DutyRepository.getAll()` 組 `ScheduleState`，`evaluateSwap(state, toSwapDraft(swap), BASE_DATE)`（`toSwapDraft` 由 US-2 提供，把 `SwapRequest` 窄化成 `SwapDraft` union）；有違規回 `RULES`，什麼都不寫。通過則 `applySwap` 取得新班表與 `changes`，`dutyRepository.update(被改的班位)`。
4. `swapRepository.update({ ...swap, status: 下一狀態 })`。
5. `auditLogRepository.add({ at: nowText, actorId, swapId, action: 對應的 AuditAction, before: swap.status, after: 下一狀態, dutyChanges: 核准時為 changes，其他為 [] })`。

動作對應：`AGREE → AGREE`、`REJECT → REJECT`、`WITHDRAW → WITHDRAW`、`APPROVE → APPROVE`（名稱一致，以 `Record` 對應避免魔術字串）。

`DutyRepository.update(duties)` 依 `dutyId` 取代 `ScheduleDataStore.duties` 中對應的項目。`SwapRepository.update(swap)` 依 `id` 取代。`getById`、`update` 與 `AuditLogRepository.add` 一樣都是同步介面（回傳值或 `void`），沿用 US-2 的決定：`AuditLogRepository.add` 由 US-2 任務 3 從 `Observable<void>` 改為同步，因為冷 Observable 不訂閱就不會寫入。

## 狀態

### CurrentUserStore 異動

- `staffId`：身分的編號，可以是醫師編號、`CHIEF_ID` 或 `null`。`CHIEF_ID` 永遠有效、不經 `knownStaffIds` 過濾，這部分已在 US-1 任務 11 完成。
- 新增 `residentId = computed(() => staffId() === CHIEF_ID ? null : staffId())`。本 spec 沒有需要 `isChief` 的使用者，不新增。
- 月曆的 `selectableStaffId`、`SwapRequestStore.init` 的身分檢查改讀 `residentId`，把兩處各自判斷 `CHIEF_ID` 收斂成一處。這是重構，行為不變：`SwapRequestStore` 對總醫師仍得到 `NO_IDENTITY`，既有的 `swap-request.store.spec.ts` CHIEF 案例當安全網。
- `StaffStore.nameOf(id)`：`CHIEF_ID` 回傳 `CHIEF_NAME`，其他維持「找不到時回傳 id」。US-5 的異動紀錄頁顯示操作者名稱時使用。
- `RosterStore.effectiveStaffId` 與「只看我的班」維持讀 `staffId`（US-1 行為）：總醫師可開「只看我的班」，統計 0 / 0，不停用、不提示。
- 頁首下拉選項（「未選擇」、8 位醫師、「總醫師（CHIEF）」）由 US-1 的 `buildIdentityOptions` 提供，本 spec 不再異動。

### SwapListStore

```ts
export interface SwapListItem {
  readonly id: string;
  readonly typeLabel: string;
  readonly requesterName: string;
  readonly targetName: string;
  readonly dutyText: string;              // '12/9（三）一線'；班號不存在時為 '班號 D999 不存在'
  readonly dutyBackText: string | null;   // 互換才有
  readonly reason: string;
  readonly createdAt: string;
  readonly status: SwapStatus;
  readonly statusLabel: string;
  readonly actions: readonly SwapAction[];
}

export interface SwapFeedback { readonly swapId: string; readonly kind: 'SUCCESS' | 'ERROR'; readonly title: string; readonly violations: readonly RuleViolation[]; }

export class SwapListStore {
  readonly statusFilter = signal<SwapStatus | null>(null);
  readonly onlyMine = signal(false);                 // 只看待我處理
  readonly items = computed<readonly SwapListItem[]>(() => /* 依篩選、排序、對照醫師與班位組出 */);
  readonly feedback = signal<SwapFeedback | null>(null);
  readonly phase = signal<'loading' | 'ready' | 'error'>('loading');   // 申請與班表都收到第一次資料後為 ready；任一出錯為 error
  readonly identityReady = computed(() => currentUser.staffId() !== null);

  load(): void;
  setFilter(status: SwapStatus | null): void;
  setOnlyMine(value: boolean): void;
  perform(swapId: string, action: SwapAction): void;   // 以目前身分為操作者，結果寫入 feedback
}
```

- 排序：`createdAt` 由新到舊，相同時 `id` 由大到小（編號為 `SW` + 數字字串，數字補零到相同位數，字串比較即可；US-2 的 `nextSwapId` 保證兩位以上）。
- `perform` 結果對應 `feedback`，標題一律含申請編號（結果區在清單下方，使用者要靠編號知道是哪一筆）：
  - 成功 → `SUCCESS`，標題「已{動作名稱} {編號}」，如「已核准 SW02」「已同意 SW02」。
  - `TRANSITION`／`NOT_ALLOWED_ACTOR` → `ERROR`，「SW02：目前身分不能執行這個操作」；`TRANSITION`／`INVALID_STATE` → `ERROR`，「SW02：這筆申請目前的狀態不能執行這個操作」。
  - `RULES` → `ERROR`，「無法核准 SW01，狀態維持待總醫師核准」，並附 `violations`。
  - `NOT_FOUND` → `ERROR`，「找不到申請 SW99」。
- 目前身分為 `null` 時 `perform` 直接返回：不呼叫用例、不寫入、不改 `feedback`（畫面本來就沒有按鈕，這是防呆）。
- `onlyMine` 為真時，`items` 只保留 `isAwaitingActor(swap, 目前身分)` 為真的申請，再套用狀態篩選與排序。
- `feedback` 在下一次 `perform`、換篩選（狀態或「只看待我處理」）、或目前身分改變時清除（身分變更用 `effect` 監看 `currentUser.staffId()`）。
- `phase`：`SwapRepository.watchAll()` 與 `DutyRepository.watchAll()` 都發出第一次資料後才為 `ready`；`loading` 時畫面顯示「載入中」，不顯示「沒有符合的申請」。
- 載入失敗（2026-12-09 追加，需求 2.10）：任一資料流 error → `phase` 為 `error`，原始錯誤交給 `LoggerService`，畫面不顯示。`load()` 開始時設為 `loading`，並先結束上一次的訂閱再重新訂閱（重試是唯一會重複呼叫 `load()` 的情況；以 `Subscription` 保存，`DestroyRef` 時一併結束）。
- 生命週期：與 `SwapRequestStore` 一樣，由頁面元件 `providers` 提供；`load()` 以 `takeUntilDestroyed(DestroyRef)` 訂閱，每次進入頁面都是全新的篩選與結果。
- 資料來自 `SwapRepository.watchAll()`、`DutyRepository.watchAll()`、`StaffStore.staff`，所以月曆上的核准或別的頁面新增申請，這頁都會跟著更新。

### SwapInboxStore（root）

導覽列在每個頁面都要顯示數字，而 `SwapListStore` 是換班清單頁層級的，所以另用一個 root 層級的小 store：

```ts
export class SwapInboxStore {
  readonly pendingCount = computed(() => /* 申請中 isAwaitingActor(swap, currentUser.staffId()) 為真的筆數 */);
  load(): void;   // 訂閱 SwapRepository.watchAll()，存成 signal
}
```

- `MainLayoutComponent` 在 `ngOnInit` 呼叫 `load()`（與 `StaffStore.load()` 一起）。root 層級的訂閱隨應用程式存活，不需要清理。
- 不顯示班位或姓名，只算數量，所以不依賴班表與醫師清單。
- 載入失敗（2026-12-09 追加，需求 2.10）：`load()` 已訂閱且未失敗時忽略（避免重複訂閱，與 US-6 `ConsistencyStore` 一致）；`watchAll()` error → 記錄 `LoggerService`、申請清單維持空陣列，`pendingCount` 為 0（導覽列不顯示數字），之後再呼叫 `load()` 會重新訂閱。換班清單頁的「重試」同時呼叫 `SwapListStore.load()` 與 `SwapInboxStore.load()`。

## 畫面

導覽列與身分下拉：

```
┌─────────────────────────────────────────────────────────────┐
│ 值班換班系統   [班表] [換班清單（待我處理 2）]      目前身分（示範用）：[總醫師（CHIEF） ▼] │
└─────────────────────────────────────────────────────────────┘
```

換班清單頁：

```
換班清單          狀態：[全部 ▼]   [ ] 只看待我處理
┌────┬────┬──────┬──────┬────────────┬────────────┬────┬──────────┬────────┬────────────┐
│編號│類型│申請人│對象  │換出班位    │換回班位    │原因│建立時間  │狀態    │操作        │
│SW02│互換│R1-2  │R2-1  │12/10（四）一線│12/19（六）一線│家中有事│2026-12-02 15:46│待對方同意│[同意][拒絕]│
└────┴────┴──────┴──────┴────────────┴────────────┴────┴──────────┴────────┴────────────┘
  ⚠ 無法核准 SW01，狀態維持待總醫師核准（role="alert"）
    ・住院醫師R1-1（虛構）換班後會在 12/17 與 12/18 連續值班
    ・住院醫師R1-2（虛構）換班後會在 12/9 與 12/10 連續值班
```

- 結果區（`role="alert"`）在表格下方，不放在列內：成功時該列可能因篩選而消失，且表格列內插入說明列會破壞 `<table>` 語意。
- 小螢幕：表格外層 `overflow-x: auto`。
- 目前身分「未選擇」：表格上方顯示「請先選擇身分才能操作」，操作欄為空。
- 按鈕文字為動作名稱，`aria-label` 為「核准 SW02」。

### 操作確認與焦點（頁面元件負責，`SwapListStore` 不碰 DOM）

- 確認（需求 7.6）：頁面元件的 `onAction(item, action)` 對 `REJECT`、`WITHDRAW`、`APPROVE` 先呼叫 `window.confirm`（以 `inject(DOCUMENT).defaultView` 取得，方便測試替換），訊息為「確定要{動作名稱} {編號} 嗎？此操作無法復原。」，動作名稱取自 `SWAP_ACTION_LABELS`。按取消就直接結束，不呼叫 `perform`。`AGREE` 不確認。需確認的動作放在元件內的常數集合，不放進 domain。
- 焦點（需求 9.5）：每列狀態儲存格為 `<td id="swap-status-{編號}" tabindex="-1">`；結果區也有 `tabindex="-1"`。`perform` 後若 `feedback().kind === 'SUCCESS'`，以 `afterNextRender` 等畫面更新完，找得到該列狀態儲存格就 `focus()`，找不到（篩選後不再列出）就 focus 結果區。失敗時不移動焦點。

## 路由

`/swaps` 在 `MainLayout` 之下，lazy load。導覽列用 `routerLink`，目前頁面的連結加 `aria-current="page"`、粗體、底線與前綴「▸」（符號 `aria-hidden`），不只靠顏色。申請頁（`/swap/new`）不屬於任一連結，兩個都不標示。

## 測試策略

TDD，只用範例測試。期望值已用種子資料計算確認（`SW02` 是種子中唯一核准時規則全部通過的待處理申請；`SW01`、`SW03`、`SW04`、`SW09` 核准時會失敗）。

| 對象 | 測試案例 | 必要性 |
|---|---|---|
| `transition` | 六條合法路徑各一個（用 `SW02` 或其修改版）；`NOT_ALLOWED_ACTOR`：申請人按同意、總醫師按同意、對象按撤回、對象按核准、對象在待總醫師核准時按拒絕；`INVALID_STATE`：待對方同意時核准、待總醫師核准時同意、對已核准／已拒絕／已撤回的申請撤回；對終態且操作者不符時仍是 `INVALID_STATE` | 必要（TDD） |
| `availableActions` | `SW02`：R2-1 → [同意, 拒絕]、R1-2 → [撤回]、`CHIEF` → []、R1-1 → []、`null` → []；`SW03`（待總醫師核准）：`CHIEF` → [核准, 拒絕]、R2-2 → [撤回]、R2-1 → []；`SW07`（已核准）：任何人 → [] | 必要（TDD） |
| `isAwaitingActor` | `SW02`：R2-1 → 真、R1-2（申請人，只能撤回）→ 假、`CHIEF` → 假、R1-1 → 假、`null` → 假；`SW03`：`CHIEF` → 真、R2-2 → 假、R2-1 → 假；`SW07`（已核准）：任何人 → 假 | 必要（TDD） |
| `applySwap` | 互換 `SW02`：D019 持有人變 R2-1、D037 變 R1-2、其餘 60 筆不變，`changes` 兩筆；代班（R2-2 的 D039 給 R1-1）：一筆；輸入陣列不被修改 | 必要（TDD） |
| `ProcessSwapActionUseCase`（假 repository＋種子資料、時鐘 2026-12-07 15:00） | ①R2-1 同意 `SW02` → `ok`、狀態 `PENDING_CHIEF`、異動 `AGREE`（`before` 為 `PENDING_TARGET`、`after` 為 `PENDING_CHIEF`、`at` 為 `2026-12-07 15:00`、`dutyChanges` 為空）、班表不變 ②`SW02` 改成 `PENDING_CHIEF` 後 `CHIEF` 核准 → `ok`、D019 持有人 R2-1、D037 持有人 R1-2、異動 `APPROVE` 含兩筆 `dutyChanges`、申請狀態 `APPROVED` ③`SW01` 改成 `PENDING_CHIEF` 後 `CHIEF` 核准 → `kind: 'RULES'`、兩筆 `CONSECUTIVE_DUTY`；班表、申請狀態、異動紀錄都沒變 ④R1-1 對 `SW02` 按同意 → `TRANSITION`／`NOT_ALLOWED_ACTOR`，沒有任何寫入 ⑤`CHIEF` 對 `PENDING_TARGET` 的 `SW02` 按核准 → `TRANSITION`／`INVALID_STATE` ⑥R1-2 撤回 `SW02` → `WITHDRAWN`、異動 `WITHDRAW`、班表不變 ⑦對象拒絕與總醫師拒絕各一個 → `REJECTED`、異動 `REJECT` ⑧`SW99` → `NOT_FOUND` ⑨自訂小班表：兩筆待總醫師核准的申請搶同一個班位，前一筆核准後，後一筆核准 → `RULES`，違規為 `NOT_DUTY_OWNER`，狀態維持 | 必要（TDD） |
| `CurrentUserStore`（沿用並新增） | `set('CHIEF')` 後 `staffId()` 為 `CHIEF`、`residentId()` 為 `null`；`set('R1-1')` 時 `residentId()` 為 `R1-1`；`set(null)` 時為 `null`；`setKnownStaffIds` 不含 `CHIEF` 時仍有效；既有案例不變 | 必要（TDD，調整既有測試） |
| `StaffStore.nameOf` | `nameOf('CHIEF')` 為「總醫師（CHIEF）」；醫師編號回傳姓名；找不到回傳 id（後兩者為既有案例） | 必要（TDD，小） |
| `SwapRequestStore`（既有 spec） | 不新增案例；既有的 CHIEF → `NO_IDENTITY` 案例當 `residentId` 重構的安全網 | 沿用 |
| `SwapListStore`（mock 用例與 repository，種子資料） | 排序：種子資料前三筆依序為 `SW11`（`2026-12-06 22:05`）、`SW10`（`2026-12-06 21:10`）、`SW12`（`2026-12-05 09:00`），最後一筆為 `SW06`；自訂兩筆 `createdAt` 相同的申請（`SW20`、`SW21`）→ `SW21` 在前；篩選「待總醫師核准」→ `SW04`、`SW03`、`SW09`（依建立時間由新到舊）；`SW10` 的 `dutyText` 為「班號 D999 不存在」；身分 `CHIEF` 時 `SW03` 的 `actions` 為 [核准, 拒絕]；身分 `null` 時全部為空，且 `perform` 不呼叫用例、`feedback` 維持 `null`；`perform` 成功 → `feedback.kind` 為 `SUCCESS`、標題含動作與編號；`RULES` → `ERROR`、標題「無法核准 SW01，狀態維持待總醫師核准」、`violations` 長度 2；`TRANSITION`／`NOT_ALLOWED_ACTOR` 與 `INVALID_STATE`、`NOT_FOUND` 各自的標題；換篩選後或切換身分後 `feedback` 為 `null`；資料尚未發出時 `phase` 為 `loading`、`items` 為空，兩個來源都發出後為 `ready`；`setOnlyMine(true)`：身分 R1-1 → 只剩 `SW10`、`SW12`；身分 R1-2 → 只剩 `SW01`（`SW02`、`SW09`、`SW12` 是他申請的，不算）；身分 `CHIEF` → `SW04`、`SW03`、`SW09`；身分 `CHIEF` 且狀態篩選為「待對方同意」→ 空；身分 `null` → 空；切換「只看待我處理」後 `feedback` 為 `null` | 必要（TDD） |
| 載入失敗（2026-12-09 追加） | `SwapListStore`：班表 error → `phase` 為 `error`；再呼叫 `load()` 並推送資料 → `ready`、`items` 為 12 筆，且舊訂閱已結束（舊 `Subject` 再推送不影響）。`SwapInboxStore`：`load()` 呼叫兩次只訂閱一次；`watchAll` error → 身分 `CHIEF` 時 `pendingCount` 為 0；再呼叫 `load()` 並推送 → 3 | 必要（TDD） |
| `SwapInboxStore`（種子資料） | `pendingCount`：身分 R1-1 → 2、R1-2 → 1、R2-1 → 1、R3-1 → 1、R2-2 → 0、`CHIEF` → 3、`null` → 0；R2-1 同意 `SW02` 後（申請變待總醫師核准）：R2-1 → 0、`CHIEF` → 4；切換身分後數字跟著變 | 必要（TDD，小） |
| 導覽列、頁面接線、Repository 實作 | 由 checkpoint 在瀏覽器驗證 | 不另寫 |
| 元件（清單按鈕顯示、導覽列、確認視窗、焦點） | TestBed：按「拒絕」「撤回」「核准」時 `confirm` 被呼叫，回傳 false 時 `perform` 不被呼叫；按「同意」不呼叫 `confirm`；成功後焦點在該列狀態儲存格 | 選填 `*` |
| E2E（Playwright） | `SW02` 走完同意與核准（用 `page.on('dialog', d => d.accept())` 接受確認視窗）、月曆更新；`SW01` 核准失敗顯示兩條違規；確認視窗按取消時狀態不變 | 選填 `*` |

## 與規範的差異（需 Tech Lead 知悉）

- 權限只在前端判斷（`transition` 檢查操作者），身分來自下拉選單，沒有伺服端驗證。僅限示範。
