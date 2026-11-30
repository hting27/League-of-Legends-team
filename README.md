# 英雄聯盟自動分組

從 Riot ID、組隊房間文字或遊戲截圖建立名單，依單雙／彈性積分較高者平衡紅藍方。召喚峽谷支援十人與五路安排；隨機單中支援 2～10 人，不分路線。

## GitHub Pages

首頁 **index.html 位於倉庫根目錄**，CSS 與程式已整合；圖片位於 assets/，使用相對路徑，可在專案網址的子目錄正常載入。

在倉庫 **Settings → Pages** 選擇：

- Source：Deploy from a branch
- Branch：main
- Folder：/(root)

儲存後，GitHub 會自動發布。更新根目錄檔案後會再次發布，不需要 Node 建置服務。

正式網址：https://hting27.github.io/League-of-Legends-team/

## OP.GG 自動查詢後端

正式網站已連接 Cloudflare Worker：https://league-of-legends-team-api.brown72015.workers.dev。GitHub Pages 提供網頁，Worker 負責 OP.GG 搜尋、等級、牌位及路線查詢。截圖辨識在瀏覽器執行。若 OP.GG 暫時無法提供資料，網頁會顯示錯誤並可手動修正，不會捏造牌位。

本專案已附 Cloudflare Worker，無需 Riot 或 OP.GG API 金鑰：

1. 安裝 Node.js，登入自己的 Cloudflare 帳號。
2. 在專案目錄執行 `npx wrangler login`，再執行 `npx wrangler deploy`。
3. 將部署取得的 Worker 網址填入根目錄 config.js 的 apiBaseUrl。
4. 執行 `npm run build:pages` 後，把 config.js 與重建的 index.html 提交至 main，等候 Pages 自動更新。首頁會依設定內容更新快取版本。

也可執行 `npm run build:api`，把 dist/server/index.js 的內容貼至 Cloudflare 管理頁面的 Worker 編輯器並部署。此版本只包含 API。

wrangler.toml 的 ALLOWED_ORIGINS 已設為 https://hting27.github.io。使用其他網域時，需同步調整來源；不需把密鑰放進前端或倉庫。

參考：[GitHub Pages 發布來源](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)、[Cloudflare Workers 部署](https://developers.cloudflare.com/workers/get-started/guide/)。

## 名單與候選

- 接受完整 Riot ID、名稱，或「等級 名稱」。
- 「名稱#標籤 進入組隊房間」只擷取 ID；「離開組隊房間」會移除該位玩家。依最後一筆房間事件決定是否仍在名單。
- 唯一同名同等級帳號直接配對；兩個以上同名同等級才需要選候選。
- 舊圖等級落後時，唯一同名帳號仍能配對。同名多人而無等級吻合時保留候選。
- 候選區只列出需要核對的人；全員自動配對後，只顯示「皆無候選，直接分組」。

截圖模式會定位左右兩隊的五列玩家，分開裁切名字與等級並放大辨識。可拖曳框選名單，也支援 Ctrl+V 貼上、拖曳或選檔。小字、複雜中文字或改名仍可能需要人工修正；不會猜補 #標籤或捏造查詢結果。

## 規則

單雙與彈性取換算分較高者。每大階 400 分、每小階 100 分，再加 LP；大師以上加實際 LP。未定級且沒有其他有效牌位時固定使用 750 分；查詢尚未取得的未知牌位使用房間已知玩家平均值暫估，參考分不是隱藏 MMR 或預測勝率。

召喚峽谷可兼顧牌位與常玩路線，也可全部隨機。隨機單中使用全部玩家，奇數時兩隊相差一人。支援其他方案、交換紅藍方、複製結果及手動編輯。

## 修改與驗證

- `npm run build`：重建根目錄首頁與 Worker。
- `npm run build:pages`：只重建根目錄首頁與圖片。
- `npm run build:api`：只建置 OP.GG API Worker。
- `npm run dev`：啟動本機完整預覽。
- `npm test`：檢查分隊、牌位換算、房間訊息、帳號配對與頁面解析。
- `node scripts/check-pages.mjs`：建置後檢查首頁、相對圖片路徑與後端 CORS。

編輯 web/ 下的來源後，請執行 `npm run build:pages`，並一起提交更新的根目錄 index.html。

中文字體微軟正黑體，英文 Arial。圖片來源記錄於 assets/SOURCES.md。玩家名單保存在自己的瀏覽器，不包含於此倉庫。這是玩家自製工具，非 Riot Games 或 OP.GG 官方產品。

娛樂模式為獨立分頁，上方「怎麼分？」可選召喚峽谷或隨機單中。只使用輸入名字（可包含完整 ID、等級和房間訊息），不查詢 OP.GG、不篩選候選、不顯示牌位分數。召喚峽谷需十人，隨機安排紅藍方及五路；隨機單中支援 2～10 人，奇數兩隊相差一人。提供重新隨機、交換紅藍方和複製。娛樂名單與一般模式的已查牌位資料分開保存在瀏覽器。
