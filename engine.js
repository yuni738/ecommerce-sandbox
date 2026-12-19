/* ==========================================================
   电商沙盘 · 模拟引擎
   纯数据逻辑，不碰 DOM，可被 Node 直接 require 做数值测试
   ========================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.EcomEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DAYS_TOTAL = 60;
  const MARKET_BASE = 120000;      // 第 1 天全行业 GMV
  const MARKET_GROWTH = 0.03;      // 每天行业增长
  const START_CASH = 80000;
  const START_REP = 50;

  const PRODUCTS = [
    { id: 'tech',   name: '智能手表',      icon: '⌚', cat: '数码 3C',  color: '#7c9cff',
      cost: 229, initPrice: 399, elas: 1.18, weight: 0.28, base: 1.00, quality: 0.88,
      startStock: 260, unlockCost: 0,   blurb: '高客单、低复购，靠品牌与口碑吃饭' },
    { id: 'beauty', name: '修护精华',      icon: '🧴', cat: '美妆个护', color: '#ff8ab5',
      cost: 59,  initPrice: 119, elas: 1.42, weight: 0.24, base: 0.94, quality: 0.80,
      startStock: 420, unlockCost: 0,   blurb: '复购率高，对价格非常敏感' },
    { id: 'home',   name: '香薰加湿器',    icon: '🕯️', cat: '家居生活', color: '#ffc46b',
      cost: 129, initPrice: 259, elas: 1.12, weight: 0.26, base: 0.86, quality: 0.84,
      startStock: 0,   unlockCost: 55000, blurb: '客单价稳定，适合做利润款' },
    { id: 'pet',    name: '宠物自动喂食器', icon: '🐾', cat: '宠物用品', color: '#6ee7b7',
      cost: 39,  initPrice: 79,  elas: 0.96, weight: 0.22, base: 0.78, quality: 0.78,
      startStock: 0,   unlockCost: 35000, blurb: '低价引流款，走量神器' }
  ];

  const RANK_TIERS = [
    { key: 'S', min: 3500000, label: '电商教父',  note: '资本与口碑双杀，行业规则由你书写' },
    { key: 'A', min: 2500000, label: '区域头部',  note: '稳稳的第一梯队，下一步就是出海' },
    { key: 'B', min: 1500000, label: '小而美',    note: '盈利健康，扩张稍显保守' },
    { key: 'C', min: 0,       label: '街边摊主',  note: '活下来了，但还差一场硬仗' }
  ];

  const TEAM_MAX = 4;
  const WH_MAX = 4;
  const RD_MAX = 3;
  const TEAM_COST = 25000;
  const WH_COST = 40000;
  const RD_COST = { 2: 45000, 3: 95000 };
  const WH_CAP_ADD = 120000;
  const ADS_MAX = 30000;

  /* ---------------- 小工具 ---------------- */
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const defOf = (id) => PRODUCTS.find((p) => p.id === id);

  function rand(s) {
    s.rngState = (Math.imul(s.rngState, 1664525) + 1013904223) >>> 0;
    return s.rngState / 4294967296;
  }

  function addLog(s, text, type) {
    s.logs.unshift({ day: s.day, text, type: type || 'info' });
    if (s.logs.length > 60) s.logs.length = 60;
  }

  /* ---------------- 状态 ---------------- */
  function create(name, seed) {
    const s = {
      version: 1,
      name: (name || '未命名小店').slice(0, 14),
      day: 1,
      cash: START_CASH,
      rep: START_REP,
      team: 1,
      ads: 1500,
      warehouse: { lvl: 1, cap: 200000 },
      products: PRODUCTS.map((p) => ({
        id: p.id,
        price: p.initPrice,
        cost: p.cost,
        stock: p.startStock,
        rd: 1,
        unlocked: p.unlockCost === 0
      })),
      buffs: [],
      history: [],
      logs: [],
      stats: { revenue: 0, profit: 0, units: 0, days: 0 },
      lastReport: null,
      ended: false,
      endedDay: null,
      rank: null,
      rngState: (seed == null ? (Math.random() * 4294967296) >>> 0 : seed >>> 0),
      tutorial: { buy: false, price: false, ads: false, day: false }
    };
    addLog(s, `「${s.name}」在电商平台开张，账上 ${fmtMoney(START_CASH)} 启动资金。`, 'good');
    return s;
  }

  /* ---------------- 查询 ---------------- */
  const getProduct = (s, id) => s.products.find((p) => p.id === id);

  function inventoryValue(s) {
    return s.products.reduce((sum, p) => sum + p.stock * p.cost, 0);
  }

  function totalAssets(s) {
    return s.cash + inventoryValue(s);
  }

  /* 广告买的是“流量份额”：边际递减、随市场规模放大，团队提升投放效率 */
  function trafficShare(s) {
    const spend = s.ads * buffMul(s, 'ads');
    const teamF = 1 + 0.06 * (s.team - 1);
    return 0.22 * teamF * (1 - Math.exp(-spend / 8000));
  }

  /* 纯商品力（不含广告），与竞品争夺自然流量 */
  function appealOf(s, ps) {
    const d = defOf(ps.id);
    const repF = 0.78 + s.rep / 220;
    const priceF = Math.pow(d.initPrice / ps.price, d.elas);
    const rdF = 1 + 0.07 * (ps.rd - 1);
    return d.base * priceF * rdF * repF;
  }

  function shareOf(s, ps, npc) {
    const a = appealOf(s, ps);
    return clamp(a / (a + npc) + trafficShare(s), 0, 0.92);
  }

  function priceRatio(s, ps) { return ps.price / defOf(ps.id).initPrice; }

  function refundRate(s, ps) {
    let r = 0.055
      - 0.007 * (s.team - 1)
      - 0.005 * (s.warehouse.lvl - 1)
      + Math.max(0, priceRatio(s, ps) - 1) * 0.05;
    return clamp(r, 0.012, 0.16);
  }

  function buffMul(s, key) {
    let m = 1;
    for (const b of s.buffs) if (b.days > 0 && b[key]) m *= b[key];
    return m;
  }

  function buffRefund(s) {
    let add = 0;
    for (const b of s.buffs) if (b.days > 0 && b.refundAdd) add += b.refundAdd;
    return add;
  }

  function marketSize(day) {
    return MARKET_BASE * Math.pow(1 + MARKET_GROWTH, day - 1);
  }

  function npcAppeal(s, day) {
    const growth = 0.7 * Math.pow(1.018, day - 1);
    return growth * buffMul(s, 'npc');
  }

  function priceBounds(s, id) {
    const d = defOf(id);
    const ps = getProduct(s, id);
    return { min: Math.ceil(ps.cost * 1.15), max: Math.round(d.initPrice * 1.9) };
  }

  function baseFixed(s) { return 1200 + 650 * s.team; }
  function storageCost(s) { return inventoryValue(s) * 0.02 * (1 - 0.06 * (s.warehouse.lvl - 1)); }
  function dailyFixed(s) { return baseFixed(s) + storageCost(s); }

  /* 未来一天的估算（不改状态、不消耗随机数） */
  function forecast(s) {
    const day = s.day;
    const npc = npcAppeal(s, day);
    const rows = [];
    let revenue = 0;
    let units = 0;
    for (const ps of s.products) {
      if (!ps.unlocked) continue;
      const d = defOf(ps.id);
      const share = shareOf(s, ps, npc);
      const catGmv = marketSize(day) * d.weight * buffMul(s, 'demand');
      const rev = catGmv * share;
      const u = Math.min(Math.floor(rev / ps.price), ps.stock);
      revenue += rev;
      units += u;
      rows.push({ id: ps.id, share, demandUnits: Math.floor(rev / ps.price), units: u, revenue: rev });
    }
    const fixed = dailyFixed(s);
    return {
      rows,
      revenue,
      units,
      share: revenue / marketSize(day),
      spend: s.ads,
      fixed,
      estProfit: revenue * 0.56 - fixed - s.ads
    };
  }

  /* ---------------- 一次结算 ---------------- */
  function settle(s) {
    if (s.ended) return null;
    const day = s.day;

    /* 当天事件先发生：1 天的 buff 当天生效，再在日末扣除时长 */
    let todayEvent = null;
    if (day >= 2 && rand(s) < 0.5) todayEvent = rollEvent(s);
    for (const ps of s.products) {
      if (!ps.unlocked) continue;
      const b = priceBounds(s, ps.id);
      ps.price = clamp(ps.price, b.min, b.max);
    }

    const npc = npcAppeal(s, day) * (0.95 + 0.1 * rand(s));
    const demandMul = buffMul(s, 'demand');
    const extraRefund = buffRefund(s);
    const market = marketSize(day);

    let units = 0, demandUnits = 0, revenue = 0, cogs = 0, refunds = 0;
    const perProduct = [];

    for (const ps of s.products) {
      if (!ps.unlocked) continue;
      const d = defOf(ps.id);
      const share = shareOf(s, ps, npc);
      const catGmv = market * d.weight * demandMul;
      const want = catGmv * share;
      const wantUnits = Math.floor(want / ps.price);
      const sold = Math.min(wantUnits, ps.stock);
      const rr = clamp(refundRate(s, ps) + extraRefund, 0.012, 0.2);
      const gross = sold * ps.price;
      const refund = gross * rr;
      const net = gross - refund;

      units += sold;
      demandUnits += wantUnits;
      revenue += net;
      refunds += refund;
      cogs += sold * ps.cost;
      ps.stock -= sold;

      perProduct.push({
        id: ps.id, name: d.name, price: ps.price, demandUnits: wantUnits,
        units: sold, revenue: net, refund, stockLeft: ps.stock,
        soldOut: sold < wantUnits
      });
    }

    const ads = s.ads;
    const fixed = baseFixed(s);
    const storage = storageCost(s);
    const profit = revenue - cogs - ads - fixed - storage;
    const cashDelta = revenue - ads - fixed - storage;

    s.cash += cashDelta;

    /* 口碑：缺货、退货、定价都会影响 */
    let repDelta = 0.9;
    const stockoutRatio = demandUnits > 0 ? (demandUnits - units) / demandUnits : 0;
    if (stockoutRatio > 0.02) repDelta -= Math.min(2.4, stockoutRatio * 3.6);
    const avgRefund = revenue > 0 ? refunds / (revenue + refunds) : 0;
    if (avgRefund > 0.07) repDelta -= (avgRefund - 0.07) * 20;
    for (const ps of s.products) {
      if (!ps.unlocked) continue;
      const r = priceRatio(s, ps);
      if (r < 0.95) repDelta += 0.22;
      else if (r > 1.12) repDelta -= Math.min(1.6, (r - 1.12) * 5);
    }
    repDelta += (s.team - 1) * 0.08;
    const repBefore = s.rep;
    s.rep = clamp(s.rep + repDelta, 5, 100);

    const prevShare = s.history.length ? s.history[s.history.length - 1].share : 0;
    const report = {
      day, units, demandUnits, revenue, cogs, refunds, ads, fixed, storage,
      profit, cashDelta, market, share: revenue / market, prevShare,
      rep: s.rep, repDelta: s.rep - repBefore,
      cash: s.cash, assets: totalAssets(s), stockoutRatio,
      perProduct,
      events: todayEvent ? [todayEvent] : []
    };

    /* buff 计时 */
    for (const b of s.buffs) b.days -= 1;
    s.buffs = s.buffs.filter((b) => b.days > 0);

    s.stats.revenue += revenue;
    s.stats.profit += profit;
    s.stats.units += units;
    s.stats.days += 1;

    s.history.push({
      day, revenue, profit, share: report.share, cash: s.cash,
      units, rep: s.rep, assets: totalAssets(s)
    });
    if (s.history.length > 90) s.history.shift();
    s.lastReport = report;
    s.tutorial.day = true;

    addLog(s, `第 ${day} 天结算：营收 ${fmtMoney(revenue)}，净利 ${fmtMoney(profit)}，份额 ${(report.share * 100).toFixed(1)}%。`,
      profit >= 0 ? 'good' : 'bad');

    s.day += 1;
    if (s.cash < -100000) {
      s.ended = true;
      s.endedDay = day;
      s.rank = { key: 'F', label: '资金链断裂', note: '广告与固定开支烧穿了现金流，先活下来再谈增长' };
      addLog(s, `第 ${day} 天资金链断裂，现金 ${fmtMoney(s.cash)}，经营提前结束。`, 'bad');
    } else if (s.day > DAYS_TOTAL) {
      s.ended = true;
      s.endedDay = DAYS_TOTAL;
      s.rank = rankOf(totalAssets(s));
      addLog(s, `60 天经营结束，总资产 ${fmtMoney(totalAssets(s))}，评级 ${s.rank.key}·${s.rank.label}。`, 'good');
    }
    return report;
  }

  function rankOf(assets) {
    for (const t of RANK_TIERS) if (assets >= t.min) return t;
    return RANK_TIERS[RANK_TIERS.length - 1];
  }

  /* ---------------- 事件 ---------------- */
  const EVENTS = [
    {
      id: 'viral', title: '短视频爆款', weight: 13, type: 'good',
      text: '一条开箱视频冲上热门，今天全店自然流量暴涨。',
      apply(s) { pushBuff(s, '爆款流量', 1, { demand: 1.38 }); s.rep = clamp(s.rep + 1.5, 5, 100); }
    },
    {
      id: 'promo', title: '平台大促', weight: 11, type: 'good',
      text: '平台开启为期两天的大促，成交放大但退货率上升。',
      apply(s) { pushBuff(s, '平台大促', 2, { demand: 1.22, refundAdd: 0.02 }); }
    },
    {
      id: 'pricewar', title: '竞品价格战', weight: 12, type: 'bad',
      text: '头部竞品连续三天补贴降价，你的转化被明显分流。',
      apply(s) { pushBuff(s, '竞品补贴', 3, { npc: 1.26 }); }
    },
    {
      id: 'costup', title: '原材料涨价', weight: 9, type: 'bad',
      text: '上游原材料上涨，一款商品的采购成本提高了。',
      apply(s) {
        const list = s.products.filter((p) => p.unlocked);
        const t = list[Math.floor(rand(s) * list.length)];
        t.cost = Math.round(t.cost * 1.07);
        s.rep = clamp(s.rep - 0.5, 5, 100);
        return `${defOf(t.id).name} 采购成本 +7%（现 ${fmtMoney(t.cost)}/件）`;
      }
    },
    {
      id: 'delay', title: '物流爆仓', weight: 10, type: 'bad',
      text: '合作的快递网点爆仓，部分订单延迟发货。',
      apply(s) {
        pushBuff(s, '发货延迟', 1, { refundAdd: 0.025 });
        s.rep = clamp(s.rep - 3, 5, 100);
      }
    },
    {
      id: 'badreview', title: '差评风波', weight: 7, type: 'bad',
      text: '一条高赞差评被顶到商品页首屏，口碑受伤。',
      apply(s) { s.rep = clamp(s.rep - 7, 5, 100); }
    },
    {
      id: 'influencer', title: '达人带货', weight: 10, type: 'good',
      text: '一位中腰部达人愿意连续三天带你的货，广告效率提升。',
      apply(s) { pushBuff(s, '达人推荐', 3, { ads: 1.38 }); }
    },
    {
      id: 'fine', title: '平台抽检', weight: 5, type: 'bad',
      text: '详情页文案不合规，被平台抽检罚款并扣分。',
      apply(s) {
        const fee = Math.min(8000, Math.round(s.cash * 0.1));
        s.cash -= fee;
        s.rep = clamp(s.rep - 1.5, 5, 100);
        return `罚款 ${fmtMoney(fee)}`;
      }
    },
    {
      id: 'supply', title: '供应链优化', weight: 8, type: 'good',
      text: '谈下了新的代工厂，一款商品成本下降。',
      apply(s) {
        const list = s.products.filter((p) => p.unlocked);
        const t = list[Math.floor(rand(s) * list.length)];
        t.cost = Math.max(1, Math.round(t.cost * 0.94));
        return `${defOf(t.id).name} 采购成本 -6%（现 ${fmtMoney(t.cost)}/件）`;
      }
    }
  ];

  function pushBuff(s, name, days, fields) {
    s.buffs.push(Object.assign({ name, days }, fields));
  }

  function rollEvent(s) {
    const total = EVENTS.reduce((a, e) => a + e.weight, 0);
    let roll = rand(s) * total;
    let picked = EVENTS[0];
    for (const e of EVENTS) {
      roll -= e.weight;
      if (roll <= 0) { picked = e; break; }
    }
    const detail = picked.apply(s) || '';
    const ev = { id: picked.id, title: picked.title, text: picked.text, type: picked.type, detail };
    addLog(s, `【${picked.title}】${picked.text}${detail ? ' ' + detail : ''}`, picked.type);
    return ev;
  }

  /* ---------------- 操作 ---------------- */
  function setPrice(s, id, price) {
    const ps = getProduct(s, id);
    const b = priceBounds(s, id);
    ps.price = clamp(Math.round(price), b.min, b.max);
    s.tutorial.price = true;
    return ps.price;
  }

  function maxBuy(s, id) {
    const ps = getProduct(s, id);
    const space = Math.max(0, s.warehouse.cap - inventoryValue(s));
    return {
      byCash: Math.floor(s.cash / ps.cost),
      bySpace: Math.floor(space / ps.cost)
    };
  }

  function buy(s, id, qty) {
    qty = Math.floor(Number(qty) || 0);
    const ps = getProduct(s, id);
    const d = defOf(id);
    if (!ps.unlocked) return { ok: false, msg: '该商品尚未解锁' };
    if (qty < 1) return { ok: false, msg: '请输入补货数量' };
    const cost = qty * ps.cost;
    const m = maxBuy(s, id);
    if (qty > m.byCash) return { ok: false, msg: `现金不足，最多可采购 ${m.byCash} 件` };
    if (qty > m.bySpace) return { ok: false, msg: `库位不足，最多可采购 ${m.bySpace} 件` };
    s.cash -= cost;
    ps.stock += qty;
    s.tutorial.buy = true;
    addLog(s, `补货 ${d.name} × ${qty}，支出 ${fmtMoney(cost)}。`, 'info');
    return { ok: true, msg: `已入库 ${qty} 件 ${d.name}`, cost };
  }

  function buyMax(s, id) {
    const m = maxBuy(s, id);
    const qty = Math.min(m.byCash, m.bySpace);
    return buy(s, id, qty);
  }

  function upgradeTeam(s) {
    if (s.team >= TEAM_MAX) return { ok: false, msg: '团队已满级' };
    const cost = TEAM_COST * s.team;
    if (s.cash < cost) return { ok: false, msg: `现金不足，需要 ${fmtMoney(cost)}` };
    s.cash -= cost;
    s.team += 1;
    addLog(s, `团队扩编至 Lv.${s.team}，广告转化与售后效率提升。`, 'good');
    return { ok: true, msg: `团队升级到 Lv.${s.team}` };
  }

  function upgradeWarehouse(s) {
    if (s.warehouse.lvl >= WH_MAX) return { ok: false, msg: '仓库已满级' };
    const cost = WH_COST * s.warehouse.lvl;
    if (s.cash < cost) return { ok: false, msg: `现金不足，需要 ${fmtMoney(cost)}` };
    s.cash -= cost;
    s.warehouse.lvl += 1;
    s.warehouse.cap += WH_CAP_ADD;
    addLog(s, `仓库扩容至 Lv.${s.warehouse.lvl}，库位 ${fmtMoney(s.warehouse.cap)}。`, 'good');
    return { ok: true, msg: `仓库升级到 Lv.${s.warehouse.lvl}` };
  }

  function upgradeRd(s, id) {
    const ps = getProduct(s, id);
    if (ps.rd >= RD_MAX) return { ok: false, msg: '品质已到顶' };
    const cost = RD_COST[ps.rd + 1];
    if (s.cash < cost) return { ok: false, msg: `现金不足，需要 ${fmtMoney(cost)}` };
    s.cash -= cost;
    ps.rd += 1;
    s.rep = clamp(s.rep + 1, 5, 100);
    addLog(s, `${defOf(id).name} 研发到 Lv.${ps.rd}，转化率提升。`, 'good');
    return { ok: true, msg: `${defOf(id).name} 品质提升到 Lv.${ps.rd}` };
  }

  function unlock(s, id) {
    const ps = getProduct(s, id);
    const d = defOf(id);
    if (ps.unlocked) return { ok: false, msg: '已解锁' };
    if (s.cash < d.unlockCost) return { ok: false, msg: `现金不足，需要 ${fmtMoney(d.unlockCost)}` };
    s.cash -= d.unlockCost;
    ps.unlocked = true;
    addLog(s, `签下新供应商，${d.name} 上架成功。`, 'good');
    return { ok: true, msg: `${d.name} 已上架` };
  }

  function setAds(s, v) {
    s.ads = clamp(Math.round(Number(v) || 0), 0, ADS_MAX);
    s.tutorial.ads = s.ads > 0;
    return s.ads;
  }

  /* ---------------- 展示辅助 ---------------- */
  function fmtMoney(n) {
    const v = Math.round(n);
    const sign = v < 0 ? '-' : '';
    return sign + '¥' + Math.abs(v).toLocaleString('en-US');
  }

  function resetTutorialFlag(s, k) { if (s.tutorial) s.tutorial[k] = true; }

  return {
    DAYS_TOTAL, MARKET_BASE, PRODUCTS, RANK_TIERS, ADS_MAX, TEAM_MAX, WH_MAX, RD_MAX,
    TEAM_COST, WH_COST, RD_COST, WH_CAP_ADD,
    create, settle, forecast, setPrice, buy, buyMax, maxBuy, upgradeTeam,
    upgradeWarehouse, upgradeRd, unlock, setAds, getProduct, priceBounds,
    inventoryValue, totalAssets, marketSize, rankOf, fmtMoney, addLog, resetTutorialFlag,
    refundRate, priceRatio, trafficShare, dailyFixed
  };
});
