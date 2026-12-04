# tw-groups 備忘

- 盤中訊號中心（`SIGNAL_KINDS`）新增、改名或改規則的分頁，同一次修改就要同步更新「訊號教學」（`build/client_body.html` 的 `#signalHelp` 清單），順序跟分頁列一致。（2026-09-24 使用者要求）
- 改前端：改 `build/client_body.html`／`build/assemble.js` → `node build/assemble.js` 產生 `src/index.js` → `node --check src/index.js` → push `main` 會觸發 Cloudflare 部署（`.github/workflows/deploy.yml`）。
- 部署流程在部署前會自動跑 `node scripts/page_syntax_check.js`（把首頁每一段 `<script>` 解析一次；語法錯會讓整頁空白，所以有錯就不部署）。它只看語法、沒有瀏覽器；改「每日名單」面板（`pkl` 開頭的程式）或下方工具列（`#toolbarBottom` 的 `.tb-btn`）時，推之前自己再跑 `node build/assemble.js && node scripts/pick_lists_check.js`（Playwright 實際點一輪，要全部通過）。（2026-12-04）
- 「每日名單」上的標示（注意／快被處置／處置／將處置；做空名單再加可當沖／不能先賣／不能當沖／當沖？）是後端回應時放在 `flags` 的，前端只負責畫（`pklFlagHtml`／`pklFlagNote`）：**只標示、不把股票從名單拿掉**；沒有 `flags`（舊版後端）＝什麼都不標；`flags.status` 不是 `ok`、或名單那天的公告還沒到齊，都要在畫面上寫出來——沒有資料不能看起來像「沒事」。（2026-12-04 使用者要求）
- 「每日名單」最上面的「13:10 尾盤預告」是後端（HanStock `pick_list_preview.py`）交易日 13:10 用即時報價先算、回應時接在名單上的：`preview.state` 是 `ahead`（那天的正式名單還沒出來，畫整張卡片 `pklPreviewCard`）或 `settled`（正式名單出來了，只畫一行對照 `pklSettledHtml`）；`previewNotice`（`waiting`／`computing`／`missing`）是今天的預告還沒有時的一行提示。**預告只是參考、不列入實盤成績**，卡片上要一直寫明「不是正式名單」和是幾點的報價算的；後端沒給這兩個欄位（舊版、或後端設 `HANSTOCK_PICK_PREVIEW=0` 關掉）＝什麼都不畫。等預告的那幾分鐘面板每 30 秒問一次（`pklPreviewWaiting`），Worker 對 `/api/pick-lists` 的快取在 13:09～13:31 縮成 20 秒（`pickListsCacheSeconds`），兩個要一起看。
- K 線圖「滑鼠指到那一根」的訊息（主圖的說明框 `kitTipDom`、副圖上寫的那一根的數字）統一放**左上角**，不要放右上角——右上角是最新那幾根 K 棒的位置，會擋到。改這一塊之後跑 `node build/assemble.js && node scripts/chart_hover_check.js`（Playwright 實際把滑鼠移上去量位置）。（2026-12-04 使用者要求）
- 沙盒連不到 Railway 後端跟 workers.dev；要查正式環境資料用 GitHub Actions 的 `ops.yml`（HanStock API 路徑）或 `fetch-url.yml`。
