# 實作計畫：US-1 班表檢視（後端）

> 所有工作目錄為 `d:\code\AI-workshop\backend`。不要執行 git commit。
> 執行 mvn 指令前先讀 `~/.kiro/steering/backend/ISSUE_FIXED.md`。
> 本專案採 TDD（見 `.kiro/steering/tdd.md`）：每個 `.1` 子任務先寫測試並確認紅燈，`.2` 子任務才寫實作。

- [x] 1. 建立 Spring Boot 專案骨架
  - 以 Context7 確認 Spring Boot 目前穩定版（4.2.0）、`sqlite-jdbc`、Flyway SQLite 支援（SQLite 內建於 `flyway-core`，不需額外模組）
  - 建立 Maven 專案（含 `mvnw`），Java 21，groupId `com.workshop`，artifactId `dutyswap`
  - 依賴（Spring Boot 4 命名）：`spring-boot-starter-webmvc`、`spring-boot-starter-jdbc`、`spring-boot-starter-validation`、`spring-boot-starter-flyway`、`sqlite-jdbc`（版本由 Boot 管理）；測試用 `spring-boot-starter-*-test`
  - `application.yml`：datasource URL、Hikari pool size 1、`app.db-path`、`app.seed-dir: ../data`（見設計文件「資料模型」）
  - `src/main/resources/db/migration/V1__roster.sql`：`staff`、`duty`、`holiday` 資料表與 12/25 假日資料（內容見設計文件）
  - 確認 SQLite 外鍵已啟用（URL 參數或 `connection-init-sql`），且啟動前會建立 `data/` 目錄
  - `.gitignore` 加入 `data/*.db*`
  - 驗證：`./mvnw -q compile` 成功；schema 由任務 3 的整合測試驗證
  - _需求：1.1、1.5、4.2_

- [ ] 2. 領域模型與純函式（HolidayCalendar、DutySummaryCalculator）
  - [ ] 2.1 撰寫測試（紅）
    - 建立 `domain/` 的 `Line`（含 `fromLabel`）、`Staff`、`Duty`、`Holiday`、`DutySummary` record
    - 建立 `HolidayCalendar`（`isHoliday`、`holidayName`）、`DutySummaryCalculator.summarize` 最小骨架，方法體丟 `UnsupportedOperationException`
    - `HolidayCalendarTest`：
      - 2026-12-05（六）、2026-12-06（日）→ `isHoliday=true`、`holidayName` 為 empty
      - 2026-12-25（假日表含「行憲紀念日」）→ `isHoliday=true`、`holidayName="行憲紀念日"`
      - 2026-12-01（二）→ `isHoliday=false`
    - `DutySummaryCalculatorTest`：
      - R1-1 的 7 個班位（12/2、5、9、13、18、24、28）→ total 7、holiday 2
      - R1-2 的 8 個班位（12/1、7、10、17、21、25、29、31）→ total 8、holiday 1
      - 無班位的醫師 → 0 / 0
    - `LineTest` 不另寫；`Line.fromLabel("一線")` 由任務 3 的匯入測試涵蓋
    - 執行 `./mvnw test -Dtest=HolidayCalendarTest,DutySummaryCalculatorTest`，確認失敗原因為未實作
    - _需求：4.1、4.2、5.2_
  - [ ] 2.2 實作（綠）
    - 實作 `HolidayCalendar`、`DutySummaryCalculator`、`Line.fromLabel`
    - 建立 `domain/repository/` 介面：`StaffRepository`（`findAll`、`findById`、`count`、`saveAll`）、`DutyRepository`（`findByMonth(YearMonth)`、`findByStaffAndMonth`、`saveAll`）、`HolidayRepository`（`findByMonth`）
    - domain 套件不得 import Spring
    - 執行同一測試指令，確認全部通過
    - _需求：4.1、4.2、4.3、5.2_

- [ ] 3. JDBC repositories 與資料匯入（SeedDataImporter）
  - [ ] 3.1 撰寫測試（紅）
    - 建立 `infrastructure/persistence/` 三個 `Jdbc*Repository` 與 `infrastructure/seed/SeedDataImporter`、`SeedProperties` 最小骨架
    - 準備 `src/test/resources/seed-invalid/`：含未知線別（例如 `"line": "三線"`）的 `staff.json` / `roster.json`
    - `SeedDataImporterTest`（`@SpringBootTest`，`app.db-path` 指向 `target/test-db/<UUID>.db`；不用 `@TempDir`，Windows 上 SQLite 檔被 context 鎖住會清理失敗）：
      - 用真實 `data/` 匯入 → staff 8 筆、duty 62 筆，`D001` 的 line 為 `FIRST`
      - 再執行一次 importer → 筆數不變
      - 用 `seed-invalid/` 匯入 → 丟出例外，訊息含檔名與資料 id，且 staff、duty 皆為 0 筆
    - 執行 `./mvnw test -Dtest=SeedDataImporterTest`，確認失敗原因為未實作
    - _需求：1.1、1.2、1.3、1.4_
  - [ ] 3.2 實作（綠）
    - `Jdbc*Repository`：用 `JdbcClient` 與具名參數
    - `SeedDataImporter`（`ApplicationRunner`）：資料表為空才匯入；驗證規則與失敗訊息見設計文件「資料匯入」；整批在單一交易
    - `SeedProperties` 綁定 `app.seed-dir`
    - 執行同一測試指令，確認全部通過
    - _需求：1.1、1.2、1.3、1.4、1.5_

- [ ] 4. 月班表組裝（RosterQueryService）
  - [ ] 4.1 撰寫測試（紅）
    - 建立 `application/RosterQueryService`（`getMonthRoster(YearMonth)`、`getDutySummary(staffId, YearMonth)`）、`StaffQueryService`、`StaffNotFoundException` 最小骨架
    - `RosterQueryServiceTest`（手寫 fake repository，不啟動 Spring）：
      - 2026-12 有 62 筆班位 → 回 31 天、依日期遞增；12/1 的 `dayOfWeek=TUESDAY`；每天 `duties` 依 `FIRST`、`SECOND` 排序
      - 某天只有一線班位 → 該天 `duties` 只有一筆，不丟例外
      - 某月完全沒有班位 → 仍回該月每一天，`duties` 皆為空
      - `getDutySummary("NOPE", 2026-12)` → 丟 `StaffNotFoundException`
    - 執行 `./mvnw test -Dtest=RosterQueryServiceTest`，確認失敗原因為未實作
    - _需求：3.1、3.2、3.3、3.5、5.1、5.3_
  - [ ] 4.2 實作（綠）
    - 實作 `RosterQueryService`（組出整月每一天、排序班位、以 `HolidayCalendar` 判定假日、以 `DutySummaryCalculator` 計算個人統計）與 `StaffQueryService`
    - 執行同一測試指令，確認全部通過
    - _需求：2.1、3.1、3.2、3.3、3.5、4.3、5.1、5.2、5.3_

- [ ] 5. REST API 與錯誤處理
  - 依 `tdd.md` 第 2 節，Controller 接線與 DTO 映射不另寫 TDD 測試，由任務 6 實際呼叫 API 驗證
  - `api/StaffController`：`GET /api/staff`、`GET /api/staff/{staffId}/duty-summary?month=`
  - `api/RosterController`：`GET /api/roster?month=`
  - `api/dto/` response records，欄位與 JSON 範例完全一致（見設計文件「API 契約」）
  - `api/GlobalExceptionHandler`：400（month 缺少/格式錯）、404（staff 不存在）、500，皆回 `ProblemDetail`，不洩漏內部訊息
  - _需求：2.1、3.4、5.4、6.1、6.2_

  - [ ]* 5.1 撰寫 API 測試（選填，延後補）
    - MockMvc：`/api/roster?month=2026-12` 回 31 天；`month=2026-13` 回 400 problem+json；`/api/staff/XX/duty-summary` 回 404
    - _需求：3.1、3.4、5.3、6.1_

- [ ] 6. 最終 checkpoint
  - 執行全量 `./mvnw test`，只看彙總與失敗清單
  - 刪除舊的 `data/dutyswap.db` 後啟動應用程式（`./mvnw spring-boot:run`，依 pwsh 規則用背景程序並把輸出導到檔案），確認日誌顯示匯入 8 位醫師、62 筆班位
  - 實際呼叫並核對：
    - `GET /api/staff` → 8 筆
    - `GET /api/roster?month=2026-12` → 31 天；12-05 `holiday=true`、`holidayName=null`；12-25 `holidayName="行憲紀念日"`
    - `GET /api/staff/R1-1/duty-summary?month=2026-12` → `totalCount=7`、`holidayCount=2`
    - `GET /api/staff/R1-2/duty-summary?month=2026-12` → `totalCount=8`、`holidayCount=1`
    - `GET /api/roster?month=abc` → 400；`GET /api/staff/NOPE/duty-summary?month=2026-12` → 404
  - 重啟一次，確認日誌顯示略過匯入、筆數不變
  - 停止背景程序，列出修改的檔案清單
