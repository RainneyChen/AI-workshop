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
| 身分 | `CurrentUserStore` 新增 `residentId`（醫師編號，總醫師與未選擇時為 `null`） | US-1、US-2 原本用 `staffId` 表示「有班位的身分」；加入總醫師後語意要分開，避免 `CHIEF` 被當成醫師查班位。 |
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
    state/current-user.store.ts          # 異動：新增 residentId、isChief（CHIEF 永遠有效已由 US-1 完成）
    state/swap-list.store.ts, swap-list-item.ts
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
- 新增 `residentId = computed(() => staffId() === CHIEF_ID ? null : staffId())`；新增 `isChief`。
- 月曆的 `selectableStaffId`、`SwapRequestStore` 的身分檢查改讀 `residentId`。`SwapRequestStore` 因此對總醫師自然得到 `NO_IDENTITY`，不必再特判。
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
  readonly items = computed<readonly SwapListItem[]>(() => /* 依篩選、排序、對照醫師與班位組出 */);
  readonly feedback = signal<SwapFeedback | null>(null);
  readonly identityReady = computed(() => currentUser.staffId() !== null);

  load(): void;
  setFilter(status: SwapStatus | null): void;
  perform(swapId: string, action: SwapAction): void;   // 以目前身分為操作者，結果寫入 feedback
}
```

- 排序：`createdAt` 由新到舊，相同時 `id` 由大到小（編號為 `SW` + 數字字串，數字補零到相同位數，字串比較即可；US-2 的 `nextSwapId` 保證兩位以上）。
- `perform` 結果對應 `feedback`：成功 → `SUCCESS`，標題如「已核准 SW02」；`TRANSITION` → `ERROR`，標題為「目前身分不能執行這個操作」（`NOT_ALLOWED_ACTOR`）或「這筆申請目前的狀態不能執行這個操作」（`INVALID_STATE`）；`RULES` → `ERROR`，標題為「無法核准，狀態維持待總醫師核准」並附 `violations`；`NOT_FOUND` → `ERROR`，標題為「找不到這筆申請」。
- `feedback` 在下一次 `perform` 或換篩選時清除。
- 資料來自 `SwapRepository.watchAll()`、`DutyRepository.watchAll()`、`StaffStore.staff`，所以月曆上的核准或別的頁面新增申請，這頁都會跟著更新。

## 畫面

導覽列與身分下拉：

```
┌─────────────────────────────────────────────────────────────┐
│ 值班換班系統   [班表] [換班清單]      目前身分（示範用）：[總醫師（CHIEF） ▼] │
└─────────────────────────────────────────────────────────────┘
```

換班清單頁：

```
換班清單          狀態：[全部 ▼]
┌────┬────┬──────┬──────┬────────────┬────────────┬────┬──────────┬────────┬────────────┐
│編號│類型│申請人│對象  │換出班位    │換回班位    │原因│建立時間  │狀態    │操作        │
│SW02│互換│R1-2  │R2-1  │12/10（四）一線│12/19（六）一線│家中有事│2026-12-02 15:46│待對方同意│[同意][拒絕]│
└────┴────┴──────┴──────┴────────────┴────────────┴────┴──────────┴────────┴────────────┘
  ⚠ 無法核准 SW01，狀態維持待總醫師核准（role="alert"）
    ・住院醫師R1-1（虛構）換班後會在 12/17 與 12/18 連續值班
    ・住院醫師R1-2（虛構）換班後會在 12/9 與 12/10 連續值班
```

- 小螢幕：表格外層 `overflow-x: auto`。
- 目前身分「未選擇」：表格上方顯示「請先選擇身分才能操作」，操作欄為空。
- 按鈕文字為動作名稱，`aria-label` 為「核准 SW02」。

## 路由

`/swaps` 在 `MainLayout` 之下，lazy load。導覽列用 `routerLink`，目前頁面加 `aria-current="page"` 與粗體。

## 測試策略

TDD，只用範例測試。期望值已用種子資料計算確認（`SW02` 是種子中唯一核准時規則全部通過的待處理申請；`SW01`、`SW03`、`SW04`、`SW09` 核准時會失敗）。

| 對象 | 測試案例 | 必要性 |
|---|---|---|
| `transition` | 六條合法路徑各一個（用 `SW02` 或其修改版）；`NOT_ALLOWED_ACTOR`：申請人按同意、總醫師按同意、對象按撤回、對象按核准、對象在待總醫師核准時按拒絕；`INVALID_STATE`：待對方同意時核准、待總醫師核准時同意、對已核准／已拒絕／已撤回的申請撤回；對終態且操作者不符時仍是 `INVALID_STATE` | 必要（TDD） |
| `availableActions` | `SW02`：R2-1 → [同意, 拒絕]、R1-2 → [撤回]、`CHIEF` → []、R1-1 → []、`null` → []；`SW03`（待總醫師核准）：`CHIEF` → [核准, 拒絕]、R2-2 → [撤回]、R2-1 → []；`SW07`（已核准）：任何人 → [] | 必要（TDD） |
| `applySwap` | 互換 `SW02`：D019 持有人變 R2-1、D037 變 R1-2、其餘 60 筆不變，`changes` 兩筆；代班（R2-2 的 D039 給 R1-1）：一筆；輸入陣列不被修改 | 必要（TDD） |
| `ProcessSwapActionUseCase`（假 repository＋種子資料、時鐘 2026-12-07 15:00） | ①R2-1 同意 `SW02` → `ok`、狀態 `PENDING_CHIEF`、異動 `AGREE`（`before` 為 `PENDING_TARGET`、`after` 為 `PENDING_CHIEF`、`at` 為 `2026-12-07 15:00`、`dutyChanges` 為空）、班表不變 ②`SW02` 改成 `PENDING_CHIEF` 後 `CHIEF` 核准 → `ok`、D019 持有人 R2-1、D037 持有人 R1-2、異動 `APPROVE` 含兩筆 `dutyChanges`、申請狀態 `APPROVED` ③`SW01` 改成 `PENDING_CHIEF` 後 `CHIEF` 核准 → `kind: 'RULES'`、兩筆 `CONSECUTIVE_DUTY`；班表、申請狀態、異動紀錄都沒變 ④R1-1 對 `SW02` 按同意 → `TRANSITION`／`NOT_ALLOWED_ACTOR`，沒有任何寫入 ⑤`CHIEF` 對 `PENDING_TARGET` 的 `SW02` 按核准 → `TRANSITION`／`INVALID_STATE` ⑥R1-2 撤回 `SW02` → `WITHDRAWN`、異動 `WITHDRAW`、班表不變 ⑦對象拒絕與總醫師拒絕各一個 → `REJECTED`、異動 `REJECT` ⑧`SW99` → `NOT_FOUND` ⑨自訂小班表：兩筆待總醫師核准的申請搶同一個班位，前一筆核准後，後一筆核准 → `RULES`，違規為 `NOT_DUTY_OWNER`，狀態維持 | 必要（TDD） |
| `CurrentUserStore`（沿用並新增） | `set('CHIEF')` 後 `staffId()` 為 `CHIEF`、`residentId()` 為 `null`、`isChief()` 為真；`setKnownStaffIds` 不含 `CHIEF` 時仍有效；既有 R1-1 案例不變 | 必要（TDD，調整既有測試） |
| `SwapListStore`（mock 用例與 repository，種子資料） | 排序：種子資料前三筆依序為 `SW11`（`2026-12-06 22:05`）、`SW10`（`2026-12-06 21:10`）、`SW12`（`2026-12-05 09:00`），最後一筆為 `SW06`；自訂兩筆 `createdAt` 相同的申請（`SW20`、`SW21`）→ `SW21` 在前；篩選「待總醫師核准」→ `SW03`、`SW04`、`SW09`；`SW10` 的 `dutyText` 為「班號 D999 不存在」；身分 `CHIEF` 時 `SW03` 的 `actions` 為 [核准, 拒絕]；身分 `null` 時全部為空；`perform` 成功 → `feedback.kind` 為 `SUCCESS`；`RULES` → `ERROR` 且 `violations` 長度 2；換篩選後 `feedback` 為 `null` | 必要（TDD） |
| 導覽列、頁面接線、Repository 實作 | 由 checkpoint 在瀏覽器驗證 | 不另寫 |
| 元件（清單按鈕顯示、導覽列） | TestBed | 選填 `*` |
| E2E（Playwright） | `SW02` 走完同意與核准、月曆更新；`SW01` 核准失敗顯示兩條違規 | 選填 `*` |

## 與規範的差異（需 Tech Lead 知悉）

- 權限只在前端判斷（`transition` 檢查操作者），身分來自下拉選單，沒有伺服端驗證。僅限示範。
