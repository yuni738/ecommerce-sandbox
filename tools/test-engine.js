const E = require('../engine.js');
const assert = require('assert');

// 1) 基础：开局状态
const s = E.create('冒烟测试', 12345);
assert.strictEqual(s.day, 1);
assert.strictEqual(s.products.length, 4);
assert.strictEqual(s.products.filter(p => p.unlocked).length, 2);
assert.ok(E.totalAssets(s) > 0);

// 2) 买货：现金减少、库存增加、库位校验
const before = s.cash;
const r = E.buy(s, 'tech', 10);
assert.ok(r.ok, r.msg);
assert.strictEqual(s.cash, before - 10 * E.getProduct(s, 'tech').cost);
assert.strictEqual(E.getProduct(s, 'tech').stock, 270);
assert.ok(!E.buy(s, 'tech', 1e9).ok);
assert.ok(!E.buy(s, 'home', 1).ok, '未解锁不能买');

// 3) 定价边界
E.setPrice(s, 'tech', 1);
assert.strictEqual(E.getProduct(s, 'tech').price, Math.ceil(E.getProduct(s, 'tech').cost * 1.15));
E.setPrice(s, 'tech', 99999);
assert.strictEqual(E.getProduct(s, 'tech').price, Math.round(399 * 1.9));

// 4) 随机策略跑满 60 天，检查数值健康
let seed = 7;
let ended = false;
const t = E.create('随机策略', seed);
for (let i = 0; i < 200 && !t.ended; i++) {
  for (const p of t.products) {
    if (!p.unlocked) continue;
    const d = E.PRODUCTS.find(x => x.id === p.id);
    if (Math.random() < 0.3) E.setPrice(t, p.id, d.initPrice * (0.8 + Math.random() * 0.6));
    if (Math.random() < 0.5) {
      const m = E.maxBuy(t, p.id);
      const q = Math.floor(Math.min(m.byCash, m.bySpace) * Math.random());
      if (q > 0) E.buy(t, p.id, q);
    }
  }
  if (Math.random() < 0.2) E.setAds(t, Math.random() * E.ADS_MAX);
  if (Math.random() < 0.15) E.upgradeTeam(t);
  if (Math.random() < 0.15) E.upgradeWarehouse(t);
  if (Math.random() < 0.1) E.upgradeRd(t, 'tech');
  if (Math.random() < 0.1) E.unlock(t, Math.random() < 0.5 ? 'home' : 'pet');
  const rep = E.settle(t);
  assert.ok(rep, 'settle 应返回报告');
  for (const k of ['revenue', 'profit', 'share', 'cash', 'assets', 'rep']) {
    assert.ok(Number.isFinite(rep[k]), `${k} 不是有限数: ${rep[k]}`);
  }
  assert.ok(Number.isFinite(t.cash) && Number.isFinite(t.rep));
  assert.ok(t.rep >= 5 && t.rep <= 100, '口碑越界: ' + t.rep);
  assert.ok(t.day <= 61);
}
assert.ok(t.ended, '应在 60 天后结束');
assert.ok(t.rank && t.rank.key);

// 5) 广告：更多预算 → 更高流量份额
const a = E.create('A', 1), b = E.create('B', 1);
E.setAds(a, 2000); E.setAds(b, 12000);
assert.ok(E.trafficShare(b) > E.trafficShare(a));
E.setAds(a, 30000);
assert.ok(E.trafficShare(a) > E.trafficShare(b));

// 6) 事件 buff 当天生效（viral 应提高需求）
const c = E.create('C', 99);
E.setAds(c, 5000);
const f0 = E.forecast(c);
// 手动注入一天爆款流量
c.buffs.push({ name: '爆款流量', days: 1, demand: 1.38 });
const f1 = E.forecast(c);
assert.ok(f1.revenue > f0.revenue, 'buff 应提升预估营收');

// 7) 存档兼容：JSON 往返
const round = JSON.parse(JSON.stringify(c));
assert.strictEqual(round.products.length, 4);

console.log('engine smoke tests passed');
console.log('随机策略结局:', t.rank.key, t.rank.label, '资产', Math.round(E.totalAssets(t)), '天数', t.endedDay);
