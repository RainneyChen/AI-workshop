# 實作計畫：US-2 換班申請與規則

> 所有工作目錄為專案根目錄 `d:\code\AI-workshop`。不要執行 git commit。
> 執行 npm / npx / ng 指令前先讀 `~/.kiro/steering/frontend/ISSUE_FIXED.md`，並依 `pwsh-npm-workaround` 規則用背景程序執行、輸出導到檔案。
> 本專案採 TDD（見 `.kiro/steering/tdd.md`）：每個 `.1` 子任務先寫測試並確認紅燈，`.2` 子任務才寫實作。不要為了讓測試通過而改預期值。
> 單一測試指令：`npx ng test --watch=false --include=<spec 檔路徑>`。紅燈與綠燈只跑受影響的測試檔；只有任務 6 才跑全量。
> **前置條件**：`us1-roster-view` 的任務 7 到 10 已完成（`ScheduleDataStore`、`Duty`、`SwapRequest`、`AuditEntry`、`AuditLogRepository` 已存在）。
> 已知問題與解法紀錄在 `~/.kiro/steering/frontend/ISSUE_FIXED.md`；遇到新問題並解決後依 `ISSUE_FIXED` 規則寫入，完成時回報新增的條目。

- [ ] 1. 測試資料與連續值班偵測
  - [ ] 1.1 撰寫測試（紅）
    - 建立 `scripts/generate-seed-fixtures.mjs`：讀 `data/staff.json`、`roster.json`、`swaps_seed.json`，輸出 `src/app/testing/seed-fixtures.ts`（`SEED_STAFF`、`SEED_DUTIES`、`SEED_SWAPS`，使用 domain 型別與 enum，中文值轉成 enum，線別來自 `Line`）。執行 `node scripts/generate-seed-fixtures.mjs`，確認輸出 8 位醫師、62 個班位、12 筆申請
    - 建立 `domain/rules/schedule-state.entity.ts`（`ScheduleState`）、`consecutive-duty.ts` 最小骨架（`findConflictingDuties`、`findConsecutiveDutyPairs`、`DutyPair`，方法體 `throw new Error('not implemented')`）
    - `consecutive-duty.spec.ts`：
      - 種子資料 R2-2 → 一對（12/14、12/15）；R4-1 → 一對（12/20、12/21）；R1-1 → 空
      - 自訂 12/14、12/15、12/16 三天 → 兩對
      - 自訂同一天兩個班位 → 一對，兩個日期相同
      - `findConflictingDuties`：以 R1-2 的 D019（12/10）對其他班位 → 回傳空；以 12/9 的新班位對 R1-2 → 回傳 D019
    - 執行 `npx ng test --watch=false --include=src/app/domain/rules/consecutive-duty.spec.ts`，確認失敗原因為未實作
    - _需求：3.7、3.8_
  - [ ] 1.2 實作（綠）
    - 實作兩個函式；domain 不得 import `@angular/*`
    - 執行同一測試指令，確認全部通過
    - _需求：3.7、3.8_

- [ ] 2. 換班規則引擎（evaluateSwap）
  - [ ] 2.1 撰寫測試（紅）
    - 建立 `domain/rules/duty-rules.constants.ts`（`MONTHLY_DUTY_LIMIT = 8`）、`rule-code.vo.ts`、`rule-violation.entity.ts`、`domain/entities/swap-draft.entity.ts`
    - 把 `LINE_LABELS` 從 `shared/constants/labels.ts` 移到 `domain/value-objects/line.vo.ts`，原檔改為 `export { LINE_LABELS } from '../../domain/value-objects/line.vo';`，確認專案仍可編譯
    - 建立 `domain/rules/evaluate-swap.ts` 最小骨架（`throw new Error('not implemented')`）
    - `evaluate-swap.spec.ts`（`SEED_*` 資料、baseDate `'2026-12-07'`），逐項斷言 `code` 與 `dates`，訊息只斷言包含關鍵日期（如 `12/9`）或姓名：
      1. `SW02` → 空
      2. R2-2 把 D039（12/20）代班給 R1-1 → 空（既有連續值班不擋）
      3. `SW11` → `[CROSS_LINE（2026-12-11）, CONSECUTIVE_DUTY（2026-12-11、2026-12-12）]`
      4. R1-1 的 D009 與 R1-2 的 D013 互換 → 只有 `PAST_DATE`（2026-12-05）
      5. R1-1 的 D009 與 R2-2 的 D039 互換 → `PAST_DATE`（2026-12-05）與 `CONSECUTIVE_DUTY`（2026-12-04、2026-12-05）
      6. R1-1 的 D017 與 R1-2 的 D013 互換 → 只有 `CONSECUTIVE_DUTY`（2026-12-09、2026-12-10）
      7. `SW01` → 兩筆 `CONSECUTIVE_DUTY`：（2026-12-17、2026-12-18）與（2026-12-09、2026-12-10）
      8. `SW10` → 只有 `DUTY_NOT_FOUND`，訊息含 `D999`
      9. R1-1 代班 D019（持有人 R1-2）給 R2-1 → 只有 `NOT_DUTY_OWNER`，`dates` 為 `['2026-12-10']`
      10. R1-1 把 D017 代班給 R2-1 → 只有 `MONTHLY_LIMIT_EXCEEDED`，訊息含 `9`
      11. `SW12` → `PAST_DATE`（2026-12-01）與 `CONSECUTIVE_DUTY`（2026-12-01、2026-12-02）
      12. 自訂小班表：接手人同一天已有另一個班位 → `CONSECUTIVE_DUTY`，兩個日期相同
      13. 呼叫前後 `state` 內容不變
    - 執行 `npx ng test --watch=false --include=src/app/domain/rules/evaluate-swap.spec.ts`，確認失敗原因為未實作
    - _需求：3.1 到 3.11_
  - [ ] 2.2 實作（綠）
    - 依設計文件「evaluateSwap 的流程」與「訊息格式」實作
    - 執行同一測試指令，確認全部通過；再跑 `consecutive-duty.spec.ts` 確認沒壞
    - _需求：3.1 到 3.11_

- [ ] 3. 申請用例與 repository
  - [ ] 3.1 撰寫測試（紅）
    - 建立 `domain/entities/swap-id.ts`（`nextSwapId` 骨架）
    - 建立 `domain/repositories/duty.repository.ts`（`getAll`、`watchAll`）、`swap.repository.ts`（`getAll`、`watchAll`、`add`）；`staff.repository.ts` 新增 `getAll()`
    - 建立 `application/services/clock.ts`（`Clock` 抽象類別）；`core/config/app-settings.ts` 新增 `BASE_DATE`（`InjectionToken<string>`，預設 `'2026-12-07'`）
    - 建立 `application/use-cases/submit-swap.use-case.ts` 最小骨架
    - `swap-id.spec.ts`：`['SW01', 'SW12']` → `SW13`；`[]` → `SW01`
    - `submit-swap.use-case.spec.ts`（假 repository 以種子資料為內容、固定時鐘 2026-12-07 14:32、`BASE_DATE` 為 `'2026-12-07'`）：
      - 通過（R2-2 把 D039 代班給 R1-1，原因 `' 補休 '`）→ `ok: true`；`swapRepository.add` 被呼叫一次，內容為 `SW13`、`PENDING_TARGET`、`createdAt` 為 `2026-12-07 14:32`、`reason` 為 `補休`；`auditLogRepository.add` 被呼叫一次，內容為 `CREATE`、`actorId` 為 `R2-2`、`before` 為 `null`、`after` 為 `PENDING_TARGET`、`dutyChanges` 為空；班表不變
      - 違規（`SW01` 的內容）→ `ok: false`、`violations` 長度為 2；兩個 repository 的 `add` 都沒被呼叫
    - 只跑這兩個測試檔，確認失敗原因為未實作
    - _需求：4.1、4.2、4.3、4.4、4.5、4.7_
  - [ ] 3.2 實作（綠）
    - 實作 `nextSwapId`、`SubmitSwapUseCase`（見設計文件「申請用例」）
    - 實作 `infrastructure/services/system-clock.ts`；`infrastructure/repositories/duty.repository.impl.ts`、`swap.repository.impl.ts`；`staff.repository.impl.ts` 補 `getAll`；`app.config.ts` 綁定 `DutyRepository`、`SwapRepository`、`Clock`
    - 只跑同一組測試檔，確認全部通過；執行 `npx ng build` 確認可編譯
    - _需求：4.1、4.2、4.3、4.4、4.5、4.8_

- [ ] 4. 申請頁狀態（StaffStore、SwapRequestStore）
  - [ ] 4.1 撰寫測試（紅）
    - 建立 `presentation/state/staff.store.ts`、`swap-request.store.ts` 最小骨架
    - `staff.store.spec.ts`：`load()` 後 `staff()` 有 8 位且 `CurrentUserStore.setKnownStaffIds` 以 8 個編號被呼叫；`nameOf('R1-1')` 回傳姓名；`nameOf('X')` 回傳 `X`
    - `swap-request.store.spec.ts`（mock `SubmitSwapUseCase`、`DutyRepository`、`StaffStore`；`CurrentUserStore` 設為 R1-1，要換出的班位為 D017）：
      - 身分為 `null` → `phase` 為 `unavailable`、原因為 `NO_IDENTITY`
      - `init('D999')` 與 `init('D019')`（屬於 R1-2）→ `unavailable`、原因為 `DUTY_UNAVAILABLE`
      - `init('D017')` → `ready`；`targetOptions` 長度 7 且不含 R1-1
      - `setTarget('R1-2')` → `dutyBackOptions` 為 8 個班位、日期遞增；再 `setTarget('R2-1')` → `dutyBackId` 被清除
      - `canSubmit`：互換且未選對方班位為 false；選了班位但原因 `'  '` 為 false；原因 `'補休'` 為 true；切成代班後不需要班位也為 true
      - `submit()` 成功 → `phase` 為 `submitted`、`submittedSwap` 有值；違規 → `phase` 仍為 `ready`、`violations` 長度等於回傳的筆數、`reason` 保留
    - 只跑這兩個測試檔，確認失敗原因為未實作
    - _需求：2.1 到 2.7、4.6、4.7_
  - [ ] 4.2 實作（綠）
    - 實作兩個 store（見設計文件「狀態」）
    - 只跑同一組測試檔，確認全部通過
    - _需求：2.1 到 2.7、4.6、4.7_

- [ ] 5. 畫面：月曆入口、申請頁、路由
  - 依 `tdd.md` 第 2 節，純顯示元件不屬於 TDD 循環；元件測試為選填，延後補
  - `CalendarGridComponent`：新增 `selectableStaffId` input、`dutySelected` output；`SlotView` 新增 `dutyId`、`selectable`；可點擊班位以 `<button>` 呈現，`aria-label`、「✎」前綴、焦點樣式
  - `RosterCalendarPageComponent`：傳入 `selectableStaffId`（目前身分為 `null` 時傳 `null`），接到 `dutySelected` 後導向 `/swap/new?dutyId=`
  - `MainLayoutComponent`：醫師清單改由 `StaffStore` 提供，`ngOnInit` 呼叫 `load()`
  - `presentation/pages/swap-request/`：表單（類型、對象、對方班位、原因）、違規清單（`role="alert"`）、確認區；元件 `providers: [SwapRequestStore]`；`ngOnInit` 讀 `dutyId` 查詢參數呼叫 `init`；送出後焦點移到違規清單或確認訊息
  - `app.routes.ts`：`swap/new` lazy load
  - 執行 `npx ng build` 確認可編譯
  - _需求：1.1 到 1.6、2.1 到 2.8、3.10、4.6、5.1 到 5.3_

  - [ ]* 5.1 撰寫元件測試（選填，延後補）
    - `CalendarGridComponent`：`selectableStaffId='R1-1'` 時可點擊按鈕數為 7；`null` 時為 0
    - 申請頁：互換時顯示對方班位選單，代班時隱藏
    - _需求：1.1、1.2、2.3_

  - [ ]* 5.2 撰寫 Playwright E2E（選填，延後補）
    - 依 `playwright-e2e` steering；情境：身分 R2-2 → 點 12/20 一線 → 代班給 R1-1、原因「補休」→ 顯示 `SW13` 待對方同意；身分 R1-1 → 點 12/9 一線 → 互換 R1-2 的 12/7 → 顯示連續值班與 12/9、12/10
    - _需求：3、4_

- [ ] 6. 最終 checkpoint
  - 依序執行並只看彙總：`npm run format:check`、`npx ng lint`、全量 `npx ng test --watch=false`、`npx ng build`
  - 只啟動前端（`npx ng serve`，背景程序），在瀏覽器（Playwright 或手動截圖）核對：
    - 身分 R1-1：月曆上只有 7 個自己的班位是按鈕；身分「未選擇」時沒有按鈕；用 Tab 與 Enter 可以進入申請頁
    - 身分 R2-2，點 12/20 一線，代班給 R1-1、原因「補休」：顯示 `SW13` 與「待對方同意」；`localStorage['dutyswap.v1']` 的 `swaps` 多一筆、`audit` 多一筆 `CREATE`；月曆上 12/20 仍是 R2-2（班表未變）；重新整理後仍在
    - 身分 R1-1，點 12/9 一線，互換 R1-2 的 12/7 班位：顯示「連續值班」與 12/9、12/10，沒有建立申請，表單內容保留；把對方班位改成 R1-2 的 12/10 一線（D019）後重送：成功建立下一個編號的申請
    - 身分 R1-1，點 12/5 一線，代班給任何人：顯示過去日期 12/5
    - 身分 R1-2 或 R2-1：直接開 `/swap/new?dutyId=D017`（不屬於自己）→ 顯示「找不到可申請的班位」；直接開 `/swap/new` 時身分下拉仍有醫師清單
    - 規則通過時班表不變；全部違規一次列出
  - 停止所有背景程序，列出修改的檔案清單，並列出新增或更新的 ISSUE_FIXED 紀錄條目
