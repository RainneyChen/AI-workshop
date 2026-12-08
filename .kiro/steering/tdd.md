# TDD 開發規範（本專案）

本專案（`backend/` Spring Boot、專案根目錄的 Angular 前端）一律採用 TDD：先寫測試、確認失敗，再寫實作讓測試通過。

本檔與全域 `testing-strategy` 一起適用。兩者衝突時，「測試先寫」以本檔為準；「測試範圍、測試類型、執行成本」仍以 `testing-strategy` 為準。

## 1. 每個模組的循環：紅 → 綠 → 重構

1. **紅**：先寫測試。同時建立受測類別/函式的最小骨架（只有簽章，方法體丟 `UnsupportedOperationException` 或 `throw new Error('not implemented')`），讓測試能編譯、並因為 assertion 或未實作而失敗。
   - 只跑這個測試檔，確認它失敗，且失敗原因是「功能還沒做」。
   - 如果紅燈階段測試就通過了，代表測試沒測到東西，先修測試。
2. **綠**：寫剛好能讓測試通過的實作，再跑同一個測試檔確認全部通過。
3. **重構**：整理程式碼，每次整理後重跑同一個測試檔，維持綠燈。

## 2. 哪些要 TDD

| 要先寫測試 | 不另寫測試（由 checkpoint 實際執行驗證） |
|---|---|
| domain 純函式與實體邏輯 | Controller 接線、DTO/VO 映射 |
| application service / use case 中有判斷、組裝、排序的邏輯 | 只做委派的方法 |
| 資料匯入、規則檢查、狀態機 | HttpClient API service |
| 前端 store（signal 狀態轉換、競態處理） | 純顯示的 UI 元件 |

- 測試一律用範例測試（example-based）。屬性測試只在 `testing-strategy` 第 2 節條件成立時使用。
- 標 `*` 的選填測試（元件、MockMvc、E2E）不屬於 TDD 循環，照 `testing-strategy` 延後批次補。

## 3. 生成 spec tasks 的格式

每個需要 TDD 的模組，拆成「測試在前、實作在後」兩個子任務：

```markdown
- [ ] N. <模組名稱>
  - [ ] N.1 撰寫測試（紅）
    - 建立 <類別> 最小骨架
    - 測試案例：<成功路徑 + 1~2 個關鍵邊界，寫出具體輸入與預期值>
    - 執行 <單一測試指令>，確認失敗原因為未實作
  - [ ] N.2 實作（綠）
    - <實作內容>
    - 執行同一測試指令，確認全部通過
```

不可以把測試子任務排在實作子任務之後。

## 4. 執行時的規則

- 不要為了讓測試通過而修改測試的預期值。認為測試寫錯時，先說明錯在哪、依據哪條需求，再改。
- 修 bug 時，先寫一個能重現 bug 的失敗測試，再修。
- 紅燈與綠燈都只跑受影響的測試檔；只有最後的 checkpoint 才跑全量。
- 失敗輸出只讀 assertion 訊息與相關數行。同一個失敗連續修兩次仍未過，就停下來說明根因。

## 5. 單一測試指令

- 後端：`./mvnw test -Dtest=<TestClass>`（多個用逗號分隔）
- 前端（Angular 22、`@angular/build:unit-test` + Vitest）：在專案根目錄執行 `npx ng test --watch=false --include=<spec 檔路徑>`（例如 `--include=src/app/app.component.spec.ts`），需依 `pwsh-npm-workaround` 用背景程序執行。`--include` 只篩選要跑的測試，其他 spec 有編譯錯誤時仍會整體失敗，處理方式見 `~/.kiro/steering/frontend/ISSUE_FIXED.md`
