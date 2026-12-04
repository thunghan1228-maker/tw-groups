# tw-groups 備忘

- 盤中訊號中心（`SIGNAL_KINDS`）新增、改名或改規則的分頁，同一次修改就要同步更新「訊號教學」（`build/client_body.html` 的 `#signalHelp` 清單），順序跟分頁列一致。（2026-09-24 使用者要求）
- 改前端：改 `build/client_body.html`／`build/assemble.js` → `node build/assemble.js` 產生 `src/index.js` → `node --check src/index.js` → push `main` 會觸發 Cloudflare 部署（`.github/workflows/deploy.yml`）。
- 部署流程在部署前會自動跑 `node scripts/page_syntax_check.js`（把首頁每一段 `<script>` 解析一次；語法錯會讓整頁空白，所以有錯就不部署）。它只看語法、沒有瀏覽器；改「每日名單」面板（`pkl` 開頭的程式）或下方工具列（`#toolbarBottom` 的 `.tb-btn`）時，推之前自己再跑 `node build/assemble.js && node scripts/pick_lists_check.js`（Playwright 實際點一輪，要全部通過）。（2026-12-04）
- K 線圖「滑鼠指到那一根」的訊息（主圖的說明框 `kitTipDom`、副圖上寫的那一根的數字）統一放**左上角**，不要放右上角——右上角是最新那幾根 K 棒的位置，會擋到。改這一塊之後跑 `node build/assemble.js && node scripts/chart_hover_check.js`（Playwright 實際把滑鼠移上去量位置）。（2026-12-04 使用者要求）
- 沙盒連不到 Railway 後端跟 workers.dev；要查正式環境資料用 GitHub Actions 的 `ops.yml`（HanStock API 路徑）或 `fetch-url.yml`。
