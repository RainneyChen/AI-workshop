# 實作計畫：US-1 班表檢視（純前端）

> 所有工作目錄為專案根目錄 `d:\code\AI-workshop`。不要執行 git commit。
> 執行 npm / npx / ng 指令前先讀 `~/.kiro/steering/frontend/ISSUE_FIXED.md`，並依 `pwsh-npm-workaround` 規則用背景程序執行、輸出導到檔案。
> 本專案採 TDD（見 `.kiro/steering/tdd.md`）：每個 `.1` 子任務先寫測試並確認紅燈，`.2` 子任務才寫實作。
> 單一測試指令：`npx ng test --watch=false --include=<spec 檔路徑>`。
> 沒有後端，不需要啟動 `backend/`。資料來自 `d:\code\AI-workshop\data\*.json`。
>
> **任務 1 到 6 是改為純前端之前完成的，當時資料來自後端 API。** 其中任務 4（API、DTO、repository）與任務 5 的統計請求部分，由任務 7 到 9 取代；任務 3、6 的月曆與畫面保留，只在任務 9 調整假日顯示。

- [x] 1. 建立 Angular 專案骨架
  - 以 Context7 確認 Angular CLI 目前穩定版的 `ng new` 選項與預設測試執行器，並確定單一測試檔的執行指令（寫回 `tdd.md` 第 5 節若與預設不同）
  - `ng new`：standalone、strict、routing、SCSS（原建立於 `frontend/`，2026-12-08 已整個搬到專案根目錄，`frontend/` 已刪除；Angular CLI 預設說明檔改名為 `README.angular.md`，因為根目錄的 `README.md` 是題目說明）
  - `angular.json`：`outputPath` 設為 `dist/apps/web`；`serve` 設定 `proxyConfig: proxy.conf.json`（任務 9 移除）
  - `proxy.conf.json`：`/api` → `http://localhost:8080`（任務 9 移除）
  - `environment.ts` / `environment.development.ts`：`apiBaseUrl: '/api'`（任務 9 改為 `seedDataPath`）
  - 依 `angular_skill_v4` 第 33 節加入 Prettier、ESLint、`lint` / `format:check` / `format` scripts、`.prettierrc`、`.prettierignore`
  - 驗證：`npm run format:check`、`npx ng lint`、`npx ng build` 皆成功
  - _需求：1.5_

- [x] 2. 建立 core 與 infrastructure 基礎
  - 依 `tdd.md` 第 2 節，攔截器與 service 屬於接線，不另寫 TDD 測試，由最終 checkpoint 驗證
  - `core/config/app-settings.ts`：`ROSTER_MONTH = '2026-12'`
  - `domain/errors/app-error.error.ts`：`AppError`、`ErrorCategory` enum
  - `infrastructure/services/logger.service.ts`、`loading.service.ts`
  - `core/interceptors/`：`error.interceptor.ts`、`loading.interceptor.ts`、`logging.interceptor.ts`
  - `app.config.ts`：`provideHttpClient(withInterceptors([...]))`、`provideRouter(routes)`
  - _需求：5.2、5.3_

- [x] 3. 月曆排版（buildCalendarWeeks）
  - [x] 3.1 撰寫測試（紅）
    - 建立 `domain/value-objects/`：`Line`、`DayOfWeek` enum；`domain/entities/`：`Staff`、`DutySlot`、`RosterDay`、`MonthRoster`、`DutySummary`
    - 建立 `domain/entities/calendar-month.entity.ts` 的 `buildCalendarWeeks` 最小骨架
    - `calendar-month.entity.spec.ts`：2026-12 回 5 週、第一週前 2 格為 `null`、12/31 在最後一週 index 4、空陣列回空
    - _需求：1.1、1.2_
  - [x] 3.2 實作（綠）
    - 實作 `buildCalendarWeeks`（週日為第一欄）
    - 建立 `domain/repositories/`：`StaffRepository`、`RosterRepository` 抽象類別（`RosterRepository` 在任務 9 改版）
    - `shared/constants/labels.ts`：線別與星期中文標籤
    - _需求：1.1、1.2_

- [x] 4. API、DTO、repository 實作與 use cases（**已由任務 7 到 9 取代，任務 9 會刪除**）
  - 原做法：`application/dto/`、`infrastructure/api/`、`*.repository.impl.ts` 呼叫後端；`ListStaffUseCase`、`GetMonthRosterUseCase`、`GetDutySummaryUseCase`
  - _需求：1.3、1.4、4.1_

- [x] 5. 狀態管理（RosterStore、CurrentUserStore）
  - [x] 5.1 撰寫測試（紅）
    - `roster.store.spec.ts`、`current-user.store.spec.ts`
    - _需求：2.2、3.2、3.3、3.5、4.2、5.2_
  - [x] 5.2 實作（綠）
    - `CurrentUserStore`：`sessionStorage` 讀寫（不變）
    - `RosterStore`：統計原本以 `toObservable` + `switchMap` 呼叫 API（任務 9 改為 `computed`）
    - _需求：2.2、3.2、3.3、3.5、4.1、4.2、5.1、5.2_

- [x] 6. 畫面元件與路由
  - `MainLayout`、`ViewerToolbar`、`CalendarGrid`、`DutySummaryCard`、`RosterCalendarPage`、`app.routes.ts`
  - 全部 OnPush、`inject()`、`input()`/`output()`
  - _需求：1.1、1.3、1.4、2.1、2.3、3.1、3.2、3.3、3.4、3.5、4.1、5.1、5.2、6.1、6.2、6.3、6.4、6.5_

  - [ ]* 6.1 撰寫元件測試（選填，延後補）
    - `CalendarGridComponent`：傳入 `highlightStaffId='R1-1'` 時，標示的班位數為 7
    - `ViewerToolbarComponent`：未選身分時「只看我的班」為 disabled
    - _需求：3.3、3.4_

  - [ ]* 6.2 撰寫 Playwright E2E（選填，延後補）
    - 依 `playwright-e2e` steering 設定；情境：選身分 R1-1 → 開「只看我的班」→ 7 格標示、統計 7 / 2
    - _需求：3.2、3.4、4.1_

- [x] 7. 領域純函式：假日、月份組裝、個人統計
  - [x] 7.1 撰寫測試（紅）
    - 建立 `domain/entities/duty.entity.ts`（`Duty`）
    - 建立最小骨架（`throw new Error('not implemented')`）：`domain/value-objects/holiday-calendar.vo.ts`（`isHoliday`）、`domain/entities/month-roster.builder.ts`（`buildMonthRoster`）、`domain/entities/duty-summary.calculator.ts`（`calculateDutySummary`）
    - `holiday-calendar.vo.spec.ts`：`2026-12-05`（六）、`2026-12-06`（日）→ `true`；`2026-12-07`（一）、`2026-12-25`（五）→ `false`
    - `duty-summary.calculator.spec.ts`：R1-1 有 3 個班位、其中 1 個在 12/5 → 總 3、假日 1；沒有班位的醫師 → 0 / 0
    - `month-roster.builder.spec.ts`：`'2026-12'` 回 31 天；12/1 為星期二；沒有班位的日子 `duties` 為空物件；同一天的一線、二線依線別索引；`staffName` 由醫師清單帶入；12/5 `holiday` 為 `true`、12/25 為 `false`
    - 只跑這三個測試檔，確認失敗原因為未實作
    - _需求：1.3、1.4、4.1、4.3_
  - [x] 7.2 實作（綠）
    - 實作三個函式；`RosterDay` 移除 `holidayName`（連帶修正使用到它的檔案，讓專案可編譯）
    - domain 不得 import `@angular/*`
    - 只跑同一組測試檔，確認全部通過
    - _需求：1.3、1.4、4.1、4.3_

- [x] 8. 本機資料層：種子載入與持久化
  - [x] 8.1 撰寫測試（紅）
    - 建立 domain：`swap-type.vo.ts`、`swap-status.vo.ts`、`audit-action.vo.ts`（enum）、`swap-request.entity.ts`、`audit-entry.entity.ts`
    - 建立最小骨架：`infrastructure/seed/seed.dto.ts`、`seed.mapper.ts`、`seed-data.loader.ts`；`infrastructure/storage/schedule-data.store.ts`（signals 宣告完成，方法體 `throw new Error('not implemented')`）
    - `seed.mapper.spec.ts`（小型假資料）：`一線` → `Line.FIRST`；`互換` → `SwapType.SWAP`；`待總醫師核准` → `SwapStatus.PENDING_CHIEF`；`duty_back` 為 `null` 保持 `null`；未知線別、未知狀態各丟 `AppError`；班位指向不存在的醫師丟 `AppError`；換班的 `duty` 為 `D999` 時原樣載入、不丟錯
    - `seed-data.loader.spec.ts`（`HttpTestingController`）：三個檔案平行讀取並組成 `SeedData`；任一檔 404 時以 `AppError` 失敗
    - `schedule-data.store.spec.ts`（mock `SeedDataLoader`）：
      - 沒有 `localStorage['dutyswap.v1']` → 讀種子、寫入 `localStorage`
      - 已有有效資料 → 不呼叫 `SeedDataLoader`，signal 還原為儲存的內容
      - 內容不是合法 JSON，或 `version` 不是 1 → 改讀種子
      - 修改 `duties` 後 `reset()` → 回到種子內容並覆寫 `localStorage`
    - 只跑這三個測試檔，確認失敗原因為未實作
    - _需求：7.1、7.2、7.3、7.4、7.5、7.6_
  - [x] 8.2 實作（綠）
    - `angular.json` assets 加入 `{ "glob": "*.json", "input": "data", "output": "/data" }`
    - `core/config/app-settings.ts` 加入 `SCHEDULE_STORAGE_KEY = 'dutyswap.v1'`；`environment*.ts` 改為 `seedDataPath: 'data'`（`apiBaseUrl` 在任務 9 一併移除）
    - 實作 `seed.mapper`、`SeedDataLoader`（`HttpClient` 平行讀三個檔）、`ScheduleDataStore`（`initialize()` 以 `shareReplay` 只跑一次、`effect` 寫回 `localStorage`、`reset()`）
    - 建立 `domain/repositories/audit-log.repository.ts` 抽象類別（`add`、`watchAll`）
    - 只跑同一組測試檔，確認全部通過
    - _需求：7.1、7.2、7.3、7.4、7.5、7.6_

- [x] 9. 資料層切換：repository、store 與畫面調整
  - [x] 9.1 調整 RosterStore 測試（紅）
    - 更新 `roster.store.spec.ts`：mock `ListStaffUseCase`、`WatchMonthRosterUseCase`（用 `Subject` 控制推送）；移除 `GetDutySummaryUseCase` 與統計競態測試
    - 測試案例：
      - `load()` 成功 → `status` 為 `ready`、`weeks` 有 5 週
      - `load()` 失敗 → `status` 為 `error`、`error().userMessage` 有值
      - 目前身分 `R1-1` 時 `setOnlyMine(true)` → `effectiveStaffId` 為 `R1-1`；身分 `null` 時 `onlyMine` 仍為 `false`
      - `selectViewer('R1-1')` → `summary` 為總 N / 假日 M（用假資料算出具體值）；`watchMonthRoster` 再推送一份少一個班位的班表 → `summary` 總班數減 1
      - `selectViewer(null)` → `summary` 為 `null`
    - 建立 `watch-month-roster.use-case.ts` 最小骨架、`RosterStore` 改用新 use case（`summary` 暫時 `throw new Error('not implemented')`）
    - 只跑 `roster.store.spec.ts`，確認失敗原因為未實作
    - _需求：3.2、3.3、3.5、4.1、4.2、5.2_
  - [x] 9.2 實作（綠）與切換
    - `RosterRepository` 改為只有 `watchMonth(month)`；`StaffRepository.list()` 保留
    - 實作 `StaffRepositoryImpl`、`RosterRepositoryImpl`、`AuditLogRepositoryImpl`（見設計文件「Repository 實作」）；`app.config.ts` 綁定三個抽象類別
    - `RosterStore`：`load()` 改用 `combineLatest`；`summary` 改為 `computed`（呼叫 `calculateDutySummary`）；移除 `summaryError`、`switchMap`、`toObservable`
    - 刪除 `application/dto/`、`infrastructure/api/`、`infrastructure/repositories/dto-enum.parser.ts`、`get-duty-summary.use-case.ts`、`get-month-roster.use-case.ts`、`proxy.conf.json`；`angular.json` 移除 `proxyConfig`；`environment*.ts` 移除 `apiBaseUrl`
    - 畫面調整：`CalendarGrid` 的 `aria-label` 與假日樣式不再讀 `holidayName`、不顯示假日名稱；`DutySummaryCard` 移除「統計暫時無法取得」狀態
    - 只跑 `roster.store.spec.ts` 與 `current-user.store.spec.ts`，確認全部通過；再跑 `npx ng build` 確認可編譯
    - _需求：1.3、1.4、3.2、3.3、3.5、4.1、4.2、5.1、5.2、5.3、6.2_

- [x] 10. 最終 checkpoint
  - 依序執行並只看彙總：`npm run format:check`、`npx ng lint`、全量 `npx ng test --watch=false`、`npx ng build`（確認輸出在 `dist/apps/web/browser`，且其中有 `data/*.json`）
  - 只啟動前端（`npx ng serve`，背景程序），不啟動後端
  - 在瀏覽器（Playwright 或手動截圖）核對：
    - 12 月月曆 5 週，12/1 在星期二欄；每格有一線、二線姓名
    - 只有週六日有假日樣式；12/25 為平日樣式，沒有假日名稱
    - 檢視對象選 R1-1：7 格被標示，統計顯示總班數 7、假日班數 2
    - 檢視對象選 R1-2：統計顯示 8 / 0
    - 身分選 R1-1 並開「只看我的班」：下拉停用，結果同上；重新整理後身分仍為 R1-1
    - 瀏覽器 DevTools 的 `localStorage['dutyswap.v1']` 內有 8 位醫師、62 個班位、12 筆換班；清除後重新整理能從種子重建
    - 暫時改名 `data/roster.json` 讓它 404：顯示一般化錯誤訊息與重試按鈕；還原檔名後按重試成功
    - 視窗寬度 375px：月曆可水平捲動，姓名不被截斷
  - 停止所有背景程序，列出修改的檔案清單，並列出新增或更新的 ISSUE_FIXED 紀錄條目

- [x] 11. 身分選單修正：加入總醫師、顯示姓名內部用 id（**待辦：等目前所有 task 完成後再做，2026-12-08 追加**）
  - 依據 requirements.md 需求 2 的「待修正」區塊（條件 1'、2'、3'）；採 TDD（先 11.1 紅、再 11.2 綠）
  - 先確認 `CurrentUserStore` 與 `ViewerToolbar`／`MainLayout` 的下拉目前是否已經「顯示姓名、value 為 id」，只補缺的部分
  - [x] 11.1 撰寫測試（紅）
    - `current-user.store.spec.ts` 新增：選 `CHIEF` → `staffId` 為 `'CHIEF'` 並寫入 `sessionStorage`，重新建立 store 後仍為 `'CHIEF'`
    - `roster.store.spec.ts` 新增（需求 3.6、4.4）：身分為 `CHIEF` 並 `setOnlyMine(true)` → `effectiveStaffId` 為 `'CHIEF'`、`summary` 為姓名「總醫師（CHIEF）」、總 0、假日 0；`selectViewer('R1-1')` 時 `summary` 為該醫師統計（總 N / 假日 M）；`selectViewer(null)` 且 `onlyMine` 為 `false` → `summary` 為 `null`；不在醫師清單且非 `CHIEF` 的 id → `summary` 為 `null`
    - 選項清單：`未選擇` + 8 位醫師 + 「總醫師（CHIEF）」共 10 個；選項文字為姓名、`value` 為 id（例如 `R1-1`、`CHIEF`）
    - 只跑上述 spec 檔，確認失敗原因為未實作
  - [x] 11.2 實作（綠）
    - `core/config/app-settings.ts` 加入 `CHIEF_ID = 'CHIEF'`；`CurrentUserStore` 與下拉加入總醫師選項；`RosterStore.summary` 對 `CHIEF` 回傳 0 / 0（姓名「總醫師（CHIEF）」）；`ViewerToolbar` 的「只看我的班」對 `CHIEF` 維持可用；`DutySummaryCard` 能顯示 0 / 0
    - 只跑同一組 spec 檔，確認全部通過，再跑 `npx ng build`
    - 同步調整 `.kiro/specs/us3-swap-approval/requirements.md` 需求 1（總醫師身分已在 US-1 完成，US-3 只負責使用）與 `duty-swap-frontend-only/plan.md` Task 8 的對應描述
  - 待確認（衝突）：你要求選總醫師時統計為 0，所以我暫定「只看我的班」對總醫師維持可用；但 US-3 需求 1.3 寫的是「停用並提示總醫師沒有班位」。實作前確認採哪一種，並同步 US-3
  - 待確認：總醫師顯示名稱採你指定的「總醫師（CHIEF）」；US-3 與 plan.md 原寫「總醫師（示範）」，實作時統一為前者
