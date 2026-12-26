'use strict';

/**
 * 江山 3D 沙盘（轻量流畅版）
 * - 性能优先：单 DEM 源（maxzoom 11）、去掉每帧海拔轮询与毛玻璃滤镜、无预存战役与离屏采样负担
 * - 一点开即显示古地名：政权、郡县、历代城邑（含都城高亮）首屏即清晰可见
 * - 预留 CHGIS 县级古地名与自定义 JSON 标绘扩展口
 */

const GEOJSON_BASE = '../jiangshan-map-main/geojson';
const CHGIS_JSON_URL = '../data/chgis/chgis_places.json';
const LANDMARKS_URL = '../data/landmarks/passes_and_sites.geojson';
const CHGIS_RIVERS_URL = '../data/hydro/chgis_rivers_1820.geojson';
const CHGIS_LAKES_URL = '../data/hydro/chgis_lakes_1820.geojson';
const MING_ROUTES_URL = '../data/roads/ming_courier_routes.geojson';
const MOUNTAIN_ROADS_URL = '../data/roads/strategic_mountain_roads.geojson';
const TAN_ATLAS_INDEX_URL = '../data/tan-atlas/tan_atlas_index.json';
const CHUNQIU_ATLAS_URL = '../data/chunqiu/chunqiu_atlas.json';
const PREQIN_EARLY_URL = '../data/chunqiu/preqin_early.json';
const CATALOG_URL = '../examples/catalog.json';
const DEMO_CAMPAIGNS = {
  chencang: '../examples/01_andu_chencang.json',
  anshi: '../examples/02_anshi_counterattack.json',
  guandu: '../examples/03_guandu_battle.json',
  chonger: '../examples/04_chonger_exile.json',
  guiling: '../examples/05_guiling_battle.json',
  changping: '../examples/06_changping_battle.json',
  julu: '../examples/07_julu_battle.json',
  jingxing: '../examples/08_jingxing_battle.json',
  mobei: '../examples/09_mobei_campaign.json',
  chibi: '../examples/10_chibi_battle.json',
  jieting: '../examples/11_jieting_campaign.json',
  yinping: '../examples/12_yinping_raid.json',
  feishui: '../examples/13_feishui_battle.json',
  caizhou: '../examples/14_caizhou_night_raid.json',
  zhangqian: '../examples/15_zhangqian_silkroad.json',
  chengpu: '../examples/16_chengpu_battle.json',
  xiao: '../examples/17_xiao_ambush.json',
  boju: '../examples/18_boju_battle.json',
  caishi: '../examples/19_caishi_battle.json',
  diaoyucheng: '../examples/20_diaoyucheng_siege.json',
  beijing1449: '../examples/21_beijing_defense_1449.json',
  sarhu: '../examples/22_sarhu_battle.json'
};
// 主 DEM 源：Mapterhorn（Copernicus 30m 512px 无损 WebP Terrarium，秦岭/巴蜀深谷锐度显著优于 SRTM）
const MAPTERHORN_DEM_URL = 'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp';
// 备用 DEM 源（AWS SRTM Terrarium，留作离线/故障切换备用）
const TERRARIUM_FALLBACK_URLS = [
  'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',
  'https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{x}/{y}.png'
];
const TERRARIUM_URL = MAPTERHORN_DEM_URL;
const HD_WATER_TILEJSON_URL = 'https://tiles.openfreemap.org/planet';
const ESRI_SAT_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const ESRI_RELIEF_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Shaded_Relief/MapServer/tile/{z}/{y}/{x}';

// 少量高频雄关/古战场补充词典（精校 WGS-84 遗址坐标，支持近景 Z12+ 观察绝壁与江河地形）
const STRATEGIC_PLACES = [
  { name: '钓鱼城', aliases: ['钓鱼山', '合州钓鱼城'], modern: '重庆合川东钓鱼山半岛', lon: 106.3104, lat: 30.0056, zoom: 12.6, pitch: 68, note: '嘉陵江、渠江、涪江三江汇流，三面临江绝壁半岛，南宋抗蒙合州山城核心。' },
  { name: '大散关', aliases: ['散关'], modern: '陕西宝鸡西南大散岭', lon: 107.0547, lat: 34.2836, zoom: 11.8, pitch: 65, note: '秦岭西段险关，扼川陕陈仓故道咽喉。' },
  { name: '废丘', aliases: ['犬丘'], modern: '陕西咸阳兴平东南', lon: 108.458, lat: 34.285, note: '秦末雍王章邯都城，汉高祖三年更名槐里' },
  { name: '好畤', aliases: ['永寿'], modern: '陕西永寿县点头镇好畤村', lon: 108.0613, lat: 34.5823, note: '关中渭北古邑' },
  { name: '潼关', aliases: ['桃林塞', '老潼关', '古潼关'], modern: '陕西渭南潼关秦东镇（老潼关）', lon: 110.3208, lat: 34.6029, zoom: 11.6, pitch: 65, note: '北临黄河 90° 大拐弯与渭河入黄口，南倚秦岭华山，关中东大门。' },
  { name: '函谷关', aliases: ['秦函谷关', '汉函谷关'], modern: '河南灵宝市函谷关镇', lon: 110.9035, lat: 34.633, zoom: 11.5, pitch: 64, note: '秦汉关中与中原核心关隘' },
  { name: '武关', aliases: ['少习关'], modern: '陕西商洛丹凤县武关镇', lon: 110.6239, lat: 33.6039, zoom: 11.6, pitch: 64, note: '连接南阳盆地与关中的险关，关中四关南大门。' },
  { name: '剑阁', aliases: ['剑门关', '剑门'], modern: '四川广元剑阁大剑山豁口', lon: 105.5646, lat: 32.2187, zoom: 12.2, pitch: 66, note: '入蜀金牛道最险锁钥' },
  { name: '白帝城', aliases: ['夔门', '瞿塘峡'], modern: '重庆奉节瞿塘峡口白帝山', lon: 109.5705, lat: 31.0435, zoom: 12.6, pitch: 68, note: '三面环水雄踞瞿塘峡夔门西口，入蜀水路第一门户。' },
  { name: '采石矶', aliases: ['牛渚矶'], modern: '安徽马鞍山长江东岸矶头', lon: 118.4593, lat: 31.6506, zoom: 12.4, pitch: 65, note: '长江三矶之首，峭壁直插江心，南宋采石大捷古战场。' },
  { name: '阴平', aliases: ['阴平道', '文县'], modern: '甘肃陇南文县', lon: 104.6825, lat: 32.9433, zoom: 10.8, pitch: 62, note: '白龙江峡谷与摩天岭北麓' },
  { name: '摩天岭', aliases: ['马阁山'], modern: '甘川交界摩天岭', lon: 104.765, lat: 32.58, zoom: 11.4, pitch: 64, note: '甘川交界高山峻岭' },
  { name: '虎牢关', aliases: ['汜水关', '成皋'], modern: '河南荥阳汜水镇西', lon: 113.2056, lat: 34.8459, zoom: 11.6, pitch: 64, note: '北临黄河、南靠嵩山余脉，洛阳东部门户。' },
  { name: '井陉关', aliases: ['土门关', '故关'], modern: '河北石家庄井陉县', lon: 114.032, lat: 38.032, zoom: 11.4, pitch: 64, note: '太行第五陉，贯通晋冀的军事峡谷' },
  { name: '雁门关', aliases: ['西陉关'], modern: '山西忻州代县', lon: 112.871, lat: 39.193, zoom: 11.6, pitch: 65, note: '勾注山险隘，中原北防第一雄关' },
  { name: '居庸关', aliases: ['军都关'], modern: '北京昌平区', lon: 116.0695, lat: 40.2895, zoom: 11.8, pitch: 65, note: '太行八陉最北端军都陉' },
  { name: '街亭', aliases: ['陇城', '秦安'], modern: '甘肃天水秦安陇城镇', lon: 105.902, lat: 34.922, zoom: 11.6, pitch: 64, note: '陇山峡谷咽喉' },
  { name: '赤壁', aliases: ['蒲圻', '乌林'], modern: '湖北咸宁赤壁镇长江南岸矶头', lon: 113.626, lat: 29.874, zoom: 11.8, pitch: 64, note: '长江南岸矶头，赤壁之战古战场' },
  { name: '淝水', aliases: ['肥水', '八公山'], modern: '安徽寿县八公山南', lon: 116.885, lat: 32.56, zoom: 11.2, pitch: 62, note: '淝水之战古战场' },
  { name: '官渡', aliases: ['中牟'], modern: '河南郑州中牟县', lon: 114.022, lat: 34.718, note: '汴水渡口，官渡之战古战场' }
];

// 4 套纯地貌无现代建筑的历史美学高程色带（含 MapStage 实战采样的自然无建筑地貌色阶）
const TERRAIN_THEMES = {
  natural: {
    bg: '#1c3d52',
    river: '#4cc9ff',
    riverCasing: 'rgba(8, 30, 48, 0.85)',
    lake: '#3ea0d6',
    contourMajor: 'rgba(42, 34, 24, 0.58)',
    contourMinor: 'rgba(64, 54, 40, 0.3)',
    hillShadow: '#1e1c18',
    hillHighlight: '#f5efe2',
    hillAccent: '#38342c',
    hillExag: 0.56,
    ramp: [
      'interpolate', ['linear'], ['elevation'],
      -500, '#0e1730',
      -80,  '#1c3d52',
      0,    '#8a926c',
      30,   '#6a7052',
      80,   '#5f6348',
      200,  '#576542',
      350,  '#4a5a36',
      500,  '#3f4f2c',
      800,  '#646b4c',
      1200, '#8a8470',
      1600, '#a19481',
      2200, '#b5a48f',
      3000, '#645f4d',
      3800, '#7a7458',
      4800, '#5c5850',
      5800, '#c8ccc8',
      6500, '#eef0ee'
    ]
  },
  qinglv: {
    bg: '#4b6c78',
    river: '#4cc9ff',
    riverCasing: 'rgba(8, 32, 52, 0.85)',
    lake: '#3ea8e0',
    contourMajor: 'rgba(48, 38, 24, 0.55)',
    contourMinor: 'rgba(72, 60, 42, 0.28)',
    hillShadow: '#16272e',
    hillHighlight: '#f7efda',
    hillAccent: '#1f3640',
    hillExag: 0.62,
    ramp: [
      'interpolate', ['linear'], ['elevation'],
      -10,  '#4b6c78',
      0,    '#5c7f8a',
      1,    '#dcd0ac', // 绢本浅赭平川
      160,  '#d4c79c',
      380,  '#c5be91', // 盆地谷地（关中/川蜀）
      620,  '#9ab187', // 汁绿缓坡
      920,  '#689477', // 石绿山麓
      1300, '#3e746b', // 浓石绿峭壁
      1750, '#2a5a68', // 石青主峰（华山/秦岭/中条山）
      2400, '#234257', // 靛青险岭
      3400, '#3e5366',
      4500, '#ebe4d3'  // 云雾素巅
    ]
  },
  parchment: {
    bg: '#8fa3ab',
    river: '#2d9cd4',
    riverCasing: 'rgba(18, 46, 66, 0.68)',
    lake: '#499ec9',
    contourMajor: 'rgba(74, 56, 36, 0.62)',
    contourMinor: 'rgba(106, 86, 64, 0.34)',
    hillShadow: '#423020',
    hillHighlight: '#fffbf0',
    hillAccent: '#59422c',
    hillExag: 0.56,
    ramp: [
      'interpolate', ['linear'], ['elevation'],
      -10,  '#8fa3ab',
      0,    '#9cb0b8',
      1,    '#e6dec8', // 古纸浅米平川
      250,  '#dfd2b4',
      550,  '#d4be96', // 台塬丘陵
      950,  '#c09f74', // 低中山脉
      1450, '#9e7851', // 峭壁险关
      2200, '#7c5b3f',
      3300, '#8d7b6a',
      4600, '#f4efe2'
    ]
  },
  ink: {
    bg: '#0e1924',
    river: '#4cc9ff',
    riverCasing: 'rgba(4, 14, 24, 0.88)',
    lake: '#2f8ec2',
    contourMajor: 'rgba(226, 194, 133, 0.34)',
    contourMinor: 'rgba(226, 194, 133, 0.16)',
    hillShadow: '#05080d',
    hillHighlight: '#9eb0bf',
    hillAccent: '#131d29',
    hillExag: 0.66,
    ramp: [
      'interpolate', ['linear'], ['elevation'],
      -10,  '#0e1924',
      0,    '#142433',
      1,    '#1b2826',
      250,  '#24332d',
      550,  '#323b31',
      950,  '#474337',
      1450, '#615141',
      2200, '#7d6652',
      3400, '#9a8c7d',
      4800, '#ddd6c8'
    ]
  },
  // 方案二：Esri Z13 专业制图级山体晕渲 + OpenFreeMap 纯自然植被覆盖（零现代建筑）
  relief: {
    bg: '#2b4c5e',
    river: '#4cc9ff',
    riverCasing: 'rgba(10, 32, 48, 0.84)',
    lake: '#3a9fd4',
    contourMajor: 'rgba(54, 42, 28, 0.56)',
    contourMinor: 'rgba(78, 62, 44, 0.28)',
    hillShadow: '#1b1d1a',
    hillHighlight: '#fbf4e3',
    hillAccent: '#2b302a',
    hillExag: 0.42,
    useEsriRelief: true,
    useLandcover: true,
    hdWaterMaxOpacity: 0.9,
    ramp: [
      'interpolate', ['linear'], ['elevation'],
      -500, '#142a3d',
      -20,  '#2b4c5e',
      0,    '#cad2b4',
      80,   '#bfc8a2',
      220,  '#b5be92',
      450,  '#a4ae7f',
      750,  '#92986e',
      1150, '#9f9473',
      1650, '#a89275',
      2300, '#9a826a',
      3200, '#8d7d6e',
      4300, '#c8c4bc',
      5400, '#f0eee8'
    ]
  },
  // 方案一：Esri 无字高清卫星图 + GPU 复古压暗降饱和（弱化刺眼白楼/水泥路，凸显真实崖壁/森林/江湾）
  vintagesat: {
    bg: '#0c1c28',
    river: '#38bdf8',
    riverCasing: 'rgba(6, 22, 36, 0.78)',
    lake: '#2b86b8',
    contourMajor: 'rgba(240, 214, 158, 0.52)',
    contourMinor: 'rgba(240, 214, 158, 0.22)',
    hillShadow: '#070a0d',
    hillHighlight: '#e8dfc9',
    hillAccent: '#181e24',
    hillExag: 0.48,
    useVintageSat: true,
    hdWaterMaxOpacity: 0.42,
    ramp: [
      'interpolate', ['linear'], ['elevation'],
      -10, '#0c1c28',
      0,   '#1f2b22',
      4500, '#dcd8ce'
    ]
  }
};

const state = {
  map: null,
  indexData: null,
  chunqiuData: null,
  preqinEarlyData: null,
  dynasties: [],
  allPhases: [],
  currentYear: -206,
  currentSnapshotFile: null,
  currentDynasty: null,
  currentPhase: null,
  snapshotCache: new Map(),
  rawRivers: null,
  rawLakes: null,
  rawCorridors: null,
  rawSettlements: null,
  rawLandmarks: null,
  rawMtnRoads: null,
  rawMingRoutes: null,
  roadGraph: null,
  currentSettlements: [],
  chgisRows: [],
  currentChgisCount: 0,
  customMarkers: [],
  basemap: 'qinglv',
  exaggeration: 2.2,
  polityOpacity: 0.24,
  contourReady: false,
  isMoving: false,
  measure: {
    active: false,
    pts: []
  },
  draw: {
    active: false,
    drawing: false,
    color: '#ef4444',
    tool: 'free',
    dashed: false,
    width: 4,
    strokes: [],
    currentStroke: null,
    lastScreenPt: null,
    rafPending: false
  },
  march: {
    active: false,
    mode: 'battle',
    currentPayload: null,
    activeDemoId: '',
    playing: false,
    progress: 1,
    speed: 1,
    rafId: null,
    lastTs: 0,
    routes: [],
    beats: [],
    events: [],
    frontlines: [],
    zones: [],
    markersMeta: [],
    unitBadges: [],
    eventMarkers: [],
    showUnits: true,
    showFrontlines: true,
    showElevation: true,
    elevProfile: null,
    lastBeatIdx: -1,
    lastRenderMs: 0,
    lastFrontlineSig: '',
    lastZoneSig: ''
  },
  toastTimer: null,
  catalogItems: [],
  galleryEra: '全部',
  tan: {
    loaded: false,
    open: false,
    data: null,
    filtered: [],
    activeIdx: -1,
    scale: 1,
    tx: 0,
    ty: 0,
    dragging: false,
    dragStartX: 0,
    dragStartY: 0,
    dragOriginTx: 0,
    dragOriginTy: 0
  }
};

// =========================================================================
// 工具函数
// =========================================================================
function formatYear(y) {
  return y < 0 ? `前 ${Math.abs(y)} 年` : `公元 ${y} 年`;
}

function normalizeYear(y) {
  let n = parseInt(y, 10);
  if (Number.isNaN(n)) return state.currentYear;
  if (n === 0) n = 1;
  return Math.max(-1600, Math.min(1948, n));
}

function emptyFC() {
  return { type: 'FeatureCollection', features: [] };
}

function showLoading(visible, text) {
  const bar = document.getElementById('loadingBar');
  if (text) document.getElementById('loadingText').textContent = text;
  bar.classList.toggle('hidden', !visible);
}

function showToast(msg, duration = 2400) {
  const el = document.getElementById('toastBox');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => el.classList.add('hidden'), duration);
}

function getCameraPadding() {
  const collapsed = document.body.classList.contains('panel-collapsed');
  return collapsed
    ? { left: 48, top: 84, right: 56, bottom: 48 }
    : { left: 320, top: 84, right: 56, bottom: 48 };
}

function showDetailCard({ title, badge, sub, lon, lat, note }) {
  document.getElementById('detailTitle').textContent = title || '--';
  const badgeEl = document.getElementById('detailBadge');
  if (badge) {
    badgeEl.textContent = badge;
    badgeEl.classList.remove('hidden');
  } else {
    badgeEl.classList.add('hidden');
  }
  document.getElementById('detailSub').textContent = sub || '';
  document.getElementById('detailCoord').textContent =
    typeof lon === 'number' && typeof lat === 'number' ? `${lon.toFixed(3)}°E, ${lat.toFixed(3)}°N` : '';
  document.getElementById('detailNote').textContent = note || '暂无补充说明';
  document.getElementById('detailCard').classList.remove('hidden');
}

function inferCityPieceKind(name, role, explicit) {
  const ex = String(explicit || '').toLowerCase();
  if (['capital', 'city', 'pass', 'camp'].includes(ex)) return ex;
  const text = `${name || ''} ${role || ''}`;
  if (/大营|军营|营寨|粮仓|粮囤|乌巢|壁垒|驻地|行营|水寨|坞|营$/.test(text)) return 'camp';
  if (/关|塞|隘|口|峡|渡|津|原|岭|锁钥|要塞|门户|险关|栈道/.test(text)) return 'pass';
  if (
    /国都|帝都|京师|王都|陪都|都城|皇都/.test(role || '') ||
    /^(长安|洛阳|东都洛阳|咸阳|大梁|邯郸|临淄|郢|郢都|建康|建业|汴京|开封|临安|北京|南京|燕京|许昌|许都|邺|邺城|成都|范阳|长安城)$/.test(
      String(name || '').trim()
    )
  ) {
    return 'capital';
  }
  return 'city';
}

function inferUnitPieceKind(rt) {
  const ex = String(rt.unit || '').toLowerCase();
  if (['general', 'cavalry', 'infantry', 'ship'].includes(ex)) return ex;
  const kind = (rt.styleInfo && rt.styleInfo.kind) || 'main';
  const text = `${rt.troops || ''} ${rt.name || ''} ${rt.commander || ''}`;
  if (/水师|水军|舟师|楼船|艨艟|战船|舰队|火船|沿江|渡江|江防/.test(text)) return 'ship';
  if (kind === 'feint' || kind === 'retreat' || /步|疑兵|守军|残部|步卒|民夫|守兵|伏兵/.test(text)) return 'infantry';
  if (kind === 'flank' || /轻骑|铁骑|骑兵|游骑|突骑|奇袭|胡骑|骠骑|匈奴|突厥|回纥|蒙古|轻车/.test(text)) return 'cavalry';
  return 'general';
}

function createPinElement(name, color = '#d94336', opts = {}) {
  const el = document.createElement('div');
  const fac = (opts.faction || '').trim();
  const gar = (opts.garrison || '').trim();
  const role = (opts.role || '').trim();
  const note = (opts.note || '').trim();
  const fColor = opts.color || color;

  // 战役推演中的据点：全战 2.5D 微缩全家桶（帝都大殿 / 夯土城楼 / 石砌雄关 / 军营大寨 + 动态阵营帅旗）
  if (opts.isCampaign) {
    const pieceKind = inferCityPieceKind(name, role, opts.piece);
    const pieceSrc = `./assets/pieces/${pieceKind}.webp`;
    el.className = `pin-marker tw-city-marker piece-${pieceKind}${fac ? ' has-faction' : ''}`;
    el.style.setProperty('--f-color', fColor);
    const tipSub = [gar ? `驻防：${gar}` : '', role, note].filter(Boolean).join(' · ');
    el.innerHTML = `
      <div class="pin-inner tw-piece-inner">
        <div class="tw-base-ring"></div>
        <div class="tw-model-wrap">
          ${fac ? `<div class="tw-flag"><span class="tw-flag-pole"></span><span class="tw-flag-cloth pin-faction-chip">${fac.slice(0, 2)}</span></div>` : ''}
          <img class="tw-piece-img" src="${pieceSrc}" alt="${name}" draggable="false" />
        </div>
        <div class="tw-mini-name"><span class="pin-name-text">${name}</span></div>
        ${tipSub ? `<div class="tw-hover-tip"><strong>${name}${fac ? `（${fac}）` : ''}</strong><span>${tipSub}</span></div>` : ''}
      </div>
    `;
    return el;
  }

  // 普通地名快速检索单点标注：保持轻量古风标牌
  el.className = fac ? 'pin-marker has-faction' : 'pin-marker';
  if (fac || gar) el.style.setProperty('--f-color', fColor);
  el.innerHTML = `
    <div class="pin-inner">
      <div class="pin-tag">
        ${fac ? `<span class="pin-faction-chip">${fac.slice(0, 2)}</span>` : ''}
        <span class="pin-name-text">${name}</span>
      </div>
      ${gar ? `<div class="pin-garrison">🛡 ${gar}</div>` : ''}
      <div class="pin-stem"></div>
      <div class="pin-dot" style="background:${fColor};"></div>
    </div>
  `;
  return el;
}

function createPassIconData() {
  const size = 24;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  ctx.beginPath();
  ctx.moveTo(12, 3);
  ctx.lineTo(21, 12);
  ctx.lineTo(12, 21);
  ctx.lineTo(3, 12);
  ctx.closePath();
  ctx.fillStyle = '#c83428';
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = '#f8e7bf';
  ctx.stroke();
  return ctx.getImageData(0, 0, size, size);
}

// 仿 MapStage 古风城垣垛口图标（都城朱砂金边、重镇素白墨线）
function createCityIconData(isCapital) {
  const w = 28;
  const h = 24;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  // 城墙主体（带顶部三个垛口 + 城门拱洞）
  ctx.beginPath();
  ctx.moveTo(4, 20);
  ctx.lineTo(4, 8);
  ctx.lineTo(8, 8);
  ctx.lineTo(8, 11);
  ctx.lineTo(11, 11);
  ctx.lineTo(11, 6);
  ctx.lineTo(17, 6);
  ctx.lineTo(17, 11);
  ctx.lineTo(20, 11);
  ctx.lineTo(20, 8);
  ctx.lineTo(24, 8);
  ctx.lineTo(24, 20);
  ctx.closePath();

  ctx.fillStyle = isCapital ? '#c83428' : '#f4eee1';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = isCapital ? '#fce6a8' : '#1b1d22';
  ctx.stroke();

  // 中央城门
  ctx.beginPath();
  ctx.arc(14, 16, 2.5, Math.PI, 0, false);
  ctx.lineTo(16.5, 20);
  ctx.lineTo(11.5, 20);
  ctx.closePath();
  ctx.fillStyle = isCapital ? '#2a0d0a' : '#1b1d22';
  ctx.fill();

  return ctx.getImageData(0, 0, w, h);
}

function filterLandmarksForYear(fc, year) {
  if (!fc || !fc.features) return { passes: emptyFC(), sites: emptyFC() };
  const passes = [];
  const sites = [];
  for (const f of fc.features) {
    const p = f.properties || {};
    if (p.kind === 'pass') {
      const app = p.appear !== undefined ? p.appear : -403;
      const van = p.vanish !== undefined ? p.vanish : 2026;
      if (year >= app && year <= van) passes.push(f);
    } else {
      sites.push(f);
    }
  }
  return {
    passes: { type: 'FeatureCollection', features: passes },
    sites: { type: 'FeatureCollection', features: sites }
  };
}

// 随路径方向旋转的白色 SDF 行军大箭头（MapLibre icon-color 按各阵营自动染色）
function createMarchArrowSdfData() {
  const size = 36;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  ctx.beginPath();
  // 箭头朝正北（0°），便于直接配合地理方位角 bearing 旋转
  ctx.moveTo(18, 3);
  ctx.lineTo(31, 30);
  ctx.lineTo(18, 23);
  ctx.lineTo(5, 30);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  return ctx.getImageData(0, 0, size, size);
}

function calcBearingDeg(lon1, lat1, lon2, lat2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const p1 = toRad(lat1);
  const p2 = toRad(lat2);
  const dl = toRad(lon2 - lon1);
  const y = Math.sin(dl) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

function haversineKm(lon1, lat1, lon2, lat2) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function updateMeasureDisplay() {
  const pts = state.measure.pts;
  if (state.map && state.map.getSource('src-measure-line')) {
    state.map.getSource('src-measure-line').setData(
      pts.length >= 2
        ? { type: 'FeatureCollection', features: [{ type: 'Feature', geometry: { type: 'LineString', coordinates: pts }, properties: {} }] }
        : emptyFC()
    );
    state.map.getSource('src-measure-pts').setData({
      type: 'FeatureCollection',
      features: pts.map((c, idx) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: c },
        properties: { label: idx === 0 ? '起' : String(idx) }
      }))
    });
  }

  const statsEl = document.getElementById('measureStats');
  if (!statsEl) return;
  if (pts.length === 0) {
    statsEl.textContent = '请在地图上依次点击起点与途经点...';
    const mw = document.getElementById('measureElevWrap');
    if (mw) mw.classList.add('hidden');
    return;
  }
  if (pts.length === 1) {
    statsEl.innerHTML = `已定起点 <strong>${pts[0][0].toFixed(2)}°E, ${pts[0][1].toFixed(2)}°N</strong>，请继续点击下一处。`;
    const mw = document.getElementById('measureElevWrap');
    if (mw) mw.classList.add('hidden');
    return;
  }

  let straightKm = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    straightKm += haversineKm(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
  }
  // 古代道路曲折系数约 1.25；汉唐 1 里 ≈ 0.42–0.45 km（现代华里 0.5 km）
  const roadKm = straightKm * 1.25;
  const modernLi = Math.round(roadKm * 2);
  const hanTangLi = Math.round(roadKm / 0.43);
  const footDaysMin = Math.max(1, Math.round(roadKm / 20));
  const footDaysMax = Math.max(footDaysMin, Math.round(roadKm / 14));
  const cavDays = Math.max(1, Math.round(roadKm / 55));

  statsEl.innerHTML = `
    直线 <strong>${Math.round(straightKm)} km</strong> · 估古道 <strong>${Math.round(roadKm)} km</strong><br/>
    折合：<strong>约 ${modernLi} 华里</strong>（汉唐古尺约 ${hanTangLi} 里）<br/>
    大军步兵/辎重：<strong>约 ${footDaysMin}–${footDaysMax} 天</strong> · 轻骑急行：<strong>约 ${cavDays} 天</strong>
  `;
  renderMeasureElevationProfile(pts);
}

// =========================================================================
// 实时 3D 地形海拔剖面图（直接采样 MapLibre 实测 DEM 高程，零每帧轮询）
// =========================================================================
function sampleLineElevationProfile(coords, stopLabels = [], sampleCount = 60) {
  if (!state.map || !Array.isArray(coords) || coords.length < 2) return null;
  const cum = [0];
  for (let i = 1; i < coords.length; i++) {
    cum.push(cum[i - 1] + haversineKm(coords[i - 1][0], coords[i - 1][1], coords[i][0], coords[i][1]));
  }
  const totalKm = cum[cum.length - 1];
  if (totalKm <= 0.05) return null;

  const samples = [];
  let validCount = 0;
  for (let k = 0; k <= sampleCount; k++) {
    const frac = k / sampleCount;
    const dist = frac * totalKm;
    let seg = 0;
    while (seg < cum.length - 2 && cum[seg + 1] < dist) seg++;
    const segLen = Math.max(1e-6, cum[seg + 1] - cum[seg]);
    const r = Math.max(0, Math.min(1, (dist - cum[seg]) / segLen));
    const lon = coords[seg][0] + (coords[seg + 1][0] - coords[seg][0]) * r;
    const lat = coords[seg][1] + (coords[seg + 1][1] - coords[seg][1]) * r;
    let ele = null;
    try {
      const raw = state.map.queryTerrainElevation([lon, lat], { exaggerated: false });
      if (typeof raw === 'number' && Number.isFinite(raw)) {
        ele = Math.max(0, Math.round(raw));
        validCount++;
      }
    } catch (_) {}
    samples.push({ frac, dist, lon, lat, ele });
  }
  if (validCount < 2) return { pending: true, totalKm };

  // 线性补齐个别尚未解码瓦片的空值点
  for (let i = 0; i < samples.length; i++) {
    if (samples[i].ele !== null) continue;
    let l = i - 1;
    while (l >= 0 && samples[l].ele === null) l--;
    let r = i + 1;
    while (r < samples.length && samples[r].ele === null) r++;
    if (l >= 0 && r < samples.length) {
      const ratio = (i - l) / (r - l);
      samples[i].ele = Math.round(samples[l].ele + (samples[r].ele - samples[l].ele) * ratio);
    } else if (l >= 0) {
      samples[i].ele = samples[l].ele;
    } else if (r < samples.length) {
      samples[i].ele = samples[r].ele;
    } else {
      samples[i].ele = 0;
    }
  }

  let minEle = Infinity;
  let maxEle = -Infinity;
  let peakIdx = 0;
  let totalClimb = 0;
  for (let i = 0; i < samples.length; i++) {
    const e = samples[i].ele;
    if (e < minEle) minEle = e;
    if (e > maxEle) {
      maxEle = e;
      peakIdx = i;
    }
    if (i > 0 && e > samples[i - 1].ele) {
      totalClimb += e - samples[i - 1].ele;
    }
  }

  // 把途经地名映射到距离百分比上（优先使用精确 stopCumDist frac，否则按经纬度最近点匹配）
  const stops = [];
  for (const st of stopLabels || []) {
    if (!st || !st.name) continue;
    if (typeof st.frac === 'number' && Number.isFinite(st.frac)) {
      const idx = Math.min(samples.length - 1, Math.max(0, Math.round(st.frac * (samples.length - 1))));
      stops.push({ name: st.name, frac: Math.max(0, Math.min(1, st.frac)), ele: samples[idx].ele });
      continue;
    }
    let bestD = Infinity;
    let bestFrac = 0;
    let bestEle = minEle;
    for (const sp of samples) {
      const d = Math.hypot(sp.lon - st.lon, sp.lat - st.lat);
      if (d < bestD) {
        bestD = d;
        bestFrac = sp.frac;
        bestEle = sp.ele;
      }
    }
    stops.push({ name: st.name, frac: bestFrac, ele: bestEle });
  }

  return {
    pending: validCount < Math.floor(sampleCount * 0.65),
    samples,
    totalKm,
    minEle,
    maxEle,
    peakIdx,
    totalClimb,
    stops
  };
}

function renderElevationProfileSvg(container, prof, opts = {}) {
  if (!container) return;
  if (!prof || prof.pending && !prof.samples) {
    container.innerHTML = `<div class="elev-head"><strong>${opts.title || '3D 地形海拔剖面'}</strong><span>正在采样 3D 地形高程…</span></div>`;
    container.classList.remove('hidden');
    return;
  }
  const W = 560;
  const H = opts.compact ? 54 : 68;
  const padL = 6;
  const padR = 6;
  const padT = 13;
  const padB = opts.compact ? 8 : 15;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const minE = prof.minEle;
  const maxE = Math.max(minE + 80, prof.maxEle);
  const spanE = maxE - minE;
  const toX = (frac) => padL + frac * plotW;
  const toY = (ele) => padT + (1 - (ele - minE) / spanE) * plotH;

  const linePts = prof.samples.map((s) => `${toX(s.frac).toFixed(1)},${toY(s.ele).toFixed(1)}`).join(' ');
  const areaPath = `M ${toX(0).toFixed(1)},${(padT + plotH).toFixed(1)} L ${linePts} L ${toX(1).toFixed(1)},${(padT + plotH).toFixed(1)} Z`;
  const peak = prof.samples[prof.peakIdx];
  const peakX = toX(peak.frac);
  const peakY = toY(peak.ele);
  const accent = opts.color || '#e2c285';
  const gradId = opts.gradId || 'elevGradMain';

  // 过滤过密途经地名避免文字重叠
  let lastStopX = -999;
  const stopSvg = [];
  if (!opts.compact && Array.isArray(prof.stops)) {
    for (const st of prof.stops) {
      const sx = toX(st.frac);
      if (sx - lastStopX < 48) continue;
      lastStopX = sx;
      const sy = toY(st.ele);
      const anchor = sx < 32 ? 'start' : sx > W - 32 ? 'end' : 'middle';
      stopSvg.push(
        `<line x1="${sx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${sx.toFixed(1)}" y2="${(padT + plotH).toFixed(1)}" stroke="rgba(226,194,133,0.28)" stroke-dasharray="2,2" stroke-width="1"/>` +
        `<text x="${sx.toFixed(1)}" y="${H - 2}" text-anchor="${anchor}" fill="#cbd5e1" font-size="9.5">${st.name}</text>`
      );
    }
  }

  const cursorSvg = opts.withCursor
    ? `<line id="elevCursorLine" x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="#ef4444" stroke-width="1.3" stroke-dasharray="2,2"/>` +
      `<circle id="elevCursorDot" cx="${padL}" cy="${toY(prof.samples[0].ele).toFixed(1)}" r="3.6" fill="#ef4444" stroke="#fef08a" stroke-width="1.4"/>`
    : '';

  const peakAnchor = peakX < 55 ? 'start' : peakX > W - 55 ? 'end' : 'middle';
  container.innerHTML = `
    <div class="elev-head">
      <strong>${opts.title || '3D 实测海拔剖面'}</strong>
      <span>全长 ${Math.round(prof.totalKm)} km · 最低 ${prof.minEle}m / 最高 <strong>${prof.maxEle}m</strong> · 累计爬升 +${Math.round(prof.totalClimb)}m</span>
    </div>
    <svg class="elev-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
      <defs>
        <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${accent}" stop-opacity="0.38"/>
          <stop offset="100%" stop-color="${accent}" stop-opacity="0.03"/>
        </linearGradient>
      </defs>
      <line x1="${padL}" y1="${padT}" x2="${W - padR}" y2="${padT}" stroke="rgba(148,163,184,0.16)" stroke-width="0.8"/>
      <line x1="${padL}" y1="${padT + plotH}" x2="${W - padR}" y2="${padT + plotH}" stroke="rgba(148,163,184,0.22)" stroke-width="0.8"/>
      <path d="${areaPath}" fill="url(#${gradId})"/>
      <polyline points="${linePts}" fill="none" stroke="${accent}" stroke-width="1.8" stroke-linejoin="round"/>
      ${stopSvg.join('')}
      <circle cx="${peakX.toFixed(1)}" cy="${peakY.toFixed(1)}" r="2.6" fill="#fef08a"/>
      <text x="${peakX.toFixed(1)}" y="${Math.max(9, peakY - 4).toFixed(1)}" text-anchor="${peakAnchor}" fill="#fde68a" font-size="9.5" font-weight="700">▲ ${prof.maxEle}m</text>
      ${cursorSvg}
    </svg>
  `;
  container.classList.remove('hidden');
  prof._geom = { padL, plotW, padT, plotH, minE, spanE };
}

function updateMarchElevationCursor(t) {
  const m = state.march;
  const prof = m.elevProfile;
  if (!m.showElevation || !prof || !prof.samples || !prof._geom) return;
  const rt = prof._route;
  if (!rt) return;
  const rFrac = rt.end > rt.start ? Math.max(0, Math.min(1, (t - rt.start) / (rt.end - rt.start))) : 1;
  const idx = Math.min(prof.samples.length - 1, Math.max(0, Math.round(rFrac * (prof.samples.length - 1))));
  const sp = prof.samples[idx];
  const g = prof._geom;
  const x = (g.padL + sp.frac * g.plotW).toFixed(1);
  const y = (g.padT + (1 - (sp.ele - g.minE) / g.spanE) * g.plotH).toFixed(1);
  const ln = document.getElementById('elevCursorLine');
  const dt = document.getElementById('elevCursorDot');
  if (ln) {
    ln.setAttribute('x1', x);
    ln.setAttribute('x2', x);
  }
  if (dt) {
    dt.setAttribute('cx', x);
    dt.setAttribute('cy', y);
  }
}

function buildMarchElevationProfile() {
  const wrap = document.getElementById('marchElevWrap');
  const m = state.march;
  if (!wrap) return;
  if (!m.active || !m.showElevation || !m.routes.length) {
    wrap.classList.add('hidden');
    return;
  }
  const primaryPool = m.routes.filter(
    (r) => r.styleInfo && (r.styleInfo.kind === 'main' || r.styleInfo.kind === 'flank')
  );
  const pool = primaryPool.length ? primaryPool : m.routes;
  const mainRt = pool.reduce((best, r) => ((r.totalDist || 0) > (best.totalDist || 0) ? r : best), pool[0]);
  const stopObjs = (mainRt.stopNames || []).map((nm, idx) => {
    if (!nm) return null;
    const frac = mainRt.stopCumDist && mainRt.totalDist > 0 ? mainRt.stopCumDist[idx] / mainRt.totalDist : idx / Math.max(1, mainRt.stopNames.length - 1);
    return { name: nm, frac };
  }).filter(Boolean);
  const prof = sampleLineElevationProfile(mainRt.coords, stopObjs, 64);
  if (prof) {
    prof._route = mainRt;
    m.elevProfile = prof;
    renderElevationProfileSvg(wrap, prof, {
      title: `主线海拔剖面 · ${mainRt.name}`,
      color: mainRt.color || '#e2c285',
      gradId: 'elevGradMarch',
      withCursor: true
    });
    updateMarchElevationCursor(m.progress);
    if (prof.pending && state.map) {
      state.map.once('idle', () => {
        if (state.march.active && state.march.showElevation) {
          const fresh = sampleLineElevationProfile(mainRt.coords, stopObjs, 64);
          if (fresh && fresh.samples) {
            fresh._route = mainRt;
            state.march.elevProfile = fresh;
            renderElevationProfileSvg(wrap, fresh, {
              title: `主线海拔剖面 · ${mainRt.name}`,
              color: mainRt.color || '#e2c285',
              gradId: 'elevGradMarch',
              withCursor: true
            });
            updateMarchElevationCursor(state.march.progress);
          }
        }
      });
    }
  }
}

function renderMeasureElevationProfile(pts) {
  const wrap = document.getElementById('measureElevWrap');
  if (!wrap) return;
  if (!pts || pts.length < 2) {
    wrap.classList.add('hidden');
    return;
  }
  const prof = sampleLineElevationProfile(pts, [], 48);
  if (prof) {
    renderElevationProfileSvg(wrap, prof, {
      title: '测距线海拔起伏',
      color: '#38bdf8',
      gradId: 'elevGradMeasure',
      compact: true
    });
  }
}

function setMeasureMode(on) {
  if (on && state.draw.active) setDrawMode(false);
  state.measure.active = on;
  document.getElementById('measureBtn').classList.toggle('active', on);
  document.getElementById('measureHud').classList.toggle('hidden', !on);
  if (state.map) {
    state.map.getCanvas().style.cursor = on ? 'crosshair' : '';
  }
  if (!on) {
    state.measure.pts = [];
    updateMeasureDisplay();
  } else {
    updateMeasureDisplay();
  }
}

// =========================================================================
// 3D 地理画笔（贴合地形表面，自由线 / 箭头线 / 多色 / 粗细 / 虚实 / 撤销）
// =========================================================================
function updateDrawData() {
  const m = state.map;
  if (!m) return;
  const lineSrc = m.getSource('src-draw-lines');
  const arrowSrc = m.getSource('src-draw-arrows');
  if (!lineSrc || !arrowSrc) return;

  const all = state.draw.currentStroke ? [...state.draw.strokes, state.draw.currentStroke] : state.draw.strokes;
  const lineFeatures = [];
  const arrowFeatures = [];

  for (const s of all) {
    if (!s.coords || s.coords.length < 2) continue;
    lineFeatures.push({
      type: 'Feature',
      geometry: { type: 'LineString', coordinates: s.coords },
      properties: {
        color: s.color,
        width: s.width,
        dashed: Boolean(s.dashed)
      }
    });

    if (s.arrow) {
      const n = s.coords.length;
      const tip = s.coords[n - 1];
      // 回溯找离终点稍有间距的参考点，避免抬手微小抖动导致箭头偏歪
      let refIdx = Math.max(0, n - 2);
      for (let i = n - 2; i >= 0; i--) {
        refIdx = i;
        if (Math.hypot(tip[0] - s.coords[i][0], tip[1] - s.coords[i][1]) >= 0.012 || n - 1 - i >= 5) {
          break;
        }
      }
      const prev = s.coords[refIdx];
      const bearing = calcBearingDeg(prev[0], prev[1], tip[0], tip[1]);
      arrowFeatures.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: tip },
        properties: {
          color: s.color,
          bearing,
          size: Math.max(0.55, Math.min(1.05, 0.45 + s.width * 0.08))
        }
      });
    }
  }

  lineSrc.setData({ type: 'FeatureCollection', features: lineFeatures });
  arrowSrc.setData({ type: 'FeatureCollection', features: arrowFeatures });

  const countEl = document.getElementById('drawCount');
  if (countEl) countEl.textContent = `共 ${state.draw.strokes.length} 笔`;
  document.getElementById('drawBtn')?.classList.toggle('has-strokes', state.draw.strokes.length > 0);
}

function scheduleDrawRefresh() {
  if (state.draw.rafPending) return;
  state.draw.rafPending = true;
  requestAnimationFrame(() => {
    state.draw.rafPending = false;
    updateDrawData();
  });
}

function finishCurrentStroke() {
  if (!state.draw.drawing) return;
  state.draw.drawing = false;
  const s = state.draw.currentStroke;
  state.draw.currentStroke = null;
  state.draw.lastScreenPt = null;
  if (s && s.coords.length >= 2) {
    state.draw.strokes.push(s);
  }
  updateDrawData();
}

function undoDrawStroke() {
  if (state.draw.drawing) finishCurrentStroke();
  if (!state.draw.strokes.length) return;
  state.draw.strokes.pop();
  updateDrawData();
}

function clearDrawStrokes() {
  state.draw.drawing = false;
  state.draw.currentStroke = null;
  state.draw.lastScreenPt = null;
  state.draw.strokes = [];
  updateDrawData();
}

function setDrawMode(on) {
  if (on && state.measure.active) setMeasureMode(false);
  if (!on && state.draw.drawing) finishCurrentStroke();
  state.draw.active = on;
  document.getElementById('drawBtn')?.classList.toggle('active', on);
  document.getElementById('drawHud')?.classList.toggle('hidden', !on);
  if (state.map) {
    const m = state.map;
    if (on) {
      m.dragPan.disable();
      m.doubleClickZoom.disable();
      m.getCanvas().style.cursor = 'crosshair';
    } else {
      m.dragPan.enable();
      m.doubleClickZoom.enable();
      m.getCanvas().style.cursor = '';
    }
  }
}

function normalizeRouteStyle(style) {
  const s = String(style || 'main').toLowerCase();
  if (['flank', 'raid', 'surprise', 'detour', '奇袭', '迂回'].includes(s)) {
    return { kind: 'flank', lineStyle: 'dashed', label: '奇袭/迂回' };
  }
  if (['feint', 'decoy', '佯攻', '疑兵'].includes(s)) {
    return { kind: 'feint', lineStyle: 'dotted', label: '佯攻' };
  }
  if (['retreat', 'withdraw', 'flee', '撤退', '败退'].includes(s)) {
    return { kind: 'retreat', lineStyle: 'dotted', label: '撤退' };
  }
  return { kind: 'main', lineStyle: 'solid', label: '主攻' };
}

// 构建全国古代山道 + 官道轻量拓扑图（用于行军路线自动贴合真实谷道，绝不翻山越岭直线穿模）
function ensureRoadGraph() {
  if (state.roadGraph) return state.roadGraph;
  const nodes = [];
  const adj = [];
  const keyMap = new Map();
  const cell = 0.03;

  const getNode = (lon, lat) => {
    const k = `${Math.round(lon / cell)},${Math.round(lat / cell)}`;
    let id = keyMap.get(k);
    if (id === undefined) {
      id = nodes.length;
      nodes.push([lon, lat]);
      adj.push([]);
      keyMap.set(k, id);
    }
    return id;
  };

  const addLine = (coords, weightFactor) => {
    if (!Array.isArray(coords) || coords.length < 2) return;
    let prev = getNode(coords[0][0], coords[0][1]);
    for (let i = 1; i < coords.length; i++) {
      const cur = getNode(coords[i][0], coords[i][1]);
      if (cur !== prev) {
        const d = Math.hypot(nodes[cur][0] - nodes[prev][0], nodes[cur][1] - nodes[prev][1]) * weightFactor;
        adj[prev].push({ to: cur, cost: d });
        adj[cur].push({ to: prev, cost: d });
        prev = cur;
      }
    }
  };

  const ingestFC = (fc, weightFactor) => {
    if (!fc || !Array.isArray(fc.features)) return;
    for (const f of fc.features) {
      const g = f && f.geometry;
      if (!g) continue;
      if (g.type === 'LineString') addLine(g.coordinates, weightFactor);
      else if (g.type === 'MultiLineString') {
        for (const part of g.coordinates) addLine(part, weightFactor);
      }
    }
  };

  // 山道权重 0.85，优先贴合秦岭/蜀道/太行等真实军事山谷道
  ingestFC(state.rawMtnRoads, 0.85);
  ingestFC(state.rawMingRoutes, 1.0);

  state.roadGraph = { nodes, adj };
  return state.roadGraph;
}

// 轻量 A* 贴路寻路：将起止点自动吸附到最近古道并沿真实谷道连线（< 2ms）
function snapSegmentToAncientRoads(ptA, ptB) {
  const g = ensureRoadGraph();
  if (!g || !g.nodes.length) return null;
  const straight = Math.hypot(ptB[0] - ptA[0], ptB[1] - ptA[1]);
  if (straight < 0.08) return null;

  const maxSnap = 0.22;
  let startId = -1;
  let endId = -1;
  let minA = maxSnap;
  let minB = maxSnap;
  for (let i = 0; i < g.nodes.length; i++) {
    const n = g.nodes[i];
    const da = Math.hypot(n[0] - ptA[0], n[1] - ptA[1]);
    if (da < minA) {
      minA = da;
      startId = i;
    }
    const db = Math.hypot(n[0] - ptB[0], n[1] - ptB[1]);
    if (db < minB) {
      minB = db;
      endId = i;
    }
  }
  if (startId < 0 || endId < 0 || startId === endId) return null;

  const target = g.nodes[endId];
  const gScore = new Map([[startId, 0]]);
  const cameFrom = new Map();
  const closed = new Set();
  // 简易最小优先队列（小图扩展上限 1800 节点，毫秒级完成）
  const open = [{ id: startId, f: Math.hypot(target[0] - g.nodes[startId][0], target[1] - g.nodes[startId][1]) }];
  let expansions = 0;

  while (open.length && expansions < 1800) {
    expansions++;
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].f < open[bestIdx].f) bestIdx = i;
    }
    const cur = open.splice(bestIdx, 1)[0];
    if (cur.id === endId) {
      const path = [];
      let u = endId;
      while (u !== undefined) {
        path.push(g.nodes[u]);
        u = cameFrom.get(u);
      }
      path.reverse();
      // 严格校验绕行比，防止图节点断路时兜大圈绕远（山谷道一般在 1.0–1.5 倍以内）
      let pathLen = 0;
      for (let k = 0; k < path.length - 1; k++) {
        pathLen += Math.hypot(path[k + 1][0] - path[k][0], path[k + 1][1] - path[k][1]);
      }
      if (pathLen > straight * 1.65 + 0.08) return null;
      // 去掉离起止点太近的冗余端节点，再拼回精确起止城池坐标
      const interior = path.filter((p) => {
        const da = Math.hypot(p[0] - ptA[0], p[1] - ptA[1]);
        const db = Math.hypot(p[0] - ptB[0], p[1] - ptB[1]);
        return da > 0.045 && db > 0.045;
      });
      return interior.length ? interior : null;
    }
    if (closed.has(cur.id)) continue;
    closed.add(cur.id);
    const curG = gScore.get(cur.id);
    for (const edge of g.adj[cur.id]) {
      if (closed.has(edge.to)) continue;
      const ng = curG + edge.cost;
      if (ng < (gScore.get(edge.to) ?? Infinity)) {
        cameFrom.set(edge.to, cur.id);
        gScore.set(edge.to, ng);
        const h = Math.hypot(target[0] - g.nodes[edge.to][0], target[1] - g.nodes[edge.to][1]) * 0.85;
        open.push({ id: edge.to, f: ng + h });
      }
    }
  }
  return null;
}

// 对整条路线按段自动贴合古道，同时记录原始途经城邑在展开点列中的下标
function expandRouteAlongRoads(rawCoords, allowSnap = true) {
  if (!allowSnap || !rawCoords || rawCoords.length < 2) {
    return { coords: rawCoords, stopRawIdx: rawCoords.map((_, i) => i), snappedAny: false };
  }
  const expanded = [rawCoords[0]];
  const stopRawIdx = [0];
  let snappedAny = false;
  for (let i = 0; i < rawCoords.length - 1; i++) {
    const a = rawCoords[i];
    const b = rawCoords[i + 1];
    const mid = snapSegmentToAncientRoads(a, b);
    if (mid && mid.length) {
      for (const pt of mid) expanded.push(pt);
      snappedAny = true;
    }
    stopRawIdx.push(expanded.length);
    expanded.push(b);
  }
  return { coords: expanded, stopRawIdx, snappedAny };
}

// 将折线节点平滑插值为傅乐成战史图谱风格的自然弧线，并精确保留每个原始途经城邑的累计距离
function buildSmoothRoute(rawCoords, curveFactor, opts = {}) {
  if (!rawCoords || rawCoords.length < 2) return { coords: rawCoords || [], stopCumDist: [0] };
  const stopRawIdx = opts.stopRawIdx || rawCoords.map((_, i) => i);
  const tightRoad = !!opts.tightRoad;
  const pts = [];
  const rawToSmoothIdx = [];

  if (rawCoords.length === 2) {
    const a = rawCoords[0];
    const b = rawCoords[1];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const curve = Number.isFinite(Number(curveFactor)) ? Number(curveFactor) : 0.08;
    const ctrl = [(a[0] + b[0]) / 2 - dy * curve, (a[1] + b[1]) / 2 + dx * curve];
    const steps = 14;
    rawToSmoothIdx.push(0);
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const inv = 1 - u;
      pts.push([
        inv * inv * a[0] + 2 * inv * u * ctrl[0] + u * u * b[0],
        inv * inv * a[1] + 2 * inv * u * ctrl[1] + u * u * b[1]
      ]);
    }
    rawToSmoothIdx.push(pts.length - 1);
  } else {
    // 贴合古道时采用低张力少细分，紧贴真实河谷道路且大幅降低每帧几何点数提升流畅度
    const samplesPerSeg = tightRoad ? 4 : 8;
    const n = rawCoords.length;
    const tension = tightRoad ? 0.22 : 0.38;
    for (let i = 0; i < n - 1; i++) {
      const p0 = rawCoords[Math.max(0, i - 1)];
      const p1 = rawCoords[i];
      const p2 = rawCoords[i + 1];
      const p3 = rawCoords[Math.min(n - 1, i + 2)];
      rawToSmoothIdx.push(pts.length);
      for (let s = 0; s < samplesPerSeg; s++) {
        const u = s / samplesPerSeg;
        const u2 = u * u;
        const u3 = u2 * u;
        const t1x = (p2[0] - p0[0]) * tension;
        const t1y = (p2[1] - p0[1]) * tension;
        const t2x = (p3[0] - p1[0]) * tension;
        const t2y = (p3[1] - p1[1]) * tension;
        const h00 = 2 * u3 - 3 * u2 + 1;
        const h10 = u3 - 2 * u2 + u;
        const h01 = -2 * u3 + 3 * u2;
        const h11 = u3 - u2;
        pts.push([
          h00 * p1[0] + h10 * t1x + h01 * p2[0] + h11 * t2x,
          h00 * p1[1] + h10 * t1y + h01 * p2[1] + h11 * t2y
        ]);
      }
    }
    rawToSmoothIdx.push(pts.length);
    pts.push(rawCoords[n - 1]);
  }

  const segLens = [];
  const segBearings = [];
  const cumDist = [0];
  let totalDist = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    segLens.push(d);
    segBearings.push(calcBearingDeg(a[0], a[1], b[0], b[1]));
    totalDist += d;
    cumDist.push(totalDist);
  }
  const stopCumDist = stopRawIdx.map((rIdx) => {
    const sIdx = rawToSmoothIdx[Math.min(rIdx, rawToSmoothIdx.length - 1)] || 0;
    return cumDist[Math.min(sIdx, cumDist.length - 1)];
  });
  return { coords: pts, segLens, segBearings, cumDist, totalDist: Math.max(1e-6, totalDist), stopCumDist };
}

function samplePointAtDist(rt, dist) {
  const target = Math.max(0, Math.min(rt.totalDist, dist));
  for (let i = 0; i < rt.segLens.length; i++) {
    const segStart = rt.cumDist[i];
    const segEnd = rt.cumDist[i + 1];
    if (target <= segEnd || i === rt.segLens.length - 1) {
      const frac = rt.segLens[i] > 1e-8 ? (target - segStart) / rt.segLens[i] : 0;
      const a = rt.coords[i];
      const b = rt.coords[i + 1];
      return {
        pt: [a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac],
        bearing: rt.segBearings[i] || 0
      };
    }
  }
  return { pt: rt.coords[0], bearing: rt.segBearings[0] || 0 };
}

function createUnitBadgeElement(rt) {
  const el = document.createElement('div');
  const kind = (rt.styleInfo && rt.styleInfo.kind) || 'main';
  const unitPiece = inferUnitPieceKind(rt);
  const pieceSrc = `./assets/pieces/${unitPiece}.webp`;

  el.className = `unit-badge tw-unit-marker unit-${kind} unit-piece-${unitPiece} unit-hidden`;
  el.style.setProperty('--u-color', rt.color);
  const fac = (rt.faction || rt.name || '军').trim().slice(0, 1);
  const cmd = rt.commander || rt.name;
  const sub = [rt.troops, rt.styleInfo.label].filter(Boolean).join(' · ');

  el.innerHTML = `
    <div class="unit-badge-inner tw-piece-inner">
      <div class="tw-base-ring tw-unit-ring"></div>
      <div class="tw-model-wrap tw-unit-wrap">
        <div class="tw-flag tw-unit-flag"><span class="tw-flag-pole"></span><span class="tw-flag-cloth">${fac}</span></div>
        <img class="tw-piece-img tw-unit-img" src="${pieceSrc}" alt="${cmd}" draggable="false" />
      </div>
      <div class="tw-mini-name tw-unit-name">${cmd}</div>
      <div class="tw-hover-tip"><strong>${rt.faction ? rt.faction + ' · ' : ''}${cmd}</strong><span>${sub || rt.name}</span></div>
    </div>
  `;
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    showDetailCard({
      title: `${rt.faction ? rt.faction + ' · ' : ''}${cmd}`,
      badge: rt.styleInfo.label,
      sub: rt.troops ? `兵力 / 编成：${rt.troops}` : rt.name,
      note: rt.note || `路线：${rt.stopNames.filter(Boolean).join(' → ')}`
    });
  });
  return el;
}

function createBattleEventElement(ev, mode = 'battle') {
  const isStory = mode === 'story';
  const iconMap = isStory
    ? { clash: '盟', battle: '会', siege: '留', capture: '至', ambush: '变', fire: '变' }
    : { clash: '⚔', battle: '⚔', siege: '围', capture: '克', ambush: '伏', fire: '火' };
  const labelMap = isStory
    ? { clash: '会盟', battle: '大事', siege: '滞留', capture: '抵达', ambush: '变故', fire: '变故' }
    : { clash: '交战', battle: '会战', siege: '围城', capture: '克城', ambush: '伏击', fire: '火攻' };
  const tKey = String(ev.type || 'clash').toLowerCase();
  const icon = iconMap[tKey] || (isStory ? '行' : '⚔');
  const el = document.createElement('div');
  el.className = `battle-event-marker ev-${tKey}${isStory ? ' ev-story' : ''} ev-hidden`;
  el.style.setProperty('--ev-color', ev.color || '#ef4444');
  el.innerHTML = `
    <div class="battle-event-inner">
      <div class="battle-icon-wrap">
        <div class="battle-pulse"></div>
        <div class="battle-badge">${icon}</div>
      </div>
      <div class="battle-label">${ev.title || ev.place || labelMap[tKey] || '交战'}</div>
    </div>
  `;
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    showDetailCard({
      title: ev.title || `${ev.place || ''}之战`,
      badge: labelMap[tKey] || '战局节点',
      sub: [ev.date, ev.place].filter(Boolean).join(' · '),
      lon: ev.lon,
      lat: ev.lat,
      note: ev.detail || ev.note || '战役关键交战/攻防节点'
    });
  });
  return el;
}

// 时空因果自动校准：基于真实贴路后的精确抵达时刻，确保「接触才交战、破防才易主、敌至才败退」
function alignCampaignTimings(routes, events, frontlines) {
  if (!routes || !routes.length) return;

  const getIncomingArrival = (rt, placeName) => {
    if (!placeName) return null;
    for (let i = 1; i < rt.stopNames.length; i++) {
      if (rt.stopNames[i] === placeName) {
        const frac = rt.stopCumDist[i] / rt.totalDist;
        return rt.start + frac * (rt.end - rt.start);
      }
    }
    return null;
  };

  // 1) 同阵营接力路线防抢跑（如陈仓破后东进、洛阳破后西进潼关）
  for (const rt of routes) {
    const startPlace = rt.stopNames[0];
    if (!startPlace || !rt.faction) continue;
    for (const prev of routes) {
      if (prev === rt || prev.faction !== rt.faction) continue;
      if (prev.styleInfo.kind !== 'main' && prev.styleInfo.kind !== 'flank') continue;
      const arr = getIncomingArrival(prev, startPlace);
      if (arr !== null && arr > rt.start && arr - rt.start <= 0.16) {
        rt.start = Math.min(0.93, arr);
        rt.end = Math.min(1.0, Math.max(rt.end, rt.start + 0.07));
      }
    }
  }

  // 2) 将交战 / 伏击 / 围城 / 易主事件精准对齐到攻方箭头真正触达该城的那一刻
  for (const ev of events) {
    if (!ev.place) continue;
    let bestArr = null;
    let bestDiff = 0.22;
    const evType = String(ev.type || '').toLowerCase();
    for (const rt of routes) {
      if (rt.styleInfo.kind !== 'main' && rt.styleInfo.kind !== 'flank') continue;
      if (evType === 'capture' && ev.faction && rt.faction && rt.faction !== ev.faction) continue;
      const arr = getIncomingArrival(rt, ev.place);
      if (arr === null) continue;
      const diff = Math.abs(arr - ev.t);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestArr = arr;
      }
    }
    if (bestArr !== null) {
      ev.t = evType === 'capture' ? Math.min(0.992, bestArr + 0.008) : bestArr;
    }
  }
  events.sort((a, b) => a.t - b.t);

  // 3) 将防线攻破时刻对齐到最接近的破城/交战事件
  for (const fl of frontlines || []) {
    if (fl.breachAt === null) continue;
    let bestT = null;
    let bestDiff = 0.15;
    for (const ev of events) {
      const evType = String(ev.type || '').toLowerCase();
      if (evType !== 'capture' && evType !== 'clash' && evType !== 'ambush') continue;
      const diff = Math.abs(ev.t - fl.breachAt);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestT = ev.t;
      }
    }
    if (bestT !== null) fl.breachAt = bestT;
  }

  // 4) 败退路线强制在敌军真正接触/交战后才触发（彻底杜绝「未接触就提前逃跑」）
  for (const rt of routes) {
    if (rt.styleInfo.kind !== 'retreat') continue;
    const startPlace = rt.stopNames[0];
    if (!startPlace) continue;
    let contactT = null;
    for (const enemy of routes) {
      if (enemy === rt) continue;
      if (enemy.styleInfo.kind !== 'main' && enemy.styleInfo.kind !== 'flank') continue;
      if (rt.faction && enemy.faction && enemy.faction === rt.faction) continue;
      const arr = getIncomingArrival(enemy, startPlace);
      if (arr !== null && arr >= rt.start - 0.08 && arr <= rt.start + 0.28) {
        contactT = contactT === null ? arr : Math.max(contactT, arr);
      }
    }
    for (const ev of events) {
      if (ev.place !== startPlace) continue;
      const evType = String(ev.type || '').toLowerCase();
      if (!['clash', 'battle', 'ambush', 'fire', 'capture'].includes(evType)) continue;
      if (ev.t >= rt.start - 0.08 && ev.t <= rt.start + 0.28) {
        contactT = contactT === null ? ev.t : Math.max(contactT, ev.t);
      }
    }
    if (contactT !== null && contactT + 0.012 > rt.start) {
      rt.start = Math.min(0.94, contactT + 0.012);
      rt.end = Math.min(1.0, Math.max(rt.end, rt.start + 0.06));
    }
  }
}

function stopMarchAnimation() {
  state.march.playing = false;
  document.body.classList.add('march-paused');
  if (state.march.rafId) {
    cancelAnimationFrame(state.march.rafId);
    state.march.rafId = null;
  }
  const btn = document.getElementById('marchPlayBtn');
  if (btn) btn.textContent = '▶ 播放';
}

function renderMarchAt(progress, opts = {}) {
  const m = state.march;
  const t = Math.max(0, Math.min(1, progress));
  m.progress = t;

  const slider = document.getElementById('marchSlider');
  if (slider) slider.value = String(Math.round(t * 1000));
  const pct = document.getElementById('marchPct');
  if (pct) pct.textContent = `${Math.round(t * 100)}%`;
  updateMarchElevationCursor(t);

  if (!state.map || !m.routes.length) return;

  const activeLines = [];
  const arrowPoints = [];
  const reachedStops = new Map(); // stopKey -> 'active' | 'passed'

  for (let rIdx = 0; rIdx < m.routes.length; rIdx++) {
    const rt = m.routes[rIdx];
    const badgeObj = m.unitBadges[rIdx];

    if (t <= rt.start) {
      if (badgeObj) badgeObj.el.classList.add('unit-hidden');
      continue;
    }
    const localT = rt.end > rt.start ? Math.min(1, (t - rt.start) / (rt.end - rt.start)) : 1;
    const targetDist = localT * rt.totalDist;

    const coords = [rt.coords[0]];
    let headPt = rt.coords[0];
    let headBearing = rt.segBearings[0] || 0;

    for (let i = 0; i < rt.segLens.length; i++) {
      const segStart = rt.cumDist[i];
      const segEnd = rt.cumDist[i + 1];
      if (targetDist >= segEnd) {
        coords.push(rt.coords[i + 1]);
        headPt = rt.coords[i + 1];
        headBearing = rt.segBearings[i];
      } else if (targetDist > segStart) {
        const frac = (targetDist - segStart) / Math.max(1e-6, rt.segLens[i]);
        const a = rt.coords[i];
        const b = rt.coords[i + 1];
        headPt = [a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac];
        coords.push(headPt);
        headBearing = rt.segBearings[i];
        break;
      } else {
        break;
      }
    }

    const stillMarching = localT < 0.995;
    if (coords.length >= 2) {
      activeLines.push({
        type: 'Feature',
        geometry: { type: 'LineString', coordinates: coords },
        properties: {
          name: rt.name,
          color: rt.color,
          lineStyle: rt.styleInfo.lineStyle,
          active: stillMarching || t >= 0.995 ? 1 : 0
        }
      });
    }

    // 1) 行军前端主箭头
    arrowPoints.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: headPt },
      properties: { color: rt.color, bearing: headBearing, name: rt.name, isHead: 1, active: stillMarching || t >= 0.995 ? 1 : 0 }
    });

    // 2) 沿弧线中段方向小箭头（活跃路线高亮，已完成路线柔和退隐）
    const midMarks = [0.28, 0.56, 0.8];
    for (const frac of midMarks) {
      const d = rt.totalDist * frac;
      if (d < targetDist - rt.totalDist * 0.14) {
        const samp = samplePointAtDist(rt, d);
        arrowPoints.push({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: samp.pt },
          properties: { color: rt.color, bearing: samp.bearing, name: rt.name, isHead: 0, active: stillMarching || t >= 0.995 ? 1 : 0 }
        });
      }
    }

    // 3) 随军移动全战棋子（脏检查避免每帧重复触发布局重算；向西朝左、向东朝右）
    if (badgeObj) {
      const keepAtFinish = t >= 0.995 && rIdx >= m.routes.length - 2;
      const visible = Boolean(m.showUnits && (stillMarching || keepAtFinish));
      if (visible) {
        badgeObj.marker.setLngLat(headPt);
        let faceLeft = badgeObj.faceLeft || false;
        if (headBearing > 195 && headBearing < 345) faceLeft = true;
        else if (headBearing > 15 && headBearing < 165) faceLeft = false;
        const doneFlag = !stillMarching;
        const uSig = `1|${doneFlag ? 1 : 0}|${faceLeft ? 1 : 0}`;
        if (badgeObj.lastSig !== uSig) {
          badgeObj.lastSig = uSig;
          badgeObj.faceLeft = faceLeft;
          badgeObj.el.classList.remove('unit-hidden');
          badgeObj.el.classList.toggle('unit-done', doneFlag);
          badgeObj.el.classList.toggle('face-left', faceLeft);
        }
      } else if (badgeObj.lastSig !== '0') {
        badgeObj.lastSig = '0';
        badgeObj.el.classList.add('unit-hidden');
      }
    }

    // 4) 精确同步途经节点三态，并记录攻方主力/奇袭部队经过敌方据点时的自动易主
    let activeStopIdx = 0;
    for (let idx = 0; idx < rt.stopCumDist.length; idx++) {
      if (targetDist >= rt.stopCumDist[idx] - rt.totalDist * 0.02) activeStopIdx = idx;
    }
    for (let idx = 0; idx < rt.stopNames.length; idx++) {
      const nm = rt.stopNames[idx];
      if (!nm) continue;
      if (idx < activeStopIdx) {
        if (reachedStops.get(nm) !== 'active') reachedStops.set(nm, 'passed');
      } else if (idx === activeStopIdx) {
        reachedStops.set(nm, localT < 1 ? 'active' : 'passed');
      }
    }
  }

  state.map.getSource('src-custom-routes').setData({ type: 'FeatureCollection', features: activeLines });
  state.map.getSource('src-custom-arrows').setData({ type: 'FeatureCollection', features: arrowPoints });

  // 统计围城中据点（围而未破的城池不因抵达终点自动变色）与显式易主事件
  const siegedPlaces = new Set();
  const capturedMap = new Map(); // placeName -> { faction, color }
  for (let i = 0; i < m.events.length; i++) {
    const ev = m.events[i];
    const evObj = m.eventMarkers[i];
    const active = t >= ev.t;
    const settled = t >= 0.995 || t >= ev.t + 0.16;
    if (evObj) {
      const evSig = `${active ? 1 : 0}|${settled ? 1 : 0}`;
      if (evObj.lastSig !== evSig) {
        evObj.lastSig = evSig;
        evObj.el.classList.toggle('ev-hidden', !active);
        evObj.el.classList.toggle('ev-settled', active && settled);
      }
    }
    const evType = String(ev.type || '').toLowerCase();
    if (m.mode !== 'story') {
      if (active && evType === 'siege' && ev.place) {
        siegedPlaces.add(ev.place);
      }
      if (active && evType === 'capture' && ev.place) {
        capturedMap.set(ev.place, { faction: ev.faction || '', color: ev.color || '#dc2626' });
      }
    }
  }

  // 攻方主攻/奇袭路线攻克并越过敌方据点（如大散关、陈仓、好畤）时自动易主变阵营字头+变色（非战争纪行模式跳过）
  if (m.mode !== 'story') {
    for (const rt of m.routes) {
      if (t <= rt.start || !rt.faction) continue;
      if (rt.styleInfo.kind !== 'main' && rt.styleInfo.kind !== 'flank') continue;
      const localT = rt.end > rt.start ? Math.min(1, (t - rt.start) / (rt.end - rt.start)) : 1;
      const targetDist = localT * rt.totalDist;
      for (let idx = 0; idx < rt.stopNames.length; idx++) {
        const nm = rt.stopNames[idx];
        if (!nm) continue;
        if (targetDist < rt.stopCumDist[idx] - rt.totalDist * 0.015) continue;
        if (siegedPlaces.has(nm) && !capturedMap.has(nm)) continue;
        const meta = m.markersMeta.find((x) => x.name === nm);
        if (meta && meta.origFaction && meta.origFaction !== rt.faction) {
          const existing = capturedMap.get(nm);
          if (!existing || !existing.faction) {
            capturedMap.set(nm, { faction: rt.faction, color: (existing && existing.color) || rt.color });
          }
        }
      }
    }
  }

  // 更新 3 态标牌样式 + 易主染色与阵营字头翻转（脏检查，状态未变零 DOM 操作）
  for (const item of m.markersMeta) {
    const st = reachedStops.get(item.name) || 'dim';
    const cap = capturedMap.get(item.name) || null;
    const sig = `${st}|${cap ? cap.faction + ':' + cap.color : ''}|${m.showFrontlines ? 1 : 0}`;
    if (item.lastSig === sig) continue;
    item.lastSig = sig;

    item.el.classList.remove('pin-dim', 'pin-active', 'pin-passed', 'pin-captured');
    item.el.classList.toggle('garrison-hidden', !m.showFrontlines);
    if (st === 'active') item.el.classList.add('pin-active');
    else if (st === 'passed') item.el.classList.add('pin-passed');
    else item.el.classList.add('pin-dim');

    if (cap) {
      item.el.classList.add('pin-captured');
      item.el.style.setProperty('--cap-color', cap.color);
      if (item.chipEl && cap.faction) item.chipEl.textContent = cap.faction.slice(0, 2);
    } else if (item.chipEl && item.origFaction) {
      item.chipEl.textContent = item.origFaction.slice(0, 2);
    }
  }

  // 阵营防线与控区仅在开关或攻破状态变化时上传 GPU（绝不每帧 setData，彻底消除卡顿）
  const flStates = m.frontlines.map((fl) => (fl.breachAt !== null && t >= fl.breachAt ? '1' : '0')).join(',');
  const flSig = `${m.showFrontlines ? 1 : 0}|${flStates}`;
  if (flSig !== m.lastFrontlineSig && state.map.getSource('src-custom-frontlines')) {
    m.lastFrontlineSig = flSig;
    const flFeatures = m.showFrontlines
      ? m.frontlines.map((fl) => {
          const breached = fl.breachAt !== null && t >= fl.breachAt;
          const label = breached ? `${fl.name}（已破）` : fl.name;
          return {
            type: 'Feature',
            geometry: { type: 'LineString', coordinates: fl.coords },
            properties: { name: label, color: fl.color, breached: breached ? 1 : 0 }
          };
        })
      : [];
    state.map.getSource('src-custom-frontlines').setData({ type: 'FeatureCollection', features: flFeatures });
  }
  const zSig = m.showFrontlines ? '1' : '0';
  if (zSig !== m.lastZoneSig && state.map.getSource('src-custom-zones')) {
    m.lastZoneSig = zSig;
    state.map.getSource('src-custom-zones').setData({ type: 'FeatureCollection', features: m.showFrontlines ? m.zones : [] });
  }

  // 更新当前战局分幕文字、年月徽章、详情与章节刻度高亮（仅切幕时操作 DOM）
  let curBeatIdx = -1;
  for (let i = 0; i < m.beats.length; i++) {
    if (t >= m.beats[i].t - 0.002) curBeatIdx = i;
  }
  if (curBeatIdx !== m.lastBeatIdx) {
    m.lastBeatIdx = curBeatIdx;
    const curBeat = curBeatIdx >= 0 ? m.beats[curBeatIdx] : null;
    const dateEl = document.getElementById('marchDateBadge');
    if (dateEl) {
      if (curBeat && curBeat.date) {
        dateEl.textContent = curBeat.date;
        dateEl.classList.remove('hidden');
      } else {
        dateEl.classList.add('hidden');
      }
    }
    const beatEl = document.getElementById('marchBeatText');
    if (beatEl) {
      const txt = curBeat ? [curBeat.label, curBeat.title].filter(Boolean).join(' · ') : '';
      beatEl.textContent = txt || (t < 0.02 ? '准备出发' : t >= 0.99 ? '推演完成' : '行军推进中...');
    }
    const descEl = document.getElementById('marchBeatDesc');
    if (descEl) {
      if (curBeat && curBeat.detail) {
        descEl.textContent = curBeat.detail;
        descEl.classList.remove('hidden');
      } else {
        descEl.classList.add('hidden');
      }
    }
    document.querySelectorAll('#marchTicks .march-tick').forEach((node, idx) => {
      node.classList.toggle('active', idx === curBeatIdx);
    });
  }
}

function jumpMarchBeat(delta) {
  const m = state.march;
  if (!m.active || !m.beats.length) return;
  stopMarchAnimation();
  let idx = -1;
  for (let i = 0; i < m.beats.length; i++) {
    if (m.progress >= m.beats[i].t - 0.005) idx = i;
  }
  const targetIdx = Math.max(0, Math.min(m.beats.length - 1, idx + delta));
  m.lastBeatIdx = -1;
  const targetT = delta > 0 && targetIdx === m.beats.length - 1 && m.beats[targetIdx].t < 0.92
    ? m.beats[targetIdx].t + 0.02
    : m.beats[targetIdx].t;
  renderMarchAt(targetT);
}

function startMarchAnimation() {
  const m = state.march;
  if (!m.active || !m.routes.length) return;
  if (m.progress >= 0.995) {
    m.progress = 0;
    m.lastBeatIdx = -1;
  }
  m.playing = true;
  m.lastTs = 0;
  m.lastRenderMs = 0;
  document.body.classList.remove('march-paused');
  document.getElementById('marchPlayBtn').textContent = '⏸ 暂停';

  const tick = (ts) => {
    if (!m.playing) return;
    // 放缩/拖拽地图及防抖冷却期内暂停推演进度与 3D drape 重算，把全部 GPU 留给平滑缩放，停手后零跳帧无缝续播
    if (state.isMoving) {
      m.lastTs = ts;
      m.rafId = requestAnimationFrame(tick);
      return;
    }
    const dt = m.lastTs ? Math.min(0.08, (ts - m.lastTs) / 1000) : 0.016;
    m.lastTs = ts;
    const next = m.progress + (dt / 13.0) * m.speed;
    if (next >= 1) {
      renderMarchAt(1);
      stopMarchAnimation();
      return;
    }
    m.progress = next;
    if (ts - m.lastRenderMs >= 85) {
      m.lastRenderMs = ts;
      renderMarchAt(next);
    }
    m.rafId = requestAnimationFrame(tick);
  };
  m.rafId = requestAnimationFrame(tick);
}

function clearCustomOverlays() {
  stopMarchAnimation();
  state.march.active = false;
  state.march.mode = 'battle';
  state.march.currentPayload = null;
  state.march.activeDemoId = '';
  state.march.routes = [];
  state.march.beats = [];
  state.march.events = [];
  state.march.frontlines = [];
  state.march.zones = [];
  state.march.markersMeta = [];
  state.march.lastBeatIdx = -1;
  state.march.lastFrontlineSig = '';
  state.march.lastZoneSig = '';
  for (const b of state.march.unitBadges) b.marker.remove();
  state.march.unitBadges = [];
  for (const ev of state.march.eventMarkers) {
    if (ev && ev.marker) ev.marker.remove();
  }
  state.march.eventMarkers = [];
  state.march.elevProfile = null;
  const ew = document.getElementById('marchElevWrap');
  if (ew) ew.classList.add('hidden');
  const player = document.getElementById('marchPlayer');
  if (player) player.classList.add('hidden');

  for (const m of state.customMarkers) m.remove();
  state.customMarkers = [];
  if (state.map) {
    if (state.map.getSource('src-custom-zones')) state.map.getSource('src-custom-zones').setData(emptyFC());
    if (state.map.getSource('src-custom-frontlines')) state.map.getSource('src-custom-frontlines').setData(emptyFC());
    if (state.map.getSource('src-custom-routes-ghost')) state.map.getSource('src-custom-routes-ghost').setData(emptyFC());
    if (state.map.getSource('src-custom-routes')) state.map.getSource('src-custom-routes').setData(emptyFC());
    if (state.map.getSource('src-custom-arrows')) state.map.getSource('src-custom-arrows').setData(emptyFC());
  }
}

// =========================================================================
// 地名检索与解析（与 MCP `resolve_places` 严格保持同一套 5 级优先级，实现前后端 100% 同源）
// =========================================================================
function resolvePlaceByName(name) {
  if (!name) return null;
  const q = String(name).trim();
  const y = state.currentYear;
  const lmFeats = (state.rawLandmarks && state.rawLandmarks.features) || [];

  // 1. 精校雄关/战地（kind==='pass' 或 calibrated===true）【精确名称】命中
  for (let i = 0; i < lmFeats.length; i++) {
    const f = lmFeats[i];
    const p = f.properties || {};
    if (!(p.kind === 'pass' || p.calibrated)) continue;
    if (p.name === q) {
      return {
        name: p.name,
        modern: p.modern || '',
        lon: f.geometry.coordinates[0],
        lat: f.geometry.coordinates[1],
        note: [p.range, p.note].filter(Boolean).join(' · ') || '精校关隘/战地'
      };
    }
  }
  // 2. CHGIS V6 当年有效精确匹配（优先府州郡，其次县治）
  let bestActiveChgis = null;
  for (let i = 0; i < state.chgisRows.length; i++) {
    const r = state.chgisRows[i];
    if (y >= r[5] && y <= r[6] && (r[0] === q || r[1] === q)) {
      if (!bestActiveChgis || (r[8] === 0 && bestActiveChgis[8] !== 0)) {
        bestActiveChgis = r;
        if (r[8] === 0) break;
      }
    }
  }
  if (bestActiveChgis) {
    return {
      name: bestActiveChgis[0],
      modern: bestActiveChgis[7] || '',
      lon: bestActiveChgis[3],
      lat: bestActiveChgis[4],
      note: `CHGIS V6 (${formatYear(bestActiveChgis[5])}–${formatYear(bestActiveChgis[6])})`
    };
  }
  // 3. 江山时序历代城邑（当期优先，其次全期）
  for (const f of state.currentSettlements) {
    const p = f.properties;
    if (p.ancient === q || p.modern === q) {
      return {
        name: p.ancient,
        modern: p.modern || '',
        lon: f.geometry.coordinates[0],
        lat: f.geometry.coordinates[1],
        note: p.remark || `${state.currentDynasty ? state.currentDynasty.title : ''} 城邑`
      };
    }
  }
  if (state.rawSettlements && state.rawSettlements.features) {
    for (const f of state.rawSettlements.features) {
      const p = f.properties;
      if (p.ancient === q || p.modern === q) {
        return {
          name: p.ancient,
          modern: p.modern || '',
          lon: f.geometry.coordinates[0],
          lat: f.geometry.coordinates[1],
          note: p.remark || `江山历代城邑 (${formatYear(p.from)}–${formatYear(p.to)})`
        };
      }
    }
  }
  for (const ds of [state.chunqiuData, state.preqinEarlyData]) {
    if (!ds || !ds.settlements || !ds.settlements.features) continue;
    for (const f of ds.settlements.features) {
      const p = f.properties || {};
      const anc = p.ancient || '';
      const shortAnc = anc.split('（')[0];
      if (anc === q || shortAnc === q || p.modern === q) {
        return {
          name: anc,
          modern: p.modern || '',
          lon: f.geometry.coordinates[0],
          lat: f.geometry.coordinates[1],
          note: p.remark || `先秦名邑 (${formatYear(p.from)}–${formatYear(p.to)})`
        };
      }
    }
  }
  // 4. 其余古迹名胜精确名 + 精校雄关/战地别名命中（排在 CHGIS/江山精确匹配之后）
  for (let i = 0; i < lmFeats.length; i++) {
    const f = lmFeats[i];
    const p = f.properties || {};
    if (p.name === q) {
      return {
        name: p.name,
        modern: p.modern || '',
        lon: f.geometry.coordinates[0],
        lat: f.geometry.coordinates[1],
        note: [p.range, p.note].filter(Boolean).join(' · ') || '历史古迹'
      };
    }
  }
  for (let i = 0; i < lmFeats.length; i++) {
    const f = lmFeats[i];
    const p = f.properties || {};
    const aliases = (p.aliases || '').split('/').map((a) => a.trim()).filter(Boolean);
    if (aliases.includes(q)) {
      return {
        name: p.name,
        modern: p.modern || '',
        lon: f.geometry.coordinates[0],
        lat: f.geometry.coordinates[1],
        note: [p.range, p.note].filter(Boolean).join(' · ') || '精校关隘/战地'
      };
    }
  }
  for (const p of STRATEGIC_PLACES) {
    if (p.name === q || (p.aliases && p.aliases.includes(q))) return { ...p };
  }
  // 5. CHGIS 跨时期精确兜底
  for (let i = 0; i < state.chgisRows.length; i++) {
    const r = state.chgisRows[i];
    if (r[0] === q || r[1] === q) {
      return { name: r[0], modern: r[7] || '', lon: r[3], lat: r[4], note: `CHGIS V6 跨期 (${formatYear(r[5])}–${formatYear(r[6])})` };
    }
  }
  return null;
}

function searchAllPlaces(keyword) {
  const q = keyword.trim().toLowerCase();
  if (!q) return [];
  const results = [];
  const seen = new Set();
  const y = state.currentYear;

  const pushItem = (item, priority) => {
    const key = `${item.name}|${item.lon.toFixed(2)},${item.lat.toFixed(2)}|${item.span || ''}`;
    if (seen.has(key)) return;
    seen.add(key);
    results.push({ ...item, priority });
  };

  // 1. 搜索全部 CHGIS V6 15,738 条记录（不再提前截断，确保任何小县精确命中都能排第一）
  for (let i = 0; i < state.chgisRows.length; i++) {
    const r = state.chgisRows[i];
    const fullName = r[0];
    const shortName = r[1];
    const modern = r[7] || '';
    const fullL = fullName.toLowerCase();
    const shortL = shortName.toLowerCase();
    const modL = modern.toLowerCase();
    if (!fullL.includes(q) && !shortL.includes(q) && !modL.includes(q)) continue;

    const inYear = y >= r[5] && y <= r[6];
    const exact = fullL === q || shortL === q;
    const typeLabel = r[2] || (r[8] === 0 ? '府州郡' : '古县');
    const spanStr = `${formatYear(r[5])}–${formatYear(r[6])}`;
    const priority = (exact ? 0 : 4) + (inYear ? 0 : 8) + (modL.includes(q) && !fullL.includes(q) && !shortL.includes(q) ? 5 : 0);

    pushItem(
      {
        name: fullName,
        modern,
        lon: r[3],
        lat: r[4],
        span: spanStr,
        note: `CHGIS V6 ${typeLabel}（存续：${spanStr}）${r[9] ? ' · 沿革：' + r[9] : ''}`,
        tag: inYear ? `✓当期${typeLabel}` : `${typeLabel} ${r[5]}..${r[6]}`
      },
      priority
    );
  }

  // 2. 搜索全部 223 处雄关与历史地标（潼关、蓝田关、华山、鹳雀楼、五丈原等）
  if (state.rawLandmarks && state.rawLandmarks.features) {
    for (const f of state.rawLandmarks.features) {
      const p = f.properties || {};
      const nm = p.name || '';
      const mod = p.modern || '';
      const al = p.aliases || '';
      const nmL = nm.toLowerCase();
      if (!nmL.includes(q) && !mod.toLowerCase().includes(q) && !al.toLowerCase().includes(q)) continue;
      const exact = nmL === q;
      pushItem(
        {
          name: nm,
          modern: mod,
          lon: f.geometry.coordinates[0],
          lat: f.geometry.coordinates[1],
          note: [p.range, p.note].filter(Boolean).join(' · ') || '历史关隘/地标',
          tag: p.kind === 'pass' ? '战略雄关' : '历史地标'
        },
        exact ? 1 : 6
      );
    }
  }

  // 3. 搜索江山时序全部历代城邑（当期优先）
  for (const f of state.currentSettlements) {
    const pr = f.properties;
    const anc = pr.ancient || '';
    const mod = pr.modern || '';
    if (anc.toLowerCase().includes(q) || mod.toLowerCase().includes(q)) {
      const exact = anc.toLowerCase() === q || mod.toLowerCase() === q;
      pushItem(
        {
          name: anc,
          modern: mod,
          lon: f.geometry.coordinates[0],
          lat: f.geometry.coordinates[1],
          note: pr.remark || `${state.currentDynasty ? state.currentDynasty.title : ''} 城邑`,
          tag: pr.capital ? '当期都城' : '江山名城'
        },
        exact ? 1 : 5
      );
    }
  }
  if (state.rawSettlements && state.rawSettlements.features) {
    for (const f of state.rawSettlements.features) {
      const pr = f.properties;
      const anc = pr.ancient || '';
      const mod = pr.modern || '';
      if (anc.toLowerCase().includes(q) || mod.toLowerCase().includes(q)) {
        const exact = anc.toLowerCase() === q || mod.toLowerCase() === q;
        pushItem(
          {
            name: anc,
            modern: mod,
            lon: f.geometry.coordinates[0],
            lat: f.geometry.coordinates[1],
            span: `${pr.from}..${pr.to}`,
            note: pr.remark || `历代城邑 (${formatYear(pr.from)}–${formatYear(pr.to)})`,
            tag: '历代名城'
          },
          exact ? 7 : 12
        );
      }
    }
  }

  // 3b. 搜索先秦（商、西周、春秋）名邑与诸侯国都（前1600–前404）
  for (const [ds, eraName] of [[state.chunqiuData, '春秋'], [state.preqinEarlyData, '商周']]) {
    if (!ds || !ds.settlements || !ds.settlements.features) continue;
    for (const f of ds.settlements.features) {
      const pr = f.properties || {};
      const anc = pr.ancient || '';
      const shortAnc = anc.split('（')[0];
      const mod = pr.modern || '';
      if (anc.toLowerCase().includes(q) || mod.toLowerCase().includes(q)) {
        const exact = anc.toLowerCase() === q || shortAnc.toLowerCase() === q;
        const inEra = y <= -404 && y >= (pr.from ?? -1600) && y <= (pr.to ?? -404);
        const kindTag = pr.capital
          ? (inEra ? `✓${eraName}国都` : `${eraName}国都`)
          : pr.kind === '诸侯'
            ? (inEra ? `✓${eraName}诸侯` : `${eraName}诸侯`)
            : pr.kind === '战地'
              ? (inEra ? `✓${eraName}战地` : `${eraName}战地`)
              : (inEra ? `✓${eraName}名邑` : `${eraName}名邑`);
        pushItem(
          {
            name: anc,
            modern: mod,
            lon: f.geometry.coordinates[0],
            lat: f.geometry.coordinates[1],
            span: `${pr.from}..${pr.to}`,
            note: pr.remark || `${eraName}名邑 (${formatYear(pr.from)}–${formatYear(pr.to)})`,
            tag: kindTag
          },
          exact ? (inEra ? 1 : 3) : (inEra ? 5 : 9)
        );
      }
    }
  }

  // 4. 补充关隘/古战场词典
  for (const p of STRATEGIC_PLACES) {
    const exact = p.name === q || (p.aliases && p.aliases.some((a) => a.toLowerCase() === q));
    const hit =
      exact ||
      p.name.toLowerCase().includes(q) ||
      p.modern.toLowerCase().includes(q) ||
      (p.aliases && p.aliases.some((a) => a.toLowerCase().includes(q)));
    if (hit) pushItem({ ...p, tag: '关隘/战地' }, exact ? 2 : 7);
  }

  results.sort((a, b) => a.priority - b.priority);
  return results.slice(0, 18);
}

// =========================================================================
// 江山时序与春秋历史图层加载
// =========================================================================
function findDynastyAndPhase(year) {
  const list = state.dynasties || [];
  if (!list.length) return { dynasty: null, phase: null };
  for (const d of list) {
    if (year >= d.from && year <= d.to) {
      let ph = d.phases.find((p) => year >= p.from && year <= p.to);
      if (!ph) ph = d.phases[d.phases.length - 1];
      return { dynasty: d, phase: ph };
    }
  }
  const lastD = list[list.length - 1];
  return { dynasty: lastD, phase: lastD.phases[lastD.phases.length - 1] };
}

function splitSnapshotGeoJSON(fc) {
  const polities = [];
  const polityLabels = [];
  const prefectures = [];
  const prefectureLabels = [];

  for (const f of fc.features || []) {
    const layer = f.properties && f.properties.layer;
    if (layer === 'polity') {
      polities.push(f);
      if (Array.isArray(f.properties.anchor) && f.properties.title) {
        polityLabels.push({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: f.properties.anchor },
          properties: {
            title: f.properties.title,
            role: f.properties.role || '',
            tint: f.properties.tint || '#d94336'
          }
        });
      }
    } else if (layer === 'prefecture') {
      prefectures.push(f);
      if (Array.isArray(f.properties.anchor) && f.properties.title) {
        prefectureLabels.push({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: f.properties.anchor },
          properties: {
            title: f.properties.title,
            category: f.properties.category || ''
          }
        });
      }
    }
  }

  return {
    polities: { type: 'FeatureCollection', features: polities },
    polityLabels: { type: 'FeatureCollection', features: polityLabels },
    prefectures: { type: 'FeatureCollection', features: prefectures },
    prefectureLabels: { type: 'FeatureCollection', features: prefectureLabels }
  };
}

function filterByAppearVanish(fc, year) {
  if (!fc) return emptyFC();
  return {
    type: 'FeatureCollection',
    features: fc.features.filter((f) => {
      const p = f.properties || {};
      if (p.appear !== undefined && year < p.appear) return false;
      if (p.vanish !== undefined && year >= p.vanish) return false;
      return true;
    })
  };
}

function formatAncientRiverLabel(p) {
  const raw = String(p.name || '').trim();
  if (/[\u4e00-\u9fff]/.test(raw)) {
    return { label: raw, isYellow: raw.includes('黄河') && !raw.includes('废黄河') };
  }
  const low = raw.toLowerCase();
  if (low === 'huang') {
    if (p.vanish === 11) return { label: '古黄河（先秦–西汉禹河故道）', isYellow: true };
    if (p.appear === 11 && p.vanish === 1048) return { label: '古黄河（东汉–北宋王景故道）', isYellow: true };
    if (p.appear === 1048 && p.vanish === 1194) return { label: p.rank === 1 ? '古黄河（北宋–金初北流故道）' : '古黄河支流（北宋–金初）', isYellow: true };
    if (p.appear === 1194 && p.vanish === 1855) return { label: '古黄河（金元明清夺淮故道）', isYellow: true };
    if (p.appear === 1194 && p.vanish === 1580) return { label: '古黄河故道（元明分流）', isYellow: true };
    if (p.appear === 1855) return { label: '黄河现行河道（1855铜瓦厢改道后）', isYellow: true };
    return { label: '古黄河故道', isYellow: true };
  }
  if (low === 'ji') return { label: p.vanish === 1128 ? '古济水（先秦–北宋）' : '古济水（南宋–清）', isYellow: false };
  if (low === 'huai') return { label: '古淮水（1194夺淮前独流入海）', isYellow: false };
  if (low === 'si') return { label: '古泗水（夺淮前）', isYellow: false };
  if (low === 'hai') return { label: '古海河水系', isYellow: false };
  if (low === 'feihuang') return { label: '废黄河故道（1855后）', isYellow: false };
  return { label: raw || '', isYellow: false };
}

// 仅提取具有历史改道/消长时间戳的古河道，避免与常驻高精水系重影
function filterAncientRiversForYear(fc, year) {
  if (!fc || !Array.isArray(fc.features)) return emptyFC();
  const features = [];
  for (const f of fc.features) {
    const p = f.properties || {};
    if (p.appear === undefined && p.vanish === undefined) continue;
    if (p.appear !== undefined && year < p.appear) continue;
    if (p.vanish !== undefined && year >= p.vanish) continue;
    const { label, isYellow } = formatAncientRiverLabel(p);
    if (!label) continue;
    features.push({
      ...f,
      properties: {
        ...p,
        displayName: label,
        isYellow
      }
    });
  }
  return { type: 'FeatureCollection', features };
}

function formatAncientLakeLabel(raw) {
  const map = {
    'Yunmeng Ze': '古云梦泽',
    'Juye Ze': '古巨野泽',
    'Hongze Hu': '洪泽湖（1194夺淮成湖）',
    'Weishan Hu': '微山湖（1560后）',
    'Lop Nur': '古罗布泊'
  };
  return map[raw] || raw || '';
}

function filterAncientLakesForYear(fc, year) {
  if (!fc || !Array.isArray(fc.features)) return emptyFC();
  const features = [];
  for (const f of fc.features) {
    const p = f.properties || {};
    if (p.appear === undefined && p.vanish === undefined) continue;
    if (p.appear !== undefined && year < p.appear) continue;
    if (p.vanish !== undefined && year >= p.vanish) continue;
    const label = formatAncientLakeLabel(p.name || '');
    features.push({
      ...f,
      properties: { ...p, displayName: label }
    });
  }
  return { type: 'FeatureCollection', features };
}

function filterCorridors(fc, year) {
  if (!fc) return emptyFC();
  return {
    type: 'FeatureCollection',
    features: fc.features.filter((f) => {
      const p = f.properties || {};
      if (p.from !== undefined && year < p.from) return false;
      if (p.to !== undefined && year > p.to) return false;
      return true;
    })
  };
}

function filterSettlements(fc, year) {
  if (!fc) return emptyFC();
  const seen = new Set();
  const list = [];
  for (const f of fc.features) {
    const p = f.properties || {};
    if (p.from !== undefined && year < p.from) continue;
    if (p.to !== undefined && year > p.to) continue;
    if (p.appear !== undefined && year < p.appear) continue;
    if (p.vanish !== undefined && year >= p.vanish) continue;
    const key = `${p.ancient}|${f.geometry.coordinates[0].toFixed(2)},${f.geometry.coordinates[1].toFixed(2)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    list.push({
      ...f,
      properties: {
        ...p,
        sortKey: p.capital ? 1 : p.tier === 1 ? 2 : 5
      }
    });
  }
  return { type: 'FeatureCollection', features: list };
}

function filterChgisForYear(year) {
  if (!state.chgisRows.length) return emptyFC();
  const seen = new Set();
  const features = [];
  for (let i = 0; i < state.chgisRows.length; i++) {
    const r = state.chgisRows[i];
    // [name, short, type, lon, lat, beg, end, modern, level(0=pref,1=cnty), change]
    if (year < r[5] || year > r[6]) continue;
    const key = `${r[1]}|${r[3].toFixed(2)},${r[4].toFixed(2)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [r[3], r[4]] },
      properties: {
        name: r[0],
        short: r[1],
        type: r[2],
        beg: r[5],
        end: r[6],
        modern: r[7],
        level: r[8],
        change: r[9]
      }
    });
  }
  return { type: 'FeatureCollection', features };
}

async function loadSnapshotFile(relPath) {
  if (state.snapshotCache.has(relPath)) return state.snapshotCache.get(relPath);
  const resp = await fetch(`${GEOJSON_BASE}/${relPath}`);
  if (!resp.ok) throw new Error(`HTTP ${resp.status} loading ${relPath}`);
  const raw = await resp.json();
  const split = {
    meta: { caption: raw.caption || '', note: raw.note || '', from: raw.from, to: raw.to },
    ...splitSnapshotGeoJSON(raw)
  };
  state.snapshotCache.set(relPath, split);
  return split;
}

async function setHistoricalYear(rawYear) {
  const year = normalizeYear(rawYear);
  state.currentYear = year;

  document.getElementById('yearNumberInput').value = year;
  document.getElementById('yearSlider').value = year;
  document.getElementById('yearBadge').textContent = formatYear(year);

  const { dynasty, phase } = findDynastyAndPhase(year);
  state.currentDynasty = dynasty;
  state.currentPhase = phase;

  if (dynasty) {
    document.getElementById('dynastyLabel').textContent = dynasty.title;
    document.getElementById('dynastySelect').value = dynasty.key;
  }

  let snapData = null;
  const isChunqiu = Boolean(phase && phase.chunqiuPhase);
  const isLitePhase = Boolean(phase && phase.isLite);

  if (isChunqiu) {
    const cp = phase.chunqiuPhase;
    document.getElementById('snapshotTag').textContent = cp.id;
    state.currentSnapshotFile = cp.id;
    snapData = {
      meta: { caption: cp.caption, note: cp.note, from: cp.from, to: cp.to },
      polities: cp.polities || emptyFC(),
      polityLabels: cp.polityLabels || emptyFC(),
      prefectures: emptyFC(),
      prefectureLabels: emptyFC()
    };
  } else if (isLitePhase) {
    document.getElementById('snapshotTag').textContent = 'lite-demo';
    state.currentSnapshotFile = 'lite-demo';
    snapData = {
      meta: {
        caption: '左图右史 · 轻量 3D 沙盘体验模式',
        note: '已启用 6 套地貌、26 条军事山道、春秋图谱与 Ctrl+V 战史推演；本地运行 python tools-mcp/update_jiangshan.py 可一键解锁 239 期历代疆域。'
      },
      polities: emptyFC(),
      polityLabels: emptyFC(),
      prefectures: emptyFC(),
      prefectureLabels: emptyFC()
    };
  } else if (phase) {
    document.getElementById('snapshotTag').textContent = phase.snapshot;
    if (state.currentSnapshotFile !== phase.file) {
      showLoading(true, `加载 ${formatYear(year)}（${dynasty.title}）图层...`);
      try {
        snapData = await loadSnapshotFile(phase.file);
        state.currentSnapshotFile = phase.file;
      } catch (err) {
        console.error(err);
        showToast(`快照加载失败: ${phase.file}`);
      } finally {
        showLoading(false);
      }
    } else {
      snapData = state.snapshotCache.get(phase.file);
    }
  }

  if (snapData && state.map) {
    state.map.getSource('src-polities').setData(snapData.polities);
    state.map.getSource('src-polity-labels').setData(snapData.polityLabels);
    state.map.getSource('src-prefectures').setData(snapData.prefectures);
    state.map.getSource('src-prefecture-labels').setData(snapData.prefectureLabels);

    const cap = snapData.meta.caption || `${dynasty.title}（${formatYear(phase.from)} – ${formatYear(phase.to)}）`;
    document.getElementById('bannerTitle').textContent = cap;
    document.getElementById('bannerSummary').textContent =
      snapData.meta.note || `${dynasty.title}时期政区、郡县与古水系`;
  }

  if (state.map) {
    const isPreQinEarly = Boolean(isChunqiu && phase && phase.preqinSource === 'early');
    const activePreQin = isPreQinEarly ? state.preqinEarlyData : state.chunqiuData;
    const riverYear = year < -770 ? -770 : year;
    const riverSource = state.rawRivers || (state.chunqiuData && state.chunqiuData.ancientRiversFallback) || null;
    const rivers = filterAncientRiversForYear(riverSource, riverYear);
    const lakeSource = isChunqiu && state.chunqiuData && state.chunqiuData.ancientMarshes ? state.chunqiuData.ancientMarshes : state.rawLakes;
    const lakes = filterAncientLakesForYear(lakeSource, riverYear);
    const corridorSource = isChunqiu && !isPreQinEarly && state.chunqiuData && state.chunqiuData.corridors ? state.chunqiuData.corridors : (isPreQinEarly ? null : state.rawCorridors);
    const corridors = filterCorridors(corridorSource, year);
    const settlementSource = isChunqiu && activePreQin ? activePreQin.settlements : state.rawSettlements;
    const allFilteredSet = filterSettlements(settlementSource, year);
    let settlements = allFilteredSet;
    let chgisFC = isChunqiu ? emptyFC() : filterChgisForYear(year);
    let cqMinorFC = emptyFC();
    let cqTribesFC = emptyFC();
    if (isChunqiu) {
      // 先秦（商/西周/春秋）四级渐进渲染：tier 1/2 国都重镇(Z3.5+) -> tier 3 诸侯与经典战地(Z5.0+) -> tier 4 细部名邑(Z6.2+)
      const majorFeats = [];
      const tier3Feats = [];
      const tier4Feats = [];
      for (const f of allFilteredSet.features) {
        const p = f.properties || {};
        const tier = p.tier || 2;
        if (tier <= 2) {
          majorFeats.push(f);
        } else {
          const anc = p.ancient || '';
          const mapped = {
            type: 'Feature',
            geometry: f.geometry,
            properties: {
              name: anc,
              short: anc.split('（')[0],
              type: p.kind || '城邑',
              beg: p.from,
              end: p.to,
              modern: p.modern || '',
              level: p.kind === '诸侯' ? 0 : 1,
              change: p.remark || '',
              plate: p.plate || '',
              source: 'chunqiu'
            }
          };
          if (tier === 3) tier3Feats.push(mapped);
          else tier4Feats.push(mapped);
        }
      }
      settlements = { type: 'FeatureCollection', features: majorFeats };
      chgisFC = { type: 'FeatureCollection', features: tier3Feats };
      cqMinorFC = { type: 'FeatureCollection', features: tier4Feats };
      if (activePreQin && activePreQin.tribes) {
        cqTribesFC = filterCorridors(activePreQin.tribes, year);
      }
    }
    const { passes, sites } = filterLandmarksForYear(state.rawLandmarks, year);
    state.currentSettlements = allFilteredSet.features;
    state.currentChgisCount = chgisFC.features.length + cqMinorFC.features.length;

    state.map.getSource('src-rivers').setData(rivers);
    state.map.getSource('src-lakes').setData(lakes);
    state.map.getSource('src-corridors').setData(corridors);
    state.map.getSource('src-settlements').setData(settlements);
    state.map.getSource('src-chgis').setData(chgisFC);
    if (state.map.getSource('src-chunqiu-minor')) state.map.getSource('src-chunqiu-minor').setData(cqMinorFC);
    if (state.map.getSource('src-chunqiu-tribes')) state.map.getSource('src-chunqiu-tribes').setData(cqTribesFC);
    state.map.getSource('src-passes').setData(passes);
    state.map.getSource('src-sites').setData(sites);

    const pCount = snapData ? snapData.polities.features.length : 0;
    const prefCount = snapData ? snapData.prefectures.features.length : 0;
    if (isChunqiu) {
      document.getElementById('layerStats').textContent =
        `大城 ${settlements.features.length} · 诸侯战地 ${chgisFC.features.length} · 名邑 ${cqMinorFC.features.length}`;
    } else if (isLitePhase) {
      const mtnCnt = (state.rawMtnRoads && state.rawMtnRoads.features && state.rawMtnRoads.features.length) || 26;
      const lmCnt = (state.rawLandmarks && state.rawLandmarks.features && state.rawLandmarks.features.length) || 20;
      document.getElementById('layerStats').textContent = `${mtnCnt} 山道 · ${lmCnt} 雄关`;
    } else {
      document.getElementById('layerStats').textContent =
        `政权 ${pCount} · 郡县 ${prefCount} · 古县 ${state.currentChgisCount}`;
    }
  }
}

// =========================================================================
// 可选：自定义 JSON 标绘（供后续 AI 联动使用，不预装战役）
// =========================================================================
async function applyCustomJson(payload) {
  if (!payload || typeof payload !== 'object') return;
  clearCustomOverlays();
  state.march.mode = String(payload.mode || 'battle').toLowerCase() === 'story' ? 'story' : 'battle';
  state.march.currentPayload = payload;

  if (payload.year !== undefined && payload.year !== null) {
    await setHistoricalYear(payload.year);
  }
  if (payload.title) document.getElementById('bannerTitle').textContent = payload.title;
  if (payload.summary) document.getElementById('bannerSummary').textContent = payload.summary;

  const resolvedMap = new Map();
  const resolvedPlaces = [];
  const missingPlaces = new Set();

  for (const item of payload.places || []) {
    const rawName = typeof item === 'string' ? item : item.name;
    let lon = typeof item === 'object' ? Number(item.lon) : NaN;
    let lat = typeof item === 'object' ? Number(item.lat) : NaN;
    const base = resolvePlaceByName(rawName);
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
      if (base) {
        lon = base.lon;
        lat = base.lat;
      }
    }
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
      if (rawName) missingPlaces.add(rawName);
      continue;
    }

    const pObj = {
      name: rawName || (base && base.name) || '地标',
      modern: (typeof item === 'object' && (item.modern || item.modern_name)) || (base && base.modern) || '',
      role: (typeof item === 'object' && item.role) || '标注点',
      note: (typeof item === 'object' && item.note) || (base && base.note) || '',
      faction: (typeof item === 'object' && item.faction) || '',
      garrison: (typeof item === 'object' && item.garrison) || '',
      piece: (typeof item === 'object' && item.piece) || '',
      color: (typeof item === 'object' && item.color) || '#d94336',
      lon,
      lat
    };
    resolvedMap.set(pObj.name, pObj);
    resolvedPlaces.push(pObj);

    const el = createPinElement(pObj.name, pObj.color, {
      isCampaign: true,
      faction: pObj.faction,
      garrison: pObj.garrison,
      role: pObj.role,
      note: pObj.note,
      piece: pObj.piece,
      color: pObj.color
    });
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      showDetailCard({
        title: pObj.name,
        badge: [pObj.faction, pObj.role].filter(Boolean).join(' · '),
        sub: [pObj.modern ? `今 ${pObj.modern}` : '', pObj.garrison ? `驻防：${pObj.garrison}` : ''].filter(Boolean).join(' ｜ '),
        lon: pObj.lon,
        lat: pObj.lat,
        note: pObj.note
      });
    });
    const m = new maplibregl.Marker({ element: el, anchor: 'bottom' })
      .setLngLat([pObj.lon, pObj.lat])
      .addTo(state.map);
    state.customMarkers.push(m);
    state.march.markersMeta.push({
      name: pObj.name,
      el,
      chipEl: el.querySelector('.pin-faction-chip'),
      origFaction: pObj.faction,
      origColor: pObj.color,
      lastSig: ''
    });
  }

  const ghostFeatures = [];
  const compiledRoutes = [];
  const rawRoutes = payload.routes || [];

  rawRoutes.forEach((r, idx) => {
    const rawCoords = [];
    const stopNames = [];
    for (const s of r.stops || r.waypoints || []) {
      let pt = null;
      let sName = '';
      if (typeof s === 'string') {
        sName = s;
        pt = resolvedMap.get(s) || resolvePlaceByName(s);
      } else if (s && Number.isFinite(Number(s.lon)) && Number.isFinite(Number(s.lat))) {
        sName = s.label || s.name || '';
        pt = { lon: Number(s.lon), lat: Number(s.lat) };
      } else if (s && (s.name || s.label)) {
        sName = s.name || s.label;
        pt = resolvedMap.get(sName) || resolvePlaceByName(sName);
      }
      if (pt) {
        rawCoords.push([pt.lon, pt.lat]);
        stopNames.push(sName);
      } else if (sName) {
        missingPlaces.add(sName);
      }
    }
    if (rawCoords.length >= 2) {
      const color = r.color || (idx % 2 === 0 ? '#ef4444' : '#38bdf8');
      const styleInfo = normalizeRouteStyle(r.style);
      const allowSnap = r.snapRoad !== false;
      const expanded = expandRouteAlongRoads(rawCoords, allowSnap);
      const smooth = buildSmoothRoute(expanded.coords, r.curve, {
        stopRawIdx: expanded.stopRawIdx,
        tightRoad: expanded.snappedAny
      });

      ghostFeatures.push({
        type: 'Feature',
        geometry: { type: 'LineString', coordinates: smooth.coords },
        properties: { name: r.name || `路线 ${idx + 1}`, color, lineStyle: styleInfo.lineStyle }
      });

      const start = Number.isFinite(Number(r.start)) ? Math.max(0, Math.min(0.95, Number(r.start))) : 0;
      const end = Number.isFinite(Number(r.end)) ? Math.max(start + 0.05, Math.min(1, Number(r.end))) : 1;

      compiledRoutes.push({
        name: r.name || `行军路线 ${idx + 1}`,
        faction: r.faction || '',
        commander: r.commander || '',
        troops: r.troops || '',
        unit: r.unit || '',
        note: r.note || '',
        styleInfo,
        color,
        coords: smooth.coords,
        stopNames,
        stopCumDist: smooth.stopCumDist,
        segLens: smooth.segLens,
        segBearings: smooth.segBearings,
        cumDist: smooth.cumDist,
        totalDist: smooth.totalDist,
        start,
        end
      });
    }
  });

  // 解析交战 / 围城 / 破城 / 伏击 / 火攻战局事件
  const compiledEvents = [];
  for (const ev of payload.events || []) {
    if (!ev || typeof ev !== 'object') continue;
    let lon = Number(ev.lon);
    let lat = Number(ev.lat);
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
      const ref = (ev.place && (resolvedMap.get(ev.place) || resolvePlaceByName(ev.place))) || null;
      if (ref) {
        lon = ref.lon;
        lat = ref.lat;
      }
    }
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
      if (ev.place) missingPlaces.add(ev.place);
      continue;
    }
    compiledEvents.push({
      t: Number.isFinite(Number(ev.t)) ? Math.max(0, Math.min(1, Number(ev.t))) : 0.5,
      type: ev.type || 'clash',
      place: ev.place || '',
      faction: ev.faction || '',
      title: ev.title || ev.name || `${ev.place || ''}交战`,
      date: ev.date || '',
      detail: ev.detail || ev.note || '',
      color: ev.color || '#ef4444',
      lon,
      lat
    });
  }
  compiledEvents.sort((a, b) => a.t - b.t);

  // 解析阵营防线 / 战线分界（frontlines）与可选阵营控区（zones）
  const compiledFrontlines = [];
  for (const fl of payload.frontlines || []) {
    if (!fl || typeof fl !== 'object') continue;
    const rawPts = [];
    for (const s of fl.points || fl.stops || []) {
      let pt = null;
      if (typeof s === 'string') pt = resolvedMap.get(s) || resolvePlaceByName(s);
      else if (Array.isArray(s) && s.length >= 2) pt = { lon: Number(s[0]), lat: Number(s[1]) };
      else if (s && Number.isFinite(Number(s.lon)) && Number.isFinite(Number(s.lat))) pt = { lon: Number(s.lon), lat: Number(s.lat) };
      else if (s && s.name) pt = resolvedMap.get(s.name) || resolvePlaceByName(s.name);
      if (pt && Number.isFinite(pt.lon) && Number.isFinite(pt.lat)) rawPts.push([pt.lon, pt.lat]);
    }
    if (rawPts.length >= 2) {
      const smooth = buildSmoothRoute(rawPts, fl.curve !== undefined ? fl.curve : 0);
      compiledFrontlines.push({
        name: fl.name || '阵营防线',
        color: fl.color || '#38bdf8',
        breachAt: Number.isFinite(Number(fl.breachAt)) ? Math.max(0, Math.min(1, Number(fl.breachAt))) : null,
        coords: smooth.coords
      });
    }
  }

  const compiledZones = [];
  for (const z of payload.zones || []) {
    if (!z || !Array.isArray(z.coords) || z.coords.length < 3) continue;
    const ring = z.coords.map((c) => [Number(c[0]), Number(c[1])]).filter((c) => Number.isFinite(c[0]) && Number.isFinite(c[1]));
    if (ring.length < 3) continue;
    if (ring[0][0] !== ring[ring.length - 1][0] || ring[0][1] !== ring[ring.length - 1][1]) ring.push(ring[0]);
    compiledZones.push({
      type: 'Feature',
      geometry: { type: 'Polygon', coordinates: [ring] },
      properties: { name: z.name || '', color: z.color || '#38bdf8' }
    });
  }

  // 自动按真实贴路行程对齐交战触发、防线攻破与败退起跑时刻（彻底杜绝未接触先逃跑）
  alignCampaignTimings(compiledRoutes, compiledEvents, compiledFrontlines);

  state.march.frontlines = compiledFrontlines;
  state.march.zones = compiledZones;

  state.map.getSource('src-custom-routes-ghost').setData({ type: 'FeatureCollection', features: ghostFeatures });

  if (compiledRoutes.length) {
    state.march.active = true;
    state.march.routes = compiledRoutes;
    state.march.events = compiledEvents;
    state.march.lastBeatIdx = -1;
    state.march.beats = Array.isArray(payload.beats)
      ? payload.beats
          .map((b) => ({
            t: Number(b.t) || 0,
            date: b.date || '',
            label: b.label || '',
            title: b.title || b.text || '',
            detail: b.detail || b.summary || ''
          }))
          .sort((a, b) => a.t - b.t)
      : [];

    // 创建随军移动全战棋子（全部脚底贴地，按路线序号轻微左右错位，城下对峙绝不盖死城楼）
    const badgeOffsets = [
      { anchor: 'bottom', offset: [-26, 6] },
      { anchor: 'bottom', offset: [26, 6] },
      { anchor: 'bottom', offset: [-32, -10] },
      { anchor: 'bottom', offset: [32, -10] }
    ];
    state.march.unitBadges = compiledRoutes.map((rt, idx) => {
      const el = createUnitBadgeElement(rt);
      const pos = badgeOffsets[idx % badgeOffsets.length];
      const marker = new maplibregl.Marker({ element: el, anchor: pos.anchor, offset: pos.offset })
        .setLngLat(rt.coords[0])
        .addTo(state.map);
      return { el, marker };
    });

    // 创建交战 / 围城 / 易主事件标记（锚点设 top + 向下微偏 8px，圆心精准对准城池下方，不盖城名也不飘位；capture 若同城已有交战则直接给城池染色，不重复堆叠方块）
    const clashPlaces = new Set(
      compiledEvents
        .filter((e) => String(e.type || '').toLowerCase() !== 'capture' && e.place)
        .map((e) => e.place)
    );
    state.march.eventMarkers = compiledEvents.map((ev) => {
      const isDupCapture = String(ev.type || '').toLowerCase() === 'capture' && ev.place && clashPlaces.has(ev.place);
      if (isDupCapture) return null;
      const el = createBattleEventElement(ev, state.march.mode);
      const marker = new maplibregl.Marker({ element: el, anchor: 'top', offset: [0, 6] })
        .setLngLat([ev.lon, ev.lat])
        .addTo(state.map);
      return { el, marker };
    });

    // 渲染阵营图例（带实线/虚线战术样式）
    const legEl = document.getElementById('marchLegend');
    legEl.innerHTML = compiledRoutes
      .map((rt) => {
        const swCls =
          rt.styleInfo.lineStyle === 'dashed'
            ? 'march-leg-swatch swatch-dashed'
            : rt.styleInfo.lineStyle === 'dotted'
              ? 'march-leg-swatch swatch-dotted'
              : 'march-leg-swatch';
        const tag = rt.commander ? `${rt.faction ? rt.faction + '·' : ''}${rt.commander}` : rt.name;
        return `<span class="march-leg-item"><i class="${swCls}" style="background:${rt.color};--sw-color:${rt.color}"></i>${tag}</span>`;
      })
      .join('');

    // 渲染分幕章节刻度点（点击直达对应幕）
    const ticksEl = document.getElementById('marchTicks');
    if (ticksEl) {
      ticksEl.innerHTML = state.march.beats
        .map(
          (b, i) =>
            `<span class="march-tick" data-idx="${i}" style="left:${Math.max(0, Math.min(100, b.t * 100))}%" title="${[b.date, b.label, b.title].filter(Boolean).join(' · ')}"></span>`
        )
        .join('');
      ticksEl.querySelectorAll('.march-tick').forEach((node) => {
        node.addEventListener('click', (e) => {
          e.stopPropagation();
          const b = state.march.beats[Number(node.dataset.idx)];
          if (!b) return;
          stopMarchAnimation();
          state.march.lastBeatIdx = -1;
          renderMarchAt(b.t);
        });
      });
    }

    const flToggle = document.getElementById('marchFrontlineToggle');
    if (flToggle) {
      flToggle.classList.toggle('active', state.march.showFrontlines);
      flToggle.classList.toggle('hidden', state.march.mode === 'story' && !compiledFrontlines.length);
    }
    document.getElementById('marchUnitsToggle')?.classList.toggle('active', state.march.showUnits);
    document.getElementById('marchElevToggle')?.classList.toggle('active', state.march.showElevation);
    document.getElementById('marchPlayer').classList.remove('hidden');
    buildMarchElevationProfile();

    // 从 0 开始自动播放一遍推演动画
    renderMarchAt(0, { skipCamera: true });
    setTimeout(() => {
      if (state.march.active) startMarchAnimation();
    }, 650);
  } else {
    state.map.getSource('src-custom-routes').setData(emptyFC());
    state.map.getSource('src-custom-arrows').setData(emptyFC());
    if (state.map.getSource('src-custom-frontlines')) {
      state.map.getSource('src-custom-frontlines').setData({
        type: 'FeatureCollection',
        features: compiledFrontlines.map((fl) => ({
          type: 'Feature',
          geometry: { type: 'LineString', coordinates: fl.coords },
          properties: { name: fl.name, color: fl.color, breached: 0 }
        }))
      });
    }
    if (state.map.getSource('src-custom-zones')) {
      state.map.getSource('src-custom-zones').setData({ type: 'FeatureCollection', features: compiledZones });
    }
  }

  const cam = payload.camera;
  const camLon = cam && (Number.isFinite(cam.lon) ? cam.lon : Array.isArray(cam.center) ? Number(cam.center[0]) : NaN);
  const camLat = cam && (Number.isFinite(cam.lat) ? cam.lat : Array.isArray(cam.center) ? Number(cam.center[1]) : NaN);
  if (cam && Number.isFinite(camLon) && Number.isFinite(camLat)) {
    state.map.flyTo({
      center: [camLon, camLat],
      zoom: cam.zoom ?? 7,
      pitch: cam.pitch ?? 50,
      bearing: cam.bearing ?? 0,
      padding: getCameraPadding(),
      duration: 900
    });
  } else if (resolvedPlaces.length) {
    const bounds = new maplibregl.LngLatBounds();
    resolvedPlaces.forEach((p) => bounds.extend([p.lon, p.lat]));
    state.map.fitBounds(bounds, { padding: getCameraPadding(), pitch: 48, maxZoom: 8, duration: 900 });
  }

  if (missingPlaces.size) {
    const list = Array.from(missingPlaces);
    const preview = list.slice(0, 6).join('、') + (list.length > 6 ? ` 等${list.length}处` : '');
    showToast(`⚠️ 以下地名未匹配到坐标已跳过：${preview}`, 5200);
  }
}

// =========================================================================
// 底图与图层控制
// =========================================================================
function setBasemap(mode) {
  const theme = TERRAIN_THEMES[mode] || TERRAIN_THEMES.qinglv;
  state.basemap = mode;
  document.querySelectorAll('.basemap-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.basemap === mode);
  });
  const m = state.map;
  if (!m) return;
  m.setPaintProperty('layer-bg', 'background-color', theme.bg);
  m.setPaintProperty('layer-color-relief', 'color-relief-color', theme.ramp);
  m.setLayoutProperty('layer-color-relief', 'visibility', theme.useVintageSat ? 'none' : 'visible');
  if (m.getLayer('layer-esri-sat')) {
    m.setLayoutProperty('layer-esri-sat', 'visibility', theme.useVintageSat ? 'visible' : 'none');
  }
  if (m.getLayer('layer-esri-relief')) {
    m.setLayoutProperty('layer-esri-relief', 'visibility', theme.useEsriRelief ? 'visible' : 'none');
  }
  if (m.getLayer('layer-hd-landcover')) {
    m.setLayoutProperty('layer-hd-landcover', 'visibility', theme.useLandcover ? 'visible' : 'none');
  }
  m.setPaintProperty('layer-hillshade', 'hillshade-shadow-color', theme.hillShadow);
  m.setPaintProperty('layer-hillshade', 'hillshade-highlight-color', theme.hillHighlight);
  m.setPaintProperty('layer-hillshade', 'hillshade-accent-color', theme.hillAccent);
  m.setPaintProperty('layer-hillshade', 'hillshade-exaggeration', theme.hillExag);
  m.setPaintProperty('layer-chgis-rivers-casing', 'line-color', theme.riverCasing);
  m.setPaintProperty('layer-chgis-rivers-major', 'line-color', theme.river);
  m.setPaintProperty('layer-chgis-rivers-minor', 'line-color', theme.river);
  m.setPaintProperty('layer-chgis-lakes-fill', 'fill-color', theme.lake);
  const hdWaterOp = theme.hdWaterMaxOpacity !== undefined ? theme.hdWaterMaxOpacity : 0.9;
  if (m.getLayer('layer-hd-water-fill')) {
    m.setPaintProperty('layer-hd-water-fill', 'fill-color', theme.lake);
    m.setPaintProperty('layer-hd-water-fill', 'fill-opacity', ['interpolate', ['linear'], ['zoom'], 9.8, 0, 10.8, hdWaterOp]);
  }
  if (m.getLayer('layer-hd-water-outline')) m.setPaintProperty('layer-hd-water-outline', 'line-color', theme.riverCasing);
  if (m.getLayer('layer-hd-waterway')) m.setPaintProperty('layer-hd-waterway', 'line-color', theme.river);
  if (m.getLayer('layer-contours')) {
    m.setPaintProperty('layer-contours', 'line-color', ['match', ['get', 'level'], 1, theme.contourMajor, theme.contourMinor]);
  }
}

function setupContoursLayer(map) {
  if (state.contourReady || !window.mlcontour || typeof maplibregl.addProtocol !== 'function') return;
  try {
    const demSource = new window.mlcontour.DemSource({
      url: TERRARIUM_URL,
      encoding: 'terrarium',
      maxzoom: 12,
      worker: true
    });
    demSource.setupMaplibre(maplibregl);
    const contourUrl = demSource.contourProtocolUrl({
      multiplier: 1,
      overzoom: 1,
      thresholds: {
        5: [500, 1000],
        7: [200, 1000],
        8: [100, 500],
        10: [50, 200],
        11: [20, 100],
        12: [10, 50],
        13: [10, 50]
      },
      elevationKey: 'ele',
      levelKey: 'level',
      contourLayer: 'contours'
    });
    map.addSource('src-contours', {
      type: 'vector',
      tiles: [contourUrl],
      maxzoom: 15
    });
    const theme = TERRAIN_THEMES[state.basemap] || TERRAIN_THEMES.qinglv;
    const vis = document.getElementById('toggleContours').checked ? 'visible' : 'none';
    map.addLayer(
      {
        id: 'layer-contours',
        type: 'line',
        source: 'src-contours',
        'source-layer': 'contours',
        minzoom: 5.5,
        filter: ['>', ['get', 'ele'], 0],
        layout: { visibility: vis },
        paint: {
          'line-color': ['match', ['get', 'level'], 1, theme.contourMajor, theme.contourMinor],
          'line-width': ['match', ['get', 'level'], 1, 1.05, 0.45],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 5.5, 0.45, 9, 0.82]
        }
      },
      'layer-hillshade'
    );
    state.contourReady = true;
  } catch (err) {
    console.warn('等高线初始化跳过:', err);
  }
}

function updatePolityFillOpacity() {
  if (!state.map) return;
  const maxOp = state.polityOpacity;
  const zoomMinOp = Math.min(maxOp, 0.05);
  state.map.setPaintProperty('layer-polity-fill', 'fill-opacity', [
    'interpolate',
    ['linear'],
    ['zoom'],
    5.5, maxOp,
    8.2, zoomMinOp
  ]);
}

function syncTerrain() {
  const m = state.map;
  if (!m) return;
  const enabled = document.getElementById('toggle3DTerrain').checked;
  if (!enabled || state.exaggeration <= 0.05) {
    m.setTerrain(null);
  } else {
    m.setTerrain({ source: 'terrain-dem', exaggeration: state.exaggeration });
  }
}

function syncLayerVisibilities() {
  const m = state.map;
  if (!m) return;
  const vis = (id) => (document.getElementById(id).checked ? 'visible' : 'none');

  const polVis = vis('togglePolity');
  m.setLayoutProperty('layer-polity-fill', 'visibility', polVis);
  m.setLayoutProperty('layer-polity-line', 'visibility', polVis);
  if (m.getLayer('layer-polity-sphere-line')) m.setLayoutProperty('layer-polity-sphere-line', 'visibility', polVis);
  m.setLayoutProperty('layer-polity-label', 'visibility', polVis);
  if (m.getLayer('layer-chunqiu-tribes')) m.setLayoutProperty('layer-chunqiu-tribes', 'visibility', polVis);

  const prefVis = vis('togglePrefecture');
  m.setLayoutProperty('layer-prefecture-line', 'visibility', prefVis);
  m.setLayoutProperty('layer-prefecture-label', 'visibility', prefVis);

  const hydroVis = vis('toggleHydro');
  m.setLayoutProperty('layer-chgis-lakes-fill', 'visibility', hydroVis);
  if (m.getLayer('layer-hd-water-fill')) m.setLayoutProperty('layer-hd-water-fill', 'visibility', hydroVis);
  if (m.getLayer('layer-hd-water-outline')) m.setLayoutProperty('layer-hd-water-outline', 'visibility', hydroVis);
  if (m.getLayer('layer-hd-waterway')) m.setLayoutProperty('layer-hd-waterway', 'visibility', hydroVis);
  if (m.getLayer('layer-hd-water-label')) m.setLayoutProperty('layer-hd-water-label', 'visibility', hydroVis);
  m.setLayoutProperty('layer-chgis-rivers-casing', 'visibility', hydroVis);
  m.setLayoutProperty('layer-chgis-rivers-major', 'visibility', hydroVis);
  m.setLayoutProperty('layer-chgis-rivers-minor', 'visibility', !state.isMoving && hydroVis === 'visible' ? 'visible' : 'none');
  m.setLayoutProperty('layer-chgis-river-label', 'visibility', hydroVis);

  if (m.getLayer('layer-contours')) {
    const cOn = document.getElementById('toggleContours').checked;
    m.setLayoutProperty('layer-contours', 'visibility', !state.isMoving && cOn ? 'visible' : 'none');
  }

  const ancHydroVis = vis('toggleAncientHydro');
  m.setLayoutProperty('layer-lakes-fill', 'visibility', ancHydroVis);
  if (m.getLayer('layer-lakes-label')) m.setLayoutProperty('layer-lakes-label', 'visibility', ancHydroVis);
  m.setLayoutProperty('layer-rivers-casing', 'visibility', ancHydroVis);
  m.setLayoutProperty('layer-rivers-line', 'visibility', ancHydroVis);
  if (m.getLayer('layer-rivers-label')) m.setLayoutProperty('layer-rivers-label', 'visibility', ancHydroVis);

  const roadsVis = vis('toggleRoads');
  m.setLayoutProperty('layer-ming-routes-casing', 'visibility', roadsVis);
  m.setLayoutProperty('layer-ming-routes', 'visibility', roadsVis);
  m.setLayoutProperty('layer-mtn-roads-casing', 'visibility', roadsVis);
  m.setLayoutProperty('layer-mtn-roads', 'visibility', roadsVis);
  m.setLayoutProperty('layer-mtn-roads-label', 'visibility', roadsVis);

  const corrVis = vis('toggleCorridor');
  m.setLayoutProperty('layer-corridors-line', 'visibility', corrVis);
  if (m.getLayer('layer-corridors-label')) m.setLayoutProperty('layer-corridors-label', 'visibility', corrVis);

  const setVis = vis('toggleSettlement');
  m.setLayoutProperty('layer-settlement-label', 'visibility', setVis);

  const chgisVis = vis('toggleChgis');
  m.setLayoutProperty('layer-chgis-dot', 'visibility', chgisVis);
  m.setLayoutProperty('layer-chgis-label', 'visibility', chgisVis);
  if (m.getLayer('layer-chunqiu-minor-dot')) m.setLayoutProperty('layer-chunqiu-minor-dot', 'visibility', chgisVis);
  if (m.getLayer('layer-chunqiu-minor-label')) m.setLayoutProperty('layer-chunqiu-minor-label', 'visibility', chgisVis);

  const lmVis = vis('toggleLandmarks');
  m.setLayoutProperty('layer-pass-symbol', 'visibility', lmVis);
  m.setLayoutProperty('layer-site-dot', 'visibility', lmVis);
  m.setLayoutProperty('layer-site-label', 'visibility', lmVis);

  syncTerrain();
}

// =========================================================================
// 初始化 MapLibre（轻量高帧率配置 + 首屏即显古地名）
// =========================================================================
function initMap() {
  // 迁移自 MapStage 实战性能优化：32 并发瓦片 + 多核 Worker 池加速大 GeoJSON 与地形瓦片解码
  if (typeof maplibregl.setMaxParallelImageRequests === 'function') {
    maplibregl.setMaxParallelImageRequests(32);
  }
  if (typeof maplibregl.setWorkerCount === 'function') {
    const cores = navigator.hardwareConcurrency || 4;
    maplibregl.setWorkerCount(Math.max(2, Math.min(6, Math.floor(cores * 0.75))));
  }

  const initTheme = TERRAIN_THEMES[state.basemap];
  const map = new maplibregl.Map({
    container: 'map',
    center: [109.2, 34.4],
    zoom: 5.5,
    pitch: 46,
    bearing: 0,
    maxPitch: 80,
    minZoom: 3,
    maxZoom: 15.5,
    maxTileCacheSize: 128,
    maxTileCacheZoomLevels: 15,
    refreshExpiredTiles: false,
    cancelPendingTileRequestsWhileZooming: true,
    renderWorldCopies: false,
    powerPreference: 'high-performance',
    antialias: false,
    localIdeographFontFamily: '"Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif',
    style: {
      version: 8,
      glyphs: 'https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf',
      sources: {
        // Mapterhorn Copernicus 30m DEM（512px 无损 WebP，Z12 等效 256px Z13 ≈ 19m/px）驱动 3D 网格 + 分层设色 + 多向山影 + 等高线
        'terrain-dem': {
          type: 'raster-dem',
          tiles: [MAPTERHORN_DEM_URL],
          encoding: 'terrarium',
          tileSize: 512,
          maxzoom: 12,
          attribution: 'Mapterhorn (Copernicus DEM 30m) · 江山时序 · CHGIS V6'
        },
        // 仅用于 Z10+ 近景真实宽江面/半岛水域渲染及「精装浮雕」自然植被（严格过滤，绝不加载房屋与现代公路）
        'src-hd-water': {
          type: 'vector',
          url: HD_WATER_TILEJSON_URL
        },
        // 方案一：Esri 无字高清卫星影像（按需加载，切到「复古卫星」时才请求瓦片）
        'src-esri-sat': {
          type: 'raster',
          tiles: [ESRI_SAT_URL],
          tileSize: 256,
          maxzoom: 17,
          attribution: 'Esri World Imagery'
        },
        // 方案二：Esri Z13 制图级精装山体晕渲（按需加载，切到「精装浮雕」时才请求瓦片）
        'src-esri-relief': {
          type: 'raster',
          tiles: [ESRI_RELIEF_URL],
          tileSize: 256,
          maxzoom: 13,
          attribution: 'Esri World Shaded Relief'
        },
        'src-polities': { type: 'geojson', data: emptyFC() },
        'src-polity-labels': { type: 'geojson', data: emptyFC() },
        'src-prefectures': { type: 'geojson', data: emptyFC() },
        'src-prefecture-labels': { type: 'geojson', data: emptyFC() },
        'src-lakes': { type: 'geojson', data: emptyFC() },
        'src-rivers': { type: 'geojson', data: emptyFC() },
        'src-chgis-lakes': { type: 'geojson', data: emptyFC() },
        'src-chgis-rivers': { type: 'geojson', data: emptyFC() },
        'src-ming-routes': { type: 'geojson', data: emptyFC() },
        'src-mtn-roads': { type: 'geojson', data: emptyFC() },
        'src-corridors': { type: 'geojson', data: emptyFC() },
        'src-settlements': { type: 'geojson', data: emptyFC() },
        'src-chgis': { type: 'geojson', data: emptyFC() },
        'src-chunqiu-minor': { type: 'geojson', data: emptyFC() },
        'src-chunqiu-tribes': { type: 'geojson', data: emptyFC() },
        'src-passes': { type: 'geojson', data: emptyFC() },
        'src-sites': { type: 'geojson', data: emptyFC() },
        'src-custom-zones': { type: 'geojson', data: emptyFC() },
        'src-custom-frontlines': { type: 'geojson', data: emptyFC() },
        'src-custom-routes-ghost': { type: 'geojson', data: emptyFC() },
        'src-custom-routes': { type: 'geojson', data: emptyFC() },
        'src-custom-arrows': { type: 'geojson', data: emptyFC() },
        'src-measure-line': { type: 'geojson', data: emptyFC() },
        'src-measure-pts': { type: 'geojson', data: emptyFC() },
        'src-draw-lines': { type: 'geojson', data: emptyFC() },
        'src-draw-arrows': { type: 'geojson', data: emptyFC() }
      },
      terrain: {
        source: 'terrain-dem',
        exaggeration: state.exaggeration
      },
      layers: [
        {
          id: 'layer-bg',
          type: 'background',
          paint: { 'background-color': initTheme.bg }
        },
        // GPU 原生海拔分层设色（纯自然地貌，彻底告别现代房屋与灰白单调）
        {
          id: 'layer-color-relief',
          type: 'color-relief',
          source: 'terrain-dem',
          paint: {
            'color-relief-color': initTheme.ramp,
            'color-relief-opacity': 1
          }
        },
        // 方案二附属：OpenFreeMap 纯自然地表覆盖（仅林地/草地/湿地/沙地/裸岩，严格排除所有现代城市建筑）
        {
          id: 'layer-hd-landcover',
          type: 'fill',
          source: 'src-hd-water',
          'source-layer': 'landcover',
          minzoom: 5.5,
          filter: ['in', ['get', 'class'], ['literal', ['wood', 'grass', 'wetland', 'sand', 'rock', 'ice']]],
          layout: { visibility: 'none' },
          paint: {
            'fill-color': [
              'match',
              ['get', 'class'],
              'wood', '#2d5a3b',
              'grass', '#688652',
              'wetland', '#467a76',
              'sand', '#d6bc8a',
              'rock', '#7a746c',
              'ice', '#e9eef2',
              '#5d7b52'
            ],
            'fill-opacity': ['interpolate', ['linear'], ['zoom'], 5.5, 0.12, 9, 0.28, 13, 0.34]
          }
        },
        // 方案二核心：Esri Z13 专业制图级山体晕渲（半透明叠在分层设色与林地之上，雕刻细腻沟壑山脊）
        {
          id: 'layer-esri-relief',
          type: 'raster',
          source: 'src-esri-relief',
          layout: { visibility: 'none' },
          paint: {
            'raster-opacity': 0.54,
            'raster-contrast': 0.24,
            'raster-saturation': -0.2,
            'raster-brightness-min': 0.04,
            'raster-brightness-max': 0.94
          }
        },
        // 方案一核心：Esri 无字高清卫星影像 + GPU 复古压暗降饱和（压制刺眼白楼/水泥反光，凸显真实崖壁山林）
        {
          id: 'layer-esri-sat',
          type: 'raster',
          source: 'src-esri-sat',
          layout: { visibility: 'none' },
          paint: {
            'raster-opacity': 1,
            'raster-saturation': -0.42,
            'raster-contrast': 0.14,
            'raster-brightness-min': 0.03,
            'raster-brightness-max': 0.84,
            'raster-hue-rotate': -6
          }
        },
        // 原生透明山体阴影雕刻（与分层设色叠加，凸显峭壁、峡谷与关隘走势）
        {
          id: 'layer-hillshade',
          type: 'hillshade',
          source: 'terrain-dem',
          paint: {
            'hillshade-method': 'multidirectional',
            'hillshade-exaggeration': initTheme.hillExag,
            'hillshade-shadow-color': initTheme.hillShadow,
            'hillshade-highlight-color': initTheme.hillHighlight,
            'hillshade-accent-color': initTheme.hillAccent
          }
        },
        // 政权疆域（放大细看关隘山川时自动淡出填充色块，保留清晰边界线）
        {
          id: 'layer-polity-fill',
          type: 'fill',
          source: 'src-polities',
          paint: {
            'fill-color': ['coalesce', ['get', 'tint'], '#b5452f'],
            'fill-opacity': ['interpolate', ['linear'], ['zoom'], 5.5, state.polityOpacity, 8.2, 0.04]
          }
        },
        {
          id: 'layer-polity-line',
          type: 'line',
          source: 'src-polities',
          filter: ['!=', ['get', 'role'], 'chunqiu_sphere'],
          paint: {
            'line-color': ['coalesce', ['get', 'tint'], '#d94336'],
            'line-width': ['interpolate', ['linear'], ['zoom'], 4, 1.4, 8, 2.5],
            'line-opacity': 0.85
          }
        },
        // 春秋点状分封示意虚线轮廓（避免伪造精确线性国界）
        {
          id: 'layer-polity-sphere-line',
          type: 'line',
          source: 'src-polities',
          filter: ['==', ['get', 'role'], 'chunqiu_sphere'],
          paint: {
            'line-color': ['coalesce', ['get', 'tint'], '#e2c285'],
            'line-width': ['interpolate', ['linear'], ['zoom'], 4, 1.2, 8, 2.0],
            'line-dasharray': [4, 3],
            'line-opacity': 0.62
          }
        },
        // 郡 / 州 / 府边界
        {
          id: 'layer-prefecture-line',
          type: 'line',
          source: 'src-prefectures',
          minzoom: 4.5,
          paint: {
            'line-color': 'rgba(42, 32, 22, 0.42)',
            'line-width': ['interpolate', ['linear'], ['zoom'], 4.5, 0.7, 9, 1.3],
            'line-dasharray': [3, 2]
          }
        },
        // CHGIS 1820 前现代高精度湖泊与宽河面多边形（无现代水库）
        {
          id: 'layer-chgis-lakes-fill',
          type: 'fill',
          source: 'src-chgis-lakes',
          paint: {
            'fill-color': initTheme.lake,
            'fill-opacity': ['interpolate', ['linear'], ['zoom'], 9.8, 0.88, 11.2, 0.25],
            'fill-outline-color': 'rgba(8, 32, 52, 0.72)'
          }
        },
        // 近景真实河道水面多边形（Z9.8 起淡入，仅取自然江河湖泊，绝无现代房屋/道路，凸显钓鱼城/白帝城/潼关临江绝壁）
        {
          id: 'layer-hd-water-fill',
          type: 'fill',
          source: 'src-hd-water',
          'source-layer': 'water',
          minzoom: 9.8,
          filter: ['all', ['!=', ['get', 'class'], 'ocean'], ['!=', ['get', 'class'], 'swimming_pool'], ['!=', ['get', 'class'], 'dock']],
          paint: {
            'fill-color': initTheme.lake,
            'fill-opacity': ['interpolate', ['linear'], ['zoom'], 9.8, 0, 10.8, 0.9]
          }
        },
        {
          id: 'layer-hd-water-outline',
          type: 'line',
          source: 'src-hd-water',
          'source-layer': 'water',
          minzoom: 10.2,
          filter: ['all', ['!=', ['get', 'class'], 'ocean'], ['!=', ['get', 'class'], 'swimming_pool'], ['!=', ['get', 'class'], 'dock']],
          paint: {
            'line-color': initTheme.riverCasing,
            'line-width': ['interpolate', ['linear'], ['zoom'], 10.2, 0.8, 14, 2.0],
            'line-opacity': ['interpolate', ['linear'], ['zoom'], 10.2, 0, 11.2, 0.85]
          }
        },
        {
          id: 'layer-hd-waterway',
          type: 'line',
          source: 'src-hd-water',
          'source-layer': 'waterway',
          minzoom: 10.6,
          filter: ['in', ['get', 'class'], ['literal', ['river', 'stream']]],
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': initTheme.river,
            'line-width': ['interpolate', ['linear'], ['zoom'], 10.6, 0.9, 14, 2.4],
            'line-opacity': ['interpolate', ['linear'], ['zoom'], 10.6, 0, 11.5, 0.78]
          }
        },
        // CHGIS 1820 高精河网：干流深海蓝岸边描边 + 亮晴蓝主干（Z10 起平滑淡出交给真实江面，避免粗折线斜切半岛山脊）
        {
          id: 'layer-chgis-rivers-casing',
          type: 'line',
          source: 'src-chgis-rivers',
          filter: ['>=', ['get', 'rank'], 3],
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': initTheme.riverCasing,
            'line-width': [
              'interpolate', ['linear'], ['zoom'],
              4, ['match', ['get', 'rank'], 5, 3.2, 4, 2.2, 1.4],
              8, ['match', ['get', 'rank'], 5, 7.2, 4, 5.2, 3.6],
              11, ['match', ['get', 'rank'], 5, 10.5, 4, 7.6, 5.2]
            ],
            'line-opacity': ['interpolate', ['linear'], ['zoom'], 9.8, 1, 11.2, 0]
          }
        },
        {
          id: 'layer-chgis-rivers-major',
          type: 'line',
          source: 'src-chgis-rivers',
          filter: ['>=', ['get', 'rank'], 3],
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': initTheme.river,
            'line-width': [
              'interpolate', ['linear'], ['zoom'],
              4, ['match', ['get', 'rank'], 5, 2.0, 4, 1.3, 0.8],
              8, ['match', ['get', 'rank'], 5, 5.0, 4, 3.4, 2.2],
              11, ['match', ['get', 'rank'], 5, 7.5, 4, 5.2, 3.4]
            ],
            'line-opacity': ['interpolate', ['linear'], ['zoom'], 9.8, 0.96, 11.2, 0]
          }
        },
        // 中小峡谷支流（拉近到 Z6.4 自动浮现，Z10.4 起平滑交接给近景实测水系）
        {
          id: 'layer-chgis-rivers-minor',
          type: 'line',
          source: 'src-chgis-rivers',
          minzoom: 6.4,
          filter: ['<', ['get', 'rank'], 3],
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': initTheme.river,
            'line-width': ['interpolate', ['linear'], ['zoom'], 6.4, 0.9, 9.5, 2.1],
            'line-opacity': ['interpolate', ['linear'], ['zoom'], 6.4, 0.55, 8.5, 0.88, 10.2, 0.88, 11.4, 0]
          }
        },
        // 近景江河中文水名（Z11 起标注真实蜿蜒江面如嘉陵江/渠江/涪江）
        {
          id: 'layer-hd-water-label',
          type: 'symbol',
          source: 'src-hd-water',
          'source-layer': 'waterway',
          minzoom: 11.0,
          filter: ['all', ['==', ['get', 'class'], 'river'], ['any', ['has', 'name:zh'], ['has', 'name']]],
          layout: {
            'symbol-placement': 'line',
            'symbol-spacing': 360,
            'text-field': ['coalesce', ['get', 'name:zh-Hans'], ['get', 'name:zh'], ['get', 'name']],
            'text-font': ['Open Sans Semibold'],
            'text-size': 12,
            'text-max-angle': 35
          },
          paint: {
            'text-color': '#bae6fd',
            'text-halo-color': 'rgba(7, 25, 42, 0.94)',
            'text-halo-width': 1.7
          }
        },
        // 沿河中文水名（黄河、渭水、汉水、长江、嘉陵江、丹江、汾河等）
        {
          id: 'layer-chgis-river-label',
          type: 'symbol',
          source: 'src-chgis-rivers',
          minzoom: 6.2,
          filter: ['all', ['>=', ['get', 'rank'], 3], ['has', 'name']],
          layout: {
            'symbol-placement': 'line',
            'symbol-spacing': 320,
            'text-field': ['get', 'name'],
            'text-font': ['Open Sans Semibold'],
            'text-size': ['interpolate', ['linear'], ['zoom'], 6.2, 10.5, 9, 12.5],
            'text-max-angle': 35
          },
          paint: {
            'text-color': '#bae6fd',
            'text-halo-color': 'rgba(7, 25, 42, 0.94)',
            'text-halo-width': 1.6,
            'text-opacity': ['interpolate', ['linear'], ['zoom'], 10.6, 1, 11.5, 0]
          }
        },
        // 古河道变迁与古大泽（默认关闭，开启后以金琥珀色粗带高亮古黄河五期改道，以青碧色区分古济水/古淮水/古云梦泽）
        {
          id: 'layer-lakes-fill',
          type: 'fill',
          source: 'src-lakes',
          layout: { visibility: 'none' },
          paint: {
            'fill-color': '#2dd4bf',
            'fill-opacity': 0.44,
            'fill-outline-color': '#0f766e'
          }
        },
        {
          id: 'layer-lakes-label',
          type: 'symbol',
          source: 'src-lakes',
          layout: {
            visibility: 'none',
            'text-field': ['get', 'displayName'],
            'text-font': ['Open Sans Semibold'],
            'text-size': ['interpolate', ['linear'], ['zoom'], 4.5, 10.5, 8, 12.5]
          },
          paint: {
            'text-color': '#99f6e4',
            'text-halo-color': 'rgba(4, 34, 38, 0.94)',
            'text-halo-width': 1.8
          }
        },
        {
          id: 'layer-rivers-casing',
          type: 'line',
          source: 'src-rivers',
          layout: { visibility: 'none', 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': ['case', ['==', ['get', 'isYellow'], true], 'rgba(42, 16, 2, 0.92)', 'rgba(4, 42, 46, 0.88)'],
            'line-width': [
              'interpolate', ['linear'], ['zoom'],
              4, ['case', ['==', ['get', 'isYellow'], true], 4.8, 3.2],
              9, ['case', ['==', ['get', 'isYellow'], true], 8.2, 5.4]
            ]
          }
        },
        {
          id: 'layer-rivers-line',
          type: 'line',
          source: 'src-rivers',
          layout: { visibility: 'none', 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': ['case', ['==', ['get', 'isYellow'], true], '#ff8c1a', '#2dd4bf'],
            'line-width': [
              'interpolate', ['linear'], ['zoom'],
              4, ['case', ['==', ['get', 'isYellow'], true], 2.8, 1.8],
              9, ['case', ['==', ['get', 'isYellow'], true], 5.2, 3.4]
            ],
            'line-opacity': 0.96
          }
        },
        {
          id: 'layer-rivers-label',
          type: 'symbol',
          source: 'src-rivers',
          minzoom: 4.5,
          layout: {
            visibility: 'none',
            'symbol-placement': 'line',
            'symbol-spacing': 280,
            'text-field': ['get', 'displayName'],
            'text-font': ['Open Sans Bold'],
            'text-size': ['interpolate', ['linear'], ['zoom'], 4.5, 11, 8.5, 13.5],
            'text-max-angle': 35
          },
          paint: {
            'text-color': ['case', ['==', ['get', 'isYellow'], true], '#fef08a', '#ccfbf1'],
            'text-halo-color': ['case', ['==', ['get', 'isYellow'], true], 'rgba(54, 22, 4, 0.96)', 'rgba(4, 34, 38, 0.95)'],
            'text-halo-width': 2.0
          }
        },
        // CHGIS 官方古代全国官道/驿路网（拉近至 Z6.2 清晰浮现穿山通谷路径）
        {
          id: 'layer-ming-routes-casing',
          type: 'line',
          source: 'src-ming-routes',
          minzoom: 6.2,
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': 'rgba(36, 20, 10, 0.78)',
            'line-width': ['interpolate', ['linear'], ['zoom'], 6.2, 2.2, 10, 4.0]
          }
        },
        {
          id: 'layer-ming-routes',
          type: 'line',
          source: 'src-ming-routes',
          minzoom: 6.2,
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': ['case', ['==', ['get', 'tier'], 1], '#fde68a', '#f5d0a9'],
            'line-width': ['interpolate', ['linear'], ['zoom'], 6.2, 1.1, 10, 2.2],
            'line-dasharray': [3, 2],
            'line-opacity': 0.86
          }
        },
        // 20 条核心军事山道 / 蜀道 / 秦岭古道 / 太行八陉（Z5.2 起清晰标示穿山咽喉）
        {
          id: 'layer-mtn-roads-casing',
          type: 'line',
          source: 'src-mtn-roads',
          minzoom: 5.0,
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': 'rgba(42, 18, 6, 0.88)',
            'line-width': ['interpolate', ['linear'], ['zoom'], 5, 3.2, 9, 5.8]
          }
        },
        {
          id: 'layer-mtn-roads',
          type: 'line',
          source: 'src-mtn-roads',
          minzoom: 5.0,
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': '#fbbf24',
            'line-width': ['interpolate', ['linear'], ['zoom'], 5, 1.8, 9, 3.2],
            'line-dasharray': [4, 2.2],
            'line-opacity': 0.96
          }
        },
        {
          id: 'layer-mtn-roads-label',
          type: 'symbol',
          source: 'src-mtn-roads',
          minzoom: 6.0,
          layout: {
            'symbol-placement': 'line',
            'symbol-spacing': 260,
            'text-field': ['get', 'name'],
            'text-font': ['Open Sans Bold'],
            'text-size': ['interpolate', ['linear'], ['zoom'], 6, 10.5, 9, 12.5],
            'text-max-angle': 35
          },
          paint: {
            'text-color': '#fef08a',
            'text-halo-color': 'rgba(38, 16, 6, 0.95)',
            'text-halo-width': 1.7
          }
        },
        // 长城 / 运河 / 驰道
        {
          id: 'layer-corridors-line',
          type: 'line',
          source: 'src-corridors',
          paint: {
            'line-color': [
              'match',
              ['get', 'kind'],
              'wall', '#f59e0b',
              'canal', '#22d3ee',
              'sea', '#60a5fa',
              '#e2c285'
            ],
            'line-width': ['interpolate', ['linear'], ['zoom'], 4, 1.5, 8, 2.6],
            'line-dasharray': [2, 1.5],
            'line-opacity': 0.88
          }
        },
        {
          id: 'layer-corridors-label',
          type: 'symbol',
          source: 'src-corridors',
          minzoom: 5.5,
          layout: {
            'symbol-placement': 'line',
            'symbol-spacing': 320,
            'text-field': ['coalesce', ['get', 'title'], ['get', 'name']],
            'text-font': ['Open Sans Semibold'],
            'text-size': ['interpolate', ['linear'], ['zoom'], 5.5, 10.5, 8.5, 12],
            'text-max-angle': 35
          },
          paint: {
            'text-color': ['match', ['get', 'kind'], 'canal', '#67e8f9', '#fde68a'],
            'text-halo-color': 'rgba(18, 12, 6, 0.94)',
            'text-halo-width': 1.6
          }
        },
        // 阵营势态控区（极淡半透底色，不遮挡 3D 山川）与阵营防线分界（锯齿/双轨防线，攻破后自动淡化虚化）
        {
          id: 'layer-custom-zones-fill',
          type: 'fill',
          source: 'src-custom-zones',
          paint: {
            'fill-color': ['coalesce', ['get', 'color'], '#38bdf8'],
            'fill-opacity': 0.13
          }
        },
        {
          id: 'layer-custom-zones-line',
          type: 'line',
          source: 'src-custom-zones',
          paint: {
            'line-color': ['coalesce', ['get', 'color'], '#38bdf8'],
            'line-width': 1.4,
            'line-dasharray': [3, 3],
            'line-opacity': 0.45
          }
        },
        {
          id: 'layer-custom-frontlines-casing',
          type: 'line',
          source: 'src-custom-frontlines',
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': 'rgba(8, 12, 18, 0.88)',
            'line-width': ['interpolate', ['linear'], ['zoom'], 4, 6.5, 9, 9.5],
            'line-opacity': ['case', ['==', ['get', 'breached'], 1], 0.32, 0.85]
          }
        },
        {
          id: 'layer-custom-frontlines',
          type: 'line',
          source: 'src-custom-frontlines',
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': ['coalesce', ['get', 'color'], '#38bdf8'],
            'line-width': ['interpolate', ['linear'], ['zoom'], 4, 3.2, 9, 4.8],
            'line-dasharray': [2.2, 1.4],
            'line-opacity': ['case', ['==', ['get', 'breached'], 1], 0.36, 0.94]
          }
        },
        {
          id: 'layer-custom-frontlines-label',
          type: 'symbol',
          source: 'src-custom-frontlines',
          layout: {
            'symbol-placement': 'line-center',
            'text-field': ['get', 'name'],
            'text-font': ['Open Sans Bold'],
            'text-size': ['interpolate', ['linear'], ['zoom'], 4, 11, 8, 13],
            'text-offset': [0, -1.1],
            'text-allow-overlap': true
          },
          paint: {
            'text-color': '#e0f2fe',
            'text-halo-color': 'rgba(8, 14, 24, 0.95)',
            'text-halo-width': 2.0,
            'text-opacity': ['case', ['==', ['get', 'breached'], 1], 0.55, 0.96]
          }
        },
        // 可选自定义动态行军路线（仿傅乐成《中国通史》战史图谱：弧形预告轨 + 实线主攻 / 虚线奇袭 / 点线佯攻撤退 + 沿途与前端大箭头）
        {
          id: 'layer-custom-routes-ghost',
          type: 'line',
          source: 'src-custom-routes-ghost',
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': ['coalesce', ['get', 'color'], '#ef4444'],
            'line-width': 2.0,
            'line-dasharray': [2.2, 2.8],
            'line-opacity': 0.28
          }
        },
        // 活跃行军路线高亮外缘（无 line-blur 零模糊开销，既突出当前焦点又保证 3D 地形高帧率）
        {
          id: 'layer-custom-routes-glow',
          type: 'line',
          source: 'src-custom-routes',
          filter: ['==', ['get', 'active'], 1],
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': ['coalesce', ['get', 'color'], '#ef4444'],
            'line-width': [
              'interpolate', ['linear'], ['zoom'],
              4, ['match', ['get', 'lineStyle'], 'solid', 9.2, 'dashed', 7.4, 5.8],
              9, ['match', ['get', 'lineStyle'], 'solid', 13.0, 'dashed', 10.5, 8.2]
            ],
            'line-opacity': 0.24
          }
        },
        {
          id: 'layer-custom-routes-casing',
          type: 'line',
          source: 'src-custom-routes',
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': 'rgba(10, 12, 16, 0.88)',
            'line-width': [
              'interpolate', ['linear'], ['zoom'],
              4, ['match', ['get', 'lineStyle'], 'solid', 6.8, 'dashed', 5.4, 4.2],
              9, ['match', ['get', 'lineStyle'], 'solid', 10.0, 'dashed', 8.0, 6.2]
            ],
            'line-opacity': ['case', ['==', ['get', 'active'], 1], 0.92, 0.36]
          }
        },
        {
          id: 'layer-custom-routes',
          type: 'line',
          source: 'src-custom-routes',
          filter: ['==', ['get', 'lineStyle'], 'solid'],
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': ['coalesce', ['get', 'color'], '#ef4444'],
            'line-width': [
              'interpolate', ['linear'], ['zoom'],
              4, ['case', ['==', ['get', 'active'], 1], 4.2, 2.8],
              9, ['case', ['==', ['get', 'active'], 1], 6.2, 4.2]
            ],
            'line-opacity': ['case', ['==', ['get', 'active'], 1], 0.98, 0.44]
          }
        },
        {
          id: 'layer-custom-routes-dashed',
          type: 'line',
          source: 'src-custom-routes',
          filter: ['==', ['get', 'lineStyle'], 'dashed'],
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': ['coalesce', ['get', 'color'], '#f59e0b'],
            'line-width': [
              'interpolate', ['linear'], ['zoom'],
              4, ['case', ['==', ['get', 'active'], 1], 3.4, 2.4],
              9, ['case', ['==', ['get', 'active'], 1], 5.0, 3.5]
            ],
            'line-dasharray': [2.8, 1.8],
            'line-opacity': ['case', ['==', ['get', 'active'], 1], 0.96, 0.42]
          }
        },
        {
          id: 'layer-custom-routes-dotted',
          type: 'line',
          source: 'src-custom-routes',
          filter: ['==', ['get', 'lineStyle'], 'dotted'],
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': ['coalesce', ['get', 'color'], '#94a3b8'],
            'line-width': ['interpolate', ['linear'], ['zoom'], 4, 2.5, 9, 3.8],
            'line-dasharray': [1.3, 2.2],
            'line-opacity': ['case', ['==', ['get', 'active'], 1], 0.86, 0.36]
          }
        },
        {
          id: 'layer-custom-arrows',
          type: 'symbol',
          source: 'src-custom-arrows',
          layout: {
            'icon-image': 'march-arrow',
            'icon-size': [
              'interpolate', ['linear'], ['zoom'],
              4, ['case', ['==', ['get', 'isHead'], 1], 0.78, 0.46],
              9, ['case', ['==', ['get', 'isHead'], 1], 1.1, 0.66]
            ],
            'icon-rotate': ['get', 'bearing'],
            'icon-rotation-alignment': 'map',
            'icon-allow-overlap': true,
            'icon-ignore-placement': true
          },
          paint: {
            'icon-color': ['coalesce', ['get', 'color'], '#ef4444'],
            'icon-halo-color': '#0a0e14',
            'icon-halo-width': 1.8,
            'icon-opacity': ['case', ['==', ['get', 'active'], 1], 0.98, 0.48]
          }
        },
        // 古代行军测距尺线段与节点
        {
          id: 'layer-measure-line',
          type: 'line',
          source: 'src-measure-line',
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': '#fde047',
            'line-width': 3.0,
            'line-dasharray': [2, 1.5]
          }
        },
        {
          id: 'layer-measure-pts',
          type: 'circle',
          source: 'src-measure-pts',
          paint: {
            'circle-radius': 4.5,
            'circle-color': '#d94336',
            'circle-stroke-color': '#fef08a',
            'circle-stroke-width': 1.8
          }
        },
        // 春秋细部名邑/王室采邑/关津（第4级渐进层：Z6.2+ 浮现圆点，Z6.4+ 展开地名，保证远看清爽、放大如精装图集）
        {
          id: 'layer-chunqiu-minor-dot',
          type: 'circle',
          source: 'src-chunqiu-minor',
          minzoom: 6.2,
          paint: {
            'circle-radius': ['interpolate', ['linear'], ['zoom'], 6.2, 2.0, 9, 3.0],
            'circle-color': '#f5e6d3',
            'circle-stroke-color': '#0a0e14',
            'circle-stroke-width': 0.9,
            'circle-opacity': 0.88
          }
        },
        {
          id: 'layer-chunqiu-minor-label',
          type: 'symbol',
          source: 'src-chunqiu-minor',
          minzoom: 6.4,
          layout: {
            'symbol-sort-key': 5,
            'text-field': ['get', 'short'],
            'text-font': ['Open Sans Regular'],
            'text-size': ['interpolate', ['linear'], ['zoom'], 6.4, 9.8, 9, 11.2],
            'text-offset': [0, 0.65],
            'text-anchor': 'top',
            'text-padding': 2
          },
          paint: {
            'text-color': '#f3e8d8',
            'text-halo-color': 'rgba(8, 12, 18, 0.92)',
            'text-halo-width': 1.4
          }
        },
        // 春秋边疆与山间戎狄夷蛮古族标注（淡古铜字，Z4.0 起浮现、Z7.6 自动淡出不挡小邑）
        {
          id: 'layer-chunqiu-tribes',
          type: 'symbol',
          source: 'src-chunqiu-tribes',
          minzoom: 4.0,
          layout: {
            'symbol-sort-key': 6,
            'text-field': ['get', 'name'],
            'text-font': ['Open Sans Semibold'],
            'text-size': ['interpolate', ['linear'], ['zoom'], 4.2, 11, 6.5, 13],
            'text-letter-spacing': 0.22
          },
          paint: {
            'text-color': '#d6b888',
            'text-halo-color': 'rgba(18, 14, 10, 0.9)',
            'text-halo-width': 1.8,
            'text-opacity': ['interpolate', ['linear'], ['zoom'], 6.6, 0.86, 7.6, 0.0]
          }
        },
        // CHGIS V6 历代府/郡/州/卫/县 + 春秋第3级诸侯与经典战地（按级别分色标注：府郡天蓝 · 州军青碧 · 春秋诸侯明金 · 战地/卫所金橙 · 县邑柔白）
        {
          id: 'layer-chgis-dot',
          type: 'circle',
          source: 'src-chgis',
          minzoom: 5.0,
          paint: {
            'circle-radius': [
              'match',
              ['get', 'type'],
              ['府', '郡', '京'], 3.8,
              '诸侯', 3.4,
              ['州', '军', '直隶州'], 3.2,
              '战地', 3.0,
              ['卫', '都司', '千户所'], 2.8,
              2.4
            ],
            'circle-color': [
              'match',
              ['get', 'type'],
              ['府', '郡', '京'], '#38bdf8',
              '诸侯', '#fbbf24',
              ['州', '军', '直隶州'], '#34d399',
              ['卫', '都司', '千户所', '战地'], '#fb923c',
              '#fce7f3'
            ],
            'circle-stroke-color': '#0a0e14',
            'circle-stroke-width': 1.0,
            'circle-opacity': 0.92
          }
        },
        {
          id: 'layer-chgis-label',
          type: 'symbol',
          source: 'src-chgis',
          minzoom: 5.5,
          layout: {
            'symbol-sort-key': [
              'match',
              ['get', 'type'],
              ['府', '郡', '京'], 1,
              ['州', '军', '直隶州', '诸侯'], 2,
              ['卫', '都司', '千户所', '战地'], 3,
              4
            ],
            'text-field': ['case', ['in', ['get', 'type'], ['literal', ['府', '郡', '州', '卫']]], ['get', 'name'], ['get', 'short']],
            'text-font': ['Open Sans Semibold'],
            'text-size': [
              'match',
              ['get', 'type'],
              ['府', '郡', '京'], 12.5,
              ['州', '军', '直隶州', '诸侯'], 11.5,
              '战地', 10.8,
              10.5
            ],
            'text-offset': [0, 0.72],
            'text-anchor': 'top',
            'text-padding': 2
          },
          paint: {
            'text-color': [
              'match',
              ['get', 'type'],
              ['府', '郡', '京'], '#7dd3fc',
              '诸侯', '#fde68a',
              ['州', '军', '直隶州'], '#6ee7b7',
              ['卫', '都司', '千户所', '战地'], '#fdba74',
              '#fce7f3'
            ],
            'text-halo-color': 'rgba(8, 12, 18, 0.94)',
            'text-halo-width': 1.5
          }
        },
        // 政权大字名称（置于历代大城层之前，确保国都图标优先显示不被国名撞没；春秋大字放大至 Z7.4 自动淡出）
        {
          id: 'layer-polity-label',
          type: 'symbol',
          source: 'src-polity-labels',
          layout: {
            'text-field': ['get', 'title'],
            'text-font': ['Open Sans Bold'],
            'text-size': ['interpolate', ['linear'], ['zoom'], 4, 14, 7, 18],
            'text-letter-spacing': 0.18
          },
          paint: {
            'text-color': '#f8f2e4',
            'text-halo-color': 'rgba(8, 12, 18, 0.94)',
            'text-halo-width': 2.2,
            'text-opacity': [
              'interpolate', ['linear'], ['zoom'],
              6.2, ['case', ['==', ['get', 'role'], 'chunqiu_sphere'], 0.92, 1.0],
              7.4, ['case', ['==', ['get', 'role'], 'chunqiu_sphere'], 0.0, 1.0]
            ]
          }
        },
        // 历代大城与都城（仿 MapStage 古风城垣垛口图标 + 拉近显示古今对照名；排在政权大字之后以保证都城优先显示）
        {
          id: 'layer-settlement-label',
          type: 'symbol',
          source: 'src-settlements',
          minzoom: 3.5,
          layout: {
            'symbol-sort-key': ['get', 'sortKey'],
            'icon-image': ['case', ['==', ['get', 'capital'], true], 'capital-icon', 'city-icon'],
            'icon-size': [
              'interpolate', ['linear'], ['zoom'],
              4, ['case', ['==', ['get', 'capital'], true], 0.62, 0.42],
              8, ['case', ['==', ['get', 'capital'], true], 0.88, 0.65]
            ],
            'icon-allow-overlap': false,
            'text-field': [
              'step', ['zoom'],
              ['get', 'ancient'],
              7.5,
              [
                'case',
                ['all', ['has', 'modern'], ['!=', ['get', 'modern'], ''], ['!=', ['get', 'modern'], ['get', 'ancient']]],
                ['concat', ['get', 'ancient'], '(', ['get', 'modern'], ')'],
                ['get', 'ancient']
              ]
            ],
            'text-font': ['Open Sans Semibold'],
            'text-size': ['case', ['==', ['get', 'capital'], true], 13.5, 11.5],
            'text-offset': [0, 1.05],
            'text-anchor': 'top',
            'text-padding': 2
          },
          paint: {
            'text-color': ['case', ['==', ['get', 'capital'], true], '#fde68a', '#ffffff'],
            'text-halo-color': 'rgba(8, 12, 18, 0.94)',
            'text-halo-width': 1.6
          }
        },
        // 郡 / 州 / 府名称（首屏 5.5 级即可见）
        {
          id: 'layer-prefecture-label',
          type: 'symbol',
          source: 'src-prefecture-labels',
          minzoom: 5.0,
          layout: {
            'text-field': ['get', 'title'],
            'text-font': ['Open Sans Regular'],
            'text-size': 11,
            'text-padding': 3
          },
          paint: {
            'text-color': 'rgba(226, 194, 133, 0.82)',
            'text-halo-color': 'rgba(8, 12, 18, 0.88)',
            'text-halo-width': 1.3
          }
        },
        // 古战场与历史名胜（放大至 Z7.0 自动浮现，不遮挡低倍画面）
        {
          id: 'layer-site-dot',
          type: 'circle',
          source: 'src-sites',
          minzoom: 7.0,
          paint: {
            'circle-radius': 2.6,
            'circle-color': '#f59e0b',
            'circle-stroke-color': '#0a0e14',
            'circle-stroke-width': 1.0
          }
        },
        {
          id: 'layer-site-label',
          type: 'symbol',
          source: 'src-sites',
          minzoom: 7.2,
          layout: {
            'symbol-sort-key': 4,
            'text-field': ['get', 'name'],
            'text-font': ['Open Sans Regular'],
            'text-size': 10.5,
            'text-offset': [0, 0.75],
            'text-anchor': 'top',
            'text-padding': 2
          },
          paint: {
            'text-color': '#fde68a',
            'text-halo-color': 'rgba(8, 12, 18, 0.9)',
            'text-halo-width': 1.3
          }
        },
        // 历代战略雄关（最高显示优先级，Z5.2 起自动浮现且绝不被政权大字或县名吞掉）
        {
          id: 'layer-pass-symbol',
          type: 'symbol',
          source: 'src-passes',
          minzoom: 5.2,
          layout: {
            'symbol-sort-key': 0,
            'icon-image': 'pass-icon',
            'icon-size': ['interpolate', ['linear'], ['zoom'], 5.2, 0.62, 9, 0.9],
            'icon-allow-overlap': true,
            'text-field': ['get', 'name'],
            'text-font': ['Open Sans Bold'],
            'text-size': ['interpolate', ['linear'], ['zoom'], 5.2, 11.5, 8.5, 13.5],
            'text-offset': [0, 1.05],
            'text-anchor': 'top',
            'text-allow-overlap': true,
            'text-padding': 2
          },
          paint: {
            'text-color': '#fff1cc',
            'text-halo-color': 'rgba(138, 28, 20, 0.95)',
            'text-halo-width': 1.9
          }
        },
        // 用户手绘 3D 地理画笔（贴合地形表面，旋转缩放永不飘移）
        {
          id: 'layer-draw-casing',
          type: 'line',
          source: 'src-draw-lines',
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': 'rgba(8, 12, 18, 0.72)',
            'line-width': ['+', ['coalesce', ['get', 'width'], 4], 2.4]
          }
        },
        {
          id: 'layer-draw-solid',
          type: 'line',
          source: 'src-draw-lines',
          filter: ['!=', ['get', 'dashed'], true],
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': ['coalesce', ['get', 'color'], '#ef4444'],
            'line-width': ['coalesce', ['get', 'width'], 4],
            'line-opacity': 0.94
          }
        },
        {
          id: 'layer-draw-dashed',
          type: 'line',
          source: 'src-draw-lines',
          filter: ['==', ['get', 'dashed'], true],
          layout: { 'line-join': 'round', 'line-cap': 'butt' },
          paint: {
            'line-color': ['coalesce', ['get', 'color'], '#ef4444'],
            'line-width': ['coalesce', ['get', 'width'], 4],
            'line-dasharray': [2.2, 1.4],
            'line-opacity': 0.94
          }
        },
        {
          id: 'layer-draw-arrows',
          type: 'symbol',
          source: 'src-draw-arrows',
          layout: {
            'icon-image': 'march-arrow',
            'icon-size': ['coalesce', ['get', 'size'], 0.78],
            'icon-rotate': ['coalesce', ['get', 'bearing'], 0],
            'icon-rotation-alignment': 'map',
            'icon-pitch-alignment': 'map',
            'icon-allow-overlap': true,
            'icon-ignore-placement': true
          },
          paint: {
            'icon-color': ['coalesce', ['get', 'color'], '#ef4444'],
            'icon-halo-color': '#0a0e14',
            'icon-halo-width': 1.8
          }
        }
      ]
    }
  });

  state.map = map;

  // 地形 DEM 自动容错：若 Mapterhorn (Cloudflare R2) 网络超时或多次加载失败，自动无缝回退至 AWS Terrarium，避免黑屏
  let mapterhornErrCount = 0;
  let demFallbackDone = false;
  map.on('error', (ev) => {
    const msg = String((ev && ev.error && ev.error.message) || '');
    const srcId = ev && ev.sourceId;
    if (!demFallbackDone && (srcId === 'terrain-dem' || msg.includes('mapterhorn'))) {
      mapterhornErrCount += 1;
      if (mapterhornErrCount >= 4) {
        demFallbackDone = true;
        try {
          const src = map.getSource('terrain-dem');
          if (src && typeof src.setTiles === 'function') {
            src.setTiles(TERRARIUM_FALLBACK_URLS);
            showToast('主地形源连接较慢，已自动切换至备用地形源', 3200);
          }
        } catch (err) {
          console.warn('DEM 备用源切换失败:', err);
        }
      }
    }
  });

  map.on('load', async () => {
    map.addImage('pass-icon', createPassIconData());
    map.addImage('capital-icon', createCityIconData(true));
    map.addImage('city-icon', createCityIconData(false));
    map.addImage('march-arrow', createMarchArrowSdfData(), { sdf: true });
    setupContoursLayer(map);
    map.setPadding(getCameraPadding());
    await bootstrapAtlasData();
  });

  // 运动期 LOD + 260ms 滚轮防抖冷却：连续滚轮缩放/拖拽期间只隐藏一次细节图层、停稳后再恢复并续播动画，彻底消除缩放卡顿
  let moveEndTimer = null;
  const enterMoveState = () => {
    if (moveEndTimer) {
      clearTimeout(moveEndTimer);
      moveEndTimer = null;
    }
    if (state.isMoving) return;
    state.isMoving = true;
    if (map.getLayer('layer-chgis-rivers-minor')) map.setLayoutProperty('layer-chgis-rivers-minor', 'visibility', 'none');
    if (map.getLayer('layer-contours')) map.setLayoutProperty('layer-contours', 'visibility', 'none');
  };
  map.on('movestart', enterMoveState);
  map.on('zoomstart', enterMoveState);

  map.on('moveend', () => {
    document.getElementById('cameraStatus').textContent =
      `Z${map.getZoom().toFixed(1)} · 倾角 ${Math.round(map.getPitch())}°`;
    document.getElementById('toggle3DBtn').classList.toggle('active', map.getPitch() > 5);
    if (moveEndTimer) clearTimeout(moveEndTimer);
    moveEndTimer = setTimeout(() => {
      moveEndTimer = null;
      state.isMoving = false;
      if (map.getLayer('layer-chgis-rivers-minor') && document.getElementById('toggleHydro').checked) {
        map.setLayoutProperty('layer-chgis-rivers-minor', 'visibility', 'visible');
      }
      if (map.getLayer('layer-contours') && document.getElementById('toggleContours').checked) {
        map.setLayoutProperty('layer-contours', 'visibility', 'visible');
      }
    }, 260);
  });

  // 3D 地理画笔绘制事件（仅拦截左键；右键旋转与滚轮缩放照常使用）
  map.on('mousedown', (e) => {
    if (!state.draw.active || !e.originalEvent || e.originalEvent.button !== 0) return;
    e.originalEvent.preventDefault();
    state.draw.drawing = true;
    state.draw.lastScreenPt = { x: e.point.x, y: e.point.y };
    state.draw.currentStroke = {
      color: state.draw.color,
      width: state.draw.width,
      dashed: state.draw.dashed,
      arrow: state.draw.tool === 'arrow',
      coords: [[e.lngLat.lng, e.lngLat.lat]]
    };
  });

  map.on('mousemove', (e) => {
    if (!state.draw.active || !state.draw.drawing || !state.draw.currentStroke) return;
    const prev = state.draw.lastScreenPt;
    if (prev && Math.hypot(e.point.x - prev.x, e.point.y - prev.y) < 4) return;
    state.draw.lastScreenPt = { x: e.point.x, y: e.point.y };
    state.draw.currentStroke.coords.push([e.lngLat.lng, e.lngLat.lat]);
    scheduleDrawRefresh();
  });

  window.addEventListener('mouseup', () => {
    if (state.draw.drawing) finishCurrentStroke();
  });

  // 点击查看雄关 / 古迹 / CHGIS 古县 / 城邑 / 廊道 / 政区详情（画笔/测距模式优先）
  map.on('click', (e) => {
    if (state.draw.active) return;
    if (state.measure.active) {
      state.measure.pts.push([e.lngLat.lng, e.lngLat.lat]);
      updateMeasureDisplay();
      return;
    }

    const passHits = map.queryRenderedFeatures(e.point, { layers: ['layer-pass-symbol'] });
    if (passHits.length) {
      const f = passHits[0];
      const p = f.properties;
      const [lon, lat] = f.geometry.coordinates;
      showDetailCard({
        title: p.name,
        badge: '战略雄关',
        sub: [p.modern ? `今 ${p.modern}` : '', p.range || ''].filter(Boolean).join(' · '),
        lon,
        lat,
        note: p.note || '古代军事要隘'
      });
      return;
    }

    const siteHits = map.queryRenderedFeatures(e.point, { layers: ['layer-site-dot', 'layer-site-label'] });
    if (siteHits.length) {
      const f = siteHits[0];
      const p = f.properties;
      const [lon, lat] = f.geometry.coordinates;
      showDetailCard({
        title: p.name,
        badge: '历史地标',
        sub: p.modern ? `今 ${p.modern}` : '',
        lon,
        lat,
        note: p.note || '古战场/历史名胜'
      });
      return;
    }

    const chgisHits = map.queryRenderedFeatures(e.point, {
      layers: ['layer-chgis-dot', 'layer-chgis-label', 'layer-chunqiu-minor-dot', 'layer-chunqiu-minor-label']
    });
    if (chgisHits.length) {
      const f = chgisHits[0];
      const p = f.properties;
      const [lon, lat] = f.geometry.coordinates;
      if (p.source === 'chunqiu') {
        const badgeMap = { 诸侯: '春秋诸侯国', 战地: '春秋会盟·战地', 城邑: '春秋名邑' };
        showDetailCard({
          title: p.name,
          badge: badgeMap[p.type] || '春秋城邑',
          sub: [p.modern ? `今 ${p.modern}` : '', p.plate || ''].filter(Boolean).join(' · '),
          lon,
          lat,
          note: `存续：${formatYear(p.beg)} – ${formatYear(p.end)}${p.change ? ' · ' + p.change : ''}`
        });
      } else {
        const lvl = p.level === 0 ? 'CHGIS 府州郡治' : 'CHGIS 县治';
        showDetailCard({
          title: p.name,
          badge: lvl,
          sub: p.modern ? `今 ${p.modern}` : '',
          lon,
          lat,
          note: `存续年代：${formatYear(p.beg)} – ${formatYear(p.end)}${p.change ? ' · 建置沿革：' + p.change : ''}`
        });
      }
      return;
    }

    const settleHits = map.queryRenderedFeatures(e.point, { layers: ['layer-settlement-label'] });
    if (settleHits.length) {
      const f = settleHits[0];
      const p = f.properties;
      const [lon, lat] = f.geometry.coordinates;
      showDetailCard({
        title: p.ancient,
        badge: p.capital ? '都城' : '历代城邑',
        sub: p.modern ? `今 ${p.modern}` : '',
        lon,
        lat,
        note: p.remark || `${state.currentDynasty ? state.currentDynasty.title : ''} 时期城邑`
      });
      return;
    }

    const roadHits = map.queryRenderedFeatures(e.point, { layers: ['layer-mtn-roads', 'layer-mtn-roads-label'] });
    if (roadHits.length) {
      const p = roadHits[0].properties;
      showDetailCard({
        title: p.name || '古代军事山道',
        badge: '军事古道',
        sub: p.group || '',
        lon: e.lngLat.lng,
        lat: e.lngLat.lat,
        note: p.note || ''
      });
      return;
    }

    const tribeHits = map.queryRenderedFeatures(e.point, { layers: ['layer-chunqiu-tribes'] });
    if (tribeHits.length) {
      const p = tribeHits[0].properties;
      showDetailCard({
        title: (p.name || '春秋古族').replace(/\s+/g, ''),
        badge: '春秋戎狄夷蛮',
        sub: [p.plate || '', p.from !== undefined ? `${formatYear(p.from)} – ${formatYear(p.to)}` : ''].filter(Boolean).join(' · '),
        lon: e.lngLat.lng,
        lat: e.lngLat.lat,
        note: p.remark || ''
      });
      return;
    }

    const corrHits = map.queryRenderedFeatures(e.point, { layers: ['layer-corridors-line', 'layer-corridors-label'] });
    if (corrHits.length) {
      const p = corrHits[0].properties;
      showDetailCard({
        title: p.title || p.name || '历史工程/通道',
        badge: p.kind === 'wall' ? '长城' : p.kind === 'canal' ? '运河' : '交通廊道',
        sub: p.from !== undefined ? `${formatYear(p.from)} – ${formatYear(p.to)}` : '',
        lon: e.lngLat.lng,
        lat: e.lngLat.lat,
        note: p.summary || ''
      });
      return;
    }

    const polHits = map.queryRenderedFeatures(e.point, { layers: ['layer-polity-fill'] });
    if (polHits.length) {
      const p = polHits[0].properties;
      showDetailCard({
        title: p.title || '历史政权',
        badge: formatYear(state.currentYear),
        sub: state.currentDynasty ? `朝代：${state.currentDynasty.title}` : '',
        lon: e.lngLat.lng,
        lat: e.lngLat.lat,
        note: p.role === 'chunqiu_sphere'
          ? '春秋点状分封势力范围示意（非实测线性国界）；细部城邑可点击城点或右上角「谭」对照谭图第1册。'
          : '点击任意城邑红点/白点可查看古今地名与建置说明。'
      });
    }
  });

  ['layer-pass-symbol', 'layer-site-dot', 'layer-site-label', 'layer-chgis-dot', 'layer-chgis-label', 'layer-chunqiu-minor-dot', 'layer-chunqiu-minor-label', 'layer-chunqiu-tribes', 'layer-settlement-label', 'layer-mtn-roads', 'layer-mtn-roads-label', 'layer-corridors-line', 'layer-corridors-label'].forEach((lid) => {
    map.on('mouseenter', lid, () => {
      if (!state.draw.active && !state.measure.active) map.getCanvas().style.cursor = 'pointer';
    });
    map.on('mouseleave', lid, () => {
      map.getCanvas().style.cursor = state.draw.active || state.measure.active ? 'crosshair' : '';
    });
  });
}

// =========================================================================
// 初始化加载历史图层（全链路容错：无江山/CHGIS/谭图/EPUB 时自动切换轻量 3D 体验模式）
// =========================================================================
function exportMapSnapshotPng() {
  if (!state.map) return;
  showToast('正在生成高清复盘截图...', 1600);
  state.map.once('render', () => {
    try {
      const srcCanvas = state.map.getCanvas();
      const w = srcCanvas.width;
      const h = srcCanvas.height;
      const out = document.createElement('canvas');
      out.width = w;
      out.height = h;
      const ctx = out.getContext('2d');
      ctx.drawImage(srcCanvas, 0, 0);
      // 底部叠加精炼史地纪年水印条
      const title = document.getElementById('bannerTitle')?.textContent || '左图右史 3D 沙盘';
      const yrText = formatYear(state.currentYear);
      const barH = Math.max(36, Math.round(h * 0.042));
      ctx.fillStyle = 'rgba(10, 14, 20, 0.78)';
      ctx.fillRect(0, h - barH, w, barH);
      ctx.fillStyle = '#e2c285';
      ctx.font = `600 ${Math.max(13, Math.round(barH * 0.44))}px "Microsoft YaHei", sans-serif`;
      ctx.textBaseline = 'middle';
      ctx.fillText(`左图右史 · ${yrText} · ${title}`, 16, h - barH / 2);

      const url = out.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `zuotu_youshi_${state.currentYear}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      showToast(`已导出高清 PNG（${w}×${h}）`, 2400);
    } catch (err) {
      showToast(`截图导出受限：${err.message}`, 3000);
    }
  });
  state.map.triggerRepaint();
}

function exportCurrentCampaignJson() {
  const payload = state.march.currentPayload;
  if (!payload) {
    showToast('当前没有可导出的推演');
    return;
  }
  const safeName = String(payload.title || 'campaign').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 36);
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast(`已导出 ${safeName}.json`);
}

function renderGalleryList() {
  const listEl = document.getElementById('galleryList');
  if (!listEl) return;
  const era = state.galleryEra || '全部';
  const items = era === '全部' ? state.catalogItems : state.catalogItems.filter((x) => x.era === era);

  if (!items.length) {
    listEl.innerHTML = '<div class="gallery-empty">暂无该时期条目</div>';
    return;
  }

  listEl.innerHTML = items
    .map((it) => {
      const isAct = state.march.activeDemoId === it.id;
      const badgeCls = it.mode === 'story' ? 'gallery-badge is-story' : 'gallery-badge';
      const badgeTxt = it.mode === 'story' ? '纪行' : it.book || '战史';
      return `
        <div class="gallery-card${isAct ? ' active' : ''}" data-id="${it.id}">
          <div class="gallery-card-main">
            <div class="gallery-card-title">${it.title}</div>
            <div class="gallery-card-sub">${it.sub || ''}</div>
          </div>
          <span class="${badgeCls}">${badgeTxt}</span>
        </div>`;
    })
    .join('');

  listEl.querySelectorAll('.gallery-card').forEach((card) => {
    card.addEventListener('click', () => loadDemoCampaign(card.dataset.id));
  });
}

async function initCampaignGallery() {
  try {
    const resp = await fetch(CATALOG_URL);
    if (resp.ok) {
      const data = await resp.json();
      if (data && Array.isArray(data.items)) {
        state.catalogItems = data.items;
        for (const it of data.items) {
          if (it.id && it.file) DEMO_CAMPAIGNS[it.id] = it.file;
        }
      }
    }
  } catch (_) {
    // 兜底保留内置 DEMO_CAMPAIGNS
  }
  renderGalleryList();
}

async function loadDemoCampaign(demoKey) {
  const url = DEMO_CAMPAIGNS[demoKey];
  if (!url) return;
  try {
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const parsed = await resp.json();
    await applyCustomJson(parsed);
    state.march.activeDemoId = demoKey;
    renderGalleryList();
    showToast(`已载入：${parsed.title || demoKey}`);
  } catch (err) {
    showToast(`示例加载失败：${err.message}`, 3500);
  }
}

async function bootstrapAtlasData() {
  showLoading(true, '加载 3D 山川与历史图层...');
  try {
    const safeFetch = (u) => fetch(u).catch(() => null);
    const [idxResp, rivResp, lakeResp, corrResp, setResp, chgisResp, lmResp, cRivResp, cLakeResp, mingRtResp, mtnRdResp, cqResp, pqEarlyResp] = await Promise.all([
      safeFetch(`${GEOJSON_BASE}/index.json`),
      safeFetch(`${GEOJSON_BASE}/modern/rivers.geojson`),
      safeFetch(`${GEOJSON_BASE}/modern/lakes.geojson`),
      safeFetch(`${GEOJSON_BASE}/corridors.geojson`),
      safeFetch(`${GEOJSON_BASE}/settlements.geojson`),
      safeFetch(CHGIS_JSON_URL),
      safeFetch(LANDMARKS_URL),
      safeFetch(CHGIS_RIVERS_URL),
      safeFetch(CHGIS_LAKES_URL),
      safeFetch(MING_ROUTES_URL),
      safeFetch(MOUNTAIN_ROADS_URL),
      safeFetch(CHUNQIU_ATLAS_URL),
      safeFetch(PREQIN_EARLY_URL)
    ]);

    const hasJiangshan = Boolean(idxResp && idxResp.ok);
    if (hasJiangshan) {
      state.indexData = await idxResp.json();
      if (rivResp && rivResp.ok) state.rawRivers = await rivResp.json();
      if (lakeResp && lakeResp.ok) state.rawLakes = await lakeResp.json();
      if (corrResp && corrResp.ok) state.rawCorridors = await corrResp.json();
      if (setResp && setResp.ok) state.rawSettlements = await setResp.json();
    }
    if (cqResp && cqResp.ok) {
      state.chunqiuData = await cqResp.json();
    }
    if (pqEarlyResp && pqEarlyResp.ok) {
      state.preqinEarlyData = await pqEarlyResp.json();
    }
    let hasTeaHorse = false;
    if (chgisResp && chgisResp.ok) {
      const chgisData = await chgisResp.json();
      state.chgisRows = chgisData.rows || [];
      hasTeaHorse = Boolean(chgisData.has_teahorse);
    }
    if (lmResp && lmResp.ok) {
      state.rawLandmarks = await lmResp.json();
    } else {
      // 零配置/在线 Demo 兜底：直接用内置精校雄关与古战场词典渲染红金菱形雄关
      state.rawLandmarks = {
        type: 'FeatureCollection',
        features: STRATEGIC_PLACES.map((p) => ({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [p.lon, p.lat] },
          properties: {
            kind: 'pass',
            name: p.name,
            aliases: (p.aliases || []).join(' / '),
            modern: p.modern || '',
            range: '',
            note: p.note || '',
            appear: -403,
            vanish: 2026,
            calibrated: true
          }
        }))
      };
    }

    let hasChgisRivers = false;
    if (cRivResp && cRivResp.ok) {
      state.map.getSource('src-chgis-rivers').setData(await cRivResp.json());
      hasChgisRivers = true;
    }
    if (cLakeResp && cLakeResp.ok) {
      state.map.getSource('src-chgis-lakes').setData(await cLakeResp.json());
    }
    if (!hasChgisRivers && state.map) {
      // 轻量模式无本地 CHGIS 1820 水系时，提前在宏观层级开启 OpenFreeMap 自然江河，保证全国水系清晰可见
      if (state.map.getLayer('layer-hd-water-fill')) {
        state.map.setLayerZoomRange('layer-hd-water-fill', 5.0, 24);
        state.map.setPaintProperty('layer-hd-water-fill', 'fill-opacity', ['interpolate', ['linear'], ['zoom'], 5.0, 0.55, 8.5, 0.88]);
      }
      if (state.map.getLayer('layer-hd-waterway')) {
        state.map.setLayerZoomRange('layer-hd-waterway', 5.2, 24);
        state.map.setPaintProperty('layer-hd-waterway', 'line-opacity', ['interpolate', ['linear'], ['zoom'], 5.2, 0.6, 8.5, 0.88]);
      }
    }
    if (mingRtResp && mingRtResp.ok) {
      state.rawMingRoutes = await mingRtResp.json();
      state.map.getSource('src-ming-routes').setData(state.rawMingRoutes);
    }
    if (mtnRdResp && mtnRdResp.ok) {
      state.rawMtnRoads = await mtnRdResp.json();
      if (hasTeaHorse) {
        const thResp = await safeFetch('../data/roads/teahorse_routes.geojson');
        if (thResp && thResp.ok) {
          const thData = await thResp.json();
          if (thData && Array.isArray(thData.features) && thData.features.length) {
            state.rawMtnRoads = {
              type: 'FeatureCollection',
              features: [...state.rawMtnRoads.features, ...thData.features]
            };
          }
        }
      }
      state.map.getSource('src-mtn-roads').setData(state.rawMtnRoads);
    }

    const sel = document.getElementById('dynastySelect');
    sel.innerHTML = '';
    state.dynasties = [];
    state.allPhases = [];

    if (state.preqinEarlyData && Array.isArray(state.preqinEarlyData.phases)) {
      const shangPhases = state.preqinEarlyData.phases.filter((p) => p.dynasty === 'shang');
      const xizhouPhases = state.preqinEarlyData.phases.filter((p) => p.dynasty === 'xizhou');
      if (shangPhases.length) {
        state.dynasties.push({
          key: 'shang',
          title: '商',
          from: -1600,
          to: -1047,
          phases: shangPhases.map((cp) => ({
            snapshot: cp.id,
            from: cp.from,
            to: cp.to,
            preqinSource: 'early',
            chunqiuPhase: cp
          }))
        });
      }
      if (xizhouPhases.length) {
        state.dynasties.push({
          key: 'xizhou',
          title: '西周',
          from: -1046,
          to: -771,
          phases: xizhouPhases.map((cp) => ({
            snapshot: cp.id,
            from: cp.from,
            to: cp.to,
            preqinSource: 'early',
            chunqiuPhase: cp
          }))
        });
      }
    }

    if (state.chunqiuData && Array.isArray(state.chunqiuData.phases) && state.chunqiuData.phases.length) {
      state.dynasties.push({
        key: 'chunqiu',
        title: '春秋',
        from: -770,
        to: -404,
        phases: state.chunqiuData.phases.map((cp) => ({
          snapshot: cp.id,
          from: cp.from,
          to: cp.to,
          preqinSource: 'chunqiu',
          chunqiuPhase: cp
        }))
      });
    }

    if (hasJiangshan && state.indexData && Array.isArray(state.indexData.dynasties)) {
      for (const d of state.indexData.dynasties) {
        state.dynasties.push(d);
      }
    } else {
      state.dynasties.push({
        key: 'lite',
        title: '轻量沙盘',
        from: -403,
        to: 1948,
        phases: [{ snapshot: 'lite-demo', from: -403, to: 1948, isLite: true }]
      });
    }

    for (const d of state.dynasties) {
      const opt = document.createElement('option');
      opt.value = d.key;
      opt.textContent = d.key === 'lite'
        ? '轻量 3D 沙盘模式（前 403 年 – 1948 年）'
        : `${d.title}（${formatYear(d.from)} – ${formatYear(d.to)}）`;
      sel.appendChild(opt);
      for (const ph of d.phases) {
        state.allPhases.push({ dynasty: d, phase: ph });
      }
    }

    const params = new URLSearchParams(window.location.search);
    const yearParam = params.get('year');
    await setHistoricalYear(yearParam !== null && yearParam !== '' ? yearParam : -206);

    await initCampaignGallery();
    const demoParam = params.get('demo');
    if (demoParam && DEMO_CAMPAIGNS[demoParam]) {
      await loadDemoCampaign(demoParam);
    } else {
      const lon = parseFloat(params.get('lon'));
      const lat = parseFloat(params.get('lat'));
      if (Number.isFinite(lon) && Number.isFinite(lat)) {
        state.map.flyTo({
          center: [lon, lat],
          zoom: parseFloat(params.get('zoom')) || 7.2,
          pitch: parseFloat(params.get('pitch')) || 48,
          padding: getCameraPadding(),
          duration: 800
        });
      }
    }
  } catch (err) {
    console.error(err);
    showToast(`部分历史图层未安装，已降级为纯 3D 地形模式`, 4000);
  } finally {
    showLoading(false);
  }
}

// =========================================================================
// 绑定 UI 交互
// =========================================================================
function parseAndRunJson(rawText) {
  let txt = String(rawText || '').trim();
  if (!txt) {
    showToast('请先粘贴 JSON');
    return;
  }
  const fence = txt.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) txt = fence[1].trim();
  else {
    const s = txt.indexOf('{');
    const e = txt.lastIndexOf('}');
    if (s !== -1 && e > s) txt = txt.slice(s, e + 1);
  }
  try {
    const parsed = JSON.parse(txt);
    applyCustomJson(parsed);
    showToast('已渲染自定义标绘');
  } catch (err) {
    showToast(`JSON 解析失败：${err.message}`, 3500);
  }
}

function bindUI() {
  const sidePanel = document.getElementById('sidePanel');
  const openBtn = document.getElementById('openPanelBtn');
  document.getElementById('collapsePanelBtn').addEventListener('click', () => {
    sidePanel.classList.add('hidden');
    openBtn.classList.remove('hidden');
    document.body.classList.add('panel-collapsed');
    if (state.map) state.map.setPadding(getCameraPadding());
  });
  openBtn.addEventListener('click', () => {
    sidePanel.classList.remove('hidden');
    openBtn.classList.add('hidden');
    document.body.classList.remove('panel-collapsed');
    if (state.map) state.map.setPadding(getCameraPadding());
  });

  document.getElementById('applyYearBtn').addEventListener('click', () => {
    setHistoricalYear(document.getElementById('yearNumberInput').value);
  });
  document.getElementById('yearNumberInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') setHistoricalYear(e.target.value);
  });

  let sliderTimer = null;
  document.getElementById('yearSlider').addEventListener('input', (e) => {
    const y = normalizeYear(e.target.value);
    document.getElementById('yearNumberInput').value = y;
    document.getElementById('yearBadge').textContent = formatYear(y);
    clearTimeout(sliderTimer);
    sliderTimer = setTimeout(() => setHistoricalYear(y), 100);
  });

  document.getElementById('dynastySelect').addEventListener('change', (e) => {
    const d = (state.dynasties || []).find((item) => item.key === e.target.value);
    if (d) setHistoricalYear(d.from);
  });

  const stepPhase = (delta) => {
    if (!state.allPhases.length || !state.currentPhase) return;
    const idx = state.allPhases.findIndex((x) => x.phase.snapshot === state.currentPhase.snapshot);
    const next = state.allPhases[Math.max(0, Math.min(state.allPhases.length - 1, idx + delta))];
    if (next) setHistoricalYear(next.phase.from);
  };
  document.getElementById('prevPhaseBtn').addEventListener('click', () => stepPhase(-1));
  document.getElementById('nextPhaseBtn').addEventListener('click', () => stepPhase(1));

  // 地名检索
  const searchInput = document.getElementById('placeSearchInput');
  const searchDrop = document.getElementById('searchResults');
  searchInput.addEventListener('input', () => {
    const hits = searchAllPlaces(searchInput.value);
    if (!hits.length) {
      searchDrop.classList.add('hidden');
      return;
    }
    searchDrop.innerHTML = hits
      .map(
        (h, i) => `
        <div class="search-item" data-idx="${i}">
          <div>
            <strong>${h.name}</strong>
            <small style="margin-left:6px;">${h.modern ? '今' + h.modern : ''}</small>
          </div>
          <small>${h.tag}</small>
        </div>`
      )
      .join('');
    searchDrop.classList.remove('hidden');

    searchDrop.querySelectorAll('.search-item').forEach((node) => {
      node.addEventListener('click', () => {
        const hit = hits[Number(node.dataset.idx)];
        searchDrop.classList.add('hidden');
        searchInput.value = hit.name;
        clearCustomOverlays();

        const el = createPinElement(hit.name, '#d94336');
        const m = new maplibregl.Marker({ element: el, anchor: 'bottom' })
          .setLngLat([hit.lon, hit.lat])
          .addTo(state.map);
        state.customMarkers.push(m);

        const sp = STRATEGIC_PLACES.find((s) => s.name === hit.name);
        const targetZoom = hit.zoom || (sp && sp.zoom) || (hit.tag === '战略雄关' ? 11.4 : 9.4);
        const targetPitch = hit.pitch || (sp && sp.pitch) || (hit.tag === '战略雄关' ? 64 : 58);
        state.map.flyTo({ center: [hit.lon, hit.lat], zoom: targetZoom, pitch: targetPitch, padding: getCameraPadding(), duration: 900 });
        showDetailCard({
          title: hit.name,
          badge: hit.tag,
          sub: hit.modern ? `今 ${hit.modern}` : '',
          lon: hit.lon,
          lat: hit.lat,
          note: hit.note
        });
      });
    });
  });

  document.getElementById('clearMarkersBtn').addEventListener('click', () => {
    clearCustomOverlays();
    searchInput.value = '';
    showToast('已清空标点');
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.search-wrap')) searchDrop.classList.add('hidden');
  });

  // 图层开关
  ['togglePolity', 'togglePrefecture', 'toggleHydro', 'toggleRoads', 'toggleCorridor', 'toggleSettlement', 'toggleChgis', 'toggleLandmarks', 'toggleContours', 'toggleAncientHydro', 'toggle3DTerrain'].forEach((id) => {
    document.getElementById(id).addEventListener('change', (e) => {
      syncLayerVisibilities();
      if (id === 'toggleAncientHydro' && e.target.checked) {
        showToast('已高亮当期古黄河故道（橙金）与古济/淮水、古云梦泽/巨野泽（青碧）', 3200);
      }
    });
  });

  // 测距尺按钮
  document.getElementById('measureBtn').addEventListener('click', () => setMeasureMode(!state.measure.active));
  document.getElementById('measureUndoBtn').addEventListener('click', () => {
    state.measure.pts.pop();
    updateMeasureDisplay();
  });
  document.getElementById('measureClearBtn').addEventListener('click', () => {
    state.measure.pts = [];
    updateMeasureDisplay();
  });
  document.getElementById('measureExitBtn').addEventListener('click', () => setMeasureMode(false));

  // 3D 地理画笔按钮与浮条控件
  document.getElementById('drawBtn')?.addEventListener('click', () => setDrawMode(!state.draw.active));
  document.getElementById('snapshotBtn')?.addEventListener('click', exportMapSnapshotPng);
  document.querySelectorAll('.draw-color-swatch').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.draw.color = btn.dataset.color;
      document.querySelectorAll('.draw-color-swatch').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });
  document.querySelectorAll('.draw-tool-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.draw.tool = btn.dataset.tool;
      document.querySelectorAll('.draw-tool-btn').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });
  document.getElementById('drawDashBtn')?.addEventListener('click', (e) => {
    state.draw.dashed = !state.draw.dashed;
    e.currentTarget.classList.toggle('active', state.draw.dashed);
  });
  document.querySelectorAll('.draw-width-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.draw.width = Number(btn.dataset.width) || 4;
      document.querySelectorAll('.draw-width-btn').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });
  document.getElementById('drawUndoBtn')?.addEventListener('click', undoDrawStroke);
  document.getElementById('drawClearBtn')?.addEventListener('click', () => {
    clearDrawStrokes();
    showToast('已清空手绘笔迹');
  });
  document.getElementById('drawExitBtn')?.addEventListener('click', () => setDrawMode(false));

  // 谭其骧《中国历史地图集》499幅高清对照窗
  setupTanAtlasViewer();

  document.getElementById('polityOpacitySlider').addEventListener('input', (e) => {
    const pct = Number(e.target.value);
    state.polityOpacity = pct / 100;
    document.getElementById('polityOpacityVal').textContent = `${pct}%`;
    updatePolityFillOpacity();
  });

  // 底图与 3D 夸张
  document.querySelectorAll('.basemap-btn').forEach((btn) => {
    btn.addEventListener('click', () => setBasemap(btn.dataset.basemap));
  });

  document.getElementById('exagSlider').addEventListener('input', (e) => {
    const v = parseFloat(e.target.value);
    state.exaggeration = v;
    document.getElementById('exagVal').textContent = `${v.toFixed(1)}x`;
    if (v > 0.05) document.getElementById('toggle3DTerrain').checked = true;
    syncTerrain();
  });

  // 战史图库时代标签切换 + 导出 + JSON 标绘
  document.querySelectorAll('#galleryTabs .gallery-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.galleryEra = btn.dataset.era || '全部';
      document.querySelectorAll('#galleryTabs .gallery-tab').forEach((b) => b.classList.toggle('active', b === btn));
      renderGalleryList();
    });
  });
  document.getElementById('marchExportBtn')?.addEventListener('click', exportCurrentCampaignJson);
  document.getElementById('execJsonBtn').addEventListener('click', () => {
    state.march.activeDemoId = '';
    parseAndRunJson(document.getElementById('jsonInput').value);
    renderGalleryList();
  });
  document.getElementById('copyPromptBtn').addEventListener('click', async () => {
    const promptText = `你是一位严谨、自然健谈的中国历史与历史地理伴读。回答问题时不用套死板模板，按我的提问自然展开即可，但请严格遵守以下底线：
1. 以《史记》《资治通鉴》等正史及胡三省注/三家注为准，绝不把《三国演义》《东周列国志》等演义或野史当史实；如遇正史与演义冲突，请顺口点明。
2. 绝不凭记忆编造古文引文或猜测冷门地名经纬度；不确定时如开启联网检索，只采信原典古籍库（如维基文库、ctext）、学术论文/博物院与有明确引注的词条，严拒百家号/搜狐号/头条号等营销号与贴吧野史；仅查到非权威说法须明确标为「存疑」。
3. 仅当涉及战役、行军、防线或我要求看图时，在回复最末尾单独附一段标准 JSON 供我 Ctrl+V 粘贴进本地「左图右史 3D 沙盘」（坐标为 WGS-84；若不确定某小地名精确经纬度可省略 lon/lat 由本地沙盘自动解析；不要输出 beats[].camera）：

\`\`\`json
{
  "title": "战役或态势名称",
  "year": -206,
  "summary": "一两句话概括地理与战局因果",
  "places": [
    { "name": "陈仓", "modern": "今陕西宝鸡东", "lon": 107.2786, "lat": 34.3693, "faction": "雍", "color": "#38bdf8", "garrison": "章邯守军", "role": "防线锁钥", "note": "简注" }
  ],
  "frontlines": [
    { "name": "秦岭防线（雍·汉分界）", "color": "#38bdf8", "breachAt": 0.62, "points": ["大散关", "陈仓", [108.35, 34.04]] }
  ],
  "routes": [
    { "name": "路线名", "faction": "汉", "commander": "韩信", "troops": "主力奇兵", "style": "main|flank|feint|retreat", "snapRoad": true, "color": "#ef4444", "start": 0.15, "end": 0.62, "stops": ["南郑", "故道", "大散关", "陈仓"] }
  ],
  "events": [
    { "t": 0.60, "type": "clash|siege|capture|ambush|fire", "place": "陈仓", "faction": "汉", "title": "陈仓之战", "date": "前206年八月", "detail": "战况简述", "color": "#ef4444" }
  ],
  "beats": [
    { "t": 0.05, "date": "前206年八月", "label": "第一幕", "title": "阶段标题", "detail": "一句话说明" }
  ]
}
\`\`\``;
    try {
      await navigator.clipboard.writeText(promptText);
      showToast('已复制伴读提示词');
    } catch (_) {
      document.getElementById('jsonInput').value = promptText;
      showToast('已填入输入框');
    }
  });

  // 动态行军播放条控制
  document.getElementById('marchPlayBtn').addEventListener('click', () => {
    if (state.march.playing) stopMarchAnimation();
    else startMarchAnimation();
  });
  document.getElementById('marchPrevBeatBtn').addEventListener('click', () => jumpMarchBeat(-1));
  document.getElementById('marchNextBeatBtn').addEventListener('click', () => jumpMarchBeat(1));
  document.getElementById('marchFrontlineToggle').addEventListener('click', (e) => {
    state.march.showFrontlines = !state.march.showFrontlines;
    e.currentTarget.classList.toggle('active', state.march.showFrontlines);
    renderMarchAt(state.march.progress);
  });
  document.getElementById('marchElevToggle')?.addEventListener('click', (e) => {
    state.march.showElevation = !state.march.showElevation;
    e.currentTarget.classList.toggle('active', state.march.showElevation);
    buildMarchElevationProfile();
  });
  document.getElementById('marchUnitsToggle').addEventListener('click', (e) => {
    state.march.showUnits = !state.march.showUnits;
    e.currentTarget.classList.toggle('active', state.march.showUnits);
    renderMarchAt(state.march.progress);
  });
  document.getElementById('marchSlider').addEventListener('input', (e) => {
    stopMarchAnimation();
    renderMarchAt(Number(e.target.value) / 1000);
  });
  document.getElementById('marchSpeedBtn').addEventListener('click', (e) => {
    const speeds = [0.5, 1, 2];
    const next = speeds[(speeds.indexOf(state.march.speed) + 1) % speeds.length];
    state.march.speed = next;
    e.target.textContent = `${next}x`;
  });
  document.getElementById('marchCloseBtn').addEventListener('click', () => {
    clearCustomOverlays();
    showToast('已关闭行军推演');
  });
  document.addEventListener('paste', (e) => {
    if (document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
    const text = (e.clipboardData || window.clipboardData).getData('text');
    if (text && text.includes('{') && (text.includes('places') || text.includes('routes') || text.includes('year'))) {
      document.getElementById('jsonInput').value = text;
      parseAndRunJson(text);
    }
  });

  // 视角控制
  document.getElementById('toggle3DBtn').addEventListener('click', () => {
    const is3D = state.map.getPitch() > 8;
    state.map.easeTo({ pitch: is3D ? 0 : 48, duration: 450 });
  });
  document.getElementById('pitchUpBtn').addEventListener('click', () => {
    state.map.easeTo({ pitch: Math.min(70, state.map.getPitch() + 12), duration: 280 });
  });
  document.getElementById('pitchDownBtn').addEventListener('click', () => {
    state.map.easeTo({ pitch: Math.max(0, state.map.getPitch() - 12), duration: 280 });
  });
  document.getElementById('resetNorthBtn').addEventListener('click', () => {
    state.map.easeTo({ bearing: 0, duration: 350 });
  });
  document.getElementById('zoomInBtn').addEventListener('click', () => state.map.zoomIn({ duration: 250 }));
  document.getElementById('zoomOutBtn').addEventListener('click', () => state.map.zoomOut({ duration: 250 }));
  document.getElementById('resetViewBtn').addEventListener('click', () => {
    state.map.flyTo({ center: [109.2, 34.4], zoom: 5.5, pitch: 46, bearing: 0, padding: getCameraPadding(), duration: 750 });
  });

  document.getElementById('closeDetailBtn').addEventListener('click', () => {
    document.getElementById('detailCard').classList.add('hidden');
  });

  // =========================================================================
  // 键盘 WASD 平滑移动 + Q/E 旋转（自动随当前朝向与缩放层级调速，输入框聚焦时自动忽略）
  // =========================================================================
  const keysHeld = new Set();
  let navRafId = null;
  let lastFrameTs = 0;

  function isTypingTarget(el) {
    if (!el) return false;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
  }

  function navLoop(ts) {
    if (!keysHeld.size || !state.map) {
      navRafId = null;
      return;
    }
    const dt = lastFrameTs ? Math.min(0.05, (ts - lastFrameTs) / 1000) : 0.016;
    lastFrameTs = ts;

    let forward = 0;
    let right = 0;
    let rot = 0;

    if (keysHeld.has('KeyW') || keysHeld.has('ArrowUp')) forward += 1;
    if (keysHeld.has('KeyS') || keysHeld.has('ArrowDown')) forward -= 1;
    if (keysHeld.has('KeyD') || keysHeld.has('ArrowRight')) right += 1;
    if (keysHeld.has('KeyA') || keysHeld.has('ArrowLeft')) right -= 1;
    if (keysHeld.has('KeyQ')) rot -= 1;
    if (keysHeld.has('KeyE')) rot += 1;

    if (forward !== 0 || right !== 0) {
      // 对角线移动归一化，保持与单方向速度一致
      const mag = Math.hypot(forward, right);
      forward /= mag;
      right /= mag;
      // 屏幕像素/秒，天然适配任意缩放等级与当前相机朝向
      const pxSpeed = 520;
      state.map.panBy([right * pxSpeed * dt, -forward * pxSpeed * dt], { animate: false });
    }

    if (rot !== 0) {
      const degPerSec = 55;
      state.map.setBearing(state.map.getBearing() + rot * degPerSec * dt);
    }

    navRafId = requestAnimationFrame(navLoop);
  }

  window.addEventListener(
    'keydown',
    (e) => {
      if (e.code === 'Escape' && state.tan.open) {
        closeTanAtlasModal();
        return;
      }
      if (e.code === 'Escape' && state.draw.active) {
        setDrawMode(false);
        return;
      }
      if (e.code === 'Escape' && state.measure.active) {
        setMeasureMode(false);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.code === 'KeyZ' && state.draw.active && !isTypingTarget(document.activeElement)) {
        e.preventDefault();
        undoDrawStroke();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(document.activeElement)) return;
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        keysHeld.add(e.code);
        if (!navRafId) {
          lastFrameTs = 0;
          navRafId = requestAnimationFrame(navLoop);
        }
      }
    },
    { capture: true }
  );

  window.addEventListener('keyup', (e) => {
    keysHeld.delete(e.code);
  });

  window.addEventListener('blur', () => {
    keysHeld.clear();
  });
}

// =========================================================================
// 谭其骧《中国历史地图集》（全 8 册 499 幅高清原图对照窗）
// =========================================================================
function applyTanTransform() {
  const img = document.getElementById('tanImg');
  const val = document.getElementById('tanZoomVal');
  if (img) {
    img.style.transform = `translate3d(${state.tan.tx.toFixed(1)}px, ${state.tan.ty.toFixed(1)}px, 0) scale(${state.tan.scale.toFixed(3)})`;
  }
  if (val) val.textContent = `${Math.round(state.tan.scale * 100)}%`;
}

function fitTanImageToViewport() {
  const vp = document.getElementById('tanViewport');
  const img = document.getElementById('tanImg');
  if (!vp || !img || !img.naturalWidth || !img.naturalHeight) return;
  const vw = vp.clientWidth || 600;
  const vh = vp.clientHeight || 420;
  const s = Math.min(vw / img.naturalWidth, vh / img.naturalHeight) * 0.98;
  state.tan.scale = Math.max(0.15, Math.min(2.5, s));
  state.tan.tx = (vw - img.naturalWidth * state.tan.scale) / 2;
  state.tan.ty = (vh - img.naturalHeight * state.tan.scale) / 2;
  applyTanTransform();
}

function showTanPlate(idx) {
  const t = state.tan;
  if (!t.filtered.length) {
    document.getElementById('tanImg')?.classList.add('hidden');
    document.getElementById('tanEmptyHint')?.classList.remove('hidden');
    return;
  }
  const safeIdx = Math.max(0, Math.min(t.filtered.length - 1, idx));
  t.activeIdx = safeIdx;
  const p = t.filtered[safeIdx];
  const img = document.getElementById('tanImg');
  const emptyHint = document.getElementById('tanEmptyHint');
  const metaEl = document.getElementById('tanPlateMeta');

  if (emptyHint) emptyHint.classList.add('hidden');
  if (img) {
    img.classList.remove('hidden');
    // 对中文目录和文件名逐段 encodeURI，确保本地 Python http.server 稳定返回
    const encodedUrl = p.rel_url.split('/').map((seg) => (seg === '..' ? seg : encodeURIComponent(seg))).join('/');
    img.onload = () => fitTanImageToViewport();
    img.src = encodedUrl;
  }
  if (metaEl) {
    metaEl.textContent = `第${p.vol}册 第${p.page}页 · ${p.era_label} · ${p.title}`;
  }

  document.querySelectorAll('#tanPlateStrip .tan-chip').forEach((node, i) => {
    const isAct = i === safeIdx;
    node.classList.toggle('active', isAct);
    if (isAct) node.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  });
}

function renderTanPlateStrip(plates, autoShowIdx = 0) {
  state.tan.filtered = plates;
  const strip = document.getElementById('tanPlateStrip');
  if (!strip) return;
  if (!plates.length) {
    strip.innerHTML = '';
    showTanPlate(-1);
    return;
  }
  strip.innerHTML = plates
    .map((p, i) => `<button class="tan-chip" data-idx="${i}" title="第${p.vol}册 第${p.page}页 · ${p.era_label}">${p.title}</button>`)
    .join('');
  strip.querySelectorAll('.tan-chip').forEach((btn) => {
    btn.addEventListener('click', () => showTanPlate(Number(btn.dataset.idx)));
  });
  showTanPlate(autoShowIdx);
}

function matchTanPlatesForCurrentView() {
  const t = state.tan;
  if (!t.data || !t.data.plates) return;
  const year = state.currentYear;
  const center = state.map ? state.map.getCenter() : { lng: 109, lat: 34.4 };
  const zoom = state.map ? state.map.getZoom() : 6;
  const preferDetail = zoom >= 5.8;

  // 1) 找到与当前历史年份最匹配的时期分幅
  let eraPlates = t.data.plates.filter((p) => year >= p.year_from && year <= p.year_to);
  if (!eraPlates.length) {
    // 找时间最近的时期
    let bestDist = Infinity;
    let bestEra = '';
    for (const p of t.data.plates) {
      const d = Math.min(Math.abs(year - p.year_from), Math.abs(year - p.year_to));
      if (d < bestDist) {
        bestDist = d;
        bestEra = p.era_key;
      }
    }
    eraPlates = t.data.plates.filter((p) => p.era_key === bestEra);
  }

  // 2) 按当前 3D 沙盘中心坐标的距离排序，最贴近当前视野的分幅排第一
  const ranked = [...eraPlates].sort((a, b) => {
    const score = (p) => {
      let s = 0;
      if (p.center) {
        const dist = Math.hypot(p.center[0] - center.lng, p.center[1] - center.lat);
        s += dist * (p.is_overview ? 1.1 : 2.2);
      } else {
        s += 25;
      }
      if (preferDetail && p.is_overview) s += 7.5;
      if (!preferDetail && !p.is_overview) s += 5.0;
      if (p.is_inset && zoom < 7.2) s += 2.2;
      return s;
    };
    return score(a) - score(b);
  });

  const sel = document.getElementById('tanEraSelect');
  if (sel && ranked[0]) {
    sel.value = ranked[0].era_key;
  }
  const searchEl = document.getElementById('tanSearchInput');
  if (searchEl) searchEl.value = '';
  renderTanPlateStrip(ranked, 0);
}

function closeTanAtlasModal() {
  state.tan.open = false;
  document.getElementById('tanAtlasModal')?.classList.add('hidden');
  document.getElementById('tanAtlasBtn')?.classList.remove('active');
}

async function openTanAtlasModal() {
  const modal = document.getElementById('tanAtlasModal');
  const btn = document.getElementById('tanAtlasBtn');
  if (!modal) return;
  state.tan.open = true;
  modal.classList.remove('hidden');
  btn?.classList.add('active');

  if (!state.tan.loaded) {
    try {
      const resp = await fetch(TAN_ATLAS_INDEX_URL);
      if (!resp.ok) throw new Error('无法读取 tan_atlas_index.json');
      state.tan.data = await resp.json();
      state.tan.loaded = true;
      const sel = document.getElementById('tanEraSelect');
      if (sel) {
        sel.innerHTML =
          `<option value="__ALL__">全部时期（${state.tan.data.total}幅）</option>` +
          state.tan.data.eras
            .map((e) => `<option value="${e.key}">${e.label}（${e.count}幅）</option>`)
            .join('');
      }
    } catch (err) {
      document.getElementById('tanImg')?.classList.add('hidden');
      const hint = document.getElementById('tanEmptyHint');
      if (hint) {
        hint.textContent = '未检测到本地谭图索引（属可选扩展：将自有图幅放入 tan-atlas/ 后运行 build_tan_atlas_index.py 即可启用）';
        hint.classList.remove('hidden');
      }
      showToast('未检测到本地谭图（可选扩展）', 3200);
      return;
    }
  }
  matchTanPlatesForCurrentView();
}

function setupTanAtlasViewer() {
  const btn = document.getElementById('tanAtlasBtn');
  const modal = document.getElementById('tanAtlasModal');
  const vp = document.getElementById('tanViewport');
  const sel = document.getElementById('tanEraSelect');
  const searchEl = document.getElementById('tanSearchInput');
  if (!btn || !modal || !vp) return;

  btn.addEventListener('click', () => {
    if (state.tan.open) closeTanAtlasModal();
    else openTanAtlasModal();
  });
  document.getElementById('tanCloseBtn')?.addEventListener('click', closeTanAtlasModal);
  document.getElementById('tanSyncBtn')?.addEventListener('click', () => {
    matchTanPlatesForCurrentView();
    showToast('已按当前 3D 年份与视野匹配谭图');
  });
  document.getElementById('tanWideBtn')?.addEventListener('click', (e) => {
    const wide = modal.classList.toggle('tan-wide');
    e.currentTarget.textContent = wide ? '半屏' : '宽屏';
    setTimeout(fitTanImageToViewport, 200);
  });

  const applyFilter = () => {
    if (!state.tan.data) return;
    const era = sel ? sel.value : '__ALL__';
    const q = (searchEl ? searchEl.value : '').trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    const list = state.tan.data.plates.filter((p) => {
      if (era !== '__ALL__' && p.era_key !== era) return false;
      if (!tokens.length) return true;
      const hay = `${p.era_label} ${p.era_folder} ${p.title} ${p.region || ''}`.toLowerCase();
      return tokens.every((tk) => hay.includes(tk));
    });
    renderTanPlateStrip(list, 0);
  };

  sel?.addEventListener('change', applyFilter);
  searchEl?.addEventListener('input', () => {
    // 输入关键词搜索时自动切回全部时期，确保搜「春秋 晋」或「钓鱼」不错过任何册
    if (searchEl.value.trim() && sel && sel.value !== '__ALL__') {
      sel.value = '__ALL__';
    }
    applyFilter();
  });

  document.getElementById('tanPrevBtn')?.addEventListener('click', () => showTanPlate(state.tan.activeIdx - 1));
  document.getElementById('tanNextBtn')?.addEventListener('click', () => showTanPlate(state.tan.activeIdx + 1));
  document.getElementById('tanFitBtn')?.addEventListener('click', fitTanImageToViewport);

  const zoomAt = (factor, cx, cy) => {
    const t = state.tan;
    const next = Math.max(0.15, Math.min(6, t.scale * factor));
    const ratio = next / t.scale;
    t.tx = cx - (cx - t.tx) * ratio;
    t.ty = cy - (cy - t.ty) * ratio;
    t.scale = next;
    applyTanTransform();
  };

  document.getElementById('tanZoomInBtn')?.addEventListener('click', () => {
    zoomAt(1.28, vp.clientWidth / 2, vp.clientHeight / 2);
  });
  document.getElementById('tanZoomOutBtn')?.addEventListener('click', () => {
    zoomAt(1 / 1.28, vp.clientWidth / 2, vp.clientHeight / 2);
  });

  vp.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const rect = vp.getBoundingClientRect();
      const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
      zoomAt(factor, e.clientX - rect.left, e.clientY - rect.top);
    },
    { passive: false }
  );

  vp.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    state.tan.dragging = true;
    state.tan.dragStartX = e.clientX;
    state.tan.dragStartY = e.clientY;
    state.tan.dragOriginTx = state.tan.tx;
    state.tan.dragOriginTy = state.tan.ty;
    vp.classList.add('dragging');
    vp.setPointerCapture(e.pointerId);
  });

  vp.addEventListener('pointermove', (e) => {
    if (!state.tan.dragging) return;
    state.tan.tx = state.tan.dragOriginTx + (e.clientX - state.tan.dragStartX);
    state.tan.ty = state.tan.dragOriginTy + (e.clientY - state.tan.dragStartY);
    applyTanTransform();
  });

  const endDrag = () => {
    state.tan.dragging = false;
    vp.classList.remove('dragging');
  };
  vp.addEventListener('pointerup', endDrag);
  vp.addEventListener('pointercancel', endDrag);
}

bindUI();
initMap();
