# 實作計畫：US-2 換班申請與規則

> 所有工作目錄為專案根目錄 `d:\code\AI-workshop`。
> 執行 npm / npx / ng 指令前先讀 `~/.kiro/steering/frontend/ISSUE_FIXED.md`，並依 `pwsh-npm-workaround` 規則用背景程序執行、輸出導到檔案。
> 本專案採 TDD（見 `.kiro/steering/tdd.md`）：每個 `.1` 子任務先寫測試並確認紅燈，`.2` 子任務才寫實作。不要為了讓測試通過而改預期值。
> 單一測試指令：`npx ng test --watch=false --include=<spec 檔路徑>`。紅燈與綠燈只跑受影響的測試檔；只有任務 7 才跑全量。
> **commit 流程**（`.kiro/steering/commit-flow.md`，優先於全域「不得 commit」）：
> - 每個 `.1` 紅燈確認後**暫停**：回報測試檔清單與涵蓋的驗收條件，等使用者確認，不自行進入 `.2`。
> - 使用者確認後，只 commit 該任務的測試與最小骨架（訊息 `test: <任務名稱>`）。commit 前先看 `git status`，有不認得的變更就列出來問，不用 `git add -A`。
> - `.2` 測試全過後，commit 實作（訊息 `feat: <任務名稱>`），不需再次詢問。實作步驟只依需求驗收條件，不讀測試檔內容（`impl-by-acceptance.md`）。
> - 沒有 `.1/.2` 拆分的任務（任務 5、6）在驗證可編譯後 commit（`feat: <任務名稱>`）。
> - 不 push、不 merge、不 rebase、不 reset、不 stash、不建新分支。
> **前置條件**：`us1-roster-view` 的任務 7 到 11 已完成（`ScheduleDataStore`、`Duty`、`SwapRequest`、`AuditEntry`、`AuditLogRepository`，以及總醫師身分 `CHIEF_ID` 與 `CurrentUserStore` 的支援）。
> 已知問題與解法紀錄在 `~/.kiro/steering/frontend/ISSUE_FIXED.md`；遇到新問題並解決後依 `ISSUE_FIXED` 規則寫入，完成時回報新增的條目。
> 撰寫第三方套件（Angular 的 `DestroyRef`、`takeUntilDestroyed`、`Router` 等）程式碼前，先用 Context7 查目前版本的文件。

- [ ] 1. 測試資料與連續值班偵測
  - [ ] 1.1 撰寫測試（紅）
    - 建立 `scripts/generate-seed-fixtures.mjs`：讀 `data/staff.json`、`roster.json`、`swaps_seed.json`，輸出 `src/app/testing/seed-fixtures.ts`（`SEED_STAFF`、`SEED_DUTIES`、`SEED_SWAPS`，使用 domain 型別與 enum，中文值轉成 enum，線別來自 `Line`）。腳本結尾對輸出檔執行 `prettier --write`，使其通過 `npm run format:check`（`.prettierignore` 沒排除 `src/`）。執行 `node scripts/generate-seed-fixtures.mjs`，確認輸出 8 位醫師、62 個班位、12 筆申請
    - `seed-fixtures.spec.ts`：斷言 8 位醫師、62 個班位、12 筆申請，且與 `seed.mapper` 對同一份 `data/*.json` 的結果完全一致（避免中文轉 enum 的對映漂移）。讀 JSON 的方式依專案測試環境決定（例如 `node:fs`，或在 spec 中 import JSON）。這個 spec 驗證的是測試資料，一開始就會通過，不屬於紅燈循環；紅燈只看下一個檔案
    - 建立 `domain/rules/schedule-state.entity.ts`（`ScheduleState`）、`consecutive-duty.ts` 最小骨架（`findConsecutiveDutyPairs`、`DutyPair`，方法體 `throw new Error('not implemented')`）。`evaluateSwap` 與 US-4 都用它
    - `consecutive-duty.spec.ts`：
      - 種子資料 R2-2 → 一對（12/14、12/15）；R4-1 → 一對（12/20、12/21）；R1-1 → 空
      - 自訂 12/14、12/15、12/16 三天 → 兩對
      - 自訂同一天兩個班位 → 一對，兩個日期相同
      - 其他 6 位醫師（R1-1、R1-2、R2-1、R3-1、R3-2、R4-2）→ 空（種子資料中只有 R2-2 與 R4-1 有連班）
    - 執行 `npx ng test --watch=false --include=src/app/domain/rules/consecutive-duty.spec.ts`，確認失敗原因為未實作
    - **暫停**：回報測試檔（`seed-fixtures.spec.ts`、`consecutive-duty.spec.ts`）與涵蓋的驗收條件，等使用者確認後 commit（`test: 連續值班偵測`）
    - _需求：3.7、3.8_
  - [ ] 1.2 實作（綠）
    - 實作兩個函式；domain 不得 import `@angular/*`
    - 執行同一測試指令，確認全部通過；`npm run format:check` 確認 fixtures 檔格式正確
    - commit（`feat: 連續值班偵測`）
    - _需求：3.7、3.8_

- [ ] 2. 換班規則引擎（evaluateSwap）
  - [ ] 2.1 撰寫測試（紅）
    - 建立 `domain/rules/duty-rules.constants.ts`（`MONTHLY_DUTY_LIMIT = 8`、`REASON_MAX_LENGTH = 200`）、`rule-code.vo.ts`、`rule-violation.entity.ts`、`domain/entities/swap-draft.entity.ts`（`SwapDraft` 為以 `type` 區分的 union：互換的 `dutyBackId` 為 `string`、代班為 `null`；另有 `toSwapDraft(swap: SwapRequest): SwapDraft` 骨架，方法體 `throw new Error('not implemented')`）
    - 把 `LINE_LABELS` 從 `shared/constants/labels.ts` 移到 `domain/value-objects/line.vo.ts`，原檔改為 `export { LINE_LABELS } from '../../domain/value-objects/line.vo';`，確認專案仍可編譯
    - 建立 `domain/rules/evaluate-swap.ts` 最小骨架（`throw new Error('not implemented')`）
    - `evaluate-swap.spec.ts`（`SEED_*` 資料、baseDate `'2026-12-07'`），逐項斷言 `code` 與 `dates`，訊息只斷言包含關鍵日期（如 `12/9`）或姓名。多筆違規依規則順序、同一規則內依 `dates[0]` 遞增排列（需求 3.12）：
      1. `SW02` → 空
      2. R2-2 把 D039（12/20）代班給 R1-1 → 只有 `CONSECUTIVE_DUTY`（2026-12-14、2026-12-15）；訊息含 `換班前就存在`（既有連班也擋）
      3. `SW11` → 依序 `[CROSS_LINE（2026-12-11）, CONSECUTIVE_DUTY（2026-12-11、2026-12-12，R3-1）, CONSECUTIVE_DUTY（2026-12-14、2026-12-15，R2-2）]`
      4. R1-1 的 D009 與 R1-2 的 D013 互換 → 兩筆 `PAST_DATE`，依日期遞增：（2026-12-05）、（2026-12-07）（基準日當天也不可換）
      5. R1-1 的 D009 與 R2-2 的 D039 互換 → 依序 `PAST_DATE`（2026-12-05）、`CONSECUTIVE_DUTY`（2026-12-04、2026-12-05，新造成）、`CONSECUTIVE_DUTY`（2026-12-14、2026-12-15，既有）
      6. R1-1 的 D017（12/9）與 R1-2 的 D041（12/21）互換 → 只有 `CONSECUTIVE_DUTY`（2026-12-09、2026-12-10）
      7. `SW01` → 兩筆 `CONSECUTIVE_DUTY`，依 `dates[0]` 遞增：（2026-12-09、2026-12-10）在前、（2026-12-17、2026-12-18）在後
      8. `SW10` → 只有 `DUTY_NOT_FOUND`，訊息含 `D999`
      9. R1-1 代班 D019（持有人 R1-2）給 R2-1 → 只有 `NOT_DUTY_OWNER`，`dates` 為 `['2026-12-10']`
      10. R1-1 把 D017 代班給 R2-1 → 只有 `MONTHLY_LIMIT_EXCEEDED`，訊息含 `9`
      11. `SW12` → `PAST_DATE`（2026-12-01）與 `CONSECUTIVE_DUTY`（2026-12-01、2026-12-02）
      12. 自訂小班表：接手人同一天已有另一個班位 → `CONSECUTIVE_DUTY`，兩個日期相同
      13. 呼叫前後 `state` 內容不變
      14. `toSwapDraft`：`SW01`（互換）→ `type` 為 `SWAP`、`dutyBackId` 為 `D033`；`SW03`（代班）→ `COVER`、`dutyBackId` 為 `null`
      15. R1-2 把 D013（2026-12-07，基準日當天）代班給 R1-1 → 只有 `PAST_DATE`（2026-12-07）
      16. R1-1 的 D017（12/9）與 R1-2 的 D019（12/10）互換 → 空（換完 R1-1 只有 12/10、R1-2 只有 12/9，兩人班表都沒有連班）
      17. R1-2 把 D041（12/21）代班給 R1-1 → 空
      18. R2-2 的 D029（12/15）與 R1-2 的 D033（12/17）互換 → 空（R2-2 先換掉 12/15，解除 12/14、12/15 的連班）
    - 執行 `npx ng test --watch=false --include=src/app/domain/rules/evaluate-swap.spec.ts`，確認失敗原因為未實作
    - **暫停**：回報測試檔與涵蓋的驗收條件，等使用者確認後 commit（`test: 換班規則引擎`）
    - _需求：3.1 到 3.12_
  - [ ] 2.2 實作（綠）
    - 依設計文件「evaluateSwap 的流程」與「訊息格式」實作；`toSwapDraft` 見設計文件「領域模型」
    - 執行同一測試指令，確認全部通過；再跑 `consecutive-duty.spec.ts` 確認沒壞
    - commit（`feat: 換班規則引擎`）
    - _需求：3.1 到 3.12_

- [ ] 3. 申請用例與 repository
  - [ ] 3.1 撰寫測試（紅）
    - 建立 `domain/entities/swap-id.ts`（`nextSwapId` 骨架）
    - 建立 `domain/repositories/duty.repository.ts`（`getAll`、`watchAll`）、`swap.repository.ts`（`getAll`、`watchAll`、`add`，`add` 為同步，回傳 `void`）；`staff.repository.ts` 新增 `getAll()`
    - **`AuditLogRepository.add` 改為同步**（US-1 已完成的檔案）：`domain/repositories/audit-log.repository.ts` 的 `add(entry): void`；`infrastructure/repositories/audit-log.repository.impl.ts` 的 `add` 先改成 `throw new Error('not implemented')` 骨架（原本是 `defer`，不訂閱不寫入）。用 `grep` 找出所有呼叫 `AuditLogRepository.add` 與其 spec 的地方，一併更新成同步用法（呼叫後不需要 subscribe）
    - 建立 `application/services/clock.ts`（`Clock` 抽象類別）；`core/config/app-settings.ts` 新增 `BASE_DATE`（`InjectionToken<string>`，預設 `'2026-12-07'`）
    - 建立 `application/use-cases/submit-swap.use-case.ts` 最小骨架
    - `swap-id.spec.ts`：`['SW01', 'SW12']` → `SW13`；`[]` → `SW01`
    - `submit-swap.use-case.spec.ts`（假 repository 以種子資料為內容，`add` 為同步介面；固定時鐘 2026-12-07 14:32、`BASE_DATE` 為 `'2026-12-07'`）：
      - 通過（R1-2 把 D041 代班給 R1-1，原因 `' 補休 '`）→ `ok: true`；`swapRepository.add` 被呼叫一次，內容為 `SW13`、`PENDING_TARGET`、`createdAt` 為 `2026-12-07 14:32`、`reason` 為 `補休`；`auditLogRepository.add` 被呼叫一次，內容為 `CREATE`、`actorId` 為 `R1-2`、`before` 為 `null`、`after` 為 `PENDING_TARGET`、`dutyChanges` 為空；班表不變
      - 違規（`SW01` 的內容）→ `ok: false`、`violations` 長度為 2；兩個 repository 的 `add` 都沒被呼叫
    - `AuditLogRepositoryImpl` 的 spec（沿用既有 spec 檔，沒有就新增一個小檔）：呼叫 `add(entry)` 後**不訂閱任何東西**，`watchAll()` 就能取得該筆
    - 只跑這三個測試檔，確認失敗原因為未實作
    - **暫停**：回報測試檔與涵蓋的驗收條件，等使用者確認後 commit（`test: 換班申請用例`）
    - _需求：4.1、4.2、4.3、4.4、4.5、4.7、4.8_
  - [ ] 3.2 實作（綠）
    - 實作 `nextSwapId`、`SubmitSwapUseCase`（見設計文件「申請用例」）
    - 實作 `AuditLogRepositoryImpl.add`：直接 `this.data.audit.update(...)`，移除 `defer`、`of` 的使用；`infrastructure/services/system-clock.ts`；`infrastructure/repositories/duty.repository.impl.ts`、`swap.repository.impl.ts`（`add` 同步寫入 `ScheduleDataStore.swaps`）；`staff.repository.impl.ts` 補 `getAll`；`app.config.ts` 綁定 `DutyRepository`、`SwapRepository`、`Clock`
    - 只跑同一組測試檔，加上先前受 `AuditLogRepository` 影響的 spec，確認全部通過；執行 `npx ng build` 確認可編譯
    - commit（`feat: 換班申請用例`）
    - _需求：4.1、4.2、4.3、4.4、4.5、4.8_

- [ ] 4. 申請頁狀態（StaffStore、SwapRequestStore）
  - [ ] 4.1 撰寫測試（紅）
    - 建立 `presentation/state/staff.store.ts`、`swap-request.store.ts` 最小骨架
    - `staff.store.spec.ts`：`load()` 後 `staff()` 有 8 位且 `CurrentUserStore.setKnownStaffIds` 以 8 個編號被呼叫；`nameOf('R1-1')` 回傳姓名；`nameOf('X')` 回傳 `X`
    - `swap-request.store.spec.ts`（mock `SubmitSwapUseCase`、`DutyRepository`、`StaffStore`；`CurrentUserStore` 設為 R1-1，要換出的班位為 D017）：
      - 身分為 `null` 或 `CHIEF_ID` → `phase` 為 `unavailable`、原因為 `NO_IDENTITY`
      - `init('D999')` 與 `init('D019')`（屬於 R1-2）→ `unavailable`、原因為 `DUTY_UNAVAILABLE`
      - `init('D017')` → `ready`；`targetOptions` 長度 7 且不含 R1-1
      - `setTarget('R1-2')` → `dutyBackOptions` 為 8 個班位、日期遞增；再 `setTarget('R2-1')` → `dutyBackId` 被清除
      - `canSubmit`：互換且未選對方班位為 false；選了班位但原因 `'  '` 為 false；原因 `'補休'` 為 true；切成代班後不需要班位也為 true；原因 200 字為 true、201 字為 false
      - `submit()` 成功 → `phase` 為 `submitted`、`submittedSwap` 有值；違規 → `phase` 仍為 `ready`、`violations` 長度等於回傳的筆數、`reason` 保留
    - 只跑這兩個測試檔，確認失敗原因為未實作
    - **暫停**：回報測試檔與涵蓋的驗收條件，等使用者確認後 commit（`test: 申請頁狀態`）
    - _需求：2.1 到 2.7、4.6、4.7_
  - [ ] 4.2 實作（綠）
    - 實作兩個 store（見設計文件「狀態」）；`SwapRequestStore` 以 `inject(DestroyRef)` 搭配 `takeUntilDestroyed` 取消 `watchAll()` 訂閱；身分判斷用 `CHIEF_ID`
    - 只跑同一組測試檔，確認全部通過
    - commit（`feat: 申請頁狀態`）
    - _需求：2.1 到 2.7、4.6、4.7_

- [ ] 5. 月曆入口、身分鎖定與申請頁骨架
  - 依 `tdd.md` 第 2 節，純顯示與接線不屬於 TDD 循環；元件測試為選填，延後補（見任務 6 的選填項）
  - `CalendarGridComponent`：新增 `selectableStaffId` input、`dutySelected` output；`SlotView` 新增 `dutyId`、`selectable`；可點擊班位以 `<button type="button">` 呈現，`aria-label` 為「申請換班：12月9日 一線，住院醫師R1-1（虛構）」（含姓名）、「✎」前綴、焦點樣式
  - `RosterCalendarPageComponent`：傳入 `selectableStaffId`（目前身分為 `null` 或 `CHIEF_ID` 時傳 `null`），接到 `dutySelected` 後導向 `/swap/new?dutyId=`
  - `MainLayoutComponent`：醫師清單改由 `StaffStore` 提供，`ngOnInit` 呼叫 `load()`；以 `Router` 目前網址判斷是否在 `/swap/new`，在申請頁時身分下拉 `disabled`，旁邊顯示「申請中，無法切換身分」（以 `aria-describedby` 參照），離開後恢復
  - `presentation/pages/swap-request/` 骨架：元件 `providers: [SwapRequestStore]`；`ngOnInit` 讀 `dutyId` 查詢參數（只讀一次）呼叫 `init`；`unavailable` 時顯示「請先選擇住院醫師身分」或「找不到可申請的班位」與回月曆連結；`ready` 時先顯示要換出的班位（日期、星期、線別）與「取消」連結，表單留給任務 6
  - `app.routes.ts`：`swap/new` lazy load
  - 執行 `npx ng build` 確認可編譯；在瀏覽器確認：身分 R1-1 時月曆有 7 個按鈕，點擊導向 `/swap/new?dutyId=…`，該頁身分下拉停用並有說明文字，按「取消」回月曆後恢復
  - commit（`feat: 月曆換班入口`）
  - _需求：1.1 到 1.6、2.1、2.6、2.7、2.8、2.9、5.4_

- [ ] 6. 申請頁表單、違規清單與確認區
  - 依 `tdd.md` 第 2 節，純顯示元件不屬於 TDD 循環
  - 表單：申請人（目前身分姓名，唯讀文字，不是輸入欄；`requesterId` 來自 `CurrentUserStore`，表單不提供修改）、換班類型（互換、代班，預設互換）、對象下拉（`targetOptions`）、「對方要換給我的班位」下拉（只有互換時顯示，`dutyBackOptions`）、原因文字欄（`maxlength="200"`，顯示字數「n / 200」，必填標示）；所有欄位有 `<label>`；送出按鈕依 `canSubmit` 停用
  - 違規清單：`role="alert"`，每筆顯示規則名稱、說明文字、日期，以文字呈現（不只靠顏色或圖示）；送出後焦點移到違規清單或確認訊息
  - 確認區：送出成功後整個表單換成「已送出申請 SW13，目前狀態：待對方同意」與「回月曆」連結，不能再重複送出
  - 全部功能可只用鍵盤完成
  - 執行 `npx ng build` 確認可編譯
  - commit（`feat: 換班申請頁`）
  - _需求：2.1 到 2.5、2.8、3.10、3.12、4.6、4.7、5.1 到 5.3_

  - [ ]* 6.1 撰寫元件測試（選填，延後補）
    - `CalendarGridComponent`：`selectableStaffId='R1-1'` 時可點擊按鈕數為 7；`null` 時為 0；按鈕的 `aria-label` 含姓名
    - `MainLayoutComponent`：網址為 `/swap/new` 時身分下拉為 disabled，其他路徑為可用
    - 申請頁：互換時顯示對方班位選單，代班時隱藏
    - _需求：1.1、1.2、1.4、2.3、2.9_

  - [ ]* 6.2 撰寫 Playwright E2E（選填，延後補）
    - 依 `playwright-e2e` steering；情境：身分 R1-2 → 點 12/21 一線 → 代班給 R1-1、原因「補休」→ 顯示 `SW13` 待對方同意；身分 R2-2 → 點 12/20 一線 → 代班給 R1-1 → 顯示連續值班 12/14、12/15；身分 R1-1 → 點 12/9 一線 → 互換 R1-2 的 12/7 → 顯示過去日期 12/7 與連續值班 12/9、12/10
    - _需求：3、4_

- [ ] 7. 最終 checkpoint
  - 依序執行並只看彙總：`npm run format:check`、`npx ng lint`、全量 `npx ng test --watch=false`、`npx ng build`
  - 只啟動前端（`npx ng serve`，背景程序），在瀏覽器（Playwright 或手動截圖）核對。申請頁開著時身分下拉被鎖定，所以換身分前先按「取消」或「回月曆」：
    - 身分 R1-1：月曆上只有 7 個自己的班位是按鈕；身分「未選擇」或「總醫師（CHIEF）」時沒有按鈕；用 Tab 與 Enter 可以進入申請頁；按鈕的可及名稱含姓名
    - 進入申請頁後身分下拉為 disabled，旁邊有「申請中，無法切換身分」；按「取消」回月曆後下拉恢復可用
    - 身分 R1-2，點 12/21 一線，代班給 R1-1、原因「補休」：顯示 `SW13` 與「待對方同意」；`localStorage['dutyswap.v1']` 的 `swaps` 多一筆、`audit` 多一筆 `CREATE`（確認異動紀錄真的寫入，這是 repository 改同步要防的問題）；月曆上 12/21 仍是 R1-2（班表未變）；重新整理後仍在
    - 身分 R2-2，點 12/20 一線，代班給 R1-1：顯示連續值班 12/14、12/15 與「換班前就存在，請先換掉其中一班」，沒有建立申請；改點 12/15 一線，與 R1-2 的 12/17 一線互換、原因「補休」：成功建立申請（解除連班後可送出）
    - 身分 R1-1，點 12/9 一線，互換 R1-2 的 12/7 班位：一次顯示「過去日期」12/7 與「連續值班」12/9、12/10，沒有建立申請，表單內容保留；把對方班位改成 R1-2 的 12/10 一線（D019）後重送：成功建立下一個編號的申請（前面已建立 `SW13` 時為 `SW14`）
    - 原因輸入超過 200 字：無法輸入更多，字數顯示 200 / 200
    - 身分 R1-1，點 12/5 一線，代班給任何人：顯示過去日期 12/5；身分 R1-2，點 12/7 一線（基準日當天），代班給任何人：也顯示過去日期 12/7
    - 身分 R1-2 或 R2-1：直接開 `/swap/new?dutyId=D017`（不屬於自己）→ 顯示「找不到可申請的班位」；直接開 `/swap/new` 時身分下拉仍有醫師清單（且因在申請頁而停用）
    - 規則通過時班表不變；全部違規一次列出
  - 若核對時修正了程式，依 commit-flow 另外 commit
  - 停止所有背景程序，列出修改的檔案清單，並列出新增或更新的 ISSUE_FIXED 紀錄條目
