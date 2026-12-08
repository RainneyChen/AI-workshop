# 設計文件：US-1 班表檢視（純前端）

## 概觀

- 專案位置：專案根目錄 `d:\code\AI-workshop`
- 技術：Angular（已建立專案，沿用現有版本）、Standalone Components、Signals、OnPush、strict TypeScript
- 無後端：資料來自 `d:\code\AI-workshop\data\*.json`，變更存在 `localStorage`。整體計畫見 #[[file:.kiro/specs/duty-swap-frontend-only/plan.md]]。
- 建置輸出：`angular.json` 的 `outputPath` 為 `dist/apps/web`；`@angular/build:application` 會把靜態檔放在其下的 `browser/`，實際部署目錄為 `dist/apps/web/browser`。
- 種子檔進入建置：`angular.json` 的 assets 加入 `{ "glob": "*.json", "input": "data", "output": "/data" }`，執行時以 `data/staff.json` 等相對路徑讀取。

### 技術選擇

| 決策 | 選擇 | 理由 |
|---|---|---|
| 狀態管理 | `@Injectable` service + `signal` / `computed`（不另裝 NgRx） | 本頁狀態少，原生 Signals 足夠，少一個依賴。 |
| 單一資料來源 | `ScheduleDataStore`（infrastructure）持有 staff、duties、swaps、audit 四個 signal | US-2 到 US-6 都讀寫同一份資料，換班核准後月曆與統計自動更新。 |
| 持久化 | `localStorage`，key `dutyswap.v1`，內容為版本化 JSON | 重新整理後保留狀態；版本不符時重建，日後改結構只需換 key。 |
| 個人統計 | 在 `RosterStore` 以 `computed` 由目前班表即時計算 | 班表是 signal，統計不需要非同步，也就沒有請求競態；班表變動時自動更新。取代原本的 `GetDutySummaryUseCase` 與 `switchMap`。 |
| Repository 介面回傳型別 | RxJS `Observable`（`watchMonth` 會持續推送） | 沿用現有抽象；資料變動時推送新值。RxJS 不是 Angular，domain 仍不依賴框架。 |
| 檢視對象呈現 | 醒目標示，不隱藏他人 | 決策紀錄要求每格都標示一二線醫師；只標示不隱藏才不違反。 |
| 身分 | 頁首下拉選單，存 `sessionStorage` | 無登入需求。**待修正（任務 11）：** 總醫師身分（`CHIEF`）改在 US-1 加入，不等 US-3；下拉顯示姓名、內部一律用 id。 |
| 假日 | 只算週六、週日（`HolidayCalendar`） | 已確認的簡化；沒有假日名稱。 |

## 架構

```mermaid
flowchart TD
  subgraph presentation
    L[MainLayoutComponent<br/>頁首：身分切換、全域載入條]
    P[RosterCalendarPageComponent]
    T[ViewerToolbarComponent<br/>檢視對象、只看我的班]
    G[CalendarGridComponent]
    S[DutySummaryCardComponent]
    RS[RosterStore]
    CU[CurrentUserStore]
  end
  subgraph application
    U1[ListStaffUseCase]
    U2[WatchMonthRosterUseCase]
  end
  subgraph domain
    R1[StaffRepository 抽象類別]
    R2[RosterRepository 抽象類別]
    R3[AuditLogRepository 抽象類別]
    F[buildMonthRoster / buildCalendarWeeks<br/>HolidayCalendar / calculateDutySummary<br/>純函式]
  end
  subgraph infrastructure
    I1[StaffRepositoryImpl]
    I2[RosterRepositoryImpl]
    I3[AuditLogRepositoryImpl]
    D[ScheduleDataStore<br/>signals + localStorage]
    SL[SeedDataLoader<br/>HttpClient 讀 data/*.json]
  end
  L --> CU
  P --> RS
  P --> T & G & S
  RS --> U1 & U2
  RS --> CU
  RS --> F
  U1 --> R1
  U2 --> R2
  I1 -.implements.-> R1
  I2 -.implements.-> R2
  I3 -.implements.-> R3
  I1 & I2 & I3 --> D
  D --> SL
```

元件只讀 store 的 signal、呼叫 store 方法；不直接碰 `ScheduleDataStore`。`app.config.ts` 以 `{ provide: RosterRepository, useClass: RosterRepositoryImpl }` 綁定實作。

## 資料夾結構（相對現有專案的異動）

```
src/app/
  core/
    config/app-settings.ts              # ROSTER_MONTH、SCHEDULE_STORAGE_KEY
    interceptors/                       # 保留：error / loading / logging（讀種子檔仍走 HttpClient）
  domain/
    entities/
      staff.entity.ts                   # 既有
      roster-day.entity.ts              # 既有；移除 holidayName
      duty-summary.entity.ts            # 既有
      calendar-month.entity.ts          # 既有 buildCalendarWeeks
      duty.entity.ts                    # 新增 Duty
      swap-request.entity.ts            # 新增 SwapRequest
      audit-entry.entity.ts             # 新增 AuditEntry
      month-roster.builder.ts           # 新增 buildMonthRoster
      duty-summary.calculator.ts        # 新增 calculateDutySummary
    value-objects/
      line.vo.ts, day-of-week.vo.ts     # 既有
      swap-type.vo.ts, swap-status.vo.ts, audit-action.vo.ts   # 新增 enum
      holiday-calendar.vo.ts            # 新增 isHoliday(date)
    repositories/
      staff.repository.ts               # list()
      roster.repository.ts              # 改為只有 watchMonth(month)
      audit-log.repository.ts           # 新增 add / watchAll
  application/
    use-cases/list-staff.use-case.ts, watch-month-roster.use-case.ts
    # 刪除 dto/、get-duty-summary.use-case.ts、get-month-roster.use-case.ts
  infrastructure/
    seed/seed-data.loader.ts, seed.dto.ts, seed.mapper.ts   # 取代 api/ 與 dto-enum.parser.ts
    storage/schedule-data.store.ts
    repositories/staff / roster / audit-log .repository.impl.ts
    services/                           # 保留 logger / loading
  # 刪除 infrastructure/api/
（專案根目錄）
  proxy.conf.json                       # 刪除
  src/environments/*                    # 移除 apiBaseUrl，改為 seedDataPath: 'data'
```

## 領域模型

```ts
// 沿用：Line、DayOfWeek、Staff、DutySlot、MonthRoster、DutySummary、buildCalendarWeeks
export interface RosterDay {
  readonly date: string;            // 'YYYY-MM-DD'
  readonly dayOfWeek: DayOfWeek;
  readonly holiday: boolean;        // 週六、週日；不再有 holidayName
  readonly duties: Readonly<Partial<Record<Line, DutySlot>>>;
}

// 新增
export interface Duty { readonly dutyId: string; readonly date: string; readonly line: Line; readonly staffId: string; }
export enum SwapType { SWAP = 'SWAP', COVER = 'COVER' }
export enum SwapStatus { PENDING_TARGET = 'PENDING_TARGET', PENDING_CHIEF = 'PENDING_CHIEF', APPROVED = 'APPROVED', REJECTED = 'REJECTED', WITHDRAWN = 'WITHDRAWN' }
export interface SwapRequest {
  readonly id: string; readonly type: SwapType; readonly requesterId: string; readonly targetId: string;
  readonly dutyId: string; readonly dutyBackId: string | null;
  readonly status: SwapStatus; readonly createdAt: string; readonly reason: string;
}
export enum AuditAction { CREATE = 'CREATE', AGREE = 'AGREE', REJECT = 'REJECT', WITHDRAW = 'WITHDRAW', APPROVE = 'APPROVE' }
export interface DutyChange { readonly dutyId: string; readonly date: string; readonly line: Line; readonly fromStaffId: string; readonly toStaffId: string; }
export interface AuditEntry {
  readonly at: string;                     // 'YYYY-MM-DD HH:mm'
  readonly actorId: string;                // 醫師編號或 CHIEF
  readonly swapId: string;
  readonly action: AuditAction;
  readonly before: SwapStatus | null;      // 建立申請時為 null
  readonly after: SwapStatus;
  readonly dutyChanges: readonly DutyChange[];   // 只有核准時非空
}
```

### 純函式

- `isHoliday(date: string): boolean`：以 UTC 計算星期，週六或週日為 `true`。2026-12-05（六）、12-06（日）為 `true`；12-07（一）、12-25（五）為 `false`。
- `buildMonthRoster(month, duties, staff): MonthRoster`：補滿該月每一天（2026-12 為 31 天）；每天的 `duties` 依 `Line` 索引；`staffName` 由 `staff` 對照；無班位的日子 `duties` 為空物件；`holiday` 由 `isHoliday` 決定。
- `calculateDutySummary(days, staff): DutySummary`：總班數為該醫師在 `days` 中所有班位數；假日班數為其中 `holiday === true` 的天數。沒有班位時兩者皆為 0。
- `buildCalendarWeeks`：沿用。週日為第一欄；第一天前補 `dayOfWeek` 對應數量的 `null`，最後一週補滿 7 格。2026-12：前補 2 格、後補 2 格，共 5 週。

`AppError`：沿用 `{ category: ErrorCategory; userMessage: string }`。

## 本機資料層

### SeedDataLoader（infrastructure/seed）

用 `HttpClient` 平行讀 `data/staff.json`、`roster.json`、`swaps_seed.json`，回傳 `Observable<SeedData>`（`{ staff, duties, swaps }`）。`seed.mapper.ts` 負責轉換：

| 種子值 | 轉為 |
|---|---|
| 線別 `一線` / `二線` | `Line.FIRST` / `Line.SECOND` |
| 類型 `互換` / `代班` | `SwapType.SWAP` / `SwapType.COVER` |
| 狀態 `待對方同意`、`待總醫師核准`、`已核准`、`已拒絕`、`已撤回` | `SwapStatus` 五個值 |
| `roster.json` 的 `staff` | `Duty.staffId`；不在醫師清單時丟錯 |
| `swaps_seed.json` 的 `requester`、`target`、`duty`、`duty_back`、`created_at` | `requesterId`、`targetId`、`dutyId`、`dutyBackId`、`createdAt` |

無法對應的線別、類型、狀態，或班位指向不存在的醫師，丟 `AppError`（`ErrorCategory.Unknown`，固定中文訊息，不帶原始內容）。換班申請的內容問題（例如 `duty` 為 `D999`）不檢查，原樣載入。

### ScheduleDataStore（infrastructure/storage）

```ts
@Injectable({ providedIn: 'root' })
export class ScheduleDataStore {
  readonly staff = signal<readonly Staff[]>([]);
  readonly duties = signal<readonly Duty[]>([]);
  readonly swaps = signal<readonly SwapRequest[]>([]);
  readonly audit = signal<readonly AuditEntry[]>([]);

  initialize(): Observable<void>;   // 同一時間只跑一次（shareReplay）；已載入則直接完成
  reset(): Observable<void>;        // 清除 localStorage 後從種子重建
}
```

- `initialize()`：讀 `localStorage['dutyswap.v1']`；有效則還原四個 signal；沒有或損毀（JSON 無法解析、版本不符）就呼叫 `SeedDataLoader`。損毀時以 `LoggerService.warn` 記錄。
- 四個 signal 的任何變動由 `effect` 寫回 `localStorage`，內容 `{ version: 1, staff, duties, swaps, audit }`。
- 此 store 是 infrastructure，只由 repository 實作使用；presentation 不直接依賴它。

### Repository 實作

- `StaffRepositoryImpl.list()`：`initialize()` 之後回傳 `staff` 的 Observable。
- `RosterRepositoryImpl.watchMonth(month)`：`initialize()` 之後，以 `toObservable(computed(() => buildMonthRoster(month, duties(), staff())))` 持續推送。
- `AuditLogRepositoryImpl.add(entry)`、`watchAll()`：讀寫 `audit` signal。US-2 起寫入，畫面在 US-5。（2026-12-08 註記：`add` 原本回傳冷的 `Observable<void>`，不訂閱就不會寫入；US-2 任務 3 改為同步 `void`，`watchAll()` 不變。）

## 狀態（RosterStore）

```ts
@Injectable({ providedIn: 'root' })
export class RosterStore {
  readonly roster = signal<MonthRoster | null>(null);
  readonly staff = signal<readonly Staff[]>([]);
  readonly status = signal<'idle' | 'loading' | 'ready' | 'error'>('idle');
  readonly error = signal<AppError | null>(null);
  readonly viewerStaffId = signal<string | null>(null);   // null = 全部
  readonly onlyMine = signal(false);

  readonly effectiveStaffId = computed(() => this.onlyMine() ? this.currentUser.staffId() : this.viewerStaffId());
  readonly weeks = computed(() => buildCalendarWeeks(this.roster()?.days ?? []));
  readonly summary = computed<DutySummary | null>(() => /* effectiveStaffId、staff、roster 都有值時 calculateDutySummary，否則 null */);

  load(): void;                          // combineLatest(listStaff, watchMonthRoster)；第一次都有值時 ready，之後 roster 變動只更新 roster
  selectViewer(staffId: string | null): void;
  setOnlyMine(on: boolean): void;        // 目前身分為 null 時忽略
}
```

- `summary` 是同步的 `computed`，沒有 `summaryError`、沒有競態處理。檢視對象為「全部」（`null`）時為 `null`（不顯示統計卡）。**待修正（任務 11）：** 檢視對象為 `CHIEF` 時回傳姓名「總醫師（CHIEF）」、0 / 0，不因不在醫師清單而回 `null`；其他不在醫師清單的 id 仍為 `null`。無論檢視對象來自下拉選單或「只看我的班」，統計都由 `effectiveStaffId` 決定。
- `load()` 重複呼叫時先取消前一次訂閱；失敗設 `error` 與 `status = 'error'`，「重試」再呼叫 `load()`。
- 目前身分變成「未選擇」時，`onlyMine` 自動關閉（沿用）。

`CurrentUserStore`：目前沿用，不變更。**待修正（任務 11）：** 支援 `CHIEF` 身分（`CHIEF_ID = 'CHIEF'` 放 `core/config/app-settings.ts`）；`staffId` 的值為 id，下拉選項以姓名顯示、`value` 為 id；身分為 `CHIEF` 時「只看我的班」仍可用，統計為 0 / 0（待確認，見任務 11）。

## 畫面

```
┌──────────────────────────────────────────────────────────────┐
│ 值班換班系統     目前身分（示範）：[住院醫師R1-1（虛構）▼]     │  ← MainLayout
├──────────────────────────────────────────────────────────────┤
│ 2026 年 12 月班表                                             │
│ 檢視對象：[全部 ▼]   [x] 只看我的班                           │  ← ViewerToolbar
│ ┌────────────────────────────┐                               │
│ │ 住院醫師R1-1（虛構）  總班數 7  假日班數 2 │                 │  ← DutySummaryCard
│ └────────────────────────────┘                               │
│  日     一     二     三     四     五     六                 │
│ [  ]  [  ]  [1   ] [2   ] [3   ] [4   ] [5 假]               │  ← CalendarGrid
│              一線 …  一線 ★…                                   │
│              二線 …  二線 …                                    │
└──────────────────────────────────────────────────────────────┘
```

- 與原設計相同，差異只有：週六日有假日樣式、沒有假日名稱；統計卡不再有「暫時無法取得」狀態。
- `CalendarGridComponent`：`input()` 接 `weeks`、`highlightStaffId`；`@for` 以 `date` 作 track key（補位格用索引）。
- 標示樣式：被標示的班位加粗、加邊框與「★」前綴；其他班位 `opacity` 降低但對比仍符合 WCAG AA。
- 小螢幕：表格外層容器 `overflow-x: auto`，`table` 設 `min-width`（約 840px）。
- 所有元件 `changeDetection: OnPush`。

## 路由

不變：`''` 導向 `roster`，頁面 lazy load。

## 攔截器

保留三個攔截器，因為 `SeedDataLoader` 仍透過 `HttpClient` 讀檔。`error.interceptor.ts` 的 status 對應不變；種子檔 404 轉為 `NotFound`，`userMessage` 為固定中文訊息。`auth.interceptor.ts` 不建立（無後端，無 token）。

## 錯誤與載入

- `status === 'loading'`：頁面顯示「載入中…」與 skeleton。
- `status === 'error'`：顯示 `error().userMessage` 與「重試」按鈕（呼叫 `load()`）。
- 種子檔格式錯誤與讀檔失敗同樣走此路徑。

## 測試策略

採 TDD（`.kiro/steering/tdd.md`），只用範例測試。「必要」的測試都在實作前先寫、先確認紅燈：

| 對象 | 測試 | 必要性 |
|---|---|---|
| `buildCalendarWeeks` | 沿用既有測試 | 已完成 |
| `isHoliday` | 12/5（六）、12/6（日）為真；12/7（一）、12/25（五）為假 | 必要（TDD） |
| `calculateDutySummary` | 3 個班位含 1 個週六 → 3 / 1；無班位 → 0 / 0 | 必要（TDD） |
| `buildMonthRoster` | 31 天；12/1 為星期二；無班位的日子 `duties` 為空；同一天一線二線依線別索引；`staffName` 正確；12/5 `holiday` 為真、12/25 為假 | 必要（TDD） |
| `seed.mapper` / `SeedDataLoader` | 用小型假資料（`HttpTestingController`）：中文線別、類型、狀態轉換；未知線別、未知狀態、不存在的醫師各丟 `AppError`；`duty` 為 `D999` 的換班原樣載入 | 必要（TDD） |
| `ScheduleDataStore` | 無儲存資料時讀種子並寫入 `localStorage`；有儲存資料時不再發 HTTP 請求；JSON 損毀時改讀種子；修改後 `reset()` 還原 | 必要（TDD） |
| `RosterStore` | mock use case：`load` 成功設 ready；失敗設 error；roster 重新推送後 `summary` 跟著變；目前身分 `R1-1` 時開「只看我的班」→ `effectiveStaffId` 為 `R1-1`；身分為 `null` 時開不起來；`selectViewer(null)` → `summary` 為 `null` | 必要（TDD，調整既有測試） |
| `CurrentUserStore` | 沿用既有測試 | 已完成 |
| Repository 實作、DTO 映射以外的接線 | 由最終 checkpoint 在瀏覽器驗證 | 不另寫 |
| 元件（grid 標示、toolbar 停用狀態） | TestBed | 選填 `*` |
| E2E（Playwright） | 選 R1-1 看到 7 格標示與統計 7 / 2 | 選填 `*` |

## 與規範的差異（需 Tech Lead 知悉）

- `angular_skill_v4` 要求 `auth.interceptor.ts`。專案無後端、無 token，不建立。
- 換班規則與狀態機只在前端執行，沒有伺服端驗證。僅限示範用途。
- `ScheduleDataStore` 位於 infrastructure 並直接使用 `localStorage`；domain 與 application 不接觸瀏覽器 API。

## 已知限制

- Angular 專案位於專案根目錄，`angular.json` 的 assets 從根目錄的 `data/` 取檔，所以以專案根目錄為 Docker build context 時 `data/` 已在 context 內。根目錄同時有 `backend/`（已暫緩）、`node_modules/`、`dist/`，之後做 Docker 時要用 `.dockerignore` 排除。本 spec 不處理 Docker。
- `localStorage` 容量與多分頁同時修改不在範圍；示範用單一分頁操作。
