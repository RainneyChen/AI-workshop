# 設計文件：US-5 異動紀錄與匯出

## 概觀

- 專案位置：專案根目錄 `d:\code\AI-workshop`，純前端。
- 紀錄的**寫入**已在 US-2、US-3 完成（用例內同步呼叫 `AuditLogRepository.add`，該介面由 US-2 任務 3 從 `Observable<void>` 改為同步 `void`；本 spec 只用 `watchAll()`，不受影響），資料結構 `AuditEntry` 在 US-1 定義。本 spec 新增兩件事：顯示紀錄（`AuditStore`）與匯出班表 CSV（`buildRosterCsv` + 下載）。
- CSV 內容是純函式 `buildRosterCsv(days)`，可單獨測試；下載（Blob、`<a download>`）是瀏覽器 API，放 infrastructure，不寫單元測試，由 checkpoint 驗證。

### 技術選擇

| 決策 | 選擇 | 理由 |
|---|---|---|
| 排序 | `sortAuditEntries` 純函式：`at` 由新到舊，相同時後寫入的在前 | 同一分鐘內可能連續操作（同意後馬上核准）；時間字串只到分鐘，必須用寫入順序當第二排序鍵。 |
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
// 依 at 由新到舊；at 相同時，陣列中位置較後（較晚寫入）的在前。不修改輸入。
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
  readonly key: string;                       // 排序後的穩定識別：`${swapId}-${index}`
  readonly at: string;
  readonly actorName: string;                 // StaffStore.nameOf；CHIEF → '總醫師（CHIEF）'
  readonly swapId: string;
  readonly actionLabel: string;               // AUDIT_ACTION_LABELS
  readonly beforeText: string;                // 狀態中文；null → '（無）'
  readonly afterText: string;
  readonly changeTexts: readonly string[];    // '12/10（四）一線：住院醫師R1-2（虛構） → 住院醫師R2-1（虛構）'
}

@Injectable({ providedIn: 'root' })
export class AuditStore {
  readonly status = signal<'loading' | 'ready'>('loading');
  readonly rows = computed<readonly AuditRowView[]>(() => /* sortAuditEntries 後轉成文字 */);
  readonly exportError = signal(false);
  readonly exporting = signal(false);
  load(): void;           // 訂閱 AuditLogRepository.watchAll 與醫師清單
  exportCsv(): void;      // 呼叫 ExportRosterCsvUseCase，成功 → FileDownloadService.download；失敗 → exportError = true
}
```

- `changeTexts` 的日期格式為 `M/D（星期）線別`，星期取 `DAY_OF_WEEK_LABELS`、線別取 `LINE_LABELS`；日期的星期由 `date` 計算（UTC），不依賴使用者時區。
- `key` 以排序前的陣列索引組成，避免兩筆內容相同時 `@for` 的 track 衝突。

## 畫面

```
異動紀錄                                 [匯出班表（CSV）]
┌─────────────────┬────────────┬────┬────┬────────┬────────┬───────────────────────┐
│ 時間              │ 身分        │ 申請 │ 動作 │ 前一狀態 │ 後一狀態 │ 班位異動                │
│ 2026-12-07 15:10 │ 總醫師（CHIEF）│ SW02│ 核准 │ 待總醫師核准│ 已核准  │ 12/10（四）一線：…→…     │
│ 2026-12-07 15:05 │ 住院醫師R2-1 │ SW02│ 同意 │ 待對方同意 │ 待總醫師核准│                       │
└─────────────────┴────────────┴────┴────┴────────┴────────┴───────────────────────┘
```

- 無紀錄時表格換成「目前沒有異動紀錄」。
- 匯出失敗：按鈕下方 `role="alert"`「匯出失敗，請再試一次」。
- 小螢幕：外層 `overflow-x: auto`。

## 路由與導覽

`/audit`，`MainLayout` 之下 lazy load；導覽列加「異動紀錄」。頁面 `ngOnInit` 呼叫 `AuditStore.load()`。

## 測試策略

TDD，只用範例測試。期望值已用種子資料與日曆計算確認（2026-12-01 為星期二、2026-12-31 為星期四）。

| 對象 | 測試案例 | 必要性 |
|---|---|---|
| `sortAuditEntries` | `at` 為 `10:00`、`15:00`（先寫入）、`15:00`（後寫入）→ 順序為後寫入的 15:00、先寫入的 15:00、10:00；不修改輸入；空陣列 → 空 | 必要（TDD） |
| `buildRosterCsv`（種子班表經 `buildMonthRoster` 組出） | 開頭為 `\uFEFF日期,星期,一線,二線\r\n`；以 `\r\n` 切開後共 1 標題 + 31 資料 + 1 個結尾空字串；第二列為 `2026-12-01,星期二,住院醫師R1-2（虛構）,住院醫師R4-1（虛構）`；最後一列為 `2026-12-31,星期四,住院醫師R1-2（虛構）,住院醫師R3-2（虛構）`。自訂：沒有班位的日子 → `2026-12-02,星期三,,`；姓名 `王,小明` → `"王,小明"`；姓名 `他說"好"` → `"他說""好"""`；套用 `SW02`（`applySwap`）後 12/10 列為 `2026-12-10,星期四,住院醫師R2-1（虛構）,住院醫師R4-1（虛構）` | 必要（TDD） |
| `csvFilename` | `'2026-12'` → `'roster-2026-12.csv'` | 併入上列 |
| `AuditStore`（假 repository、假 `StaffStore`、假 `ExportRosterCsvUseCase`、假 `FileDownloadService`） | 空紀錄 → `rows` 為空；建立紀錄（`before` 為 `null`）→ `beforeText` 為 `'（無）'`、`afterText` 為 `'待對方同意'`、`actionLabel` 為 `'建立'`；`actorId` 為 `CHIEF` → `actorName` 為 `'總醫師（CHIEF）'`；核准紀錄含 D019 的 `dutyChange`（R1-2 → R2-1）→ `changeTexts` 為 `['12/10（四）一線：住院醫師R1-2（虛構） → 住院醫師R2-1（虛構）']`；其他動作 `changeTexts` 為空；兩筆時間相同 → 後寫入的在前；`exportCsv()` 成功 → `download` 以 `'roster-2026-12.csv'` 與用例回傳的內容被呼叫、`exportError` 為 false；用例失敗 → `download` 沒被呼叫、`exportError` 為 true | 必要（TDD） |
| `FileDownloadService`、頁面接線 | 由 checkpoint 在瀏覽器驗證 | 不另寫 |
| 元件（表格、按鈕） | TestBed | 選填 `*` |
| E2E（Playwright） | 匯出下載的檔案前三個位元組為 `EF BB BF`；紀錄頁出現操作後的紀錄 | 選填 `*` |
