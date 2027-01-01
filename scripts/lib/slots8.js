// 檢查副圖格子用（見 client_body.html 的 SUBP_V8）：存的那一串最後多一個「+8」＝自己改過、照那幾格，沒有＝看的時候往後湊滿 8 格。
// seed8：種進 localStorage 的 chartSubp… 當成自己改過的（要試「以前存的」就傳 raw，不加）；LSP：頁面裡讀回來、拿掉那個記號再比
const seed8 = (store) => store && Object.fromEntries(Object.entries(store).map(([k, v]) => [k, /^chartSubp/.test(k) && v && !/\+8$/.test(v) ? v + ',+8' : v]));
const lsp = () => { window.LSP = (k) => { const v = localStorage.getItem(k); return v === null ? null : v.replace(/,?\+8$/, ''); }; };
module.exports = { seed8, lsp };
