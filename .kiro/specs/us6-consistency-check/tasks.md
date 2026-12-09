# 實作計畫：US-6 資料一致性檢查

> 所有工作目錄為專案根目錄 `d:\code\AI-workshop`。
> **commit 流程**（`.kiro/steering/commit-flow.md`，優先於全域「不得 commit」）：每個 `.1` 紅燈確認後暫停，回報測試檔清單與涵蓋的驗收條件，等使用者確認；確認後只 commit 該任務的測試與最小骨架（`test: <任務名稱>`）。`.2` 測試全過後 commit 實作（`feat: <任務名稱>`），不需再次詢問；實作只依需求驗收條件，不讀測試檔內容（`impl-by-acceptance.md`）。commit 前先看 `git status`，不用 `git add -A`。沒有 `.1/.2` 拆分的畫面任務在驗證可編譯後 commit（`feat: <任務名稱>`）。不 push、不 merge、不 rebase、不建新分支。
> 執行 npm / npx / ng 指令前先讀 `~/.kiro/steering/frontend/ISSUE_FIXED.md`，並依 `pwsh-npm-workaround` 規則用背景程序執行、輸出導到檔案。
> 本專案採 TDD（見 `.kiro/steering/tdd.md`）：每個 `.1` 子任務先寫測試並確認紅燈，`.2` 子任務才寫實作。不要為了讓測試通過而改預期值。
> 單一測試指令：`npx ng test --watch=false --include=<spec 檔路徑>`。紅燈與綠燈只跑受影響的測試檔；只有任務 4 才跑全量。
> **前置條件**：US-1 到 US-3 已完成（`evaluateSwap`、`ScheduleState`、`applySwap`、`SwapRepository`、`DutyRepository`、導覽列、`testing/seed-fixtures.ts` 已存在）。US-4、US-5 可有可無，互不依賴。
> 遇到新問題並解決後依 `ISSUE_FIXED` 規則寫入對應檔案，完成時回報新增的條目。
> **已決定**：「班位持有人不符」列為第六種問題（`OWNER_MISMATCH`）。US-2 的 `NOT_DUTY_OWNER` 違規 `dates` 為該班位日期（US-2 設計與 tasks 已同步）。

- [x] 1. 一致性檢查（純函式）
  - [x] 1.1 撰寫測試（紅）
    - 建立 `domain/consistency/check-consistency.ts` 最小骨架（`IssueType`、`ConsistencyIssue`、`checkConsistency`，方法體 `throw new Error('not implemented')`）
    - `check-consistency.spec.ts`（`SEED_*` 資料、baseDate `'2026-12-07'`；除另有說明外 `systemApprovedSwapIds` 為空集合、`seedDuties` 為 `SEED_DUTIES`）：
      - 種子資料 → 恰好 13 筆，依序為（申請、類型、`dates`）：`SW01` 連續值班 [12-09, 12-10]；`SW01` 連續值班 [12-17, 12-18]；`SW03` 連續值班 [12-11, 12-12]；`SW03` 連續值班 [12-14, 12-15]；`SW04` 連續值班 [12-11, 12-12]；`SW08` 已核准卻未改班表 [12-09, 12-16]；`SW09` 連續值班 [12-14, 12-15]；`SW10` 班號不存在 []；`SW11` 跨線別 [12-11]；`SW11` 連續值班 [12-11, 12-12]；`SW11` 連續值班 [12-14, 12-15]；`SW12` 過去的班 [12-01]；`SW12` 連續值班 [12-01, 12-02]
      - `SW02`、`SW05`（已拒絕，若被檢查會連續值班）、`SW06`、`SW07`（已核准且已反映在種子班表）都沒有任何問題；`SW03`、`SW09` 沒有月超過 8 班的問題
      - 說明文字：`SW10` 的說明含 `D999`；`SW08` 的說明含 `D031` 與 `D017`；R2-2 既有連班那幾筆（`SW03`、`SW09`、`SW11` 的 [12-14, 12-15]）說明含 `換班前就存在`
      - 自訂：對種子班表套用 `SW02`（`applySwap`）並把 `SW02` 改成 `APPROVED` → 仍為 13 筆、涉及 8 筆申請，`SW01` 只剩一筆（12-17、12-18）、`SW03` 三筆（12-10 與 12-11、12-11 與 12-12、12-14 與 12-15），`SW02` 不出現
      - 自訂：目前班表套用 `SW08`（`applySwap`），`seedDuties` 維持 `SEED_DUTIES` → 共 13 筆、涉及 9 筆申請：`SW01` 只有一筆 `OWNER_MISMATCH`（`dates` 為 [12-09]、說明含 `D017`，沒有連續值班）、`SW02` 一筆連續值班（R2-1，[12-09, 12-10]）、`SW03` 兩筆、`SW04` 一筆、`SW08` 一筆 `APPROVED_NOT_APPLIED`（仍在，比對種子班表）、`SW09` 一筆、`SW10` 一筆、`SW11` 三筆、`SW12` 兩筆
      - 自訂：種子 `SW07` 連鎖——目前班表套用 E（`SW13`，R2-2 的 D029 與 R1-2 的 D033 互換），E 為 `APPROVED` 且在 `systemApprovedSwapIds` → `SW07` 沒有問題
      - 自訂小申請：`SW13`（已核准且在 `systemApprovedSwapIds`，R1-2 把 D041 代班給 R1-1，目前班表已套用）與 `SW14`（待對方同意，R1-2 的 D041 與 R1-1 的 D025 互換）→ `SW14` 只有一筆 `OWNER_MISMATCH`（`dates` 為 [12-21]、說明含 `D041`）；同一個 `SW14` 在班表為種子資料時沒有任何問題
      - 自訂：進行中的互換，`duty_back` 目前持有人不是對象 → `OWNER_MISMATCH`
      - 自訂：進行中的申請，對象為不存在的 `R9-9` → 只有一筆 `STAFF_NOT_FOUND`（說明含 `R9-9`、`dates` 為空），沒有跨線別、過去的班、連續值班
      - 自訂：進行中的申請，申請人等於對象 → 只有 `SAME_STAFF`（`dates` 為空），沒有其他類型
      - 自訂：排序——同一筆申請同時有 `STAFF_NOT_FOUND` 與 `DUTY_NOT_FOUND`（對象不存在且 `duty` 為 `D999`）→ `STAFF_NOT_FOUND` 在前
      - 自訂：已核准（無核准紀錄）的代班，`duty` 在 `seedDuties` 中持有人仍是申請人 → `APPROVED_NOT_APPLIED`；同一筆但目前班表已改由對象持有、`seedDuties` 未改 → 仍為 `APPROVED_NOT_APPLIED`
      - 自訂：已核准（無核准紀錄）且 `duty` 不在 `seedDuties` → 只有 `DUTY_NOT_FOUND`，沒有 `APPROVED_NOT_APPLIED`
      - 自訂：已核准（無核准紀錄）、日期為基準日當天或更早、但已反映在 `seedDuties` → 沒有問題
      - 連鎖核准：對種子班表依序套用 `SW02` 與 C（`SW13`，R2-1 的 D019 與 R1-2 的 12/25 一線互換），兩筆皆 `APPROVED` 且都在 `systemApprovedSwapIds` → `SW02`、`SW13` 都沒有問題；同一班表但 `systemApprovedSwapIds` 為空 → `SW02` 出現 `APPROVED_NOT_APPLIED`
      - 種子資料但 `systemApprovedSwapIds` 含 `SW08` → `SW08` 不出現（略過由核准紀錄決定），共 12 筆
      - 呼叫前後 `state`、`swaps`、`systemApprovedSwapIds`、`seedDuties` 內容不變
    - 執行 `npx ng test --watch=false --include=src/app/domain/consistency/check-consistency.spec.ts`，確認失敗原因為未實作
    - **暫停**：回報測試檔與涵蓋的驗收條件，等使用者確認後 commit（`test: 一致性檢查`）
    - _需求：1.1 到 1.6、2.2、2.3、4.1 到 4.8_
  - [x] 1.2 實作（綠）
    - 依設計文件「流程」實作：進行中的申請以 `evaluateSwap(state, toSwapDraft(swap), baseDate)` 呼叫（`toSwapDraft` 由 US-2 提供）並依代碼對應；已核准的申請：在 `systemApprovedSwapIds` 中則略過，否則比對 `seedDuties` 檢查「已反映」；排序規則依設計文件
    - domain 不得 import `@angular/*`
    - 執行同一測試指令，確認全部通過
    - commit（`feat: 一致性檢查`）
    - _需求：同 1.1_

- [x] 2. 檢查狀態（ConsistencyStore）
  - [x] 2.1 撰寫測試（紅）
    - 在 `shared/constants/labels.ts` 新增 `ISSUE_TYPE_LABELS`（已核准卻未改班表、醫師不存在、申請人與對象相同、班號不存在、班位持有人不符、跨線別、過去的班、連續值班）
    - 建立 `presentation/state/consistency.store.ts` 最小骨架（`ConsistencyIssueView`、signal 與 computed 宣告，方法體 `throw new Error('not implemented')`）
    - `domain/repositories/duty.repository.ts` 新增抽象方法 `seedDuties(): Observable<readonly Duty[]>`（只新增）；`DutyRepositoryImpl.seedDuties()` 先以 `throw new Error('not implemented')` 骨架，既有 spec 中的 `DutyRepository` 測試替身（`useValue` 物件）若因型別檢查失敗再補上 `seedDuties`，確認專案可編譯
    - `consistency.store.spec.ts`（假 `StaffRepository`、`DutyRepository`（`watchAll` 與 `seedDuties` 各一個 `Subject`）、`SwapRepository`、`AuditLogRepository`；種子資料，異動紀錄初始為空）：
      - 五個資料流中 `seedDuties` 尚未發出 → `status` 仍為 `loading`
      - `load()` 前 `navLabel()` 為 `'一致性檢查'`；`load()` 後 `status` 為 `ready`、`issueCount()` 為 13、`affectedSwapCount()` 為 8、`navLabel()` 為 `'一致性檢查（13）'`、`navAriaLabel()` 為 `'一致性檢查，13 筆問題'`
      - 第一筆的 `swapId` 為 `SW01`、`typeLabel` 為 `'連續值班'`、`statusLabel` 為 `'待對方同意'`、`dateTexts` 為 `['12/9', '12/10']`
      - 推送 `SW01` 改為 `REJECTED` 的申請清單 → `issueCount()` 為 11、`affectedSwapCount()` 為 7
      - 推送套用 `SW08` 之後的目前班表（種子班表不變）→ `issueCount()` 為 13、`affectedSwapCount()` 為 9、`SW08` 仍在清單中、`SW01` 的 `typeLabel` 為 `'班位持有人不符'`
      - 推送「全部申請都為已拒絕」→ `issueCount()` 為 0、`navLabel()` 為 `'一致性檢查'`、`navAriaLabel()` 為 `'一致性檢查'`
      - 推送含 `SW08` `APPROVE` 紀錄的異動紀錄 → `SW08` 不再出現、`issueCount()` 為 12
      - `load()` 呼叫兩次 → 五個資料流各只被訂閱一次
      - `seedDuties` error → `status` 為 `error`、`navLabel()` 與 `navAriaLabel()` 為 `'一致性檢查'`；之後呼叫 `load()` → 會重新訂閱，推送資料後 `status` 為 `ready`、`issueCount()` 為 13（重試）
    - 只跑 `consistency.store.spec.ts`，確認失敗原因為未實作
    - **暫停**：回報測試檔與涵蓋的驗收條件，等使用者確認後 commit（`test: 檢查狀態`）
    - _需求：1.2、2.1、2.4、2.7、2.8、3.2、3.4_
  - [x] 2.2 實作（綠）
    - 實作 `ConsistencyStore`（見設計文件「狀態」），`BASE_DATE` 取自 token
    - 實作 `DutyRepositoryImpl.seedDuties()`：`SeedDataLoader.load()` 取 `duties`，`shareReplay(1)`（由 checkpoint 驗證：種子 `SW08` 出現即代表種子班表有正確取得）
    - 只跑同一測試檔，確認全部通過
    - commit（`feat: 檢查狀態`）
    - _需求：同 2.1_

- [x] 3. 畫面：檢查頁、導覽列數量、路由
  - 依 `tdd.md` 第 2 節，純顯示元件不屬於 TDD 循環；元件測試為選填，延後補
  - `presentation/pages/consistency/`：標題、「共 N 筆問題，涉及 M 筆申請」與「系統只列出問題，不會自動修正」（`aria-live="polite"`）、`<table>`（`<th scope="col">`；欄位：申請、申請狀態、問題類型、說明、相關日期）、無問題時顯示「沒有發現問題」、載入中提示（不顯示表格、統計文字與「沒有發現問題」）、載入失敗訊息與「重試」按鈕（呼叫 `load()`）、小螢幕水平捲動；不放任何修正類按鈕
  - `MainLayoutComponent`：導覽列加「一致性檢查」，文字用 `navLabel()`、`aria-label` 用 `navAriaLabel()`；`routerLink`、`routerLinkActive`，目前頁面標示沿用 US-3（`aria-current="page"`、粗體、底線、前綴「▸」`aria-hidden`）；`ngOnInit` 呼叫 `ConsistencyStore.load()`
  - `app.routes.ts`：`consistency` lazy load
  - 執行 `npx ng build` 確認可編譯
  - commit（`feat: 一致性檢查頁`）
  - _需求：2.4 到 2.8、3.1、3.2、3.3、5.1、5.2、5.3_

  - [ ]* 3.1 撰寫元件測試（選填，延後補）
    - 檢查頁：種子資料顯示 13 列；沒有修正按鈕
    - _需求：2.6、4.1_

  - [ ]* 3.2 撰寫 Playwright E2E（選填，延後補）
    - 依 `playwright-e2e` steering；情境：開啟系統導覽列顯示「一致性檢查（13）」；進入頁面列出 13 筆
    - _需求：3、4_

- [x] 4. 最終 checkpoint
  - 依序執行並只看彙總：`npm run format:check`、`npx ng lint`、全量 `npx ng test --watch=false`、`npx ng build`
  - 只啟動前端（`npx ng serve`，背景程序），先清除 `localStorage['dutyswap.v1']` 重新載入，在瀏覽器核對（申請頁開啟時身分下拉被鎖定，見 US-2 需求 2.9；切換身分前先按「取消」或「回月曆」離開申請頁）：
    - 剛開啟系統（停在月曆頁）導覽列就顯示「一致性檢查（13）」；身分「未選擇」也看得到
    - 進入檢查頁：「共 13 筆問題，涉及 8 筆申請」；列順序與數據符合需求 4.1 的表（申請、類型、日期）；`SW10` 的說明含 `D999`；`SW08` 的說明含 `D031`、`D017`；R2-2 既有連班的三筆（`SW03`、`SW09`、`SW11` 的 12/14、12/15）說明含「換班前就存在」；`SW02`、`SW05`、`SW06`、`SW07` 沒有出現；頁面沒有任何修正、刪除或忽略的按鈕
    - 依 US-3 核准 `SW02`（R2-1 同意、總醫師核准）→ 不重新整理，導覽列仍為（13）；檢查頁中 `SW01` 只剩 R1-1 的 12/17、12/18 一筆，`SW03` 三筆（12/10 與 12/11、12/11 與 12/12、12/14 與 12/15），`SW02` 沒有出現
    - 接著對 `SW01` 走完 R1-2 同意、總醫師拒絕 → 導覽列變（12）、`SW01` 消失（扣掉剩下的 1 筆）；頁面顯示「共 12 筆問題，涉及 7 筆申請」。若從全新種子資料直接拒絕 `SW01`，則是 11 筆、涉及 7 筆申請
    - **持有人不符**（接在前面的步驟之後）：身分 R1-2 送出兩筆申請：A 為 12/21 一線代班給 R1-1；B 為 12/21 一線與 R1-1 的 12/13 一線互換；兩筆都成功送出且檢查頁沒有新增問題 → 身分 R1-1 同意 A → 總醫師核准 A → 不重新整理，檢查頁新增一筆 B 的「班位持有人不符」（日期 12/21、說明含 `D041`），B 沒有其他類型的問題，導覽列數量加 1
    - 重新整理後數量與清單相同；點「重設示範資料」（plan Task 15 提供；尚未加入時改為清除 `localStorage['dutyswap.v1']` 後重新載入）後回到（13）
    - 檢查頁沒有改變 `localStorage` 的 `audit`（沒有新增紀錄）
    - 視窗寬度 375px：表格可水平捲動
  - 若核對時修正了程式，依 commit-flow 另外 commit
  - 停止所有背景程序，列出修改的檔案清單，並列出新增或更新的 ISSUE_FIXED 紀錄條目
