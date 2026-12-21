/* ── 月報表：把每個月攤開來並排比較 ─────────────────────
   一年 12 個月一次看完，點月份展開細節              */
var Months = (function () {
  var state = { year: null, categoryId: null, open: null };

  function settings() { return Repo.settings(); }

  function ensureYear() {
    if (state.year == null) state.year = U.currentMonthCursor(settings()).year;
    return state.year;
  }

  /* 上個月的金額（1 月要往前一年拿） */
  function prevValue(rows, prevRows, i) {
    if (i > 0) return rows[i - 1];
    return prevRows ? prevRows[11] : null;
  }

  function valueOf(row) {
    if (!row) return null;
    /* 選了收入類別就看收入，否則一律看支出 */
    return state.categoryId && isIncomeCat(state.categoryId) ? row.income : row.expense;
  }
  function isIncomeCat(id) {
    var c = Repo.cat(id);
    return c && c.type === 'income';
  }

  function render() {
    var s = settings();
    var year = ensureYear();
    var cur = U.currentMonthCursor(s);
    var rows = Q.yearMonths(year, s, state.categoryId);
    var prevRows = Q.yearMonths(year - 1, s, state.categoryId);
    var catName = state.categoryId ? Repo.cat(state.categoryId).name : null;
    var h = '';

    /* ── 年份切換 ── */
    h += '<div class="periodbar">' +
      '<button class="nav" data-act="months-prev">‹</button>' +
      '<div class="now">' + year + ' 年</div>' +
      '<button class="nav" data-act="months-next" ' + (year >= cur.year ? 'disabled' : '') + '>›</button>' +
      '</div>';

    /* ── 年度摘要 ── */
    var live = rows.filter(function (r) { return !r.noData; });
    var totalExp = live.reduce(function (a, r) { return a + r.expense; }, 0);
    var totalInc = live.reduce(function (a, r) { return a + r.income; }, 0);
    var spent = live.filter(function (r) { return valueOf(r) > 0; });
    var avg = spent.length ? live.reduce(function (a, r) { return a + valueOf(r); }, 0) / live.length : 0;

    var prevLive = prevRows.filter(function (r) { return !r.noData; });
    var prevTotal = prevLive.reduce(function (a, r) { return a + (valueOf(r) || 0); }, 0);
    var shown = state.categoryId && isIncomeCat(state.categoryId) ? totalInc : totalExp;
    var yoy = prevTotal > 0 ? shown - prevTotal : null;

    h += '<div class="yearhero">' +
      '<div class="label">' + year + ' 年' +
      (catName
        ? ' · ' + U.esc(catName) + (isIncomeCat(state.categoryId) ? '收入' : '支出')
        : ' 總支出') + '</div>' +
      '<div class="m-xl money num">' + U.money(shown) + '</div>' +
      (yoy !== null
        ? '<div class="yoy"><span class="tag ' + (yoy > 0 ? 'up' : yoy < 0 ? 'down' : 'flat') + '">' +
          (yoy > 0 ? '▲ 比去年多 ' : yoy < 0 ? '▼ 比去年少 ' : '＝ 跟去年一樣 ') + U.money(Math.abs(yoy)) +
          '</span></div>'
        : '') +
      '<div class="split">' +
      (state.categoryId
        ? '<div><div class="label">有紀錄的月份</div><div class="v num">' + spent.length + ' 個月</div></div>' +
          '<div><div class="label">月平均</div><div class="v num">' + U.moneyR(avg) + '</div></div>' +
          '<div><div class="label">筆數</div><div class="v num">' + live.reduce(function (a, r) { return a + r.count; }, 0) + '</div></div>'
        : '<div><div class="label">總收入</div><div class="v num">' + U.money(totalInc) + '</div></div>' +
          '<div><div class="label">結餘</div><div class="v num">' + U.money(totalInc - totalExp, { signed: totalInc - totalExp < 0 }) + '</div></div>' +
          '<div><div class="label">月均支出</div><div class="v num">' + U.moneyR(avg) + '</div></div>') +
      '</div>';

    /* 年度走勢小圖 */
    var series = rows.map(function (r) {
      return { key: r.period.from, label: (r.mIndex + 1) + '月', value: r.noData ? 0 : (valueOf(r) || 0) };
    });
    h += '<div class="yearchart">' +
      Charts.bars(series, {
        height: 76, color: 'rgba(255,255,255,.55)', soft: 'rgba(255,255,255,.16)',
        highlightKey: rows[cur.mIndex] && year === cur.year ? rows[cur.mIndex].period.from : '__none'
      }) + '</div>';
    h += '</div>';

    /* ── 看哪一項 ── */
    h += catChips(year, s);

    /* ── 每月清單（最近的在上面） ── */
    var maxV = Math.max.apply(null, rows.map(function (r) { return r.noData ? 0 : (valueOf(r) || 0); }).concat([1]));
    h += '<div class="card"><div class="card-h"><span>📅</span><span class="t">每月' +
      (catName ? U.esc(catName) : '支出') + '</span><span class="spacer"></span>' +
      '<span class="more">點月份看細節</span></div>';

    var any = false;
    for (var i = 11; i >= 0; i--) {
      var r = rows[i];
      if (r.noData) continue;
      any = true;
      h += monthRow(r, prevValue(rows, prevRows, i), maxV, s);
    }
    if (!any) {
      h += UI.empty(year + ' 年還沒有紀錄', '換個年份看看，或先記幾筆 🌱', false);
    }
    h += '</div>';

    /* ── 年度觀察 ── */
    h += yearInsights(rows, prevRows, year, s);
    return h;
  }

  /* 類別切換：只列出這一年真的有花過的類別，依金額排序 */
  function catChips(year, s) {
    var p = { from: U.monthPeriodOf(year, 0, s).from, to: U.monthPeriodOf(year, 11, s).to, kind: 'year' };
    var used = Q.byCategory(p, 'expense').rows.concat(Q.byCategory(p, 'income').rows);
    var h = '<div class="chips" style="margin-bottom:10px">' +
      '<button class="chip ' + (state.categoryId ? '' : 'on') + '" data-act="months-cat" data-k="">全部支出</button>';
    h += used.map(function (c) {
      return '<button class="chip ' + (state.categoryId === c.categoryId ? 'on' : '') + '" ' +
        'data-act="months-cat" data-k="' + c.categoryId + '">' + c.emoji + ' ' + U.esc(c.name) + '</button>';
    }).join('') + '</div>';
    return h;
  }

  function monthRow(r, prev, maxV, s) {
    var v = valueOf(r) || 0;
    var pv = prev && !prev.noData ? (valueOf(prev) || 0) : null;
    var diff = pv === null ? null : v - pv;
    var pct = maxV ? (v / maxV * 100) : 0;
    var isOpen = state.open === r.mIndex;
    var color = state.categoryId ? Repo.cat(state.categoryId).color : 'var(--primary)';

    var h = '<div class="monthrow ' + (isOpen ? 'on' : '') + (r.isCurrent ? ' now' : '') + '">';
    h += '<button class="mhead" data-act="month-toggle" data-i="' + r.mIndex + '">' +
      '<span class="m">' + (r.mIndex + 1) + ' 月' + (r.isCurrent ? '<i>進行中</i>' : '') + '</span>' +
      (diff !== null && diff !== 0
        ? '<span class="tag ' + (diff > 0 ? 'up' : 'down') + '">' + (diff > 0 ? '▲' : '▼') + U.money(Math.abs(diff)) + '</span>'
        : (diff === 0 ? '<span class="tag flat">＝</span>' : '')) +
      '<span class="spacer"></span>' +
      '<span class="v num">' + U.money(v) + '</span>' +
      '<span class="arr">' + (isOpen ? '▴' : '▾') + '</span>' +
      '</button>';
    h += '<div class="bar"><i style="width:' + pct.toFixed(1) + '%;background:' + color + '"></i></div>';

    if (isOpen) h += monthDetail(r, s);
    return h + '</div>';
  }

  function monthDetail(r, s) {
    var h = '<div class="mdetail">';
    h += '<div class="mstats">' +
      '<div><span class="label">收入</span><span class="v num pos">' + U.money(r.income) + '</span></div>' +
      '<div><span class="label">支出</span><span class="v num">' + U.money(r.expense) + '</span></div>' +
      '<div><span class="label">結餘</span><span class="v num">' + U.money(r.net, { signed: r.net < 0 }) + '</span></div>' +
      '<div><span class="label">筆數</span><span class="v num">' + r.count + '</span></div>' +
      '</div>';

    if (!state.categoryId) {
      var d = Q.monthCategoryDiff(r.year, r.mIndex, s, 'expense');
      var top = d.rows.slice(0, 5);
      if (top.length) {
        h += '<div class="label" style="margin:12px 0 2px">花最多的類別</div>';
        h += top.map(function (c) {
          return '<div class="budget-row" style="padding:7px 0"><div class="top">' +
            '<span>' + c.emoji + '</span><span class="n">' + U.esc(c.name) + '</span>' +
            (c.diff !== null && Math.abs(c.diff) >= 1
              ? '<span class="delta ' + (c.diff > 0 ? 'trend-up' : 'trend-down') + '">' +
                (c.diff > 0 ? '▲' : '▼') + U.money(Math.abs(c.diff)) + '</span>'
              : (c.prev === null && d.hasPrev ? '<span class="delta faint">新增</span>' : '')) +
            '<span class="v num">' + U.money(c.amount) + '　' + c.pct.toFixed(0) + '%</span></div>' +
            '<div class="bar thin"><i style="width:' + c.pct + '%;background:' + c.color + '"></i></div></div>';
        }).join('');
      }
      var gone = d.gone.filter(function (x) { return x.prev >= 100; }).slice(0, 2);
      if (gone.length) {
        h += '<div class="insight" style="margin-top:10px"><span class="e">🍃</span><span>' +
          gone.map(function (x) { return x.emoji + U.esc(x.name); }).join('、') +
          ' 這個月完全沒花（上個月 ' + U.money(gone[0].prev) + '）。</span></div>';
      }
    }

    h += '<button class="btn sm block" style="margin-top:12px" data-act="month-stats" ' +
      'data-y="' + r.year + '" data-i="' + r.mIndex + '">看這個月的完整統計 ›</button>';
    return h + '</div>';
  }

  function yearInsights(rows, prevRows, year, s) {
    var live = rows.filter(function (r) { return !r.noData && (valueOf(r) || 0) > 0; });
    if (live.length < 2) return '';

    var hi = live[0], lo = live[0];
    live.forEach(function (r) {
      if ((valueOf(r) || 0) > (valueOf(hi) || 0)) hi = r;
      if ((valueOf(r) || 0) < (valueOf(lo) || 0)) lo = r;
    });
    var sum = live.reduce(function (a, r) { return a + (valueOf(r) || 0); }, 0);
    var avg = sum / live.length;
    var out = [];

    out.push({ e: '📈', html: '花最多的是 <b>' + (hi.mIndex + 1) + ' 月</b>，共 <b>' + U.money(valueOf(hi)) + '</b>，比月平均多 ' + U.moneyR(valueOf(hi) - avg) + '。' });
    out.push({ e: '🍃', html: '最省的是 <b>' + (lo.mIndex + 1) + ' 月</b>，只花了 <b>' + U.money(valueOf(lo)) + '</b>。' });
    out.push({ e: '🧮', html: '這 ' + live.length + ' 個月平均一個月 <b>' + U.moneyR(avg) + '</b>。' });

    /* 最近兩個月的走向 */
    if (live.length >= 2) {
      var last = live[live.length - 1], prev2 = live[live.length - 2];
      var d = (valueOf(last) || 0) - (valueOf(prev2) || 0);
      if (Math.abs(d) >= 100) {
        out.push({
          e: d > 0 ? '👀' : '💚',
          html: '最近一個有紀錄的月份（' + (last.mIndex + 1) + ' 月）比前一個月' +
            (d > 0 ? '多花了 <b>' + U.money(d) + '</b>。' : '少花了 <b>' + U.money(-d) + '</b>，不錯！')
        });
      }
    }

    if (!state.categoryId) {
      var p = { from: U.monthPeriodOf(year, 0, s).from, to: U.monthPeriodOf(year, 11, s).to, kind: 'year' };
      var top = Q.byCategory(p, 'expense').rows.slice(0, 3);
      if (top.length) {
        out.push({
          e: '🏆',
          html: '今年花最多的是 ' + top.map(function (c) {
            return c.emoji + '<b>' + U.esc(c.name) + '</b> ' + U.money(c.amount);
          }).join('、') + '。'
        });
      }
    }

    return '<div class="card"><div class="card-h"><span>🔍</span><span class="t">' + year + ' 年的觀察</span></div>' +
      out.map(function (m) { return '<div class="insight"><span class="e">' + m.e + '</span><span>' + m.html + '</span></div>'; }).join('') +
      '</div>';
  }

  /* ---------- 對外 ---------- */
  function handle(act, key, el) {
    var s = settings();
    if (act === 'months-prev') { ensureYear(); state.year--; state.open = null; return true; }
    if (act === 'months-next') {
      ensureYear();
      if (state.year < U.currentMonthCursor(s).year) { state.year++; state.open = null; }
      return true;
    }
    if (act === 'months-cat') { state.categoryId = key || null; state.open = null; return true; }
    if (act === 'month-toggle') {
      var i = parseInt(el.dataset.i, 10);
      state.open = state.open === i ? null : i;
      return true;
    }
    return false;
  }

  function openMonthInStats(year, mIndex) {
    Stats.setKind('month');
    Stats.state.offset = U.monthOffsetOf(year, mIndex, settings());
    Stats.state.type = 'expense';
  }

  function topbar() {
    return '<button class="iconbtn" data-act="back">‹</button>' +
      '<div><h1>月報表 📅</h1><div class="sub">每個月攤開來比一比</div></div>';
  }

  return { render: render, topbar: topbar, handle: handle, openMonthInStats: openMonthInStats, state: state };
})();
