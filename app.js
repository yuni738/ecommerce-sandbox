/* ==========================================================
   电商沙盘 · 界面与交互
   ========================================================== */
(function () {
  'use strict';

  const E = window.EcomEngine;
  const SAVE_KEY = 'ecom-sandbox-save-v1';
  const MAX_DAYS = E.DAYS_TOTAL;

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  let S = null;
  let cards = {};
  let cardSig = '';
  let hintHidden = false;
  let toastTimer = 0;

  const els = {};

  document.addEventListener('DOMContentLoaded', boot);

  function boot() {
    cacheEls();
    bindEvents();
    observeChart();

    const saved = load();
    if (saved) {
      S = saved;
      els.startLayer.classList.add('hide');
      render(true);
      if (S.ended) setTimeout(showEnding, 220);
    } else {
      els.shopName.focus();
      els.shopName.select();
    }
  }

  function cacheEls() {
    els.startLayer = $('#startLayer');
    els.shopName = $('#shopName');
    els.btnStart = $('#btnStart');
    els.brandName = $('#brandName');
    els.dayNum = $('#dayNum');
    els.dayNote = $('#dayNote');
    els.progressBar = $('#progressBar');
    els.btnNext = $('#btnNext');
    els.btnWeek = $('#btnWeek');
    els.btnReset = $('#btnReset');
    els.btnHelp = $('#btnHelp');
    els.kpiCash = $('#kpiCash');
    els.kpiCashSub = $('#kpiCashSub');
    els.kpiAssets = $('#kpiAssets');
    els.kpiAssetsSub = $('#kpiAssetsSub');
    els.kpiRank = $('#kpiRank');
    els.kpiProfit = $('#kpiProfit');
    els.kpiProfitSub = $('#kpiProfitSub');
    els.kpiShare = $('#kpiShare');
    els.kpiShareSub = $('#kpiShareSub');
    els.kpiRep = $('#kpiRep');
    els.kpiRepBar = $('#kpiRepBar');
    els.kpiOps = $('#kpiOps');
    els.kpiOpsSub = $('#kpiOpsSub');
    els.hintBanner = $('#hintBanner');
    els.hintText = $('#hintText');
    els.hintSteps = $('#hintSteps');
    els.hintClose = $('#hintClose');
    els.productList = $('#productList');
    els.stockTag = $('#stockTag');
    els.adsRange = $('#adsRange');
    els.adsVal = $('#adsVal');
    els.adsTraffic = $('#adsTraffic');
    els.adsRatio = $('#adsRatio');
    els.teamLv = $('#teamLv');
    els.whLv = $('#whLv');
    els.whSub = $('#whSub');
    els.btnTeam = $('#btnTeam');
    els.btnWh = $('#btnWh');
    els.teamPips = $('#teamPips');
    els.whPips = $('#whPips');
    els.capBar = $('#capBar');
    els.capText = $('#capText');
    els.fixedCost = $('#fixedCost');
    els.rndList = $('#rndList');
    els.logs = $('#logs');
    els.ledger = $('#ledger');
    els.ledgerDays = $('#ledgerDays');
    els.chart = $('#chart');
    els.chartSub = $('#chartSub');
    els.donut = $('#donut');
    els.donutPct = $('#donutPct');
    els.marketNote = $('#marketNote');
    els.rivals = $('#rivals');
    els.buffs = $('#buffs');
    els.goalAssets = $('#goalAssets');
    els.goalBar = $('#goalBar');
    els.goalTag = $('#goalTag');
    els.toast = $('#toast');
    els.modalLayer = $('#modalLayer');
    els.modal = $('#modal');
    els.modalX = $('#modalX');
    els.modalContent = $('#modalContent');
  }

  function bindEvents() {
    els.btnStart.addEventListener('click', startGame);
    els.shopName.addEventListener('keydown', (e) => { if (e.key === 'Enter') startGame(); });

    els.btnNext.addEventListener('click', () => {
      if (!S) return;
      if (S.ended) return showEnding();
      endDay();
    });
    els.btnWeek.addEventListener('click', () => {
      if (!S || S.ended) return;
      if (!els.modalLayer.classList.contains('hidden')) return;
      fastForward(7);
    });
    els.btnReset.addEventListener('click', requestReset);
    els.btnHelp.addEventListener('click', showHelp);
    els.hintClose.addEventListener('click', () => { hintHidden = true; els.hintBanner.style.display = 'none'; });

    els.modalX.addEventListener('click', closeModal);
    els.modalLayer.addEventListener('click', (e) => { if (e.target === els.modalLayer) closeModal(); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !els.modalLayer.classList.contains('hidden')) closeModal();
    });
    window.addEventListener('beforeunload', () => { if (S) save(); });

    els.productList.addEventListener('click', onProductClick);
    els.productList.addEventListener('input', onProductInput);

    els.adsRange.addEventListener('input', (e) => {
      if (!S) return;
      E.setAds(S, e.target.value);
      updateOps();
      renderProducts(false);
      updateMarket();
      updateHint();
      saveSoon();
    });

    els.btnTeam.addEventListener('click', () => {
      if (!S) return;
      const res = E.upgradeTeam(S);
      afterAction(res);
    });
    els.btnWh.addEventListener('click', () => {
      if (!S) return;
      const res = E.upgradeWarehouse(S);
      afterAction(res);
    });

    els.rndList.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-act]');
      if (!btn || !S) return;
      const id = btn.dataset.id;
      const isUnlock = btn.dataset.act === 'unlock';
      const res = isUnlock ? E.unlock(S, id) : E.upgradeRd(S, id);
      if (!res.ok) return toast(res.msg, true);
      toast(res.msg);
      save();
      render(isUnlock);
    });
  }

  /* ---------------- 新开一局 ---------------- */
  function startGame() {
    const name = (els.shopName.value || '').trim() || '小满严选';
    S = E.create(name);
    hintHidden = false;
    els.startLayer.classList.add('hide');
    save();
    render(true);
    toast('开张营业，先补货再定价');
  }

  function requestReset() {
    if (!confirm('重开一局？当前经营进度会丢失。')) return;
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* 忽略 */ }
    S = null;
    cards = {};
    cardSig = '';
    hintHidden = false;
    els.toast.className = 'toast';
    closeModal();
    els.startLayer.classList.remove('hide');
    els.shopName.value = '小满严选';
    els.shopName.focus();
    els.shopName.select();
  }

  /* ---------------- 每日结算 ---------------- */
  function endDay() {
    if (!S || S.ended) return;
    if (!els.modalLayer.classList.contains('hidden')) return;
    const r = E.settle(S);
    save();
    render(true);
    showReport(r);
  }

  function fastForward(days) {
    const startDay = S.day;
    const agg = { revenue: 0, profit: 0, units: 0, days: 0, events: [], startShare: null, endShare: 0, reports: [] };
    for (let i = 0; i < days && !S.ended; i++) {
      autoStock();
      const r = E.settle(S);
      if (!r) break;
      agg.revenue += r.revenue;
      agg.profit += r.profit;
      agg.units += r.units;
      agg.days += 1;
      agg.events.push.apply(agg.events, r.events);
      agg.reports.push(r);
      if (agg.startShare === null) agg.startShare = r.share;
      agg.endShare = r.share;
    }
    save();
    render(true);
    if (S.ended) showEnding();
    else showWeek(agg, startDay);
  }

  /* 快进时自动按 3 天覆盖补货，避免“快进必断货” */
  function autoStock() {
    const f = E.forecast(S);
    const rows = f.rows.slice().sort((a, b) => b.revenue - a.revenue);
    for (const row of rows) {
      const ps = E.getProduct(S, row.id);
      const target = Math.ceil(row.demandUnits * 3) + 20;
      let need = target - ps.stock;
      if (need <= 0) continue;
      const m = E.maxBuy(S, row.id);
      const cashRoom = Math.max(0, S.cash - 15000);
      need = Math.min(need, m.bySpace, Math.floor(cashRoom / ps.cost));
      if (need > 0) E.buy(S, row.id, need);
    }
  }

  function afterAction(res, needsRender) {
    if (!res) return;
    toast(res.msg, !res.ok);
    if (!res.ok) return;
    save();
    render(!!needsRender);
  }

  /* ---------------- 商品卡 ---------------- */
  function productSignature() {
    return S.products.map((p) => p.id + (p.unlocked ? '1' : '0') + p.rd).join('|');
  }

  function renderProducts(force) {
    const sig = productSignature();
    if (force || sig !== cardSig) {
      els.productList.innerHTML = '';
      cards = {};
      for (const ps of S.products) {
        const built = buildCard(ps);
        els.productList.appendChild(built.el);
        cards[ps.id] = built.refs;
      }
      cardSig = sig;
    }
    const f = E.forecast(S);
    for (const ps of S.products) {
      if (ps.unlocked) updateCard(ps, f.rows.find((r) => r.id === ps.id));
    }
    const usage = E.inventoryValue(S) / S.warehouse.cap;
    els.stockTag.textContent = `库位占用 ${Math.round(usage * 100)}%`;
    els.stockTag.className = 'tag' + (usage > 0.85 ? ' warn' : '');
  }

  function buildCard(ps) {
    const def = E.PRODUCTS.find((p) => p.id === ps.id);
    const el = document.createElement('article');
    el.className = 'product' + (ps.unlocked ? '' : ' locked');
    el.dataset.id = ps.id;
    el.style.setProperty('--c', def.color);

    if (!ps.unlocked) {
      el.innerHTML = `
        <div class="p-top">
          <div class="p-icon">${def.icon}</div>
          <div class="p-title">
            <h3>${def.name} <span class="lv">未上架</span></h3>
            <p>${def.cat} · ${def.blurb}</p>
          </div>
          <div class="p-stock"><b>—</b><span>件库存</span></div>
        </div>
        <div class="lock-body">
          <p>签约新供应商即可上架，参考售价 ${money(def.initPrice)} / 件。</p>
          <button class="btn small" data-act="unlock">签约 ${money(def.unlockCost)}</button>
        </div>`;
      return { el, refs: {} };
    }

    el.innerHTML = `
      <div class="p-top">
        <div class="p-icon">${def.icon}</div>
        <div class="p-title">
          <h3>${def.name} <span class="lv" data-f="rd">Lv.1</span></h3>
          <p>${def.cat} · 成本 <span data-f="cost">${money(ps.cost)}</span> / 件</p>
        </div>
        <div class="p-stock" data-f="stockWrap"><b data-f="stock">0</b><span>件库存</span></div>
      </div>
      <div class="p-metrics">
        <div><span>可售天数</span><b data-f="cover">—</b></div>
        <div><span>预计需求 / 天</span><b data-f="demand">—</b></div>
        <div><span>单位毛利</span><b data-f="gross">—</b></div>
      </div>
      <div class="p-price">
        <label>
          <span>零售定价 <i class="margin" data-f="rate">—</i></span>
          <output data-f="price">¥0</output>
        </label>
        <input type="range" data-f="range" aria-label="${def.name} 定价">
        <div class="range-meta"><span data-f="pmin">最低 ¥0</span><span>价格越低，转化越高</span><span data-f="pmax">最高 ¥0</span></div>
      </div>
      <div class="p-buy">
        <div class="stepper">
          <button data-step="-50" aria-label="减少采购量">−</button>
          <input type="number" min="1" step="10" value="100" data-f="qty" aria-label="${def.name} 采购量">
          <button data-step="50" aria-label="增加采购量">+</button>
        </div>
        <button class="btn primary small buy-btn" data-act="buy">
          <span>采购</span><span class="cost" data-f="buyCost">—</span>
        </button>
        <button class="fill-btn" data-act="fill" title="按未来 3 天需求补货">补3天</button>
      </div>
      <div class="buy-hint" data-f="hint">—</div>`;

    const refs = { el };
    $$('[data-f]', el).forEach((node) => { refs[node.dataset.f] = node; });
    return { el, refs };
  }

  function updateCard(ps, forecastRow) {
    const refs = cards[ps.id];
    if (!refs || !refs.price) return;
    const def = E.PRODUCTS.find((p) => p.id === ps.id);
    const bounds = E.priceBounds(S, ps.id);
    const demand = forecastRow ? forecastRow.demandUnits : 0;
    const cover = demand > 0 ? ps.stock / demand : (ps.stock > 0 ? 99 : 0);
    const gross = ps.price - ps.cost;
    const rate = ps.price > 0 ? gross / ps.price : 0;

    refs.stock.textContent = ps.stock.toLocaleString('en-US');
    refs.stockWrap.className = 'p-stock' + (ps.stock === 0 ? ' zero' : cover < 1.5 ? ' low' : '');
    refs.cost.textContent = money(ps.cost);
    refs.rd.textContent = 'Lv.' + ps.rd;

    refs.cover.textContent = cover >= 99 ? '充足' : cover.toFixed(1) + ' 天';
    refs.cover.className = cover < 1 ? 'alert' : cover < 2.5 ? '' : 'ok';
    refs.demand.textContent = demand.toLocaleString('en-US') + ' 件';
    refs.gross.textContent = money(gross);
    refs.gross.className = gross > 0 ? 'ok' : 'alert';

    refs.price.textContent = money(ps.price);
    refs.rate.textContent = '毛利率 ' + (rate * 100).toFixed(1) + '%';
    refs.rate.className = 'margin' + (rate < 0.2 ? ' bad' : '');
    refs.pmin.textContent = '最低 ' + money(bounds.min);
    refs.pmax.textContent = '最高 ' + money(bounds.max);
    refs.range.min = bounds.min;
    refs.range.max = bounds.max;
    refs.range.step = 1;
    if (Number(refs.range.value) !== ps.price) refs.range.value = ps.price;
    const fill = ((ps.price - bounds.min) / Math.max(1, bounds.max - bounds.min)) * 100;
    refs.range.style.setProperty('--fill', fill.toFixed(1) + '%');

    updateBuyMath(ps);
  }

  function updateBuyMath(ps) {
    const refs = cards[ps.id];
    if (!refs || !refs.qty) return;
    const qty = Math.max(0, Math.floor(Number(refs.qty.value) || 0));
    refs.buyCost.textContent = money(qty * ps.cost);
    const m = E.maxBuy(S, ps.id);
    const space = Math.max(0, S.warehouse.cap - E.inventoryValue(S));
    const maxQty = Math.max(0, Math.min(m.byCash, m.bySpace));
    refs.hint.textContent = `最多可买 ${maxQty.toLocaleString('en-US')} 件 · 剩余库位 ${money(space)}`;
    refs.hint.className = 'buy-hint' + (qty > maxQty ? ' warn' : '');
  }

  function onProductClick(e) {
    const btn = e.target.closest('button');
    if (!btn || !S) return;
    const card = e.target.closest('.product');
    if (!card) return;
    const id = card.dataset.id;
    const ps = E.getProduct(S, id);

    if (btn.dataset.step) {
      const input = cards[id] && cards[id].qty;
      if (!input) return;
      const step = Number(btn.dataset.step);
      const next = Math.max(1, Math.min(99999, Math.floor(Number(input.value) || 0) + step));
      input.value = next;
      updateBuyMath(ps);
      return;
    }

    if (btn.dataset.act === 'buy') {
      const qty = Math.floor(Number(cards[id].qty.value) || 0);
      const res = E.buy(S, id, qty);
      if (!res.ok) return toast(res.msg, true);
      toast(res.msg);
      save();
      updateAfterPurchase();
      return;
    }

    if (btn.dataset.act === 'fill') {
      const f = E.forecast(S);
      const row = f.rows.find((r) => r.id === id);
      const target = Math.ceil((row ? row.demandUnits : 0) * 3) + 10;
      let need = target - ps.stock;
      const m = E.maxBuy(S, id);
      need = Math.min(need, m.bySpace, m.byCash);
      if (need <= 0) {
        return toast(ps.stock > 0 ? '当前库存已够卖 3 天' : '现金或库位不足，无法补货', true);
      }
      cards[id].qty.value = need;
      const res = E.buy(S, id, need);
      if (!res.ok) return toast(res.msg, true);
      toast(`按 3 天需求补货 ${need} 件`);
      save();
      updateAfterPurchase();
      return;
    }

    if (btn.dataset.act === 'unlock') {
      const res = E.unlock(S, id);
      toast(res.msg, !res.ok);
      if (res.ok) { save(); render(true); }
    }
  }

  function updateAfterPurchase() {
    renderProducts(false);
    updateOps();
    updateMarket();
    updateLogs();
    updateHint();
    renderKpis();
    updateGoal();
  }

  function onProductInput(e) {
    if (!S) return;
    const card = e.target.closest('.product');
    if (!card) return;
    const id = card.dataset.id;
    const ps = E.getProduct(S, id);
    if (!ps || !ps.unlocked) return;

    if (e.target.matches('input[type="range"]')) {
      E.setPrice(S, id, e.target.value);
      updateCard(ps, E.forecast(S).rows.find((r) => r.id === id));
      updateMarket();
      updateHint();
      saveSoon();
    } else if (e.target.matches('input[data-f="qty"]')) {
      updateBuyMath(ps);
    }
  }

  /* ---------------- 顶部 / KPI ---------------- */
  function render(force) {
    if (!S) return;
    document.title = `${S.name} · 电商沙盘`;
    els.brandName.textContent = S.name;
    renderTop();
    renderKpis();
    renderProducts(!!force);
    updateOps();
    renderRnd();
    updateMarket();
    updateLogs();
    renderLedger();
    updateHint();
    updateGoal();
    drawChart();
  }

  function renderTop() {
    const day = Math.min(S.ended ? (S.endedDay || MAX_DAYS) : S.day, MAX_DAYS);
    els.dayNum.textContent = day;
    els.progressBar.style.width = Math.min(100, ((S.day - 1) / MAX_DAYS) * 100) + '%';
    els.dayNote.textContent = S.ended ? '本轮结束' : day <= 5 ? '开局' : day <= 35 ? `第 ${Math.ceil(day / 7)} 周` : '冲刺期';
    if (S.ended) {
      els.btnNext.innerHTML = '查看最终评级 <span class="arrow">→</span>';
      els.btnWeek.disabled = true;
    } else {
      els.btnNext.innerHTML = '结束这一天 <span class="arrow">→</span>';
      els.btnWeek.disabled = false;
    }
  }

  function renderKpis() {
    const inv = E.inventoryValue(S);
    const assets = E.totalAssets(S);
    els.kpiCash.textContent = money(S.cash);
    els.kpiCashSub.textContent = S.cash < 0 ? '已透支，先补现金流' : '可用资金';
    els.kpiCashSub.style.color = S.cash < 0 ? 'var(--red)' : '';

    els.kpiAssets.textContent = money(assets);
    els.kpiAssetsSub.textContent = `含库存 ${money(inv)}`;
    els.kpiRank.textContent = E.rankOf(assets).key;
    const rank = E.rankOf(assets);
    els.kpiRank.style.color = rank.key === 'S' ? 'var(--amber)' : rank.key === 'A' ? 'var(--mint)' : '';

    const last = S.history.length ? S.history[S.history.length - 1] : null;
    if (last) {
      els.kpiProfit.textContent = money(last.profit);
      els.kpiProfit.style.color = last.profit >= 0 ? 'var(--mint)' : 'var(--red)';
      const margin = last.revenue > 0 ? last.profit / last.revenue : 0;
      els.kpiProfitSub.textContent = `第 ${last.day} 天 · 净利率 ${(margin * 100).toFixed(1)}%`;
      els.kpiShare.textContent = (last.share * 100).toFixed(1) + '%';
      const prev = S.history.length > 1 ? S.history[S.history.length - 2].share : last.share;
      const diff = (last.share - prev) * 100;
      els.kpiShareSub.textContent = `${diff >= 0 ? '↑' : '↓'} ${Math.abs(diff).toFixed(1)}pp 环比`;
      els.kpiShareSub.style.color = diff >= 0 ? 'var(--mint)' : 'var(--red)';
      els.kpiShareSub.style.opacity = '.9';
    } else {
      els.kpiProfit.textContent = '—';
      els.kpiProfit.style.color = '';
      els.kpiProfitSub.textContent = '结束第一天后结算';
      els.kpiShare.textContent = '—';
      els.kpiShareSub.textContent = '按行业 GMV 计算';
      els.kpiShareSub.style.color = '';
    }

    els.kpiRep.textContent = Math.round(S.rep);
    els.kpiRepBar.style.width = S.rep + '%';
    els.kpiOps.textContent = `Lv.${S.team} / Lv.${S.warehouse.lvl}`;
    els.kpiOpsSub.textContent = `日固定成本 ${money(dailyFixed())}`;
  }

  function dailyFixed() {
    return E.dailyFixed(S);
  }

  /* ---------------- 运营 ---------------- */
  function updateOps() {
    const ads = S.ads;
    els.adsRange.value = ads;
    els.adsRange.style.setProperty('--fill', ((ads / E.ADS_MAX) * 100).toFixed(1) + '%');
    els.adsVal.textContent = money(ads) + ' / 天';
    els.adsTraffic.textContent = `流量份额 +${(E.trafficShare(S) * 100).toFixed(1)}%`;
    const lastRev = S.history.length ? S.history[S.history.length - 1].revenue : 0;
    els.adsRatio.textContent = lastRev > 0 ? `占昨日营收 ${((ads / lastRev) * 100).toFixed(1)}%` : '暂无营收参照';

    els.teamLv.textContent = S.team;
    els.whLv.textContent = S.warehouse.lvl;
    const teamCost = E.TEAM_COST * S.team;
    const whCost = E.WH_COST * S.warehouse.lvl;
    els.btnTeam.textContent = S.team >= E.TEAM_MAX ? '满级' : `升级 ${money(teamCost)}`;
    els.btnTeam.disabled = S.team >= E.TEAM_MAX;
    els.btnWh.textContent = S.warehouse.lvl >= E.WH_MAX ? '满级' : `扩容 ${money(whCost)}`;
    els.btnWh.disabled = S.warehouse.lvl >= E.WH_MAX;

    els.teamPips.innerHTML = Array.from({ length: E.TEAM_MAX }, (_, i) => `<i class="pip${i < S.team ? ' on' : ''}"></i>`).join('');
    els.whPips.innerHTML = Array.from({ length: E.WH_MAX }, (_, i) => `<i class="pip${i < S.warehouse.lvl ? ' on' : ''}"></i>`).join('');

    const whRate = (0.02 * (1 - 0.06 * (S.warehouse.lvl - 1)) * 100).toFixed(1);
    els.whSub.textContent = `库位 ${money(S.warehouse.cap)} · 仓储费 ${whRate}%`;
    const inv = E.inventoryValue(S);
    const usage = Math.min(1, inv / S.warehouse.cap);
    els.capBar.style.width = (usage * 100).toFixed(1) + '%';
    els.capBar.className = usage > 0.92 ? 'danger' : usage > 0.78 ? 'warn' : '';
    els.capText.textContent = `已用 ${money(inv)} / ${money(S.warehouse.cap)}`;
    els.fixedCost.textContent = money(dailyFixed());
  }

  /* ---------------- 研发 ---------------- */
  function renderRnd() {
    els.rndList.innerHTML = S.products.map((ps) => {
      const def = E.PRODUCTS.find((p) => p.id === ps.id);
      if (!ps.unlocked) {
        return `<div class="rnd-row locked">
          <i class="rnd-dot" style="--c:${def.color}"></i>
          <div class="rnd-info"><b>${def.name}</b><small>${def.cat} · 未上架</small></div>
          <button class="btn small" data-act="unlock" data-id="${ps.id}">签约 ${money(def.unlockCost)}</button>
        </div>`;
      }
      const full = ps.rd >= E.RD_MAX;
      const cost = full ? 0 : E.RD_COST[ps.rd + 1];
      return `<div class="rnd-row">
        <i class="rnd-dot" style="--c:${def.color}"></i>
        <div class="rnd-info">
          <b>${def.name}</b>
          <div class="rnd-lv">${Array.from({ length: E.RD_MAX }, (_, i) => `<i class="${i < ps.rd ? 'on' : ''}"></i>`).join('')}</div>
        </div>
        <button class="btn small" data-act="rd" data-id="${ps.id}" ${full ? 'disabled' : ''}>${full ? '满级' : money(cost)}</button>
      </div>`;
    }).join('');
  }

  /* ---------------- 市场 ---------------- */
  function updateMarket() {
    const f = E.forecast(S);
    const share = f.share;
    const pct = Math.max(0, Math.min(100, share * 100));
    els.donut.style.setProperty('--p', pct.toFixed(1));
    els.donutPct.textContent = pct.toFixed(1) + '%';
    els.marketNote.textContent = `行业大盘 ${money(E.marketSize(S.day))} · 需求额 ${money(f.revenue)}`;

    const rest = Math.max(0, 1 - share);
    const rivals = [
      { name: '你', share, cls: 'me' },
      { name: '极客优选', share: rest * 0.46, cls: 'r1' },
      { name: '美物集', share: rest * 0.32, cls: 'r2' },
      { name: '其他小店', share: rest * 0.22, cls: 'r3' }
    ];
    els.rivals.innerHTML = rivals.map((r) => `
      <div class="rival ${r.cls}">
        <div class="rival-head"><span>${r.name}</span><b>${(r.share * 100).toFixed(1)}%</b></div>
        <div class="rival-bar"><i style="width:${Math.max(1, r.share * 100).toFixed(1)}%"></i></div>
      </div>`).join('');

    updateBuffs();
  }

  function updateBuffs() {
    const buffs = (S.buffs || []).filter((b) => b.days > 0);
    els.buffs.innerHTML = buffs.map((b) => {
      const good = !!(b.demand || b.ads);
      return `<span class="buff-chip${good ? ' good' : ''}">${escapeHtml(b.name)} <em>剩 ${b.days} 天</em></span>`;
    }).join('');
  }

  function updateGoal() {
    const assets = E.totalAssets(S);
    const target = E.RANK_TIERS[0].min;
    els.goalAssets.textContent = money(assets);
    els.goalBar.style.width = Math.min(100, (assets / target) * 100).toFixed(1) + '%';
    const rank = S.rank || E.rankOf(assets);
    els.goalTag.textContent = rank.key + ' 级';
    els.goalTag.className = 'tag' + (rank.key === 'S' ? ' warn' : rank.key === 'A' ? ' good' : '');
  }

  /* ---------------- 日志 / 账本 ---------------- */
  function updateLogs() {
    const logs = (S.logs || []).slice(0, 14);
    els.logs.innerHTML = logs.length
      ? logs.map((l) => `<div class="log-item ${l.type || ''}"><i></i><span class="d">D${l.day}</span><span>${escapeHtml(l.text)}</span></div>`).join('')
      : '<div class="ledger-empty">还没有动态，先做一笔生意。</div>';
  }

  function renderLedger() {
    const rows = S.history.slice(-8).reverse();
    els.ledgerDays.textContent = rows.length ? `已营业 ${S.history.length} 天` : '等待第 1 天结算';
    if (!rows.length) {
      els.ledger.innerHTML = '<div class="ledger-empty">结束第一天后，这里会出现每日营收与净利。</div>';
      return;
    }
    els.ledger.innerHTML = `
      <div class="ledger-row head"><span>日期</span><span class="rev">营收</span><span class="profit">净利</span><span class="share">份额</span><span class="assets">总资产</span></div>
      ${rows.map((h) => `<div class="ledger-row">
        <span class="day">第 ${h.day} 天</span>
        <span class="rev">${money(h.revenue)}</span>
        <span class="profit${h.profit < 0 ? ' neg' : ''}">${money(h.profit)}</span>
        <span class="share">${(h.share * 100).toFixed(1)}%</span>
        <span class="assets">${money(h.assets)}</span>
      </div>`).join('')}`;
  }

  /* ---------------- 提示 ---------------- */
  function updateHint() {
    if (hintHidden) return;
    const f = E.forecast(S);
    const low = f.rows
      .map((r) => {
        const ps = E.getProduct(S, r.id);
        return { id: r.id, name: E.PRODUCTS.find((p) => p.id === r.id).name, cover: r.demandUnits > 0 ? ps.stock / r.demandUnits : 99 };
      })
      .filter((r) => r.cover < 1.5)
      .sort((a, b) => a.cover - b.cover);

    let text = '';
    let tone = '';
    if (S.day <= 3 && !(S.tutorial.buy && S.tutorial.price && S.tutorial.day)) {
      text = '开局三步：给货架补货 → 调一个能赚钱的价格 → 点击「结束这一天」。';
      tone = 'guide';
    } else if (S.cash < 0) {
      text = '现金已透支：先降低广告预算、少备点货，避免资金链断裂。';
      tone = 'bad';
    } else if (low.length) {
      text = `${low[0].name} 库存只够卖 ${low[0].cover.toFixed(1)} 天，断货会拉低口碑、丢掉订单。`;
      tone = 'warn';
    } else if (S.rep < 35) {
      text = '口碑偏低：缺货和高价都在扣分，试着稳定履约、把价格调回合理区间。';
      tone = 'warn';
    } else if (!S.history.length) {
      text = '广告预算先别开太猛，第一天最重要的是把货备齐、跑通现金流。';
    } else {
      const last = S.history[S.history.length - 1];
      const prev = S.history.length > 1 ? S.history[S.history.length - 2] : null;
      if (prev && last.share < prev.share - 0.03) {
        text = '市场份额在下滑：竞品在抢流量，试试加广告或把价格往下挪一点。';
      } else if (S.cash > 250000 && S.warehouse.lvl < E.WH_MAX) {
        text = '现金充裕，可以趁现在扩仓、投研发，把后面的增长空间打开。';
      } else if (S.products.some((p) => p.unlocked && p.rd < E.RD_MAX) && S.cash > 120000) {
        text = '有余钱可以投研发：商品力提升会直接抬高自然转化，且不占广告预算。';
      } else if (S.ads === 0) {
        text = '广告预算是 0，你只靠自然流量在打；适当投放能把行业增长吃进自己碗里。';
      } else {
        text = '把可售天数稳在 2–3 天：既不断货，也不把现金压在仓库里。';
      }
    }

    els.hintText.textContent = text;
    els.hintBanner.style.display = '';
    els.hintBanner.style.borderColor = tone === 'bad' ? 'rgba(255,107,107,.3)' : tone === 'warn' ? 'rgba(255,180,84,.28)' : '';

    if (S.day <= 3 && tone === 'guide') {
      const steps = [
        { k: 'buy', label: '补货' },
        { k: 'price', label: '定价' },
        { k: 'day', label: '结算' }
      ];
      els.hintSteps.innerHTML = steps.map((s) => `<span class="hint-step${S.tutorial[s.k] ? ' done' : ''}">${s.label}</span>`).join('');
      els.hintSteps.style.display = '';
    } else {
      els.hintSteps.innerHTML = '';
      els.hintSteps.style.display = 'none';
    }
  }

  /* ---------------- 图表 ---------------- */
  function observeChart() {
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', drawChart);
      return;
    }
    const ro = new ResizeObserver(() => drawChart());
    ro.observe(els.chart);
  }

  function drawChart() {
    const cv = els.chart;
    if (!cv || !S) return;
    const rect = cv.getBoundingClientRect();
    if (rect.width < 20) return;
    const H = 220;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(rect.width * dpr) || cv.height !== Math.round(H * dpr)) {
      cv.width = Math.round(rect.width * dpr);
      cv.height = Math.round(H * dpr);
    }
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, H);

    const data = S.history.slice(-21);
    if (!data.length) {
      ctx.strokeStyle = 'rgba(150,175,220,.13)';
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.moveTo(44, H - 34);
      ctx.lineTo(rect.width - 12, H - 34);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#5f6b84';
      ctx.font = '12px ' + getComputedStyle(document.body).fontFamily;
      ctx.textAlign = 'center';
      ctx.fillText('结束第一天后，这里会画出你的营收曲线', rect.width / 2, H - 54);
      els.chartSub.textContent = '结束第一天后生成趋势';
      return;
    }

    const pad = { l: 48, r: 12, t: 14, b: 24 };
    const plotW = rect.width - pad.l - pad.r;
    const plotH = H - pad.t - pad.b;

    let maxV = Math.max(1, ...data.map((d) => Math.max(d.revenue, d.profit)));
    const hasNeg = data.some((d) => d.profit < 0);
    let minV = hasNeg ? Math.min(0, ...data.map((d) => d.profit)) : 0;
    const span = maxV - minV || 1;
    maxV += span * 0.12;
    if (hasNeg) minV -= span * 0.08;
    const y = (v) => pad.t + plotH - ((v - minV) / (maxV - minV)) * plotH;
    const zeroY = y(0);

    ctx.font = '9px ' + getComputedStyle(document.body).fontFamily;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const gridN = 4;
    for (let i = 0; i <= gridN; i++) {
      const v = minV + ((maxV - minV) / gridN) * i;
      const gy = y(v);
      ctx.strokeStyle = 'rgba(150,175,220,.075)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad.l, gy);
      ctx.lineTo(rect.width - pad.r, gy);
      ctx.stroke();
      ctx.fillStyle = '#54617a';
      ctx.fillText(compactMoney(v), pad.l - 8, gy);
    }

    const slot = plotW / data.length;
    const barW = Math.max(3, Math.min(16, slot * 0.52));
    const grad = ctx.createLinearGradient(0, pad.t, 0, zeroY);
    grad.addColorStop(0, 'rgba(88, 236, 172, .95)');
    grad.addColorStop(1, 'rgba(28, 157, 114, .3)');

    data.forEach((d, i) => {
      const cx = pad.l + slot * i + slot / 2;
      const top = y(d.revenue);
      const bottom = zeroY;
      const h = Math.max(1, bottom - top);
      ctx.fillStyle = grad;
      roundRect(ctx, cx - barW / 2, top, barW, h, Math.min(5, barW / 2));
      ctx.fill();
    });

    ctx.strokeStyle = '#ffb454';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    data.forEach((d, i) => {
      const cx = pad.l + slot * i + slot / 2;
      const py = y(d.profit);
      if (i === 0) ctx.moveTo(cx, py);
      else ctx.lineTo(cx, py);
    });
    ctx.stroke();
    data.forEach((d, i) => {
      const cx = pad.l + slot * i + slot / 2;
      const py = y(d.profit);
      ctx.fillStyle = '#0d131e';
      ctx.beginPath();
      ctx.arc(cx, py, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffb454';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    });

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#54617a';
    const step = data.length > 12 ? 5 : data.length > 7 ? 2 : 1;
    data.forEach((d, i) => {
      if (i % step !== 0 && i !== data.length - 1) return;
      ctx.fillText('D' + d.day, pad.l + slot * i + slot / 2, H - pad.b + 7);
    });

    const last = data[data.length - 1];
    els.chartSub.textContent = `近 ${data.length} 天 · 昨日净利 ${money(last.profit)}`;
  }

  function roundRect(ctx, x, yy, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, yy);
    ctx.lineTo(x + w - r, yy);
    ctx.quadraticCurveTo(x + w, yy, x + w, yy + r);
    ctx.lineTo(x + w, yy + h);
    ctx.lineTo(x, yy + h);
    ctx.lineTo(x, yy + r);
    ctx.quadraticCurveTo(x, yy, x + r, yy);
    ctx.closePath();
  }

  function compactMoney(n) {
    const abs = Math.abs(n);
    const sign = n < 0 ? '-' : '';
    if (abs >= 10000000) return sign + '¥' + (abs / 10000000).toFixed(1) + '千万';
    if (abs >= 10000) return sign + '¥' + (abs / 10000).toFixed(abs >= 100000 ? 0 : 1) + '万';
    return sign + '¥' + Math.round(abs);
  }

  /* ---------------- 弹窗 ---------------- */
  function openModal(html) {
    els.modalContent.innerHTML = html;
    els.modalLayer.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    const first = els.modalContent.querySelector('button');
    if (first) first.focus({ preventScroll: true });
  }

  function closeModal() {
    els.modalLayer.classList.add('hidden');
    document.body.style.overflow = '';
  }

  function showReport(r) {
    if (!r) return;
    const up = r.profit >= 0;
    const gross = r.revenue + r.refunds;
    const totalCost = r.cogs + r.ads + r.fixed + r.storage;
    const margin = gross > 0 ? r.profit / gross : 0;
    const aov = r.units > 0 ? r.revenue / r.units : 0;
    const dayLabel = S.ended ? `第 ${r.day} 天 · 最终日结` : `DAY ${String(r.day).padStart(2, '0')} · 日结报告`;
    const nextLabel = S.ended ? '查看最终评级 →' : `进入第 ${r.day + 1} 天 →`;

    const rows = r.perProduct.map((p) => {
      const miss = p.demandUnits - p.units;
      return `<tr>
        <td>${p.name}</td>
        <td>${p.demandUnits}</td>
        <td>${p.units}${miss > 0 ? ` <span class="warn">缺 ${miss}</span>` : ''}</td>
        <td>${money(p.revenue)}</td>
        <td>${p.stockLeft}</td>
      </tr>`;
    }).join('');

    const events = r.events.length
      ? `<div class="rep-section"><h4>今日事件</h4><div class="rep-events">
          ${r.events.map((ev) => `<div class="rep-event ${ev.type}">
            <span class="ev-icon">${ev.type === 'good' ? '✦' : '▲'}</span>
            <div><b>${escapeHtml(ev.title)}</b>${escapeHtml(ev.text)}${ev.detail ? ' ' + escapeHtml(ev.detail) : ''}</div>
          </div>`).join('')}
        </div></div>`
      : '';

    openModal(`
      <div class="rep-kicker">${dayLabel}</div>
      <div class="rep-hero">
        <div>
          <div class="rep-title ${up ? 'up' : 'down'}">${up ? '今日净利 ' : '今日亏损 '}${money(Math.abs(r.profit))}</div>
          <div class="rep-sub">营收 ${money(r.revenue)} · 售出 ${r.units.toLocaleString('en-US')} 件 · 市场份额 ${(r.share * 100).toFixed(1)}%（${r.share >= r.prevShare ? '+' : ''}${((r.share - r.prevShare) * 100).toFixed(1)}pp）</div>
        </div>
        <div class="rep-badge"><b>${money(aov)}</b><span>客单价</span></div>
      </div>

      <div class="rep-grid">
        <div class="rep-cell"><span>营收（含退款）</span><b>${money(gross)}</b></div>
        <div class="rep-cell"><span>退款</span><b>-${money(r.refunds)}</b></div>
        <div class="rep-cell"><span>商品成本</span><b>-${money(r.cogs)}</b></div>
        <div class="rep-cell"><span>广告</span><b>-${money(r.ads)}</b></div>
        <div class="rep-cell"><span>固定 + 仓储</span><b>-${money(r.fixed + r.storage)}</b></div>
        <div class="rep-cell ${up ? 'hl' : 'bad'}"><span>净利 · 净利率 ${(margin * 100).toFixed(1)}%</span><b>${money(r.profit)}</b></div>
      </div>

      <div class="rep-section">
        <h4>商品表现</h4>
        <table class="rep-table">
          <thead><tr><th>商品</th><th>需求</th><th>售出</th><th>营收</th><th>剩余库存</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      ${events}
      <div class="rep-foot">
        <span class="cash">现金 <b>${money(r.cash)}</b> · 总资产 <b>${money(r.assets)}</b></span>
        <span>口碑 ${Math.round(r.rep)}（${r.repDelta >= 0 ? '+' : ''}${r.repDelta.toFixed(1)}）</span>
      </div>
      <button class="btn primary wide" id="repNext">${nextLabel}</button>
    `);

    const next = $('#repNext');
    if (next) {
      next.addEventListener('click', () => {
        closeModal();
        if (S.ended) setTimeout(showEnding, 160);
      });
    }
  }

  function showWeek(agg, startDay) {
    const days = agg.days;
    const up = agg.profit >= 0;
    const shareDelta = (agg.endShare - (agg.startShare == null ? agg.endShare : agg.startShare)) * 100;
    openModal(`
      <div class="rep-kicker">DAY ${String(startDay).padStart(2, '0')} – ${String(startDay + days - 1).padStart(2, '0')} · 快进小结</div>
      <div class="rep-hero">
        <div>
          <div class="rep-title ${up ? 'up' : 'down'}">${up ? '这 ' + days + ' 天净赚 ' : '这 ' + days + ' 天亏损 '}${money(Math.abs(agg.profit))}</div>
          <div class="rep-sub">日均净利 ${money(agg.profit / Math.max(1, days))} · 累计售出 ${agg.units.toLocaleString('en-US')} 件</div>
        </div>
        <div class="rep-badge"><b>${shareDelta >= 0 ? '+' : ''}${shareDelta.toFixed(1)}pp</b><span>份额变化</span></div>
      </div>
      <div class="rep-grid">
        <div class="rep-cell"><span>累计营收</span><b>${money(agg.revenue)}</b></div>
        <div class="rep-cell"><span>日均营收</span><b>${money(agg.revenue / Math.max(1, days))}</b></div>
        <div class="rep-cell"><span>期末总资产</span><b>${money(E.totalAssets(S))}</b></div>
        <div class="rep-cell"><span>现金</span><b>${money(S.cash)}</b></div>
        <div class="rep-cell"><span>口碑</span><b>${Math.round(S.rep)}</b></div>
        <div class="rep-cell ${up ? 'hl' : 'bad'}"><span>累计净利</span><b>${money(agg.profit)}</b></div>
      </div>
      ${agg.events.length ? `<div class="rep-section"><h4>期间事件（${agg.events.length}）</h4><div class="rep-events">
        ${agg.events.slice(0, 6).map((ev) => `<div class="rep-event ${ev.type}"><span class="ev-icon">${ev.type === 'good' ? '✦' : '▲'}</span><div><b>${escapeHtml(ev.title)}</b>${escapeHtml(ev.text)}${ev.detail ? ' ' + escapeHtml(ev.detail) : ''}</div></div>`).join('')}
      </div></div>` : ''}
      <div class="rep-foot"><span>快进时已自动按 3 天覆盖补货，扣除货款。</span><span>第 ${S.day} 天见</span></div>
      <button class="btn primary wide" id="weekNext">继续经营 →</button>
    `);
    const next = $('#weekNext');
    if (next) next.addEventListener('click', closeModal);
  }

  function showEnding() {
    if (!S || !S.rank) return;
    const rank = S.rank;
    const hist = S.history;
    const best = hist.length ? Math.max.apply(null, hist.map((h) => h.profit)) : 0;
    const finalShare = hist.length ? hist[hist.length - 1].share : 0;
    const revenue = S.stats.revenue;
    const profit = S.stats.profit;
    const isF = rank.key === 'F';
    const days = S.endedDay || MAX_DAYS;

    openModal(`
      <div class="rep-kicker">${isF ? '经营提前终止' : '60 天经营报告'}</div>
      <div class="end-rank">
        <div class="end-letter ${isF ? 'F' : rank.key}">${rank.key}</div>
        <div class="end-meta">
          <h2>${rank.label}</h2>
          <p>${rank.note}</p>
        </div>
      </div>
      <div class="end-stats">
        <div class="rep-cell"><span>最终总资产</span><b>${money(E.totalAssets(S))}</b></div>
        <div class="rep-cell"><span>累计营收</span><b>${money(revenue)}</b></div>
        <div class="rep-cell"><span>累计净利</span><b>${money(profit)}</b></div>
        <div class="rep-cell"><span>经营天数</span><b>${days} 天</b></div>
        <div class="rep-cell"><span>末期市场份额</span><b>${(finalShare * 100).toFixed(1)}%</b></div>
        <div class="rep-cell"><span>单日最高净利</span><b>${money(best)}</b></div>
      </div>
      <div class="rep-foot">
        <span>最终口碑 ${Math.round(S.rep)} · 团队 Lv.${S.team} · 仓库 Lv.${S.warehouse.lvl}</span>
      </div>
      <button class="btn primary wide" id="endAgain">再来一局 →</button>
    `);
    const again = $('#endAgain');
    if (again) again.addEventListener('click', () => { closeModal(); requestReset(); });
  }

  function showHelp() {
    openModal(`
      <div class="rep-kicker">HOW TO PLAY</div>
      <div class="rep-title">经营一本小生意</div>
      <div class="rep-sub">60 天为一轮，总资产决定最终评级。没有标准答案，但有几个朴素的道理。</div>
      <div class="help-list">
        <div class="help-item"><span class="help-num">1</span><div><b>先活下来，再谈增长</b><p>每天固定支出照付，广告和补货都花现金。现金变成 <em>-¥100,000</em> 会直接资金链断裂。</p></div></div>
        <div class="help-item"><span class="help-num">2</span><div><b>需求 = 商品力 × 流量</b><p>降价、研发、口碑能提升自然转化；广告直接买流量份额，但边际收益递减，别把预算拉满。</p></div></div>
        <div class="help-item"><span class="help-num">3</span><div><b>断货是隐形的亏损</b><p>库存撑不住需求时会丢单、掉口碑，口碑又反过来拖累转化。把「可售天数」稳在 2–3 天。补货只是把现金换成库存，卖出时才计入商品成本。</p></div></div>
        <div class="help-item"><span class="help-num">4</span><div><b>行业每天在变大</b><p>竞品也在增长。只守着自然流量，份额会慢慢被吃掉；广告、上新、研发都是抢增长的武器。</p></div></div>
        <div class="help-item"><span class="help-num">5</span><div><b>评级看总资产</b><p>60 天后：C &lt; 150 万 ≤ B &lt; 250 万 ≤ A &lt; 350 万 ≤ S。想冲 S，得同时管好毛利、周转和份额。</p></div></div>
      </div>
      <button class="btn primary wide" id="helpOk">开始干活</button>
      <button class="btn ghost wide" id="helpReset">重开一局</button>
    `);
    const ok = $('#helpOk');
    if (ok) ok.addEventListener('click', closeModal);
    const reset = $('#helpReset');
    if (reset) reset.addEventListener('click', () => { closeModal(); requestReset(); });
  }

  /* ---------------- 存储 ---------------- */
  let saveTimer = 0;
  function saveSoon() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 180);
  }

  function save() {
    clearTimeout(saveTimer);
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* 隐私模式忽略 */ }
  }

  function load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || data.version !== 1 || !Array.isArray(data.products)) return null;
      if (typeof data.cash !== 'number' || typeof data.day !== 'number') return null;
      if (!Array.isArray(data.buffs)) data.buffs = [];
      if (!Array.isArray(data.logs)) data.logs = [];
      if (!data.tutorial) data.tutorial = { buy: false, price: false, ads: false, day: false };
      return data;
    } catch (e) {
      return null;
    }
  }

  /* ---------------- 小工具 ---------------- */
  function money(n) { return E.fmtMoney(n); }

  function toast(msg, bad) {
    if (!msg) return;
    els.toast.textContent = msg;
    els.toast.className = 'toast show' + (bad ? ' bad' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { els.toast.className = 'toast' + (bad ? ' bad' : ''); }, 2300);
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  /* 调试接口：方便自动截图 / 控制台玩 */
  window.ECOM = {
    get state() { return S; },
    engine: E,
    newGame: (name) => { S = E.create(name || '调试小店'); save(); render(true); },
    advance: (n) => {
      for (let i = 0; i < (n || 1) && S && !S.ended; i++) { autoStock(); E.settle(S); }
      save(); render(true);
    },
    save, render: () => render(true), showEnding, showHelp
  };
})();
