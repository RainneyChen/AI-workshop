# 設計文件：US-1 班表檢視（後端）

## 概觀

- 專案位置：`d:\code\AI-workshop\backend`
- 技術：Java 21、Spring Boot 4.2.0、Maven Wrapper
- 資料庫：SQLite（`org.xerial:sqlite-jdbc`），檔案預設 `backend/data/dutyswap.db`
- 資料存取：Spring JDBC `JdbcClient`
- Schema 管理：Flyway（`spring-boot-starter-flyway`；SQLite 支援內建於 `flyway-core`；`V1__roster.sql`，後續 spec 依序加 `V2__...`）
- 錯誤格式：Spring `ProblemDetail`
- 前端透過開發代理（Angular `proxy.conf.json`）或正式環境的 Nginx 反向代理存取 `/api`，後端不需設定 CORS。

### 技術選擇

| 決策 | 選擇 | 理由 |
|---|---|---|
| 資料存取 | `JdbcClient`，不用 JPA | SQLite 搭配 Hibernate 需要社群版 dialect；本系統資料表少、查詢單純，SQL 直接寫更好讀也更好除錯。 |
| Schema | Flyway | 5 個 spec 會陸續加資料表，版本化 migration 比 `schema.sql` 安全。 |
| 線別儲存 | 英文代碼 `FIRST` / `SECOND` | 避免中文魔術字串；中文標籤只在匯入（輸入）與前端顯示、CSV 匯出（輸出）時轉換。 |
| 假日資料 | `holiday` 資料表 + 週末判定 | 國定假日會變動，放資料表比寫死在程式好調整。 |

## 架構

```mermaid
flowchart LR
  subgraph api[api 層]
    SC[StaffController]
    RC[RosterController]
    EH[GlobalExceptionHandler]
  end
  subgraph app[application 層]
    SS[StaffQueryService]
    RS[RosterQueryService]
  end
  subgraph domain[domain 層，純 Java]
    HC[HolidayCalendar]
    DSC[DutySummaryCalculator]
    E[Staff / Duty / Line / Holiday]
  end
  subgraph infra[infrastructure 層]
    SR[StaffRepository]
    DR[DutyRepository]
    HR[HolidayRepository]
    IMP[SeedDataImporter]
  end
  SC --> SS
  RC --> RS
  SS --> SR
  RS --> DR
  RS --> HR
  RS --> HC
  RS --> DSC
  IMP --> SR
  IMP --> DR
  SR & DR & HR --> DB[(SQLite)]
```

依賴方向：api → application → domain；infrastructure 實作 domain 定義的 repository 介面。domain 不 import Spring。

## 套件結構

```
backend/
  pom.xml
  mvnw, mvnw.cmd, .mvn/
  src/main/java/com/workshop/dutyswap/
    DutySwapApplication.java
    api/
      StaffController.java
      RosterController.java
      GlobalExceptionHandler.java
      dto/  StaffResponse, MonthRosterResponse, RosterDayResponse, DutySlotResponse, DutySummaryResponse
    application/
      StaffQueryService.java
      RosterQueryService.java
      StaffNotFoundException.java
    domain/
      Line.java              // enum FIRST("一線"), SECOND("二線")；含 fromLabel(String)
      Staff.java             // record(id, name, level, line)
      Duty.java              // record(id, date, line, staffId)
      Holiday.java           // record(date, name)
      HolidayCalendar.java   // 純函式：isHoliday(date)、holidayName(date)
      DutySummary.java       // record(staffId, totalCount, holidayCount)
      DutySummaryCalculator.java
      repository/ StaffRepository, DutyRepository, HolidayRepository（介面）
    infrastructure/
      persistence/ JdbcStaffRepository, JdbcDutyRepository, JdbcHolidayRepository
      seed/ SeedDataImporter.java, SeedProperties.java, StaffSeed / DutySeed（JSON 對應 record）
  src/main/resources/
    application.yml
    db/migration/V1__roster.sql
  src/test/java/com/workshop/dutyswap/...
```

## 資料模型

`V1__roster.sql`：

```sql
CREATE TABLE staff (
  id    TEXT PRIMARY KEY,
  name  TEXT NOT NULL,
  level TEXT NOT NULL,
  line  TEXT NOT NULL CHECK (line IN ('FIRST', 'SECOND'))
);

CREATE TABLE duty (
  id        TEXT PRIMARY KEY,
  duty_date TEXT NOT NULL,          -- ISO-8601 'YYYY-MM-DD'
  line      TEXT NOT NULL CHECK (line IN ('FIRST', 'SECOND')),
  staff_id  TEXT NOT NULL REFERENCES staff(id),
  UNIQUE (duty_date, line)
);
CREATE INDEX idx_duty_staff_date ON duty (staff_id, duty_date);

CREATE TABLE holiday (
  holiday_date TEXT PRIMARY KEY,
  name         TEXT NOT NULL
);

INSERT INTO holiday (holiday_date, name) VALUES ('2026-12-25', '行憲紀念日');
```

日期以 ISO 字串存放，字典序等於時間序，`BETWEEN` 查詢月份範圍可直接用。

SQLite 連線設定（`application.yml`）：

```yaml
spring:
  datasource:
    url: jdbc:sqlite:${app.db-path}?foreign_keys=on&journal_mode=WAL&busy_timeout=5000
    hikari:
      maximum-pool-size: 1   # SQLite 單一寫入者；後續審核流程寫入時避免 SQLITE_BUSY
app:
  db-path: data/dutyswap.db
  seed-dir: ../data
```

> 已確認（任務 1）：sqlite-jdbc 會把 URL 參數當 PRAGMA 套用，`PRAGMA foreign_keys` 回 1（`DutySwapApplicationTests` 驗證）。`DutySwapApplication.main` 啟動前執行 `Files.createDirectories(Path.of("data"))`。
>
> 測試注意：不要用 JUnit `@TempDir` 放 SQLite 檔。Spring 快取的 context 在 JUnit 清理時仍開著 `.db`/`-wal`/`-shm`，Windows 上會刪除失敗。改用 `target/test-db/<UUID>.db`（見 `DutySwapApplicationTests`）。

## 領域邏輯

### HolidayCalendar（純函式）

```java
public final class HolidayCalendar {
    public HolidayCalendar(Collection<Holiday> holidays) { ... } // 轉成 Map<LocalDate, String>
    public boolean isHoliday(LocalDate date)        // 週六、週日，或在 map 內
    public Optional<String> holidayName(LocalDate date) // 只回國定假日名稱；週末回 empty
}
```

### DutySummaryCalculator（純函式）

```java
public static DutySummary summarize(String staffId, List<Duty> duties, HolidayCalendar calendar)
// totalCount   = duties 中 staffId 相符的筆數
// holidayCount = 其中 calendar.isHoliday(duty.date()) 的筆數
```

US-4 全體統計會對每位醫師呼叫同一個函式，確保個人與全體數字一致。

## 資料匯入（SeedDataImporter）

- 實作 `ApplicationRunner`，在 Flyway migration 之後執行。
- 流程：
  1. `staffRepository.count() > 0` → 記錄 INFO「已有資料，略過匯入」，結束。
  2. 用 Jackson 讀 `${app.seed-dir}/staff.json`、`roster.json` 成 seed record。
  3. 驗證：必要欄位不為空、`Line.fromLabel` 可轉換、roster 的 `staff` 存在於 staff 清單、`(date, line)` 不重複、`date` 可解析。
  4. 驗證失敗 → 丟出 `SeedDataException("roster.json D0xx: <原因>")`，啟動失敗。
  5. 在 `@Transactional` 內批次寫入 staff、duty。
- 不匯入 `swaps_seed.json`（後續 spec 處理）。
- 要重新匯入：停止系統、刪除 `backend/data/dutyswap.db` 後重啟。

## API 契約

前端 spec 直接引用本節。所有回應為 `application/json`，錯誤為 `application/problem+json`。

### `GET /api/staff`

```json
[
  { "id": "R1-1", "name": "住院醫師R1-1（虛構）", "level": "R1", "line": "FIRST" }
]
```

### `GET /api/roster?month=2026-12`

```json
{
  "month": "2026-12",
  "days": [
    {
      "date": "2026-12-05",
      "dayOfWeek": "SATURDAY",
      "holiday": true,
      "holidayName": null,
      "duties": [
        { "dutyId": "D009", "line": "FIRST",  "staffId": "R1-1", "staffName": "住院醫師R1-1（虛構）" },
        { "dutyId": "D010", "line": "SECOND", "staffId": "R4-2", "staffName": "住院醫師R4-2（虛構）" }
      ]
    }
  ]
}
```

- `days` 一定包含該月每一天，依日期排序。
- `dayOfWeek` 為 `java.time.DayOfWeek` 名稱（`MONDAY`…`SUNDAY`）。
- `duties` 依線別排序（`FIRST` 在前）；沒有班位的線別不出現。
- `holidayName` 只有國定假日才有值（週末為 `null`，`holiday` 仍為 `true`）。

### `GET /api/staff/{staffId}/duty-summary?month=2026-12`

```json
{ "staffId": "R1-1", "staffName": "住院醫師R1-1（虛構）", "month": "2026-12", "totalCount": 7, "holidayCount": 2 }
```

### 錯誤

| 情況 | HTTP | `title` |
|---|---|---|
| `month` 缺少或非 `YYYY-MM` | 400 | `Invalid month` |
| `staffId` 不存在 | 404 | `Staff not found` |
| 未預期錯誤 | 500 | `Internal error`（`detail` 不含內部訊息） |

`month` 參數以 `YearMonth` 綁定；轉換失敗（`MethodArgumentTypeMismatchException`）與缺少參數（`MissingServletRequestParameterException`）都在 `GlobalExceptionHandler` 轉為 400。

## 用題目包資料驗算的預期值

2026-12-01 是星期二。12 月假日：週六 5、12、19、26；週日 6、13、20、27；國定假日 25（週五）。

| 醫師 | 班位 | 總班數 | 假日班數 |
|---|---|---|---|
| R1-1 | 12/2、5(六)、9、13(日)、18、24、28 | 7 | 2 |
| R1-2 | 12/1、7、10、17、21、25(行憲)、29、31 | 8 | 1（若 12/25 不算假日則為 0） |

全部班位 62 筆，31 天每天各一線、二線一筆。

## 錯誤處理

- 匯入錯誤：啟動失敗，並在日誌寫明檔名與資料 id（需求 1.4）。
- 查詢錯誤：`GlobalExceptionHandler`（`@RestControllerAdvice`）統一轉 `ProblemDetail`；500 只記錄完整例外到日誌，不回傳給前端。

## 測試策略

採 TDD（`.kiro/steering/tdd.md`）：下表「必要」的測試都在實作前先寫、先確認紅燈。依 `testing-strategy` 規範，全部用範例測試（不用屬性測試）：

| 對象 | 測試 | 必要性 |
|---|---|---|
| `HolidayCalendar` + `DutySummaryCalculator` | 週末、國定假日、平日；R1-1 = 7/2、R1-2 = 8/1 | 必要（TDD） |
| `SeedDataImporter` + JDBC repositories | 暫存 SQLite 檔：匯入後 8/62 筆、第二次啟動不重複、未知線別回滾 | 必要（TDD） |
| `RosterQueryService` | fake repository：整月 31 天、班位排序、缺線別、空月份、醫師不存在 | 必要（TDD） |
| Controller（MockMvc） | 400/404 格式、回應欄位 | 選填 `*` |

Controller 與 DTO 映射不單獨測，由最終 checkpoint 實際呼叫 API 驗證。

## 待確認事項（需產品經理決定）

1. **假日定義**：目前假設「週六、週日 + 12/25 行憲紀念日」。若 12/25 不算假日，刪掉 migration 中那一行即可，R1-2 假日班數會從 1 變 0。
2. **總醫師身分**：`staff.json` 沒有總醫師。本 spec 不處理，留到 US-3 決定（例如另建 `CHIEF` 角色或設定檔指定）。
