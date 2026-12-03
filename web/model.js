// Interpret filename timestamps on a neutral UTC clock so browser locale/DST cannot alter intervals.
export const timestamp = snapshot => Date.parse(snapshot.time + 'Z');
// Loot IDs from AI/Manarion API Docs.htm. Prices are dust per unit.
export function marketPrices(market) {
  const prices = Object.fromEntries([['fish', '7'], ['wood', '8'], ['iron', '9'], ['shards', '2']].map(([name, id]) => {
    const buy = market?.Buy?.[id], sell = market?.Sell?.[id];
    if (![buy, sell].every(value => typeof value === 'number' && Number.isFinite(value) && value >= 0)) {
      throw new Error(`Missing or invalid buy/sell prices for ${name}.`);
    }
    return [name, buy / 2 + sell / 2];
  }));
  return { ...prices, resources: (prices.fish + prices.wood + prices.iron) / 3 };
}

export function upgradeROI({ refineryLevel, accountingLevel, resourcesPerDay, shardsPerDay, resourcePrice = 0, shardPrice = 0 }) {
  if (![refineryLevel, accountingLevel].every(value => Number.isInteger(value) && value >= 0)) return null;
  const modifier = 1 / (1 + 0.025 * refineryLevel);
  const nextModifier = 1 / (1 + 0.025 * (refineryLevel + 1));
  const refineryCost = 1e11 * (0.5 * (refineryLevel + 1) ** 2 - 0.5 * (refineryLevel + 1) + 1);
  // 'level' in the guild upgrade cost formula is the current Accounting level.
  const level = accountingLevel;
  const elementalShards = modifier * 1000 * (15 * level ** 2 - 9 * level + 4);
  const totalResources = 3 * modifier / (1 + level / 100)
    * (2 * level ** 4 - 240 * level ** 3 + 10800 * level ** 2 - 216000 * level + 1620000 + 1000 * (6 * level ** 2 - 5 * level + 4))
    * Math.max(1, 1 + (level - 18000) / 5000);
  const accountingCost = shardPrice * elementalShards + resourcePrice * totalResources;
  const validRate = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;
  const resourceValue = validRate(resourcesPerDay) ? resourcePrice * resourcesPerDay / (1 + accountingLevel / 100) : null;
  const shardValue = validRate(shardsPerDay) ? shardPrice * shardsPerDay : null;
  const refineryReduction = 1 - nextModifier / modifier;
  // BuildingROI.txt's missing parenthesis is interpreted as (level + 101) / (level + 100) - 1.
  const accountingReduction = 1 / (accountingLevel + 100);
  const refinerySavings = resourceValue === null || shardValue === null ? null : (resourceValue + shardValue) * refineryReduction;
  const accountingSavings = resourceValue === null ? null : resourceValue * accountingReduction;
  const payback = (cost, savings) => savings > 0 && cost > 0 ? cost / savings : null;
  return {
    refinery: { cost: refineryCost, savings: refinerySavings, reduction: refineryReduction, days: payback(refineryCost, refinerySavings) },
    accounting: { cost: accountingCost, savings: accountingSavings, reduction: accountingReduction, days: payback(accountingCost, accountingSavings), elementalShards, totalResources },
  };
}

export function upgradeSeries(snapshots, key) {
  return snapshots.map(snapshot => {
    const value = key.startsWith('upgrade:') ? snapshot.upgrades?.[key.slice(8)] : snapshot[key];
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  });
}
export function formatNumber(value) {
  if (!Number.isFinite(value)) return '—';
  if (value === 0) return '0';
  const exponent = Math.floor(Math.log10(Math.abs(value)));
  const group = Math.max(0, Math.floor(exponent / 3));
  const scale = 10 ** (group * 3);
  const decimals = Math.max(0, 3 - (exponent - group * 3));
  const factor = 10 ** decimals;
  const floored = Math.floor(value / scale * factor) / factor;
  const suffix = ['', 'k', 'm', 'b', 't', 'q', 'qi'][group] ?? `e${group * 3}`;
  return floored.toFixed(decimals) + suffix;
}
export function contributionOptions(ids) {
  const order = id => ({ '9': 7, '7': 8, '8': 9, gathered: 10 }[id] ?? Number(id));
  return [...new Set([...ids, 'gathered'])].sort((a,b) => order(a)-order(b));
}
export function guildTotals(snapshots, resource) {
  const ids = [...new Set(snapshots.flatMap(snapshot => Object.keys(snapshot.members)))];
  let lifetime = 0, daily = 0, dailyMembers = 0;
  for (const id of ids) {
    const totals = series(snapshots, id, resource, 'cumulative');
    lifetime += totals.findLast(value => value !== null) ?? 0;
    const rate = series(snapshots, id, resource, 'daily').at(-1);
    if (rate !== null && rate !== undefined) { daily += rate; dailyMembers++; }
  }
  return { lifetime, daily: dailyMembers ? daily : null, dailyMembers, members: ids.length };
}
export function series(snapshots, id, resource, mode) {
  if (resource === 'gathered') {
    const parts = ['7', '8', '9'].map(key => series(snapshots, id, key, mode));
    return snapshots.map((_, i) => parts.some(part => part[i] === null) ? null : parts.reduce((sum, part) => sum + part[i], 0));
  }
  return snapshots.map((snapshot, i) => {
    const member = snapshot.members[id];
    const current = member ? Number(member.contributions[resource] ?? 0) : null;
    if (mode === 'cumulative') return current;
    const previous = snapshots[i - 1];
    if (!member || !previous?.members[id]) return null;
    const before = Number(previous.members[id].contributions[resource] ?? 0);
    const days = (timestamp(snapshot) - timestamp(previous)) / 86400000;
    return days > 0 && current >= before ? (current - before) / days : null;
  });
}
