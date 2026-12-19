const E = require('../engine.js');

/* 参考玩家：库存优先，按预测需求补 3 天；广告固定档位；有余钱再升级 */
function play(seed, priceMul, adsFixed, verbose) {
  const s = E.create('测试店', seed);

  for (let day = 1; day <= E.DAYS_TOTAL; day++) {
    for (const ps of s.products) {
      const d = E.PRODUCTS.find(p => p.id === ps.id);
      E.setPrice(s, ps.id, Math.round(d.initPrice * priceMul));
    }
    E.setAds(s, adsFixed);

    // 1) 仓库：利用率过高且买得起就扩
    if (E.inventoryValue(s) > s.warehouse.cap * 0.7 && s.warehouse.lvl < 4) {
      if (s.cash > E.WH_COST * s.warehouse.lvl + 20000) E.upgradeWarehouse(s);
    }
    // 2) 解锁新品（留足货款）
    for (const id of ['pet', 'home']) {
      const ps = E.getProduct(s, id);
      const cost = E.PRODUCTS.find(p => p.id === id).unlockCost;
      if (!ps.unlocked && s.cash > cost + 150000) E.unlock(s, id);
    }

    // 3) 补货：按预测需求覆盖 3.5 天，保留 2 万现金
    const f = E.forecast(s);
    const rows = f.rows.slice().sort((a, b) => b.revenue - a.revenue);
    for (const row of rows) {
      const ps = E.getProduct(s, row.id);
      const target = Math.ceil(row.demandUnits * 3.5) + 20;
      let need = target - ps.stock;
      if (need <= 0) continue;
      const cashRoom = Math.max(0, s.cash - 20000);
      need = Math.min(need, Math.floor(cashRoom / ps.cost), E.maxBuy(s, row.id).bySpace);
      if (need > 0) E.buy(s, row.id, need);
    }

    const r = E.settle(s);
    if (verbose && (day % 10 === 0 || day === 1)) {
      console.log(`  D${String(day).padStart(2)} 营收 ${Math.round(r.revenue).toString().padStart(6)} 净利 ${Math.round(r.profit).toString().padStart(6)} 份额 ${(r.share * 100).toFixed(0)}% 现金 ${Math.round(s.cash)} 资产 ${Math.round(r.assets)} 口碑 ${Math.round(s.rep)} 缺货 ${(r.stockoutRatio * 100).toFixed(0)}%`);
    }
    if (s.ended) break;

    // 4) 再投资
    if (s.cash > 300000 && s.team < 4) E.upgradeTeam(s);
    for (const ps of s.products) {
      if (ps.unlocked && ps.rd < 3 && s.cash > 400000) E.upgradeRd(s, ps.id);
    }
  }
  return s;
}

const median = a => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
const q = (a, p) => a.slice().sort((x, y) => x - y)[Math.floor((a.length - 1) * p)];

for (const priceMul of [1.0, 1.08, 1.15, 1.22]) {
  const line = [];
  for (const ads of [0, 2000, 5000, 10000, 20000, 30000]) {
    const results = [];
    for (let seed = 1; seed <= 16; seed++) results.push(E.totalAssets(play(seed * 7919, priceMul, ads, false)));
    line.push(`广${(ads / 1000)}k:${(median(results) / 10000).toFixed(0)}万`);
  }
  console.log(`价 ×${priceMul}  ` + line.join('  '));
}

console.log('\n=== 单局细节（×1.08 / 1 万广告）===');
play(424242, 1.08, 10000, true);
