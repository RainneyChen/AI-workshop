# 需求文件：US-1 班表檢視（後端）

> **暫緩**：專案改為純前端，本 spec 不再實作，僅供參考。現行 spec 見 `.kiro/specs/us1-roster-view/`。內文中的假日定義（含 12/25 行憲紀念日）已被取代，現行定義只計週六、週日。

## 簡介

提供 12 月值班班表的唯讀 API，讓前端以月曆呈現每日一線、二線醫師，並統計指定醫師的總班數與假日班數。

本 spec 是 5 個功能中的第一個，同時負責建立後端專案骨架（`backend/`）、SQLite 資料庫與題目包資料匯入，後續 spec（換班申請、審核、統計、一致性檢查）沿用這些基礎。

資料來源：`data/staff.json`、`data/roster.json`（虛構示範資料）。`data/swaps_seed.json` 不在本 spec 範圍，由後續 spec 匯入。

## 名詞

- **班位（Duty）**：某一天某一線別的一個值班，例如 `D001` = 2026-12-01 一線。
- **線別（Line）**：一線（`FIRST`）或二線（`SECOND`）。
- **假日**：週六、週日，或列於假日表的國定假日（見需求 4）。
- **題目包資料**：`data/` 資料夾內的 JSON 檔。

## 需求

### 需求 1：匯入題目包資料

**User Story：** 身為系統管理者，我希望系統第一次啟動時自動把題目包資料匯入資料庫，這樣不用手動建資料就能使用。

#### 驗收條件

1. WHEN 系統啟動且 `staff` 資料表為空 THEN 系統 SHALL 在同一個交易內匯入 `staff.json` 全部 8 筆醫師與 `roster.json` 全部 62 筆班位。
2. WHEN 系統啟動且 `staff` 資料表已有資料 THEN 系統 SHALL 跳過匯入，不重複寫入、不覆蓋現有資料。
3. WHEN 匯入時讀到線別值 `一線` 或 `二線` THEN 系統 SHALL 分別轉成 `FIRST`、`SECOND` 儲存。
4. IF 匯入資料有缺欄位、未知線別、引用不存在的醫師、或同一天同一線別重複 THEN 系統 SHALL 回滾整個匯入、在日誌中指出檔名與該筆資料的 `id`，並中止啟動。
5. 資料檔目錄 SHALL 可由設定 `app.seed-dir` 指定，預設為專案根目錄的 `data/`。

### 需求 2：查詢醫師清單

**User Story：** 身為使用者，我希望取得所有醫師清單，這樣前端才能提供醫師選單與身分切換。

#### 驗收條件

1. WHEN 前端呼叫 `GET /api/staff` THEN 系統 SHALL 回傳全部醫師的 `id`、`name`、`level`、`line`，依 `id` 排序。

### 需求 3：查詢月班表

**User Story：** 身為住院醫師，我希望看到整個月每一天的一線、二線值班人員，這樣我知道哪天誰值班。

#### 驗收條件

1. WHEN 前端呼叫 `GET /api/roster?month=2026-12` THEN 系統 SHALL 回傳該月每一天（12 月共 31 天）各一筆資料，依日期遞增排序。
2. 每一天的資料 SHALL 包含日期、星期、是否假日、假日名稱（無則為 `null`）、該日所有班位（`dutyId`、`line`、`staffId`、`staffName`）。
3. IF 某天某線別沒有班位 THEN 系統 SHALL 在該天的班位清單中省略該線別，而不是回傳錯誤。
4. IF `month` 參數缺少或格式不是 `YYYY-MM` THEN 系統 SHALL 回傳 HTTP 400 與說明訊息。
5. WHEN 查詢的月份沒有任何班位 THEN 系統 SHALL 仍回傳該月每一天，班位清單為空。

### 需求 4：假日判定

**User Story：** 身為總醫師，我希望系統用一致的規則判定假日，這樣假日班數統計才公平且各頁面一致。

#### 驗收條件

1. 系統 SHALL 將週六、週日判定為假日。
2. 系統 SHALL 將 `holiday` 資料表中的日期判定為假日，並回傳其名稱；初始資料包含 `2026-12-25 行憲紀念日`（待產品經理確認，見設計文件「待確認事項」）。
3. 假日判定 SHALL 由單一領域元件提供，後續 spec（值班統計、規則檢查）必須重用同一元件。

### 需求 5：個人班數統計

**User Story：** 身為住院醫師，我希望看到某位醫師當月的總班數與假日班數，這樣我能確認自己的值班量。

#### 驗收條件

1. WHEN 前端呼叫 `GET /api/staff/{staffId}/duty-summary?month=2026-12` THEN 系統 SHALL 回傳該醫師當月的總班數與假日班數。
2. 總班數 SHALL 等於該月該醫師名下的班位數；假日班數 SHALL 等於其中落在假日的班位數。
3. IF `staffId` 不存在 THEN 系統 SHALL 回傳 HTTP 404。
4. IF `month` 格式錯誤 THEN 系統 SHALL 回傳 HTTP 400。

### 需求 6：錯誤回應格式

**User Story：** 身為前端開發者，我希望所有錯誤用同一種格式回傳，這樣前端錯誤攔截器能統一處理。

#### 驗收條件

1. 系統 SHALL 以 RFC 9457 Problem Details（`application/problem+json`）回傳 4xx/5xx 錯誤，包含 `status`、`title`、`detail`。
2. 系統 SHALL NOT 在錯誤回應中暴露堆疊追蹤或 SQL 內容。

## 不在本 spec 範圍

- 登入與身分驗證（API 皆為唯讀，不驗證身分；身分機制於 US-3 審核流程 spec 決定）。
- 換班申請、`swaps_seed.json` 匯入、班表修改。
- 全體醫師統計排名（US-4）。
