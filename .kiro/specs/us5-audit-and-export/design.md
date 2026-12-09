# 設計文件：US-5 異動紀錄與匯出

## 概觀

- 專案位置：專案根目錄 `d:\code\AI-workshop`，純前端。
- 紀錄的**寫入**已在 US-2、US-3 完成（用例內同步呼叫 `AuditLogRepository.add`，該介面由 US-2 任務 3 從 `Observable<void>` 改為同步 `void`；本 spec 只用 `watchAll()`，不受影響），資料結構 `AuditEntry` 在 US-1 定義。本 spec 新增兩件事：顯示紀錄（`AuditStore`）與匯出班表 CSV（`buildRosterCsv` + 下載）。
- CSV 內容是純函式 `buildRosterCsv(days)`，可單獨測試；下載（Blob、`<a download>`）是瀏覽器 API，放 infrastructure，不寫單元測試，由 checkpoint 驗證。

### 技術選擇

| 決策 | 選擇 | 理由 |
|---|---|---|
| 排序 | `sortAuditEntries` 純函式：只依寫入順序由新到舊（反轉陣列），不看 `at` | `at` 的日期固定為基準日、只有時分是實際時間（示範時鐘），跨日操作時會倒退，也只到分鐘；`AuditLogRepository.add` 只會附加在尾端且紀錄只增不改，所以陣列順序就是真實的先後順序。 |
| 紀錄顯示文字 | `AuditStore` 產生，頁面只顯示 | 班位異動的文字有格式邏輯，放 store 才能測。 |
| CSV 組裝位置 | `application/services/roster-csv.ts` | 需要中文星期標籤（`shared/constants/labels.ts`）；domain 不能依賴 shared。函式本身仍是純函式。 |
| 換行 | CRLF | Excel 與多數 CSV 規範慣例；測試以 `\r\n` 斷言。 |
| 匯出資料來源 | `RosterRepository.watchMonth()` 的第一個值 | 取按下當下的班表；`watchMonth` 會持續推送，所以只取第一個。 |
| 檔名 | `roster-` + `ROSTER_MONTH` + `.csv` | 月份由設定常數決定（US-1 需求 1.5）。 |

## 架構

```mermaid
flowchart TD
  subgraph presentation
    NAV[MainLayout 導覽列：異動紀錄]
    PG[AuditPageComponent]
    ST[AuditStore]
  end
  subgraph application
    EX[ExportRosterCsvUseCase]
    CSV[buildRosterCsv]
  end
  subgraph domain
    SA[sortAuditEntries]
    AR[AuditLogRepository（US-1）]
    RR[RosterRepository（US-1）]
  end
  subgraph infrastructure
    FD[FileDownloadService<br/>Blob + a download]
  end
  PG --> ST
  ST --> AR & SA
  ST --> EX & FD
  EX --> RR & CSV
```

## 資料夾結構（新增與異動）

```
src/app/
  domain/audit/sort-audit-entries.ts
  application/
    services/roster-csv.ts                 # buildRosterCsv
    use-cases/export-roster-csv.use-case.ts
  infrastructure/services/file-download.service.ts
  presentation/
    state/audit.store.ts
    pages/audit/audit-page.component.*
    layouts/main-layout/                   # 異動：導覽列加「異動紀錄」
  shared/constants/labels.ts               # 新增 AUDIT_ACTION_LABELS
  app.routes.ts                            # 新增 audit
```

## 純函式

```ts
// domain/audit/sort-audit-entries.ts
// 依寫入順序由新到舊：陣列中位置較後（較晚寫入）的在前，不看 at。
// 不修改輸入：回傳新陣列（例如 [...entries].reverse()），不可對輸入呼叫 reverse/sort。
export function sortAuditEntries(entries: readonly AuditEntry[]): readonly AuditEntry[];

// application/services/roster-csv.ts
export const CSV_BOM = '\uFEFF';
export function buildRosterCsv(days: readonly RosterDay[]): string;
export function csvFilename(month: string): string;       // '2026-12' → 'roster-2026-12.csv'
```

`buildRosterCsv`：

1. 以 `CSV_BOM` 開頭，接標題列 `日期,星期,一線,二線`，每列（含最後一列）以 `\r\n` 結尾。
2. 每個 `RosterDay` 一列：`date`、`'星期' + DAY_OF_WEEK_LABELS[dayOfWeek]`、`duties[FIRST]?.staffName ?? ''`、`duties[SECOND]?.staffName ?? ''`。
3. 每個欄位經 `escapeCsvField`：含 `,`、`"`、`\r`、`\n` 時用雙引號包起來，內部 `"` 改為 `""`；否則原樣。

## 用例與下載

```ts
@Injectable({ providedIn: 'root' })
export class ExportRosterCsvUseCase {
  execute(): Observable<{ readonly filename: string; readonly content: string }>;   // watchMonth(ROSTER_MONTH) 的第一個值 → buildRosterCsv
}

@Injectable({ providedIn: 'root' })
export class FileDownloadService {
  download(filename: string, content: string): void;   // new Blob([content], { type: 'text/csv;charset=utf-8' }) → URL.createObjectURL → 暫時的 <a download> 點擊 → revokeObjectURL
}
```

`content` 已含 BOM，Blob 不再另外加。

## 狀態（AuditStore）

```ts
export interface AuditRowView {
  readonly key: string;                       // 穩定識別：`${swapId}-${寫入索引}`（排序前在 watchAll 陣列中的位置）
  readonly at: string;
  readonly actorName: string;                 // StaffStore.nameOf；CHIEF → '總醫師（CHIEF）'
  readonly swapId: string;
  readonly actionLabel: string;               // AUDIT_ACTION_LABELS
  readonly beforeText: string;                // 狀態中文；null → '（無）'
  readonly afterText: string;
  readonly changeTexts: readonly string[];    // '12/10（四）一線：住院醫師R1-2（虛構） → 住院醫師R2-1（虛構）'
}

@Injectable()   // 由 AuditPageComponent 的 providers 提供，生命週期隨頁面
export class AuditStore {
  readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  readonly rows = computed<readonly AuditRowView[]>(() => /* sortAuditEntries 後轉成文字 */);
  readonly exportError = signal(false);
  readonly exporting = signal(false);
  load(): void;           // 訂閱 AuditLogRepository.watchAll；醫師名稱讀 StaffStore（root，由 MainLayout 載入）
  exportCsv(): void;      // exporting 為 true 時直接返回；否則 exporting = true、exportError = false → 用例 → 成功 download / 失敗 exportError = true → exporting = false
}
```

- 生命週期：與 US-2 `SwapRequestStore`、US-4 `StatisticsStore` 相同，由頁面元件 `providers` 提供，以 `inject(DestroyRef)` 搭配 `takeUntilDestroyed` 取消訂閱；每次進頁面都是新的 store。
- `status`：`load()` 一開始設為 `loading`；`watchAll()` 發出第一筆後為 `ready`；error → `error`，原始錯誤交給 `LoggerService`，畫面不顯示。「重試」重新呼叫 `load()`，重新訂閱前先結束上一次的訂閱（重試是唯一會重複呼叫 `load()` 的情況）。
- 醫師名稱：`actorName`、`changeTexts` 透過 `StaffStore.nameOf`，`rows` 為 `computed`，醫師清單晚到時會自動更新；醫師清單不影響 `status`。
- 匯出：開始時清除 `exportError`，所以失敗後再次成功，失敗訊息會消失（需求 3.9）；`exporting` 期間不重複觸發（需求 3.10）。

- `changeTexts` 的日期格式為 `M/D（星期）線別`，星期取 `DAY_OF_WEEK_LABELS`、線別取 `LINE_LABELS`；日期的星期由 `date` 計算（UTC），不依賴使用者時區。
- `key` 以排序前（寫入順序）的陣列索引組成：紀錄只增不改，同一筆的索引不會變動；也避免兩筆內容相同時 `@for` 的 track 衝突。

## 畫面

```
異動紀錄                                 [匯出班表（CSV）]
┌─────────────────┬────────────┬────┬────┬────────┬────────┬───────────────────────┐
│ 時間              │ 身分        │ 申請 │ 動作 │ 前一狀態 │ 後一狀態 │ 班位異動                │
│ 2026-12-07 15:10 │ 總醫師（CHIEF）│ SW02│ 核准 │ 待總醫師核准│ 已核准  │ 12/10（四）一線：…→…     │
│ 2026-12-07 15:05 │ 住院醫師R2-1 │ SW02│ 同意 │ 待對方同意 │ 待總醫師核准│                       │
└─────────────────┴────────────┴────┴────┴────────┴────────┴───────────────────────┘
```

- 依 `status` 顯示：`loading` →「載入中」（不顯示表格與「目前沒有異動紀錄」）；`error` → 一般化錯誤訊息與「重試」按鈕（同 US-1 月曆頁）；`ready` 且沒有紀錄 →「目前沒有異動紀錄」；`ready` 且有紀錄 → 表格。匯出按鈕不受 `status` 影響。
- 元件 `providers: [AuditStore]`；匯出按鈕在 `exporting()` 時 `disabled`。
- 匯出失敗：按鈕下方 `role="alert"`「匯出失敗，請再試一次」。
- 小螢幕：外層 `overflow-x: auto`。

## 路由與導覽

`/audit`，`MainLayout` 之下 lazy load；導覽列加「異動紀錄」，目前頁面標示沿用 US-3（`aria-current="page"`、粗體、底線、前綴「▸」）。頁面 `ngOnInit` 呼叫 `AuditStore.load()`。

## 測試策略

TDD，只用範例測試。期望值已用種子資料與日曆計算確認（2026-12-01 為星期二、2026-12-31 為星期四）。

| 對象 | 測試案例 | 必要性 |
|---|---|---|
| `sortAuditEntries` | 時間倒退：寫入順序為 `2026-12-07 23:50`（A）、`2026-12-07 09:00`（B）→ 順序為 B、A（證明不看 `at`）；同一時間：`15:00`（先寫入 C）、`15:00`（後寫入 D）→ D、C；輸入陣列內容與順序未被修改；空陣列 → 空 | 必要（TDD） |
| `buildRosterCsv`（種子班表經 `buildMonthRoster` 組出） | 開頭為 `\uFEFF日期,星期,一線,二線\r\n`；以 `\r\n` 切開後共 1 標題 + 31 資料 + 1 個結尾空字串；第二列為 `2026-12-01,星期二,住院醫師R1-2（虛構）,住院醫師R4-1（虛構）`；最後一列為 `2026-12-31,星期四,住院醫師R1-2（虛構）,住院醫師R3-2（虛構）`。自訂：沒有班位的日子 → `2026-12-02,星期三,,`；姓名 `王,小明` → `"王,小明"`；姓名 `他說"好"` → `"他說""好"""`；套用 `SW02`（`applySwap`）後 12/10 列為 `2026-12-10,星期四,住院醫師R2-1（虛構）,住院醫師R4-1（虛構）` | 必要（TDD） |
| `csvFilename` | `'2026-12'` → `'roster-2026-12.csv'` | 併入上列 |
| `ScheduleDataStore.reset()`（US-1 既有，沿用 `schedule-data.store.spec.ts`） | 寫入一筆紀錄後 `reset()` → `audit()` 為空、`localStorage` 中的 `audit` 為空陣列（需求 2.4）。功能已存在，測試一開始就會通過，不屬於紅燈循環（同 US-2 `seed-fixtures.spec.ts` 的前例） | 必要（小） |
| `AuditStore`（`TestBed` providers 提供；假 repository、假 `StaffStore`、假 `ExportRosterCsvUseCase`、假 `FileDownloadService`） | `watchAll` 尚未發出 → `status` 為 `loading`；`watchAll` error → `status` 為 `error`，再呼叫 `load()` 並推送 → `ready`；空紀錄 → `rows` 為空；建立紀錄（`before` 為 `null`）→ `beforeText` 為 `'（無）'`、`afterText` 為 `'待對方同意'`、`actionLabel` 為 `'建立'`；`actorId` 為 `CHIEF` → `actorName` 為 `'總醫師（CHIEF）'`；核准紀錄含 D019 的 `dutyChange`（R1-2 → R2-1）→ `changeTexts` 為 `['12/10（四）一線：住院醫師R1-2（虛構） → 住院醫師R2-1（虛構）']`；其他動作 `changeTexts` 為空；後寫入但 `at` 較早的紀錄 → 排在前面；`exportCsv()` 成功 → `download` 以 `'roster-2026-12.csv'` 與用例回傳的內容被呼叫、`exportError` 為 false；用例失敗 → `download` 沒被呼叫、`exportError` 為 true；失敗後再匯出成功 → `exportError` 回到 false；用例尚未完成時 `exporting` 為 true、此時再呼叫 `exportCsv()` → 用例只被呼叫一次；完成後 `exporting` 為 false | 必要（TDD） |
| `FileDownloadService`、頁面接線 | 由 checkpoint 在瀏覽器驗證 | 不另寫 |
| 元件（表格、按鈕） | TestBed | 選填 `*` |
| E2E（Playwright） | 匯出下載的檔案前三個位元組為 `EF BB BF`；紀錄頁出現操作後的紀錄 | 選填 `*` |
