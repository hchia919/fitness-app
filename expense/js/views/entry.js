/* ── ＋記帳 sheet：3 次觸碰完成一筆 ─────────────────────
   任何頁面都能呼出，不佔用底部導航                    */
var Entry = (function () {
  var st = null;   /* 目前編輯狀態 */
  var api = null;
  var lp = null;      /* 類別長按控制器 */
  var lpSub = null;   /* 細項長按控制器 */

  function sortedCats(type) {
    var arr = Repo.cats({ type: type });
    if (Repo.settings().catSort === 'custom') return arr;
    return arr.slice().sort(function (a, b) {
      var d = (b.usageCount || 0) - (a.usageCount || 0);
      return d !== 0 ? d : (a.order - b.order);
    });
  }

  function open(opts) {
    opts = opts || {};
    var tx = opts.tx || null;
    var cats;
    st = {
      editId: tx ? tx.id : null,
      type: tx ? tx.type : (opts.type || 'expense'),
      buf: tx ? String(FX.isForeign(tx.currency) && tx.origAmount != null ? tx.origAmount : tx.amount) : '',
      acc: [],
      categoryId: tx ? tx.categoryId : (opts.categoryId || null),
      subId: tx ? (tx.subId || null) : (opts.subId || null),
      paymentMethodId: tx ? tx.paymentMethodId : (opts.paymentMethodId || Repo.settings().lastPaymentId),
      date: tx ? tx.date : (opts.date || U.today()),
      note: tx ? tx.note : (opts.note || ''),
      showMore: !!(tx && (tx.note || tx.date !== U.today() || FX.isForeign(tx.currency))),
      recurringId: tx ? tx.recurringId : null,
      currency: tx ? (FX.isForeign(tx.currency) ? tx.currency : 'TWD') : FX.defaultCurrency(),
      rate: 1
    };
    st.rate = (tx && FX.isForeign(tx.currency) && tx.fxRate > 0) ? tx.fxRate : FX.rate(st.currency);
    st._initial = snapshot();
    if (!st.categoryId) {
      cats = sortedCats(st.type);
      st.categoryId = cats.length ? cats[0].id : null;
    }
    api = UI.sheet({
      flex: true,
      title: titleHTML(),
      body: render(),
      onMount: function (a) { bind(a); attachLongPress(a); fit(a.el); },
      onClose: function () { st = null; api = null; lp = null; lpSub = null; },
      confirmClose: isDirty,
      confirmTitle: tx ? '修改還沒存，要放棄嗎？' : '這筆還沒存，要放棄嗎？',
      confirmText: '按「繼續記」回去，剛剛輸入的都還在。'
    });
  }

  /* 有沒有填到一半：新增時有輸入金額或備註、編輯時有改過任何東西 */
  function snapshot() {
    return JSON.stringify([st.type, st.buf, st.acc, st.categoryId, st.subId, st.paymentMethodId,
      st.date, st.note, st.currency, st.rate]);
  }
  function isDirty() {
    if (!st) return false;
    if (st.editId) return snapshot() !== st._initial;
    return value() > 0 || !!(st.note && st.note.trim());
  }

  /* ---------- 金額計算 ---------- */
  function value() {
    var s = st.acc.reduce(function (a, x) { return a + x; }, 0);
    return s + (st.buf === '' ? 0 : (parseFloat(st.buf) || 0));
  }
  /* 換成台幣後的金額（台幣交易就是原值） */
  function twdValue() {
    return FX.isForeign(st.currency) ? FX.toTWD(value(), st.rate) : value();
  }
  function fxLine() {
    if (!FX.isForeign(st.currency)) return '';
    return '≈ ' + U.money(twdValue()) + ' 台幣（1 ' + st.currency + ' = ' + st.rate + '）';
  }
  function exprText() {
    if (!st.acc.length) return '';
    return st.acc.map(function (x) { return U.money(x, { bare: true }); }).join(' + ') + (st.buf ? ' + ' + st.buf : ' +');
  }

  function press(k) {
    UI.haptic(8);
    if (k === 'del') {
      if (st.buf) st.buf = st.buf.slice(0, -1);
      else if (st.acc.length) st.buf = String(st.acc.pop());
    } else if (k === 'plus') {
      if (st.buf !== '') { st.acc.push(parseFloat(st.buf) || 0); st.buf = ''; }
    } else if (k === '.') {
      if (st.buf.indexOf('.') < 0) st.buf = (st.buf === '' ? '0' : st.buf) + '.';
    } else if (k === '00') {
      if (st.buf !== '' && st.buf !== '0') st.buf = capped(st.buf + '00');
    } else {
      if (st.buf === '0') st.buf = k; else st.buf = capped(st.buf + k);
    }
    paintAmount();
  }
  function capped(s) {
    var parts = s.split('.');
    if (parts[0].length > 9) return s.slice(0, -1);
    if (parts[1] && parts[1].length > 2) return s.slice(0, -1);
    return s;
  }

  function paintAmount() {
    var v = value();
    var d = api.el.querySelector('[data-amt]');
    var e = api.el.querySelector('[data-expr]');
    var go = api.el.querySelector('[data-go]');
    if (d) {
      d.textContent = st.buf && !st.acc.length
        ? U.money(st.buf, { bare: true })
        : U.money(v, { bare: true });
      d.classList.toggle('zero', !v);
    }
    if (e) e.textContent = exprText();
    var fl = api.el.querySelector('[data-fxline]');
    if (fl) fl.textContent = fxLine();
    if (go) go.disabled = !(v > 0) || !st.categoryId;
  }

  /* ---------- 畫面 ---------- */
  /* 標題列：記一筆／編輯這筆 + 支出收入切換（+ 編輯時的刪除） */
  function titleHTML() {
    return '<div class="ent-head"><span class="ent-title">' + (st.editId ? '✏️ 編輯這筆' : '🐷 記一筆') + '</span>' +
      '<div class="seg ent-seg">' +
      '<button data-type="expense" class="' + (st.type === 'expense' ? 'on' : '') + '">支出</button>' +
      '<button data-type="income" class="' + (st.type === 'income' ? 'on' : '') + '">收入</button></div>' +
      (st.editId ? '<button class="iconbtn ent-del" data-del aria-label="刪除這筆">🗑</button>' : '') +
      '</div>';
  }

  function render() {
    var cats = sortedCats(st.type);
    var pays = Repo.pays();
    var combos = st.editId ? [] : Q.quickCombos(3, st.type);
    var v = value();
    var c = st.categoryId ? Repo.cat(st.categoryId) : null;
    var sb = (st.categoryId && st.subId) ? Repo.sub(st.categoryId, st.subId) : null;
    var foreign = FX.isForeign(st.currency);
    var h = '';

    /* ── 上方金額卡：選了什麼、多少錢、備註，一眼看完 ── */
    var cc = c ? c.color : '#BDBDBD';
    h += '<div class="ent-card' + (st.type === 'income' ? ' income' : '') + '" style="--cc:' + cc +
      ';background:linear-gradient(135deg,' + U.tint(cc, .28) + ' 0%,' + U.tint(cc, .06) + ' 55%,var(--card) 100%)">' +
      '<div class="ent-row">' +
      '<span class="ent-badge" style="background:' + U.tint(cc, .3) + '">' + (c ? c.emoji : '🏷️') + '</span>' +
      '<span class="ent-what"><span class="ent-cname">' + U.esc(c ? c.name : '選類別') + '</span>' +
      (sb ? '<span class="ent-sname">' + U.esc(sb.name) + '</span>' : '') + '</span>' +
      '<span class="amount-display"><span class="cur">' + (foreign ? st.currency : '$') + '</span>' +
      '<span class="v num ' + (v ? '' : 'zero') + '" data-amt>' + U.money(v, { bare: true }) + '</span></span>' +
      '</div>' +
      '<div class="amount-expr num" data-expr>' + exprText() + '</div>' +
      (foreign
        ? '<div class="ent-fx"><span>1 ' + st.currency + ' =</span>' +
          '<input class="ent-rate num" data-rate data-keep="entry-rate" type="number" inputmode="decimal" step="any" min="0" value="' + st.rate + '">' +
          '<span>台幣</span><span class="ent-fxv num" data-fxline>' + fxLine() + '</span></div>' +
          (FX.rateIsSaved(st.currency) ? '' : '<div class="ent-hint">預估匯率，請改成實際匯率</div>')
        : '') +
      '<input class="ent-note" data-note data-keep="entry-note" placeholder="📝 加備註（例：星巴克、小七早餐）" value="' + U.esc(st.note) + '">' +
      '</div>';

    /* ── 中間可捲動：常用、類別、細項 ── */
    h += '<div class="entry-scroll">';
    if (combos.length) {
      st._combos = combos;
      h += '<div class="quick">' + combos.map(function (t, i) {
        var qc = Repo.cat(t.categoryId);
        return '<button class="quickpill" data-combo="' + i + '">' +
          '<span class="e">' + qc.emoji + '</span>' +
          '<span>' + U.esc(t.note || Repo.subName(t) || qc.name) + '</span>' +
          '<span class="a">' + U.money(t.amount) + '</span></button>';
      }).join('') + '</div>';
    }
    h += '<div class="catgrid">' +
      cats.map(function (x) {
        var on = x.id === st.categoryId;
        return '<button class="catcell' + (on ? ' on' : '') + '" data-cat="' + x.id + '" style="--cc:' + x.color + '">' +
          '<span class="e" style="background:' + U.tint(x.color, on ? .38 : .16) + '">' + x.emoji + '</span>' +
          '<span class="n">' + U.esc(x.name) + '</span></button>';
      }).join('') +
      '<button class="catcell ghost" data-newcat><span class="e">＋</span><span class="n">新類別</span></button>' +
      '<button class="catcell ghost" data-managecats><span class="e">✎</span><span class="n">管理</span></button>' +
      '</div>';
    h += '</div>';

    /* ── 下方固定：細項、付款、日期幣別、鍵盤 ── */
    h += '<div class="entry-foot">';
    h += subRow();
    h += payRow(pays);
    h += metaRow();
    h += '<div class="keypad">' +
      key('7') + key('8') + key('9') + opKey('del', '⌫') +
      key('4') + key('5') + key('6') + opKey('plus', '＋') +
      key('1') + key('2') + key('3') +
      '<button class="key go" data-go ' + (v > 0 && st.categoryId ? '' : 'disabled') + '><span class="gi">✓</span>' + (st.editId ? '儲存' : '完成') + '</button>' +
      key('0') + key('00') + key('.') +
      '</div>';
    return h + '</div>';
  }

  /* 日期與幣別：常用的直接一按，其他日期／幣別點了跳出手機內建選單 */
  function metaRow() {
    var t = U.today(), y = U.addDays(t, -1);
    var other = st.date !== t && st.date !== y;
    var ci = FX.info(st.currency);
    return '<div class="metarow">' +
      '<button class="mchip' + (st.date === t ? ' on' : '') + '" data-date="' + t + '">今天</button>' +
      '<button class="mchip' + (st.date === y ? ' on' : '') + '" data-date="' + y + '">昨天</button>' +
      '<label class="mchip pick' + (other ? ' on' : '') + '">📅 ' + (other ? U.fmtDate(st.date) : '其他日期') +
      '<input type="date" data-datepick value="' + st.date + '" aria-label="選日期"></label>' +
      '<span class="mspace"></span>' +
      '<label class="mchip pick' + (FX.isForeign(st.currency) ? ' on' : '') + '">' + ci.flag + ' ' + st.currency + ' ▾' +
      '<select data-cur aria-label="幣別">' +
      FX.LIST.map(function (x) {
        return '<option value="' + x.code + '"' + (x.code === st.currency ? ' selected' : '') + '>' +
          x.flag + ' ' + x.code + ' ' + x.name + '</option>';
      }).join('') + '</select></label>' +
      '</div>';
  }
  function payRow(pays) {
    /* 編輯舊紀錄時，原本用的付款方式若已封存，也要看得到 */
    if (st.paymentMethodId && !pays.some(function (p) { return p.id === st.paymentMethodId; })) {
      var cur = Repo.pays(true).filter(function (p) { return p.id === st.paymentMethodId; })[0];
      if (cur) pays = pays.concat([cur]);
    }
    var cols = Math.min(5, Math.max(3, pays.length));
    return '<div class="payrow' + (pays.length > 5 ? ' many' : '') + '" style="grid-template-columns:repeat(' + cols + ',minmax(0,1fr))">' +
      pays.map(function (p) {
        return '<button class="paycell' + (p.id === st.paymentMethodId ? ' on' : '') + '" data-pay="' + p.id + '">' +
          '<span class="e">' + p.emoji + '</span><span class="n">' + U.esc(p.name) + '</span></button>';
      }).join('') + '</div>';
  }
  function key(k) { return '<button class="key num" data-k="' + k + '">' + k + '</button>'; }
  function opKey(k, label) { return '<button class="key op" data-k="' + k + '">' + label + '</button>'; }


  /* 細項列。永遠存在（沒有細項時顯示新增入口），版面高度才不會跳 */
  function subRow() {
    var subs = st.categoryId ? Repo.subsOf(st.categoryId) : [];
    var c = st.categoryId ? Repo.cat(st.categoryId) : null;
    var h = '<div class="subrow">';
    if (!subs.length) {
      h += '<button class="chip subadd" data-newsub>＋ 幫「' + U.esc(c ? c.name : '') + '」加細項（可略過）</button>';
    } else {
      h += subs.map(function (sb) {
        return '<button class="chip ' + (sb.id === st.subId ? 'on' : '') + '" data-sub="' + sb.id + '">' +
          U.esc(sb.name) + '</button>';
      }).join('');
      /* ＋ 和 ✎ 接在最後面，不再蓋住細項 */
      h += '<button class="chip subadd" data-newsub aria-label="新增細項">＋</button>' +
        '<button class="chip subadd" data-managesubs aria-label="管理細項">✎</button>';
    }
    return h + '</div>';
  }

  /* 現場新增細項並直接選起來 */
  function newSubSheet() {
    if (!st.categoryId) return;
    var c = Repo.cat(st.categoryId);
    var catId = st.categoryId;
    UI.sheet({
      center: true, title: '幫「' + U.esc(c.name) + '」加一個細項',
      body: '<input class="input" id="sub-name" placeholder="例：早餐、公車、停車" maxlength="12">' +
        '<div class="tiny faint" style="margin:8px 0 14px">之後記這個類別時就會出現在細項列。</div>' +
        '<button class="btn primary block" id="sub-ok">新增並選起來</button>',
      onMount: function (a) {
        var input = a.el.querySelector('#sub-name');
        input.focus();
        function save() {
          var id = Repo.addSub(catId, input.value);
          if (!id) { UI.toast('先輸入名稱', '✏️'); return; }
          if (st && st.categoryId === catId) st.subId = id;
          a.close();
          repaint();
          UI.toast('細項加好了', '🏷️');
        }
        a.el.querySelector('#sub-ok').onclick = save;
        input.onkeydown = function (e) { if (e.key === 'Enter') save(); };
      }
    });
  }

  function repaint() {
    if (!api || !st) return;          /* 面板已經關掉就不用重繪 */
    var cs = sortedCats(st.type);
    if (!cs.some(function (c) { return c.id === st.categoryId; })) {
      st.categoryId = cs.length ? cs[0].id : null;
      st.subId = null;
    }
    if (st.subId && !Repo.sub(st.categoryId, st.subId)) st.subId = null;
    var snap = UI.captureFocus();
    var pos = scrollPos();
    api.setTitle(titleHTML());
    api.setBody(render());
    bind(api);
    fit();
    restoreScroll(pos);
    UI.restoreFocus(snap);
  }

  /* 重畫時記住每一塊捲到哪裡，點完不會整個跳回最上面 */
  var SCROLLERS = ['.entry-scroll', '.catgrid', '.subrow', '.payrow', '.quick'];
  function scrollPos() {
    var r = {};
    if (!api) return r;
    SCROLLERS.forEach(function (sel) {
      var el = api.el.querySelector(sel);
      if (el) r[sel] = [el.scrollTop, el.scrollLeft];
    });
    return r;
  }
  function restoreScroll(r) {
    if (!api) return;
    Object.keys(r).forEach(function (sel) {
      var el = api.el.querySelector(sel);
      if (el) { el.scrollTop = r[sel][0]; el.scrollLeft = r[sel][1]; }
    });
  }

  /* 類別格只顯示完整的整排，不切一半：
     依這支手機還剩多少高度，算出最多能放幾整排 */
  function fit(root) {
    root = root || (api && api.el);
    if (!root) return;
    var scroll = root.querySelector('.entry-scroll');
    var grid = root.querySelector('.catgrid');
    var foot = root.querySelector('.entry-foot');
    if (!scroll || !grid || !grid.children[0]) return;

    var gap = parseFloat(getComputedStyle(grid).rowGap || '8') || 8;
    var rowH = grid.children[0].getBoundingClientRect().height + gap;
    if (!(rowH > gap)) return;

    grid.style.maxHeight = '0px';
    var totalRows = Math.max(1, Math.round((grid.scrollHeight + gap) / rowH));
    /* 直接量「沒有類別格」時整張面板多高，比逐項加總可靠（邊距不會漏算） */
    var base = root.getBoundingClientRect().height;

    var avail = window.innerHeight * 0.92 - base;
    var rows = Math.max(2, Math.min(totalRows, Math.floor((avail + gap) / rowH)));
    grid.style.maxHeight = (rows * rowH - gap) + 'px';

    /* 第二道保險：上面是用「理論可用高度」算的，若實際捲動區更矮
       （細項列展開、小螢幕…），再依實際高度收到整排，絕不切一半 */
    var others = scroll.scrollHeight - grid.getBoundingClientRect().height;
    /* 矮螢幕把「常用」排到類別下面（要捲才看到），不佔類別的位置 */
    var q = scroll.querySelector('.quick');
    if (q && getComputedStyle(q).order === '2') others -= q.getBoundingClientRect().height;
    var realRows = Math.floor((scroll.clientHeight - others + gap) / rowH);
    if (realRows >= 1 && realRows < rows) {
      grid.style.maxHeight = (realRows * rowH - gap) + 'px';
    }
  }

  /* 長按類別 → 直接編輯（改名、換 emoji、換顏色、刪除） */
  function attachLongPress(a) {
    lp = UI.longPress(a.el, '[data-cat]', function (el) {
      Manage.editCategorySheet(el.dataset.cat, function () { repaint(); });
    });
    /* 長按細項 → 就地改名或刪除 */
    lpSub = UI.longPress(a.el, '[data-sub]', function (el) {
      Manage.subQuickEdit(st.categoryId, el.dataset.sub, function () { repaint(); });
    });
  }

  /* ---------- 事件 ---------- */
  function bind(a) {
    var root = a.el;
    root.onclick = function (e) {
      var t = e.target.closest('button, input');
      if (!t) return;

      if (t.dataset.k != null) { press(t.dataset.k); return; }
      if (t.dataset.type) {
        if (st.type === t.dataset.type) return;
        st.type = t.dataset.type;
        var cs = sortedCats(st.type);
        if (!cs.some(function (c) { return c.id === st.categoryId; })) {
          st.categoryId = cs.length ? cs[0].id : null;
          st.subId = null;
        }
        repaint(); return;
      }
      if (t.dataset.cat) {
        if (lp && lp.consumed()) return;            /* 長按剛開了編輯視窗，別再選取 */
        if (st.categoryId !== t.dataset.cat) st.subId = null;   /* 細項屬於類別 */
        st.categoryId = t.dataset.cat; UI.haptic(10); repaint(); return;
      }
      if (t.dataset.sub) {
        if (lpSub && lpSub.consumed()) return;      /* 長按剛開了編輯視窗，別再選取 */
        st.subId = (st.subId === t.dataset.sub) ? null : t.dataset.sub;  /* 再按一次取消 */
        UI.haptic(8); repaint(); return;
      }
      if (t.hasAttribute('data-newsub')) { newSubSheet(); return; }
      if (t.hasAttribute('data-managesubs')) {
        if (st.categoryId) Manage.subsSheet(st.categoryId, repaint);
        return;
      }
      if (t.hasAttribute('data-managecats')) { Manage.categorySheet(repaint); return; }
      if (t.hasAttribute('data-newcat')) { Manage.newCategorySheet(st.type, function (id) { st.categoryId = id; repaint(); }); return; }
      if (t.dataset.date) { st.date = t.dataset.date; repaint(); return; }
      if (t.dataset.pay) {
        st.paymentMethodId = t.dataset.pay;
        UI.haptic(8);
        var cells = root.querySelectorAll('[data-pay]');
        for (var i = 0; i < cells.length; i++) cells[i].classList.toggle('on', cells[i].dataset.pay === st.paymentMethodId);
        return;
      }
      if (t.hasAttribute('data-toggle-more')) {
        st.showMore = !st.showMore; repaint();
        if (st.showMore) {                       /* 展開後自動捲到日期／付款那一區 */
          var sc = api && api.el.querySelector('.entry-scroll');
          if (sc) sc.scrollTop = sc.scrollHeight;
        }
        return;
      }
      if (t.dataset.combo) { applyCombo(t.dataset.combo); return; }
      if (t.hasAttribute('data-go')) { save(t); return; }
      if (t.hasAttribute('data-del')) { removeTx(); return; }
    };
    var note = root.querySelector('[data-note]');
    if (note) note.oninput = function () { st.note = note.value; };
    var cur = root.querySelector('[data-cur]');
    if (cur) cur.onchange = function () {
      st.currency = cur.value;
      st.rate = FX.rate(st.currency);
      repaint();
    };
    var rt = root.querySelector('[data-rate]');
    if (rt) rt.oninput = function () {
      var r = parseFloat(rt.value);
      if (r > 0) { st.rate = r; paintAmount(); }
    };
    var dp = root.querySelector('[data-datepick]');
    if (dp) dp.onchange = function () { if (dp.value) { st.date = dp.value; repaint(); } };
  }

  function applyCombo(idx) {
    var t = (st._combos || [])[parseInt(idx, 10)];
    if (!t) return;
    Repo.addTx({
      type: t.type, amount: t.amount, categoryId: t.categoryId, subId: t.subId,
      paymentMethodId: t.paymentMethodId, date: U.today(), note: t.note
    });
    celebrate(t.amount, t.type);
    api.close();
  }

  function save(btn) {
    var orig = value();
    if (!(orig > 0)) { UI.toast('先輸入金額喔', '✏️'); return; }
    if (!st.categoryId) { UI.toast('選一個類別', '🏷️'); return; }
    var foreign = FX.isForeign(st.currency);
    if (foreign && !(st.rate > 0)) { UI.toast('匯率要大於 0', '💱'); return; }
    var v = twdValue();
    if (!(v > 0)) { UI.toast('換成台幣不到 1 元，檢查一下匯率', '💱'); return; }
    var payload = {
      type: st.type, amount: v, categoryId: st.categoryId, subId: st.subId,
      paymentMethodId: st.paymentMethodId, date: st.date, note: st.note,
      currency: st.currency,
      origAmount: foreign ? orig : null,
      fxRate: foreign ? st.rate : null
    };
    if (foreign) FX.setRate(st.currency, st.rate);
    if (!st.editId) FX.rememberCurrency(st.currency);
    if (st.editId) {
      Repo.updateTx(st.editId, payload);
      UI.toast('已更新', '✅');
    } else {
      Repo.addTx(payload);
      var r = btn.getBoundingClientRect();
      celebrate(v, st.type, r.left + r.width / 2, r.top);
    }
    api.close();
  }

  function celebrate(amount, type, x, y) {
    UI.haptic(24);
    UI.flyAmount((type === 'income' ? '+' : '−') + U.money(amount), x, y);
    var s = Repo.settings();
    var newAch = Repo.takeNewAchievements();
    var msg = '🎉 記好了！';
    if (s.streak.count > 1) msg = '🎉 記好了！連續 ' + s.streak.count + ' 天';
    UI.toast(msg);
    if (newAch.length) {
      setTimeout(function () { Achieve.show(newAch); }, 700);
    }
  }

  function removeTx() {
    var id = st.editId;
    UI.confirm({ emoji: '🗑', title: '刪除這筆紀錄？', text: '刪掉之後就找不回來了。', okText: '刪除', danger: true })
      .then(function (ok) {
        if (!ok) return;
        Repo.deleteTx(id);
        UI.toast('已刪除', '🗑');
        if (api) api.close();
      });
  }

  return { open: open };
})();
