# 實作計畫：US-3 同意與核准狀態機

> 所有工作目錄為專案根目錄 `d:\code\AI-workshop`。
> **commit 流程**（`.kiro/steering/commit-flow.md`，優先於全域「不得 commit」）：每個 `.1` 紅燈確認後暫停，回報測試檔清單與涵蓋的驗收條件，等使用者確認；確認後只 commit 該任務的測試與最小骨架（`test: <任務名稱>`）。`.2` 測試全過後 commit 實作（`feat: <任務名稱>`），不需再次詢問；實作只依需求驗收條件，不讀測試檔內容（`impl-by-acceptance.md`）。commit 前先看 `git status`，不用 `git add -A`。沒有 `.1/.2` 拆分的畫面任務在驗證可編譯後 commit（`feat: <任務名稱>`）。不 push、不 merge、不 rebase、不建新分支。
> 執行 npm / npx / ng 指令前先讀 `~/.kiro/steering/frontend/ISSUE_FIXED.md`，並依 `pwsh-npm-workaround` 規則用背景程序執行、輸出導到檔案。
> 本專案採 TDD（見 `.kiro/steering/tdd.md`）：每個 `.1` 子任務先寫測試並確認紅燈，`.2` 子任務才寫實作。不要為了讓測試通過而改預期值。
> 單一測試指令：`npx ng test --watch=false --include=<spec 檔路徑>`。紅燈與綠燈只跑受影響的測試檔；只有任務 6 才跑全量。
> **前置條件**：`us2-swap-request` 已完成（`evaluateSwap`、`SwapRepository`、`DutyRepository`、`SubmitSwapUseCase`、`StaffStore`、`testing/seed-fixtures.ts` 已存在）。
> 遇到新問題並解決後依 `ISSUE_FIXED` 規則寫入對應檔案，完成時回報新增的條目。

- [ ] 1. 狀態機與班表套用（純函式）
  - [ ] 1.1 撰寫測試（紅）
    - 建立 `domain/value-objects/chief.vo.ts`（`CHIEF_ID`、`CHIEF_NAME`；US-1 任務 11 已把兩者定義在 `core/config/app-settings.ts`，這裡把定義移到 domain，並讓 `app-settings.ts` 改為重新匯出）、`domain/swap/swap-action.vo.ts`
    - 建立最小骨架（`throw new Error('not implemented')`）：`domain/swap/swap-state-machine.ts`（`TransitionError`、`transition`、`availableActions`）、`domain/swap/apply-swap.ts`
    - `swap-state-machine.spec.ts`（種子 `SW02`、`SW03`、`SW07` 為基礎，必要時改狀態）：
      - 六條合法路徑：R2-1 同意 → `PENDING_CHIEF`；R2-1 拒絕 → `REJECTED`；R1-2 撤回 → `WITHDRAWN`；`CHIEF` 核准 → `APPROVED`；`CHIEF` 拒絕 → `REJECTED`；R2-2 撤回 `SW03` → `WITHDRAWN`
      - `NOT_ALLOWED_ACTOR`：R1-2（申請人）同意 `SW02`；`CHIEF` 同意 `SW02`；R2-1（對象）撤回 `SW02`；R2-1 核准 `SW03`；R2-1 拒絕 `SW03`
      - `INVALID_STATE`：`CHIEF` 核准 `SW02`（待對方同意）；R2-1 同意 `SW03`（待總醫師核准）；R1-2 撤回 `SW07`（已核准）；對已拒絕與已撤回的申請撤回；對終態且操作者不符（R1-1 撤回 `SW07`）仍為 `INVALID_STATE`
      - `availableActions`：`SW02`：R2-1 → [同意, 拒絕]、R1-2 → [撤回]、`CHIEF` → []、R1-1 → []、`null` → []；`SW03`：`CHIEF` → [核准, 拒絕]、R2-2 → [撤回]、R2-1 → []；`SW07`：R1-2、R2-2、`CHIEF` 皆 []
    - `apply-swap.spec.ts`：互換 `SW02` → D019 持有人 R2-1、D037 持有人 R1-2、其餘班位不變（共 62 筆），`changes` 兩筆（D019：R1-2 → R2-1、D037：R2-1 → R1-2）；代班（R2-2 的 D039 給 R1-1）→ 只有 D039 變 R1-1，`changes` 一筆；輸入陣列與其元素未被修改
    - 只跑這兩個測試檔，確認失敗原因為未實作
    - **暫停**：回報測試檔與涵蓋的驗收條件，等使用者確認後 commit（`test: 狀態機與班表套用`）
    - _需求：7.1、7.2、7.3、7.5、5.1、5.2_
  - [ ] 1.2 實作（綠）
    - 依設計文件「轉換表」以一張資料表實作 `transition` 與 `availableActions`；實作 `applySwap`
    - domain 不得 import `@angular/*`
    - 只跑同一組測試檔，確認全部通過
    - commit（`feat: 狀態機與班表套用`）
    - _需求：7.1、7.2、7.3、7.5、5.1、5.2_

- [ ] 2. 總醫師身分（CurrentUserStore 新增 residentId、isChief）
  - 總醫師身分選單、`CHIEF` 永遠有效、「只看我的班」對總醫師維持可用（統計 0 / 0）已在 US-1 任務 11 完成，本任務不再處理，也不改 `RosterStore` 與 `ViewerToolbarComponent`
  - [ ] 2.1 調整測試（紅）
    - `current-user.store.spec.ts` 新增：`set('CHIEF')` 後 `residentId()` 為 `null`、`isChief()` 為真；`set('R1-1')` 時 `residentId()` 為 `R1-1`、`isChief()` 為假；既有案例（含 `CHIEF` 在 `setKnownStaffIds` 後仍有效）不變
    - `swap-request.store.spec.ts` 新增：身分為 `CHIEF` → `unavailable`、原因 `NO_IDENTITY`
    - 在 `CurrentUserStore` 加入 `residentId`、`isChief` 的最小骨架（`throw new Error('not implemented')` 或回傳錯誤值），讓測試可編譯
    - 只跑這兩個測試檔，確認新增案例因未實作而失敗、既有案例仍通過
    - **暫停**：回報測試檔與涵蓋的驗收條件，等使用者確認後 commit（`test: 總醫師身分判斷`）
    - _需求：1.2、1.3、1.4_
  - [ ] 2.2 實作（綠）
    - `CurrentUserStore`：實作 `residentId`、`isChief`
    - `RosterCalendarPageComponent`（`selectableStaffId`）、`SwapRequestStore`（身分檢查）改讀 `residentId`
    - 只跑同一組兩個測試檔，確認全部通過；再跑 `npx ng build`
    - commit（`feat: 總醫師身分判斷`）
    - _需求：1.2、1.3、1.4_

- [ ] 3. 處理動作的用例與 repository
  - [ ] 3.1 撰寫測試（紅）
    - `domain/repositories/swap.repository.ts` 新增 `getById`、`update`；`duty.repository.ts` 新增 `update`（都是同步介面，與 US-2 的 `add` 一致，回傳 `void`；`AuditLogRepository.add` 已由 US-2 任務 3 改為同步）
    - 建立 `application/services/timestamp.ts`（`nowText(clock, baseDate)` 骨架）、`application/use-cases/process-swap-action.use-case.ts` 最小骨架（`ProcessSwapResult` 型別、`execute`）
    - `timestamp.spec.ts`：時鐘 `2026-12-07 14:05`（本地時間）→ `'2026-12-07 14:05'`；個位數時分補零（`09:03`）
    - `process-swap-action.use-case.spec.ts`（假 repository＋種子資料、固定時鐘 2026-12-07 15:00）：
      1. R2-1 同意 `SW02` → `ok`、狀態 `PENDING_CHIEF`；異動一筆 `AGREE`（`actorId` 為 `R2-1`、`before` 為 `PENDING_TARGET`、`after` 為 `PENDING_CHIEF`、`at` 為 `2026-12-07 15:00`、`dutyChanges` 為空）；班表不變
      2. `SW02` 改成 `PENDING_CHIEF` 後 `CHIEF` 核准 → `ok`；D019 持有人 R2-1、D037 持有人 R1-2；申請 `APPROVED`；異動 `APPROVE` 含兩筆 `dutyChanges`
      3. `SW01` 改成 `PENDING_CHIEF` 後 `CHIEF` 核准 → `kind: 'RULES'`、兩筆 `CONSECUTIVE_DUTY`；班表、申請、異動都沒變
      4. R1-1 對 `SW02` 同意 → `TRANSITION`／`NOT_ALLOWED_ACTOR`，沒有任何寫入
      5. `CHIEF` 對 `PENDING_TARGET` 的 `SW02` 核准 → `TRANSITION`／`INVALID_STATE`
      6. R1-2 撤回 `SW02` → `WITHDRAWN`、異動 `WITHDRAW`、班表不變
      7. 對象拒絕（R2-1，`SW02`）與總醫師拒絕（`SW03`）→ `REJECTED`、異動 `REJECT`
      8. `SW99` → `NOT_FOUND`
      9. 自訂小班表：兩筆待總醫師核准的申請搶同一個班位，前一筆核准後，後一筆核准 → `RULES`，違規為 `NOT_DUTY_OWNER`，狀態維持
    - 只跑這兩個測試檔，確認失敗原因為未實作
    - **暫停**：回報測試檔與涵蓋的驗收條件，等使用者確認後 commit（`test: 處理動作用例`）
    - _需求：3.2、3.3、3.4、4.2、4.3、4.4、4.5、4.6、5.1、5.2、5.3、6.2、6.3、7.2、8.1、8.2、8.3_
  - [ ] 3.2 實作（綠）
    - 實作 `nowText`、`ProcessSwapActionUseCase`（見設計文件「用例」）；核准時重新檢查以 `evaluateSwap(state, toSwapDraft(swap), BASE_DATE)` 呼叫（`toSwapDraft` 由 US-2 的 `swap-draft.entity.ts` 提供）；`SubmitSwapUseCase` 改用 `nowText`
    - `infrastructure/repositories/swap.repository.impl.ts`、`duty.repository.impl.ts` 補 `getById`、`update`（同步寫入 `ScheduleDataStore`）
    - 只跑同一組測試檔與 `submit-swap.use-case.spec.ts`，確認全部通過
    - commit（`feat: 處理動作用例`）
    - _需求：同 3.1_

- [ ] 4. 換班清單狀態（SwapListStore）
  - [ ] 4.1 撰寫測試（紅）
    - 建立 `presentation/state/swap-list-item.ts`（`SwapListItem`、`toSwapListItem` 骨架）、`swap-list.store.ts` 最小骨架；`shared/constants/labels.ts` 新增 `SWAP_TYPE_LABELS`、`SWAP_STATUS_LABELS`、`SWAP_ACTION_LABELS`
    - `swap-list.store.spec.ts`（mock `ProcessSwapActionUseCase`、repository，種子資料）：
      - 排序：前三筆依序 `SW11`、`SW10`、`SW12`，最後一筆 `SW06`；自訂兩筆 `createdAt` 相同的 `SW20`、`SW21` → `SW21` 在前
      - 篩選 `PENDING_CHIEF` → `SW03`、`SW04`、`SW09`；`setFilter(null)` → 12 筆
      - `SW10` 的 `dutyText` 為「班號 D999 不存在」；`SW02` 的 `dutyText` 為「12/10（四）一線」、`dutyBackText` 為「12/19（六）一線」；代班的 `dutyBackText` 為 `null`
      - 身分 `CHIEF`：`SW03` 的 `actions` 為 [核准, 拒絕]；身分 R2-1：`SW02` 的 `actions` 為 [同意, 拒絕]；身分 `null`：所有 `actions` 皆空，`identityReady()` 為 false
      - `perform` 成功 → `feedback.kind` 為 `SUCCESS`；`RULES`（兩筆違規）→ `ERROR`、標題「無法核准，狀態維持待總醫師核准」、`violations` 長度 2；`TRANSITION`／`NOT_ALLOWED_ACTOR` → 標題「目前身分不能執行這個操作」；換篩選後 `feedback` 為 `null`
    - 只跑 `swap-list.store.spec.ts`，確認失敗原因為未實作
    - **暫停**：回報測試檔與涵蓋的驗收條件，等使用者確認後 commit（`test: 換班清單狀態`）
    - _需求：2.2 到 2.6、3.1、4.1、4.5、7.4、7.5_
  - [ ] 4.2 實作（綠）
    - 實作 `toSwapListItem`、`SwapListStore`（見設計文件「狀態」）
    - 只跑同一測試檔，確認全部通過
    - commit（`feat: 換班清單狀態`）
    - _需求：2.2 到 2.6、3.1、4.1、4.5、7.4、7.5_

- [ ] 5. 畫面：導覽列、身分下拉、換班清單頁
  - 依 `tdd.md` 第 2 節，純顯示元件不屬於 TDD 循環；元件測試為選填，延後補
  - `MainLayoutComponent`：新增導覽列（班表、換班清單，`routerLink`、`routerLinkActive`、`aria-current="page"`）；身分下拉已由 US-1 的 `buildIdentityOptions` 提供「總醫師（CHIEF）」（值為 `CHIEF_ID`），本任務不再異動
  - `StaffStore.nameOf`：`CHIEF_ID` 回傳 `CHIEF_NAME`
  - `presentation/pages/swap-list/`：狀態篩選、`<table>`、操作按鈕（`aria-label` 如「核准 SW02」）、`feedback` 區（`role="alert"`，列出違規說明與日期）、未選身分提示、無資料提示
  - `app.routes.ts`：`swaps` lazy load
  - US-2 申請成功後的確認區加上「查看換班清單」連結
  - 執行 `npx ng build` 確認可編譯
  - commit（`feat: 換班清單頁`）
  - _需求：1.1、2.1 到 2.6、3.1、4.1、4.5、6.1、7.4、9.1 到 9.4_

  - [ ]* 5.1 撰寫元件測試（選填，延後補）
    - 清單頁：身分 R2-1 時 `SW02` 列有「同意」「拒絕」；身分 `CHIEF` 時無
    - _需求：3.1、7.5_

  - [ ]* 5.2 撰寫 Playwright E2E（選填，延後補）
    - 依 `playwright-e2e` steering；情境見任務 6 的瀏覽器核對 1 與 2
    - _需求：3、4、5_

- [ ] 6. 最終 checkpoint
  - 依序執行並只看彙總：`npm run format:check`、`npx ng lint`、全量 `npx ng test --watch=false`、`npx ng build`
  - 只啟動前端（`npx ng serve`，背景程序），先清除 `localStorage['dutyswap.v1']` 重新載入，在瀏覽器核對（申請頁開啟時身分下拉被鎖定，見 US-2 需求 2.9；切換身分前先按「取消」或「回月曆」離開申請頁）：
    1. **完整流程 `SW02`**：身分 R2-1 → `/swaps`，`SW02` 有「同意」「拒絕」→ 按同意，狀態變待總醫師核准 → 切換身分「總醫師（CHIEF）」→ 按核准 → 顯示成功；回月曆：12/10 一線變 R2-1、12/19 一線變 R1-2（無需重新整理）；重新整理後仍保留。`localStorage` 的 `audit` 有 `AGREE`、`APPROVE` 兩筆，`APPROVE` 含兩筆 `dutyChanges`
    2. **核准失敗 `SW01`**（在步驟 1 之後做）：身分 R1-2 同意 `SW01` → 身分總醫師按核准 → 顯示「無法核准」與一條連續值班說明（R1-1 的 12/17、12/18）；狀態仍為待總醫師核准；班表與 `audit` 沒有新增；改按拒絕 → 已拒絕。註：步驟 1 已讓 R1-2 不再持有 12/10 的班，所以 R1-2 的 12/9、12/10 那一條不會出現；若在步驟 1 之前（全新種子資料）操作，則會顯示兩條（12/17、12/18 與 12/9、12/10）
    3. **權限**：身分 R1-1 看 `SW02` 沒有任何按鈕；身分「未選擇」時整頁沒有按鈕並顯示提示；身分總醫師看 `SW01`（待對方同意）沒有核准按鈕；終態（`SW05`、`SW06`、`SW07`、`SW08`）沒有按鈕
    4. **撤回**：身分 R1-2（`SW12` 的申請人）撤回 `SW12` → 已撤回
    5. **總醫師身分**：月曆沒有可點擊班位；「只看我的班」仍可使用，開啟後統計顯示 0 / 0、月曆不標示；重新整理後身分仍為總醫師；直接開 `/swaps` 時身分下拉有完整清單
    6. **`SW10`**：該列顯示「班號 D999 不存在」，頁面沒有錯誤；對象 R1-1 同意後總醫師核准 → 顯示「班號 D999 不存在」的違規，狀態維持
    7. 清單頁篩選「待總醫師核准」只列出該狀態的申請：在以上流程都做完後，應為 `SW03`、`SW04`、`SW09` 與步驟 6 已同意的 `SW10`
  - 若核對時修正了程式，依 commit-flow 另外 commit
  - 停止所有背景程序，列出修改的檔案清單，並列出新增或更新的 ISSUE_FIXED 紀錄條目
