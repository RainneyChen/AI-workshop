# 實作計畫：US-5 異動紀錄與匯出

> 所有工作目錄為專案根目錄 `d:\code\AI-workshop`。
> **commit 流程**（`.kiro/steering/commit-flow.md`，優先於全域「不得 commit」）：每個 `.1` 紅燈確認後暫停，回報測試檔清單與涵蓋的驗收條件，等使用者確認；確認後只 commit 該任務的測試與最小骨架（`test: <任務名稱>`）。`.2` 測試全過後 commit 實作（`feat: <任務名稱>`），不需再次詢問；實作只依需求驗收條件，不讀測試檔內容（`impl-by-acceptance.md`）。commit 前先看 `git status`，不用 `git add -A`。沒有 `.1/.2` 拆分的畫面任務在驗證可編譯後 commit（`feat: <任務名稱>`）。不 push、不 merge、不 rebase、不建新分支。
> 執行 npm / npx / ng 指令前先讀 `~/.kiro/steering/frontend/ISSUE_FIXED.md`，並依 `pwsh-npm-workaround` 規則用背景程序執行、輸出導到檔案。
> 本專案採 TDD（見 `.kiro/steering/tdd.md`）：每個 `.1` 子任務先寫測試並確認紅燈，`.2` 子任務才寫實作。不要為了讓測試通過而改預期值。
> 單一測試指令：`npx ng test --watch=false --include=<spec 檔路徑>`。紅燈與綠燈只跑受影響的測試檔；只有任務 4 才跑全量。
> **前置條件**：US-1 到 US-3 已完成（`AuditLogRepository`、`AuditEntry`、`buildMonthRoster`、`applySwap`、`StaffStore.nameOf`、導覽列、`testing/seed-fixtures.ts` 已存在）。US-4 可有可無，兩者互不依賴。
> 遇到新問題並解決後依 `ISSUE_FIXED` 規則寫入對應檔案，完成時回報新增的條目。

- [x] 1. 排序與 CSV 組裝（純函式）
  - [x] 1.1 撰寫測試（紅）
    - 建立最小骨架（`throw new Error('not implemented')`）：`domain/audit/sort-audit-entries.ts`；`application/services/roster-csv.ts`（`CSV_BOM`、`buildRosterCsv`、`csvFilename`）
    - `sort-audit-entries.spec.ts`：
      - 時間倒退：依序寫入 `2026-12-07 23:50`（A）、`2026-12-07 09:00`（B）→ 順序為 B、A（不看 `at`）
      - 同一時間：依序寫入 `2026-12-07 15:00`（C）、`2026-12-07 15:00`（D）→ 順序為 D、C
      - 呼叫後輸入陣列的內容與順序未被修改；空陣列 → 空
    - `roster-csv.spec.ts`（種子班表經 `buildMonthRoster('2026-12', SEED_DUTIES, SEED_STAFF)` 組出）：
      - 開頭為 `'\uFEFF日期,星期,一線,二線\r\n'`
      - 以 `'\r\n'` 切開後長度為 33（1 標題 + 31 資料 + 結尾空字串）
      - 第二列為 `2026-12-01,星期二,住院醫師R1-2（虛構）,住院醫師R4-1（虛構）`；最後一列資料為 `2026-12-31,星期四,住院醫師R1-2（虛構）,住院醫師R3-2（虛構）`
      - 自訂：沒有班位的日子 → `2026-12-02,星期三,,`
      - 自訂：姓名 `王,小明` → `"王,小明"`；姓名 `他說"好"` → `"他說""好"""`
      - 對種子班表套用 `SW02`（`applySwap`）後重組 → 12/10 列為 `2026-12-10,星期四,住院醫師R2-1（虛構）,住院醫師R4-1（虛構）`
      - `csvFilename('2026-12')` → `'roster-2026-12.csv'`
    - `schedule-data.store.spec.ts`（US-1 既有檔案，新增一個案例）：`initialize()` 後寫入一筆 `audit`，`reset()` → `audit()` 為空、`localStorage['dutyswap.v1']` 的 `audit` 為空陣列。功能已存在，這個案例一開始就會通過，不屬於紅燈循環；紅燈只看上面兩個檔案
    - 只跑 `sort-audit-entries.spec.ts`、`roster-csv.spec.ts`，確認失敗原因為未實作；另跑 `schedule-data.store.spec.ts` 確認通過
    - **暫停**：回報測試檔與涵蓋的驗收條件，等使用者確認後 commit（`test: 排序與 CSV 組裝`，含 `schedule-data.store.spec.ts` 的新案例）
    - _需求：1.6、2.4、3.2 到 3.8_
  - [x] 1.2 實作（綠）
    - 實作三個函式與 `escapeCsvField`（見設計文件「純函式」）；`sortAuditEntries` 只依寫入順序（回傳反轉後的新陣列，不對輸入呼叫 `reverse`／`sort`）；domain 不得 import `@angular/*`
    - 只跑同一組測試檔，確認全部通過
    - commit（`feat: 排序與 CSV 組裝`）
    - _需求：同 1.1_

- [x] 2. 異動紀錄頁狀態（AuditStore）
  - [x] 2.1 撰寫測試（紅）
    - 在 `shared/constants/labels.ts` 新增 `AUDIT_ACTION_LABELS`（建立、同意、拒絕、撤回、核准）
    - 建立 `application/use-cases/export-roster-csv.use-case.ts`、`infrastructure/services/file-download.service.ts`、`presentation/state/audit.store.ts` 最小骨架（`AuditRowView`、signal 宣告，方法體 `throw new Error('not implemented')`）
    - `audit.store.spec.ts`（store 非 root，於 `TestBed.configureTestingModule({ providers: [AuditStore, …] })` 提供；假 `AuditLogRepository`（以 `Subject` 推送）、`StaffStore`、`ExportRosterCsvUseCase`、`FileDownloadService`）：
      - `watchAll` 尚未發出 → `status` 為 `loading`
      - `watchAll` error → `status` 為 `error`；再呼叫 `load()` 並推送 → `ready`（重試）
      - 沒有紀錄 → `rows()` 為空
      - 建立紀錄（`before` 為 `null`）→ `beforeText` 為 `'（無）'`、`afterText` 為 `'待對方同意'`、`actionLabel` 為 `'建立'`
      - `actorId` 為 `CHIEF` → `actorName` 為 `'總醫師（CHIEF）'`；`R2-1` → `'住院醫師R2-1（虛構）'`
      - 核准紀錄含 D019 的 `dutyChange`（2026-12-10、一線、R1-2 → R2-1）→ `changeTexts` 為 `['12/10（四）一線：住院醫師R1-2（虛構） → 住院醫師R2-1（虛構）']`；同意紀錄的 `changeTexts` 為空
      - 後寫入但 `at` 較早（23:50 之後寫入 09:00）→ 09:00 那筆排在前面
      - `exportCsv()` 成功 → `download` 被呼叫一次，參數為 `'roster-2026-12.csv'` 與用例回傳的內容；`exportError()` 為 false
      - 用例以錯誤結束 → `download` 沒被呼叫、`exportError()` 為 true
      - 失敗後再次 `exportCsv()` 且成功 → `exportError()` 回到 false
      - 用例尚未完成（以 `Subject` 控制）→ `exporting()` 為 true；此時再呼叫 `exportCsv()` → 用例只被呼叫一次；完成後 `exporting()` 為 false
    - 只跑 `audit.store.spec.ts`，確認失敗原因為未實作
    - **暫停**：回報測試檔與涵蓋的驗收條件，等使用者確認後 commit（`test: 異動紀錄頁狀態`）
    - _需求：1.3 到 1.9、2.5、3.9、3.10_
  - [x] 2.2 實作（綠）
    - 實作 `ExportRosterCsvUseCase`（`watchMonth(ROSTER_MONTH)` 取第一個值 → `buildRosterCsv`）、`AuditStore`（見設計文件「狀態」）
    - `FileDownloadService.download`：`Blob`（`text/csv;charset=utf-8`）→ `URL.createObjectURL` → 暫時的 `<a download>` 點擊 → `revokeObjectURL`
    - 只跑同一測試檔，確認全部通過
    - commit（`feat: 異動紀錄頁狀態`）
    - _需求：同 2.1_

- [x] 3. 畫面：異動紀錄頁、導覽列、路由
  - 依 `tdd.md` 第 2 節，純顯示元件不屬於 TDD 循環；元件測試為選填，延後補
  - `presentation/pages/audit/`：標題、「匯出班表（CSV）」按鈕（匯出中停用）、`<table>`（`<th scope="col">`）、班位異動欄（多筆以清單呈現）、無紀錄提示、載入中提示（不顯示表格與無紀錄提示）、載入失敗訊息與「重試」按鈕、匯出失敗 `role="alert"`、小螢幕水平捲動
  - `MainLayoutComponent`：導覽列加「異動紀錄」（`routerLink`、`routerLinkActive`；目前頁面標示沿用 US-3：`aria-current="page"`、粗體、底線、前綴「▸」`aria-hidden`）
  - `app.routes.ts`：`audit` lazy load；頁面元件 `providers: [AuditStore]`，`ngOnInit` 呼叫 `AuditStore.load()`
  - 執行 `npx ng build` 確認可編譯
  - commit（`feat: 異動紀錄與匯出頁`）
  - _需求：1.1、1.2、1.7 到 1.9、3.1、3.10、4.1、4.2、4.3_

  - [ ]* 3.1 撰寫元件測試（選填，延後補）
    - 紀錄頁：無紀錄時顯示「目前沒有異動紀錄」；有一筆核准紀錄時班位異動欄有文字
    - _需求：1.5、1.7_

  - [ ]* 3.2 撰寫 Playwright E2E（選填，延後補）
    - 依 `playwright-e2e` steering；情境：走完 `SW02` → 紀錄頁出現「同意」與「核准」兩筆、最新的在最上面 → 匯出檔案前三個位元組為 `EF BB BF`
    - _需求：2、3_

- [ ] 4. 最終 checkpoint
  - 依序執行並只看彙總：`npm run format:check`、`npx ng lint`、全量 `npx ng test --watch=false`、`npx ng build`
  - 只啟動前端（`npx ng serve`，背景程序），先清除 `localStorage['dutyswap.v1']` 重新載入，在瀏覽器核對（申請頁開啟時身分下拉被鎖定，見 US-2 需求 2.9；切換身分前先按「取消」或「回月曆」離開申請頁）：
    - 導覽列有「異動紀錄」；身分「未選擇」也能開頁；一開始顯示「目前沒有異動紀錄」
    - 身分 R1-2 申請 12/21 一線代班給 R1-1（US-2；R2-2 有既有連班，不能拿來示範）→ 紀錄頁出現一筆「建立」，前一狀態「（無）」、後一狀態「待對方同意」、身分為 R1-2、時間為 `2026-12-07` 加實際時間
    - 依 US-3 流程：R2-1 同意 `SW02`、總醫師核准 `SW02` → 紀錄頁新增「同意」與「核准」；核准列有班位異動兩行（12/10 一線 R1-2 → R2-1；12/19 一線 R2-1 → R1-2）；身分顯示「總醫師（CHIEF）」；最新的在最上面
    - `SW01`（種子為「待對方同意」）：身分 R1-2 同意 → 紀錄頁新增一筆「同意」；記下目前筆數，總醫師核准 `SW01` 失敗（連續值班，US-3 的步驟）→ 筆數不變。（身分或狀態不允許的操作在畫面上沒有按鈕可按，「被拒絕的操作不寫紀錄」由 US-3 `ProcessSwapActionUseCase` 的測試 ④⑤ 涵蓋，此處不另驗）
    - 重新整理後紀錄仍在；`localStorage['dutyswap.v1']` 的 `audit` 內容一致
    - 按「匯出班表（CSV）」：下載 `roster-2026-12.csv`；用位元組檢視（例如 PowerShell `[System.IO.File]::ReadAllBytes` 取前三個位元組）確認是 `EF BB BF`；用 Excel 或記事本開啟，中文不亂碼；共 32 行（標題 + 31 天）；12/10 一線是 `住院醫師R2-1（虛構）`（已核准的 `SW02` 反映在內）
    - 匯出動作本身沒有新增異動紀錄
    - 視窗寬度 375px：表格可水平捲動
  - 若核對時修正了程式，依 commit-flow 另外 commit
  - 停止所有背景程序，列出修改的檔案清單，並列出新增或更新的 ISSUE_FIXED 紀錄條目
