# 實作計畫:值班換班系統(純前端,US-1 收尾 + US-2~US-6)

> 狀態:9 項假設已確認(第 9 項已更正),各 US 的 requirements / design / tasks 已拆出,見下表。實作時以各 US 的 spec 為準,本檔保留整體脈絡。

## Spec 對照

| 範圍 | Spec 資料夾 | 對應本計畫 |
|---|---|---|
| US-1 收尾(純前端資料層) | `us1-roster-view/` | Task 1 到 3 |
| US-2 換班申請與規則 | `us2-swap-request/` | Task 4 到 6 |
| US-3 同意與核准狀態機 | `us3-swap-approval/` | Task 7 到 9(Agree/Reject/Withdraw/Approve 合併為一個 `ProcessSwapActionUseCase`) |
| US-4 值班統計 | `us4-duty-statistics/` | Task 10、11 |
| US-5 異動紀錄與匯出 | `us5-audit-and-export/` | Task 12 |
| US-6 資料一致性檢查 | `us6-consistency-check/` | Task 13、14 |
| 暫緩(後端) | `us1-roster-view-backend-deferred/` | 不實作 |

依賴順序:US-1 → US-2 → US-3 → (US-4、US-5、US-6 互不依賴,各自只依賴 US-1 到 US-3)。「重設示範資料」按鈕與 `design.md` 的差異說明(本計畫 Task 15)在 US-1 的最終 checkpoint 之後、全部 US 完成時補。
> 位置:`.kiro/specs/duty-swap-frontend-only/plan.md`

## 問題與範圍

不做後端,也不用資料庫。所有功能在現有 Angular 前端完成,資料來自 `data/*.json`,變更存在 localStorage。US-2 到 US-6 分開實作,所以計畫分成「US-1 收尾」和五個階段,每個階段結束時都能單獨展示。

## 已確認的需求

- **基準日**:可調整的設定值,預設 `2026-12-07`。所有「過去日期」檢查都以它為準。基準日當天與更早的班都算過去,不可申請(2026-12-08 使用者更正,原為「基準日當天可換」)。
- **連續值班**:同一人在相鄰兩個日曆日都有班(不分線別)就算連續。同一天同時值一線與二線也算違規。換班後任一方出現就拒絕。
- **月超過 8 班**:換班後該醫師在 12 月的總班數 > 8 就拒絕。互換不影響總數,代班才會觸發。
- **月份範圍**(2026-12-09 決定):統計(US-4)與月上限依月份計算;連續值班規則(US-2)不篩月份,跨月相鄰兩天有班仍擋(工時安全)。
- 無登入,用下拉選單切換身分。
- 換班入口在月曆上,點擊自己的班位進入申請頁,支援互換與代班。
- 審核順序固定為「對方同意 → 總醫師核准」,任一關拒絕就失效。
- CSV 欄位固定為「日期、星期、一線、二線」,編碼含 BOM。
- US-6 只列問題清單,不自動修正。

## 架構

```mermaid
flowchart TD
  subgraph presentation
    CAL[月曆頁 US-1]:::done
    SWP[申請頁 US-2]
    LST[換班清單/審核頁 US-3]
    STA[統計頁 US-4]
    LOG[異動紀錄/匯出 US-5]
    CHK[一致性檢查頁 US-6]
  end
  subgraph application[application use cases]
    UC[Submit / Agree / Reject / Withdraw / Approve<br/>GetStatistics / ListAudit / ExportCsv / RunConsistencyCheck]
  end
  subgraph domain[domain 純 TypeScript]
    RULES[rules/ 五個規則 + evaluateSwap]
    SM[swap/ 狀態機 + applySwap]
    STAT[statistics/ + HolidayCalendar]
    CC[consistency/ checkConsistency]
  end
  subgraph infra[infrastructure]
    SEED[SeedDataLoader<br/>讀 /data/*.json]
    STORE[ScheduleDataStore<br/>duties / swaps / audit<br/>localStorage 持久化]
  end
  presentation --> UC --> domain
  UC --> REPO[Repository 抽象]
  STORE -.implements.-> REPO
  SEED --> STORE
  RULES --> SM
  RULES --> STAT
  RULES --> CC
  classDef done fill:#dfd,stroke:#393
```

**規則只寫一份。** US-2 申請、US-3 核准時重新檢查、US-4 標示超額與連值、US-6 批次檢查,都呼叫 `domain/rules/`。

**資料流**:`ScheduleDataStore` 是單一資料來源,持有目前班表(duty 清單)、換班申請清單和異動紀錄。核准換班後班表變動,月曆要自動更新,所以 repository 提供 `watch…(): Observable`,資料變動時推送新值。

## 狀態機(US-3)

```mermaid
stateDiagram-v2
  [*] --> 待對方同意: 申請人送出(通過規則)
  待對方同意 --> 待總醫師核准: 對方同意
  待對方同意 --> 已拒絕: 對方拒絕
  待對方同意 --> 已撤回: 申請人撤回
  待總醫師核准 --> 已核准: 總醫師核准(重新檢查規則通過,並更新班表)
  待總醫師核准 --> 已拒絕: 總醫師拒絕
  待總醫師核准 --> 已撤回: 申請人撤回
```

- 非當事人不可操作:同意和拒絕只有對方可執行(第一關),核准和拒絕只有總醫師可執行(第二關),撤回只有申請人可執行。
- 核准時規則重新檢查失敗,狀態維持「待總醫師核准」並回報原因,不自動變成已拒絕。這是假設,見文末。

## 規則定義(`domain/rules/`)

| 規則 | 判定(換班後) | 訊息要含 |
|---|---|---|
| 班位存在且屬於申請人 | `dutyId` 存在於班表,且持有人是申請人;互換時 `duty_back` 屬於對方 | 班號 |
| 跨線別 | 接手某班位的人,其線別必須等於該班位線別;互換時兩個班位線別也要相同 | 班位日期、線別 |
| 過去日期 | 涉及的班位日期 `<= 基準日` 就拒絕(基準日當天也不可換) | 日期 |
| 連續值班 | 換班後,申請人與對象兩位當事人各自的**整份個人班表**,只要有任兩個班位相差 ≤ 1 天(不分線別,含同一天)就拒絕,不論連續是換班前就存在還是換班造成的 | 姓名、衝突日期 |
| 月超過 8 班 | 換班後 12 月總班數 > 8 | 姓名、換班後班數 |

回傳型別是 `RuleViolation[]`,每筆含規則代碼 enum、人類可讀訊息、相關日期。

連續值班規則看換班後的整份個人班表,包含換班前就存在的連班(2026-12-08 使用者更正,取代原本「只檢查新取得班位」的假設)。總醫師的要求:已經連班的人要先把連班中的其中一班換掉,才能做其他換班。所以 R2-2(12/14、12/15)與 R4-1(12/20、12/21)在解除連班前,所有涉及他們的換班都會被擋;互換時班位換出去就不再算他的班,例如 A 的 12/9 與 B 的 12/10 互換,換完兩人都沒有連班,可以通過。既有的連續值班同時在 US-4 標示、US-6 列出。

## 資料模型(新增)

```ts
enum SwapType { SWAP = 'SWAP', COVER = 'COVER' }       // 互換、代班
enum SwapStatus { PENDING_TARGET, PENDING_CHIEF, APPROVED, REJECTED, WITHDRAWN }
interface SwapRequest { id; type; requesterId; targetId; dutyId; dutyBackId: string | null;
                        status; createdAt; reason }
interface Duty { dutyId; date; line; staffId }          // 扁平班位,roster.json 的領域形式
interface AuditEntry { at; actorId; swapId; action; before; after }  // US-5
```

種子的中文值(`互換`、`待對方同意` 等)在 `SeedDataLoader` 轉成 enum,轉不了的值(如未知狀態)直接顯示載入錯誤。**`swaps_seed.json` 的內容問題不在載入時處理**,留給 US-6 列出。

## 設定(`core/config/app-settings.ts`)

`ROSTER_MONTH = '2026-12'`、`BASE_DATE = '2026-12-07'`(用 `InjectionToken` 提供,測試可覆蓋)、`MONTHLY_DUTY_LIMIT = 8`、`CHIEF_ID = 'CHIEF'`。

## 任務清單

測試遵守 `testing-strategy`:只用範例測試,TDD 先紅後綠。元件和 E2E 測試標 `*`,延後補。每個任務結束都是可展示的狀態。

### 階段 0:US-1 收尾並轉為純前端

**Task 1:本機資料基礎**
- 目標:前端能讀 `data/*.json` 並把狀態持久化。
- 做法:
  - `angular.json` assets 加入 `{ glob: "*.json", input: "data", output: "/data" }`。
  - `SeedDataLoader` 用 `HttpClient` 讀三個 JSON,中文線別、類型、狀態轉成 enum。
  - `ScheduleDataStore`:duties、swaps、audit 三個 signal,以版本化 key(`dutyswap.v1`)寫入 localStorage,提供 `reset()` 重新從種子載入。
  - 設定值寫入 `app-settings.ts`。
  - 建立 `AuditLogRepository` 抽象與寫入方法(US-5 才做畫面,但 US-2 起就要寫入,避免日後回頭補)。
- 測試:`SeedDataLoader` 轉換測試,內容為 8 位醫師、62 筆班位、12 筆換班;未知線別丟錯。`ScheduleDataStore` 測 `reset()` 與重新載入還原。
- Demo:啟動時讀進資料,重新整理後狀態保留,`reset()` 回到種子。

**Task 2:領域搬移,US-1 資料層改為本機實作**
- 目標:取代原本呼叫 `/api` 的實作,畫面與 store 不用動。
- 做法:
  - 把 `HolidayCalendar`(只算週六、週日,不含 12/25,不帶假日名稱)和 `DutySummaryCalculator` 移植到 `domain/`。
  - `RosterRepositoryImpl` 改為從 `ScheduleDataStore` 組出整月 31 天:補滿每天、班位依一線二線排序、標示假日。
  - 在 repository 加 `watchMonth`,`RosterStore` 改為訂閱,班表變動自動更新。
  - 刪除 `RosterApi`、`StaffApi`、DTO、`proxy.conf.json`、`apiBaseUrl`。後端 spec 標示暫緩。
- 測試(TDD):`HolidayCalendar`(12/5 為假日、12/25 為平日)和 `DutySummaryCalculator`(R1-1 = 7/2、R1-2 = 8/0);整月組裝(31 天、無班位的日子 duties 為空、排序)。
- Demo:現有 store 在沒有後端的情況下載入並計算統計。

**Task 3:完成 US-1 畫面並做 checkpoint**
- 目標:完成 `us1-roster-view`(原 `us1-roster-view-frontend`)的畫面與 checkpoint,改為純前端驗證。
- 注意:本計畫的 Task 1 到 3 已拆成 `us1-roster-view/tasks.md` 的任務 7 到 10,實作時以該檔為準。
- 做法:`MainLayout`、`ViewerToolbar`、`CalendarGrid`、`DutySummaryCard`、頁面與路由,依原設計實作。
- 測試:原 spec 的 store 測試保持綠燈;元件測試 `*` 延後。全量 `format:check`、`lint`、`test`、`build`,並用瀏覽器核對 R1-1 為 7/2、R1-2 為 8/0(12/25 不算假日)、12/25 為平日樣式。
- Demo:`ng serve` 單獨啟動就能看到完整班表與統計。

### 階段 1:US-2 換班申請與規則

**Task 4:規則模組(TDD)**
- 目標:五個規則和 `evaluateSwap`,對應上表。
- 做法:建立 `SwapRequest` 相關 enum 與 entity、`domain/rules/`;`evaluateSwap(state, draft, baseDate)` 在複本上套用換班後回傳 `RuleViolation[]`；`draft` 為以 `type` 區分的 `SwapDraft` union，`SwapRequest` 經 `toSwapDraft` 窄化後傳入；多筆違規依規則順序、同一規則內依 `dates[0]` 遞增排列(2026-12-08 追加)。
- 測試(範例,期望值已用種子資料逐筆算過):
  - 通過:`SW02`;R1-2 把 `D041`(12/21 一線)代班給 R1-1;R2-2 的 `D029`(12/15)與 R1-2 的 `D033`(12/17)互換(R2-2 先解除連班);R1-1 的 `D017`(12/9)與 R1-2 的 `D019`(12/10)互換(換完雙方都沒有連班)。
  - 既有連班:R2-2 把 `D039`(12/20 一線)代班給 R1-1 → 被擋,因為 R2-2 換班後仍有 12/14、12/15。
  - 跨線別:`SW11`(R2-2 的一線班位給 R3-1 二線),同時有連續值班(R3-1 的 12/11、12/12,以及 R2-2 既有的 12/14、12/15)。
  - 過去日期:R1-1 的 `D009`(12/5)與 R1-2 的 `D013`(12/7)互換,兩個班位都違規(12/7 是基準日,當天也不可換)。`SW12` 的 `D001`(12/1)也是過去日期,同時有連續值班。
  - 連續值班:R1-1 的 `D017`(12/9)與 R1-2 的 `D041`(12/21)互換,R1-2 在 12/9、12/10 連續。`SW01` 套用後 R1-1(12/17、12/18)與 R1-2(12/9、12/10)都連續(依 `dates[0]` 遞增,R1-2 在前)。
  - 班號不存在:`SW10` 的 `D999`。
  - 月超過 8 班:R1-1 把 `D017` 代班給 R2-1(已有 8 班)。
  - 同一天一線加二線被視為違規(用自訂小班表測)。
- Demo:執行規則測試,每個種子案例得到預期的違規清單。

**Task 5:申請用例與換班資料庫**
- 目標:`SubmitSwapUseCase` 通過規則後建立「待對方同意」並寫入異動紀錄。
- 做法:
  - `SwapRepository`(`watchAll`、`add`、`update`)與本機實作；`SwapRepository.add` 與 `AuditLogRepository.add` 都是同步介面(2026-12-08 決定:原 `AuditLogRepository.add` 是冷 Observable,不訂閱就不會寫入,所以 US-2 把它改為同步)。
  - 違規時回傳違規清單,不建立申請。
  - `createdAt` 使用「基準日 + 實際時間」的 `ClockService`,讓新申請的時間與種子資料同一個月份。
- 測試(TDD):通過時建立且有一筆異動紀錄;違規時沒有新增。
- Demo:用程式呼叫送出一筆合法申請,清單多一筆「待對方同意」。

**Task 6:申請頁與月曆入口**
- 目標:在月曆上點自己的班位進入申請頁。
- 做法:
  - 月曆只有「目前身分的班位」可點擊(鍵盤也可操作)。
  - 申請頁開啟期間,頁首身分下拉鎖定(`disabled`)並以文字說明,離開申請頁後恢復(2026-12-08 決定)。
  - 申請頁選互換或代班、選對象與要換回的班位、填原因。
  - 送出時顯示違規規則、說明和日期。
  - 路由 `/swap/new?dutyId=`。
- 測試:元件測試 `*` 延後。
- Demo:以 R1-2 身分點 12/21 的一線班位,代班給 R1-1 並送出,成功進入待對方同意;以 R2-2 身分點 12/20 的班位代班給 R1-1,顯示他既有的連班 12/14、12/15 被擋;再以 R1-1 身分點 12/9 的班位,選 R1-2 的 12/7 班位互換,畫面一次顯示「過去日期」12/7 與「連續值班」日期 12/9、12/10。

### 階段 2:US-3 同意與核准狀態機

**Task 7:狀態機(TDD)**
- 目標:`domain/swap/` 的轉換函式與 `applySwap`。
- 做法:`transition(swap, action, actor)`;非當事人拒絕;`applySwap` 更新班位持有人(互換對調、代班轉給對方)。
- 測試(範例):每個合法轉換;對方以外的人不能同意;申請人以外的人不能撤回;已結束的申請不能再操作;互換和代班各一個 `applySwap` 案例。
- Demo:狀態機測試涵蓋所有轉換。

**Task 8:審核用例與總醫師身分**
- 目標:`Agree`、`Reject`、`Withdraw`、`Approve` 用例,核准時重新檢查規則。
- 做法:
  - 核准通過時更新班表並寫入異動紀錄;重新檢查失敗則維持待核准並回傳違規。
  - 身分下拉的「總醫師（CHIEF）」(`CHIEF_ID`,不在 `staff.json`、沒有班位)已在 US-1 任務 11 提供(`buildIdentityOptions`),本任務只負責使用該身分。
  - `CurrentUserStore` 已在 US-1 支援 `CHIEF`;本任務新增 `residentId`（總醫師與未選擇時為 `null`）收斂各處對 `CHIEF_ID` 的判斷；`isChief` 沒有使用者，不新增。總醫師的「只看我的班」維持可用,統計 0 / 0。
- 測試(TDD):
  - 核准成功後該班位持有人改變。
  - 兩筆申請搶同一個班位(用自訂小班表):前一筆核准後,後一筆重新檢查失敗,因為申請人已不是持有人。
  - 種子的 `SW01`、`SW03`、`SW04`、`SW09` 核准時重新檢查都會失敗(連續值班或月超過 8 班),狀態維持待總醫師核准;`SW02` 可完整核准。
  - 非當事人操作被拒。
- Demo:`SW02` 對方同意 → 總醫師核准,月曆立即顯示新的班位持有人;`SW01` 同意後核准失敗,畫面顯示連續值班的日期。

**Task 9:換班清單與審核頁**
- 目標:顯示所有申請及目前狀態,依身分顯示可用的按鈕。
- 做法:狀態篩選、每筆顯示申請人、對象、班位、原因、狀態;依身分顯示「同意/拒絕/撤回/核准」。操作失敗顯示規則說明。「只看待我處理」篩選與導覽列「待我處理 N」數字(沒有主動通知,這是對象與總醫師得知有事要處理的方式,2026-12-08 追加)。
- Demo:切換身分走完 `SW02` 的完整流程(R2-1 同意、總醫師核准);再示範 `SW01` 核准失敗。

### 階段 3:US-4 值班統計

> 註(2026-12-09):實作以 `us4-duty-statistics/` 為準。該設計不沿用 `DutySummaryCalculator`(改以 `Duty[]` 為輸入,假日判斷同樣來自 `isHoliday`),也不另建 `GetStatistics` use case(store 直接注入 repository);本節與上方架構圖的對應項目僅保留脈絡。

**Task 10:統計計算(TDD)**
- 目標:`domain/statistics/`,每位醫師的總班數、假日班數、與平均的差距、是否超過 8 班、是否有連續值班。
- 做法:沿用 `DutySummaryCalculator`、`MONTHLY_DUTY_LIMIT` 和連續值班偵測(Task 4 抽出的共用函式),依總班數遞減排序。
- 測試(範例):8 位醫師的總班數合計 62;平均 7.75;沒有人超過 8 班;R2-2(12/14、12/15)與 R4-1(12/20、12/21)被標示為連值。假日班數(只算週六日):R2-1 為 4,R1-2 為 0,其餘 2。
- Demo:執行測試得到完整的統計清單。

**Task 11:統計頁**
- 目標:顯示排序表格、平均與差距、超額與連值的標記(文字加圖示,不只靠顏色)。
- 做法:頁面和路由;換班核准後統計跟著更新。
- Demo:核准一筆代班,統計頁數字立即變動。

### 階段 4:US-5 異動紀錄與匯出

**Task 12:異動紀錄頁與 CSV 匯出**
- 目標:顯示紀錄並下載班表 CSV。
- 做法:
  - 紀錄頁依時間倒序,顯示時間、身分、動作、前後值。
  - `buildRosterCsv(roster)`:標題列為「日期、星期、一線、二線」,檔首加 BOM,星期用中文,含引號跳脫。用 `Blob` 下載。
- 測試(TDD):CSV 內容:BOM、標題列、12/1 為「星期二」、31 列資料、含逗號的姓名正確加引號。
- Demo:匯出的檔案在 Excel 開啟,中文不亂碼,內容為目前班表(含已核准的換班)。

### 階段 5:US-6 資料一致性檢查

**Task 13:檢查器(TDD)**
- 目標:`checkConsistency(state, baseDate)` 回傳問題清單,不修改任何資料。
- 做法:
  - 對「待對方同意」和「待總醫師核准」的申請,用同一套規則找出班號不存在、班位持有人不符、跨線別、過去的班、連續值班(持有人不符為使用者 2026-12-08 追加的第六種問題;種子資料沒有這類問題,結果不變)。
  - 對「已核准」的申請,檢查班表是否已反映換班結果,否則列為「已核准卻未改班表」。
  - 「已拒絕」和「已撤回」略過。
- 測試(範例,用種子資料,共 13 筆問題、涉及 8 筆申請;連續值班改為看整份個人班表後的結果,2026-12-08 重算):`SW01` → 連續值班 2 筆(R1-1、R1-2);`SW03` → 2 筆連續值班(R2-1 新造成的 12/11、12/12,R2-2 既有的 12/14、12/15);`SW04` → 1 筆;`SW08` → 已核准卻未改班表;`SW09` → 1 筆(R2-2 既有連班);`SW10` → 班號不存在;`SW11` → 跨線別與 2 筆連續值班;`SW12` → 過去的班與連續值班;`SW02` 與已拒絕、已撤回、`SW07`(班表已反映)不出現。`SW03`、`SW09` 的月超過 8 班不在 US-6 範圍。
- Demo:檢查器對種子資料產生預期的問題清單。

**Task 14:檢查頁與啟動時執行**
- 目標:啟動時自動檢查,進入檢查頁顯示清單。
- 做法:每筆問題顯示申請編號、問題類型、說明、相關日期;頁首顯示問題數量標記;頁面上不提供自動修正。
- Demo:開啟系統就看到問題數量,進入檢查頁看到清單。

### 收尾

**Task 15:最終 checkpoint**
- 目標:全量驗證並整理文件。
- 做法:
  - 加「重設示範資料」按鈕(呼叫 `reset()`)。
  - 在 `design.md` 註明偏離規範之處:無後端、無 `auth.interceptor`、規則只在前端執行。
  - 全量 `format:check`、`lint`、`test`、`build`。
  - 瀏覽器走完整展示流程:切換身分申請、對方同意、總醫師核准、統計更新、匯出 CSV、檢查頁。
  - 補寫標 `*` 的元件測試與 Playwright E2E(另開 session)。
- Demo:12/9 展示的完整流程。

## 需要使用者確認的預設假設

1. **連續值班**看換班後申請人與對象各自的整份個人班表,既有的連班也擋(原因見「規則定義」;2026-12-08 使用者更正,原假設為只檢查新取得的班位)。
2. **跨線別**的定義是接手人的線別必須等於班位線別。例如 R1 和 R2 在 `staff.json` 都是一線,所以彼此可換。
3. **核准時規則重新檢查失敗**,狀態維持「待總醫師核准」,由總醫師決定拒絕或等條件改善;不自動轉成已拒絕。
4. **總醫師**用內建身分 `CHIEF`,名稱「總醫師（CHIEF）」,沒有班位(身分選單已在 US-1 提供)。
5. **時間戳**使用「基準日 + 實際時間」,這樣新申請和種子資料的 12 月日期一致。
6. **US-4 的「平均差距」**顯示每人班數與平均的差。如果要的是最多與最少的差,補在表頭。
7. **US-6 的檢查範圍**是目前所有申請對照目前班表,不只是靜態的種子檔。啟動時兩者相同。
8. **異動紀錄**只記錄換班的狀態變更(建立、同意、拒絕、撤回、核准),不記錄匯出。
9. 假日定義只算週六、週日,不計入 12/25(為簡化開發)。影響:12/25 的值班者 R1-2、R4-1 的假日班數各少 1,月曆不顯示假日名稱。後端 spec 與 US-1 前端 spec 中的「行憲紀念日」描述隨之失效。

## 使用者確認結果(2026-12-08)

第 1 到 8 項:同意,第 2 項補充為「對照 `staff.json` 的 `line` 欄位,一線只能換一線,二線只能換二線」。
2026-12-08 追加更正:(a) 過去日期改為「日期 ≤ 基準日」就拒絕,基準日當天也不可換;(b) 連續值班以換班生效後的個人班表判斷,申請人與對象各自檢查;只要換班後任一方的班表有連班(不論換班前就存在或換班造成)就不能送出,已連班的人要先解除連班;互換相鄰日期(A 的 12/9 與 B 的 12/10)換完雙方都沒有連班,可以通過。
第 3 項補充:核准失敗時在介面上提示原因(例如對方在等待期間又接了別的班導致連值)。
第 5 項補充:時間戳為「2026-12-07 + 實際時間」。第 6 項:平均差距 = 個人班數 − 全體平均班數。
第 9 項:更正為只算週六、週日。

## 待辦

- [x] 使用者確認或調整上述 9 項假設
- [ ] 使用者提供要參考的資料,或對某階段已有既定做法
- [x] 拆成各 US 的 `requirements.md` / `design.md` / `tasks.md`
- [x] US-6 是否把「持有人不符」列為第六種問題:是(已更新 `us6-consistency-check`,並同步 US-2 的 `NOT_DUTY_OWNER` 違規日期)
- [ ] 使用者檢視各 US spec
