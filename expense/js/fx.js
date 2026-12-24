/* ── 外幣：幣別清單、匯率記憶、換算 ─────────────────────
   交易的 amount 永遠是台幣（統計、預算都不用改），
   外幣交易另外記 currency / origAmount / fxRate。          */
var FX = (function () {
  /* 預設匯率只是起點（1 外幣 = 多少台幣），第一次用請照實際匯率改，之後會記住 */
  var LIST = [
    { code: 'TWD', name: '台幣',   flag: '🇹🇼', rate: 1 },
    { code: 'USD', name: '美元',   flag: '🇺🇸', rate: 32 },
    { code: 'JPY', name: '日圓',   flag: '🇯🇵', rate: 0.21 },
    { code: 'HKD', name: '港幣',   flag: '🇭🇰', rate: 4.1 },
    { code: 'CNY', name: '人民幣', flag: '🇨🇳', rate: 4.4 },
    { code: 'MYR', name: '馬幣',   flag: '🇲🇾', rate: 7.2 },
    { code: 'KRW', name: '韓元',   flag: '🇰🇷', rate: 0.023 },
    { code: 'THB', name: '泰銖',   flag: '🇹🇭', rate: 0.95 },
    { code: 'SGD', name: '新幣',   flag: '🇸🇬', rate: 24 },
    { code: 'EUR', name: '歐元',   flag: '🇪🇺', rate: 35 },
    { code: 'GBP', name: '英鎊',   flag: '🇬🇧', rate: 41 },
    { code: 'AUD', name: '澳幣',   flag: '🇦🇺', rate: 21 },
    { code: 'VND', name: '越南盾', flag: '🇻🇳', rate: 0.0013 }
  ];

  function info(code) {
    return LIST.filter(function (c) { return c.code === code; })[0] || LIST[0];
  }
  function isForeign(code) { return !!code && code !== 'TWD'; }

  /* 匯率：先用記住的，沒有就用預設 */
  function rate(code) {
    if (!isForeign(code)) return 1;
    var r = (Repo.settings().fxRates || {})[code];
    return r > 0 ? r : info(code).rate;
  }
  function rateIsSaved(code) {
    return !isForeign(code) || ((Repo.settings().fxRates || {})[code] > 0);
  }
  function setRate(code, r) {
    r = Number(r);
    if (!isForeign(code) || !(r > 0)) return;
    Store.mutate(function (s) {
      s.settings.fxRates = Object.assign({}, s.settings.fxRates || {});
      s.settings.fxRates[code] = r;
    }, { silent: true });
  }

  function toTWD(orig, r) { return Math.round((Number(orig) || 0) * (Number(r) || 0)); }

  /* 新增一筆時預設哪個幣別：24 小時內記過外幣就沿用（出國期間不用每筆切） */
  function defaultCurrency() {
    var s = Repo.settings();
    if (!isForeign(s.lastCurrency) || !s.lastCurrencyAt) return 'TWD';
    var age = Date.now() - new Date(s.lastCurrencyAt).getTime();
    return age >= 0 && age < 24 * 3600 * 1000 ? s.lastCurrency : 'TWD';
  }
  function rememberCurrency(code) {
    Store.mutate(function (s) {
      s.settings.lastCurrency = code || 'TWD';
      s.settings.lastCurrencyAt = new Date().toISOString();
    }, { silent: true });
  }

  /* 列表上顯示原幣，例如「🇯🇵 JPY 1,200」 */
  function origLabel(t) {
    if (!t || !isForeign(t.currency) || t.origAmount == null) return '';
    return info(t.currency).flag + ' ' + t.currency + ' ' + U.money(t.origAmount, { bare: true });
  }

  return {
    LIST: LIST, info: info, isForeign: isForeign, rate: rate, rateIsSaved: rateIsSaved,
    setRate: setRate, toTWD: toTWD, defaultCurrency: defaultCurrency,
    rememberCurrency: rememberCurrency, origLabel: origLabel
  };
})();
