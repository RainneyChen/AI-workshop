# 實作計畫：US-4 值班統計

> 所有工作目錄為專案根目錄 `d:\code\AI-workshop`。
> **commit 流程**（`.kiro/steering/commit-flow.md`，優先於全域「不得 commit」）：每個 `.1` 紅燈確認後暫停，回報測試檔清單與涵蓋的驗收條件，等使用者確認；確認後只 commit 該任務的測試與最小骨架（`test: <任務名稱>`）。`.2` 測試全過後 commit 實作（`feat: <任務名稱>`），不需再次詢問；實作只依需求驗收條件，不讀測試檔內容（`impl-by-acceptance.md`）。commit 前先看 `git status`，不用 `git add -A`。沒有 `.1/.2` 拆分的畫面任務在驗證可編譯後 commit（`feat: <任務名稱>`）。不 push、不 merge、不 rebase、不建新分支。
> 執行 npm / npx / ng 指令前先讀 `~/.kiro/steering/frontend/ISSUE_FIXED.md`，並依 `pwsh-npm-workaround` 規則用背景程序執行、輸出導到檔案。
> 本專案採 TDD（見 `.kiro/steering/tdd.md`）：每個 `.1` 子任務先寫測試並確認紅燈，`.2` 子任務才寫實作。不要為了讓測試通過而改預期值。
> 單一測試指令：`npx ng test --watch=false --include=<spec 檔路徑>`。紅燈與綠燈只跑受影響的測試檔；只有任務 4 才跑全量。
> **前置條件**：US-1 到 US-3 已完成（`isHoliday`、`findConsecutiveDutyPairs`、`MONTHLY_DUTY_LIMIT`、`applySwap`、導覽列、`testing/seed-fixtures.ts` 已存在）。
> 遇到新問題並解決後依 `ISSUE_FIXED` 規則寫入對應檔案，完成時回報新增的條目。

- [ ] 1. 統計計算（純函式）
  - [ ] 1.1 撰寫測試（紅）
    - 建立 `domain/statistics/duty-statistics.ts` 最小骨架（`StatisticsRow`、`DutyStatistics`、`calculateStatistics`，方法體 `throw new Error('not implemented')`）
    - `duty-statistics.spec.ts`：
      - 種子資料：`totalDuties` 62、`averageCount` 7.75；列順序依序為 R1-2、R2-1、R2-2、R3-2、R4-1、R4-2、R1-1、R3-1；`diffFromAverage` 前六列 0.25、後兩列 −0.75
      - 種子資料：`holidayCount` R2-1 為 4、R1-2 為 0、其餘六人各 2；`overLimit` 全為 false；`consecutivePairs` 只有 R2-2（12/14、12/15）與 R4-1（12/20、12/21）各一對
      - 自訂：某醫師 9 班 → `overLimit` 為 true；剛好 8 班為 false
      - 自訂：某醫師 0 班仍有一列、`totalCount` 為 0
      - 自訂：`staff` 為空 → `averageCount` 為 0、`rows` 空
      - 自訂：3 位醫師共 7 班（班數 3、2、2）→ `averageCount` 為 2.33，班數 3 者 `diffFromAverage` 為 0.67
      - 自訂：班位的持有人不在 `staff` 內 → 不計入 `totalDuties`
      - 自訂：`month` 為 `'2026-12'`，某醫師另有 2027-01-01 的班位 → 不計入總班數與假日班數；12/31 與 1/1 不產生 `consecutivePairs`
    - 執行 `npx ng test --watch=false --include=src/app/domain/statistics/duty-statistics.spec.ts`，確認失敗原因為未實作
    - **暫停**：回報測試檔與涵蓋的驗收條件，等使用者確認後 commit（`test: 統計計算`）
    - _需求：2.1、2.2、2.4、3.1、3.2、5.1 到 5.4_
  - [ ] 1.2 實作（綠）
    - 依設計文件「計算」實作；重用 `isHoliday`、`findConsecutiveDutyPairs`、`MONTHLY_DUTY_LIMIT`
    - domain 不得 import `@angular/*`
    - 執行同一測試指令，確認全部通過
    - commit（`feat: 統計計算`）
    - _需求：同 1.1_

- [ ] 2. 統計頁狀態（StatisticsStore）
  - [ ] 2.1 撰寫測試（紅）
    - 建立 `presentation/state/statistics.store.ts` 最小骨架（`StatisticsRowView`、signal 宣告，方法體 `throw new Error('not implemented')`）
    - `statistics.store.spec.ts`（store 非 root，於 `TestBed.configureTestingModule({ providers: [StatisticsStore, …] })` 提供；假 `DutyRepository`，以 `Subject` 推送班表；假 `ListStaffUseCase`；種子資料）：
      - 只推送醫師清單、班表尚未推送 → `status` 仍為 `loading`
      - 班表來源 error → `status` 為 `error`；再呼叫 `load()` 並推送資料 → `ready`（重試）
      - `load()` 後 `status` 為 `ready`、`averageText` 為 `'7.75'`、`totalDuties` 為 62
      - R1-2 的 `diffText` 為 `'+0.25'`、R1-1 為 `'-0.75'`；R2-2 的 `flagTexts` 為 `['連續值班 12/14、12/15']`；R1-2 的 `flagTexts` 為空陣列
      - 自訂同一天兩班 → `flagTexts` 含 `'連續值班 12/10 同一天兩班'`；自訂 9 班 → 含 `'超過 8 班'`
      - 自訂連續三天（12/14、12/15、12/16）→ `flagTexts` 為 `['連續值班 12/14、12/15；12/15、12/16']`
      - 自訂 9 班且有連班 → `flagTexts` 為 `['超過 8 班', '連續值班 …']`（順序固定）
      - 平均與個人相等（自訂 2 位醫師各 4 班）→ `diffText` 為 `'0.00'`
      - 推送套用 `SW02` 之後的班表（用 `applySwap` 產生）→ R1-2 的 `holidayCount` 變 1、R2-1 變 3，其餘列的班數不變
    - 只跑 `statistics.store.spec.ts`，確認失敗原因為未實作
    - **暫停**：回報測試檔與涵蓋的驗收條件，等使用者確認後 commit（`test: 統計頁狀態`）
    - _需求：1.4、1.5、2.3、3.1 到 3.5、4.1、5.5_
  - [ ] 2.2 實作（綠）
    - 實作 `StatisticsStore`（見設計文件「狀態」）
    - 只跑同一測試檔，確認全部通過
    - commit（`feat: 統計頁狀態`）
    - _需求：同 2.1_

- [ ] 3. 畫面：統計頁、導覽列、路由
  - 依 `tdd.md` 第 2 節，純顯示元件不屬於 TDD 循環；元件測試為選填，延後補
  - `presentation/pages/statistics/`：標題、平均與總數、`<table>`（`<caption>`、`<th scope="col">`、醫師欄 `<th scope="row">`）、標示欄（「⚠」`aria-hidden`、文字完整）、無資料提示、載入中提示（不顯示表格與「沒有資料」）、載入失敗訊息與「重試」按鈕、小螢幕水平捲動
  - `MainLayoutComponent`：導覽列加「值班統計」（`routerLink`、`routerLinkActive`；目前頁面標示沿用 US-3：`aria-current="page"`、粗體、底線、前綴「▸」`aria-hidden`）
  - `app.routes.ts`：`statistics` lazy load；頁面元件 `providers: [StatisticsStore]`，`ngOnInit` 呼叫 `load()`
  - 執行 `npx ng build` 確認可編譯
  - commit（`feat: 值班統計頁`）
  - _需求：1.1 到 1.5、2.4、2.5、3.4、6.1、6.2_

  - [ ]* 3.1 撰寫元件測試（選填，延後補）
    - 統計頁：種子資料顯示 8 列；R2-2 那列的標示欄含「連續值班」
    - _需求：2.1、3.2_

  - [ ]* 3.2 撰寫 Playwright E2E（選填，延後補）
    - 依 `playwright-e2e` steering；情境：統計頁顯示 62 與 7.75、R2-2 標示連續值班
    - _需求：5_

- [ ] 4. 最終 checkpoint
  - 依序執行並只看彙總：`npm run format:check`、`npx ng lint`、全量 `npx ng test --watch=false`、`npx ng build`
  - 只啟動前端（`npx ng serve`，背景程序），先清除 `localStorage['dutyswap.v1']` 重新載入，在瀏覽器核對（申請頁開啟時身分下拉被鎖定，見 US-2 需求 2.9；切換身分前先按「取消」或「回月曆」離開申請頁）：
    - 導覽列有「值班統計」；身分「未選擇」也能開頁
    - 平均 7.75、已分配班位數 62（旁有「不含持有人不明之班位，請至一致性檢查查看」加註）；列順序為 R1-2、R2-1、R2-2、R3-2、R4-1、R4-2、R1-1、R3-1；差距 `+0.25`／`-0.75`
    - 假日班數：R2-1 為 4、R1-2 為 0、其餘 2；標示只有 R2-2「連續值班 12/14、12/15」與 R4-1「連續值班 12/20、12/21」
    - 依 US-3 流程核准 `SW02`（R2-1 同意、總醫師核准）後回到統計頁（不重新整理）：R1-2 假日班數 1、R2-1 為 3，其他不變；重新整理後數字相同
    - 用 US-2 申請 R1-2 把 12/21 一線代班給 R1-1（R2-2 因有既有連班 12/14、12/15，換班申請會被擋），經同意與核准後：R1-2 為 7 班（差距 −0.75）、R1-1 為 8 班（差距 +0.25）；R2-2 仍標示連續值班 12/14、12/15
    - 視窗寬度 375px：表格可水平捲動
  - 若核對時修正了程式，依 commit-flow 另外 commit
  - 停止所有背景程序，列出修改的檔案清單，並列出新增或更新的 ISSUE_FIXED 紀錄條目
