#!/usr/bin/env node
/**
 * 从 jiangshan-map-main 导出 20 座战略雄关 (STRATEGIC_PASSES) 与 200+ 古战场/名胜地标 (PLACE_GAZETTEER)
 * 输出至 data/landmarks/passes_and_sites.geojson，供 web-3d 实现分级缩放自动浮现。
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { createMcpRuntime } = require('../jiangshan-map-main/scripts/mcp_server.js');

const ROOT = path.resolve(__dirname, '..');
const OUT_FILE = path.join(ROOT, 'data', 'landmarks', 'passes_and_sites.geojson');

const rt = createMcpRuntime();
const lore = rt.sandbox.ATLAS_LORE_DATA || {};
const passes = lore.STRATEGIC_PASSES || [];
const gazetteer = lore.PLACE_GAZETTEER || [];

const features = [];
const seen = new Set();

// 精校高频战略关隘与临江绝壁要塞（江山原生 2D 宏观坐标多为两位小数，放大至 Z12–Z14 时易偏移数公里至数十公里）
const PRECISION_OVERRIDES = {
  '钓鱼城': { coord: [106.3104, 30.0056], modern: '重庆合川东钓鱼山半岛', note: '嘉陵江、渠江、涪江三江汇流，三面临江绝壁半岛，南宋抗蒙合州山城核心。' },
  '潼关': { coord: [110.3208, 34.6029], modern: '陕西潼关秦东镇（老潼关古城）', note: '北临黄河 90° 大拐弯与渭河入黄口，南倚秦岭华山，关中东大门。' },
  '武关': { coord: [110.6239, 33.6039], modern: '陕西商洛丹凤武关镇', note: '秦楚古道咽喉，关中四关之南大门。' },
  '大散关': { coord: [107.0547, 34.2836], modern: '陕西宝鸡西南大散岭', note: '扼陈仓古道咽喉，关中四关之西大门，南宋川陕防线北端重镇。' },
  '虎牢关': { coord: [113.2056, 34.8459], modern: '河南荥阳汜水镇西', note: '北临黄河、南靠嵩山余脉，洛阳东部门户。' },
  '剑门关': { coord: [105.5646, 32.2187], modern: '四川广元剑阁大剑山豁口', note: '大剑山七十二峰断崖中开，入蜀金牛道最险锁钥。' },
  '白帝城': { coord: [109.5705, 31.0435], modern: '重庆奉节瞿塘峡口白帝山', note: '三面环水雄踞瞿塘峡夔门西口，东扼川江入蜀第一咽喉。' },
  '赤壁': { coord: [113.626, 29.874], modern: '湖北咸宁赤壁镇长江南岸矶头', note: '长江南岸临江矶头，建安十三年赤壁之战古战场。' },
  '采石矶': { coord: [118.4593, 31.6506], modern: '安徽马鞍山长江东岸悬崖矶头', note: '长江三矶之首，峭壁直插江心，南宋虞允文采石大捷之地。' },
  '街亭': { coord: [105.902, 34.922], modern: '甘肃天水秦安陇城镇', note: '陇山峡谷咽喉，诸葛亮首次北伐马谡失街亭古战场。' }
};

// 1. 战略雄关（一级核心地标：拉近到 Z5.6 即优雅浮现）
for (const p of passes) {
  if (!Array.isArray(p.coord)) continue;
  const key = `pass|${p.ancientZh}`;
  if (seen.has(key)) continue;
  seen.add(key);
  const ov = PRECISION_OVERRIDES[p.ancientZh];
  const coord = ov ? ov.coord : [Number(p.coord[0].toFixed(4)), Number(p.coord[1].toFixed(4))];
  features.push({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: coord },
    properties: {
      kind: 'pass',
      name: p.ancientZh,
      modern: (ov && ov.modern) || p.modernZh || '',
      range: p.rangeZh || '',
      note: (ov && ov.note) || p.chokepointZh || '',
      appear: p.appear !== undefined ? p.appear : -403,
      vanish: p.vanish !== undefined ? p.vanish : 2026
    }
  });
}

// 补充几处高频名关/古山岭（若不在 20 关内）
const extraSites = [
  { kind: 'pass', name: '虎牢关', modern: '河南荥阳汜水镇', coord: [113.213, 34.812], range: '嵩山余脉 · 黄河南岸', note: '北临黄河、南靠嵩山余脉，洛阳东部门户。' },
  { kind: 'pass', name: '摩天岭', modern: '甘川交界摩天岭', coord: [104.765, 32.58], range: '横断山脉北缘', note: '邓艾偷渡阴平裹毡滚崖处，川甘交界绝险。' },
  { kind: 'site', name: '五丈原', modern: '陕西宝鸡岐山县', coord: [107.651, 34.213], range: '秦岭北麓台塬', note: '诸葛亮最后北伐屯兵与星落之地。' }
];
for (const e of extraSites) {
  if (seen.has(`pass|${e.name}`) || seen.has(`site|${e.name}`)) continue;
  seen.add(`${e.kind}|${e.name}`);
  features.push({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: e.coord },
    properties: {
      kind: e.kind,
      name: e.name,
      modern: e.modern,
      range: e.range,
      note: e.note,
      appear: -403,
      vanish: 2026
    }
  });
}

// 2. 200+ 古战场 / 诗词名胜地标（拉近到 Z6.8 自动浮现，排除与大城/雄关完全重名者）
for (const g of gazetteer) {
  if (!Array.isArray(g.coord) || !g.name) continue;
  if (seen.has(`pass|${g.name}`) || seen.has(`site|${g.name}`)) continue;
  seen.add(`site|${g.name}`);
  const ov = PRECISION_OVERRIDES[g.name];
  const coord = ov ? ov.coord : [Number(g.coord[0].toFixed(4)), Number(g.coord[1].toFixed(4))];
  features.push({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: coord },
    properties: {
      kind: 'site',
      name: g.name,
      aliases: Array.isArray(g.aliases) ? g.aliases.slice(0, 6).join(' / ') : '',
      modern: (ov && ov.modern) || g.modern || '',
      range: '',
      note: (ov && ov.note) || (g.aliases && g.aliases.length ? `别名/关联：${g.aliases.slice(0, 6).join('、')}` : '历史古迹与战地坐标'),
      appear: -403,
      vanish: 2026
    }
  });
}

fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
fs.writeFileSync(
  OUT_FILE,
  JSON.stringify({ type: 'FeatureCollection', count: features.length, features }, null, 2) + '\n',
  'utf8'
);

console.log(`Exported ${features.length} landmarks (${passes.length} core passes + extras/sites) to ${OUT_FILE}`);
console.log('Core passes:', passes.map((p) => `${p.ancientZh}(${p.appear}..${p.vanish})`).join(', '));
