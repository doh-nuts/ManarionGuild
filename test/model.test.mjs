import { test } from 'node:test';
import assert from 'node:assert/strict';
import { series, formatNumber, contributionOptions, guildTotals, upgradeSeries, marketPrices, upgradeROI } from '../web/model.js';
import { readFile } from 'node:fs/promises';
const snapshot = (time, value) => ({time, members: value===null ? {} : {a:{contributions:{1:value}}}});

test('market prices average both sides of fish, wood, iron and elemental shards', async () => {
  const market = JSON.parse(await readFile(new URL('../AI/SampleMarketData.json', import.meta.url), 'utf8'));
  assert.deepEqual(marketPrices(market), { fish: 44.5, wood: 43.5, iron: 47, resources: 45, shards: 23286.5 });
  for (const value of [undefined, null, -1, Infinity, '47']) {
    assert.throws(() => marketPrices({ ...market, Sell: { ...market.Sell, 7: value } }), /fish/);
  }
});

test('ROI uses current upgrade levels and daily dust values from the supplied formulas', () => {
  const roi = upgradeROI({ refineryLevel: 0, accountingLevel: 0, resourcesPerDay: 1000, shardsPerDay: 100, resourcePrice: 10, shardPrice: 20 });
  assert.equal(roi.refinery.cost, 1e11);
  assert.ok(Math.abs(roi.refinery.savings - 12000 / 41) < 1e-9);
  assert.ok(Math.abs(roi.refinery.days - 1e11 * 41 / 12000) < 1e-5);
  assert.equal(roi.accounting.elementalShards, 4000);
  assert.equal(roi.accounting.totalResources, 4872000);
  assert.equal(roi.accounting.cost, 48800000);
  assert.equal(roi.accounting.savings, 100);
  assert.equal(roi.accounting.days, 488000);
});

test('ROI applies the refinery, accounting, and high-level cost modifiers', () => {
  const roi = upgradeROI({ refineryLevel: 40, accountingLevel: 20000, resourcesPerDay: 201000, shardsPerDay: 100, resourcePrice: 10, shardPrice: 20 });
  assert.equal(roi.refinery.cost, 821e11);
  assert.equal(roi.accounting.elementalShards, 500 * (15 * 20000 ** 2 - 9 * 20000 + 4));
  const base = 2 * 20000 ** 4 - 240 * 20000 ** 3 + 10800 * 20000 ** 2 - 216000 * 20000 + 1620000 + 1000 * (6 * 20000 ** 2 - 5 * 20000 + 4);
  assert.ok(Math.abs(roi.accounting.totalResources / (3 * 0.5 / 201 * base * 1.4) - 1) < 1e-12);
  assert.ok(Math.abs(roi.accounting.savings - 10000 / 20100) < 1e-12);
});

test('zero prices and missing or zero rates never yield fabricated payback', () => {
  const inputs = { refineryLevel: 579, accountingLevel: 5800, resourcesPerDay: 1000, shardsPerDay: 100 };
  const initial = upgradeROI(inputs);
  assert.equal(initial.refinery.savings, 0);
  assert.equal(initial.accounting.cost, 0);
  assert.equal(initial.refinery.days, null);
  assert.equal(initial.accounting.days, null);
  for (const rate of [null, 0]) {
    const roi = upgradeROI({ ...inputs, resourcesPerDay: rate, shardsPerDay: rate, resourcePrice: 45, shardPrice: 23286.5 });
    assert.equal(roi.refinery.days, null);
    assert.equal(roi.accounting.days, null);
  }
  assert.equal(upgradeROI({ ...inputs, accountingLevel: undefined }), null);
});
test('upgrade graphs read building levels and guild metrics without inventing missing values',()=>{
  const data=[{level:10,dungeon:20,upgrades:{3:0,6:7,10:1}},{level:11,dungeon:21,upgrades:{3:2,10:2}},{level:12}];
  assert.deepEqual(upgradeSeries(data,'upgrade:3'),[0,2,null]);
  assert.deepEqual(upgradeSeries(data,'upgrade:6'),[7,null,null]);
  assert.deepEqual(upgradeSeries(data,'level'),[10,11,12]);
  assert.deepEqual(upgradeSeries(data,'dungeon'),[20,21,null]);
  assert.deepEqual(upgradeSeries(data,'upgrade:10'),[1,2,null]);
});
test('guild totals retain former members and use only valid latest-interval rates',()=>{
  const data = [
    {time:'2026-01-01T00:00:00',members:{a:{contributions:{1:100}},b:{contributions:{1:200}},c:{contributions:{1:500}}}},
    {time:'2026-01-03T00:00:00',members:{a:{contributions:{1:160}},c:{contributions:{1:20}},d:{contributions:{1:300}}}},
  ];
  assert.deepEqual(guildTotals(data,'1'),{lifetime:680,daily:30,dailyMembers:1,members:4});
  assert.equal(guildTotals(data.slice(0,1),'1').daily,null);
});
test('daily rates account for multi-day and sub-day intervals',()=>{
  const data=[snapshot('2026-01-01T00:00:00',100),snapshot('2026-01-03T00:00:00',160),snapshot('2026-01-03T12:00:00',180)];
  assert.deepEqual(series(data,'a','1','daily'),[null,30,40]);
  assert.deepEqual(series(data,'a','1','cumulative'),[100,160,180]);
});
test('compact numbers retain four significant figures and floor instead of rounding',()=>{
  for (const [value, expected] of [[186666221,'186.6m'],[999999,'999.9k'],[1234567,'1.234m'],[1000000,'1.000m'],[1234567890123456789,'1.234qi'],[12.3456,'12.34'],[0.0123456,'0.01234'],[0,'0']]) assert.equal(formatNumber(value),expected);
});
test('gathered contributions sum individual totals and rates without hiding resets',()=>{
  const data = [
    {time:'2026-01-01T00:00:00',members:{a:{contributions:{7:100,8:200,9:300}}}},
    {time:'2026-01-03T00:00:00',members:{a:{contributions:{7:120,8:240,9:360}}}},
    {time:'2026-01-04T00:00:00',members:{a:{contributions:{7:10,8:500,9:400}}}},
  ];
  assert.deepEqual(series(data,'a','gathered','cumulative'),[600,720,910]);
  assert.deepEqual(series(data,'a','gathered','daily'),[null,60,null]);
  assert.deepEqual(contributionOptions(['1','2','3','7','8','9','42']),['1','2','3','9','7','8','gathered','42']);
});
test('missing members, rejoining, and counter resets cannot fabricate daily contributions',()=>{
  const data=[snapshot('2026-01-01T00:00:00',100),snapshot('2026-01-02T00:00:00',null),snapshot('2026-01-03T00:00:00',180),snapshot('2026-01-04T00:00:00',10),snapshot('2026-01-05T00:00:00',20)];
  assert.deepEqual(series(data,'a','1','daily'),[null,null,null,null,10]);
});
