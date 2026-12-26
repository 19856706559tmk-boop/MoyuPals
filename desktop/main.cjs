// MoyuPals · Pixel Companion derivative, modified 2026-12-25. GPL-3.0-only.
const { app, BrowserWindow, ipcMain, Menu, nativeTheme, net, protocol, screen } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { clientTheme, clientFrame, keepOffTaskbar, watchClientWindow, watchMenuMouseDown } = require('./windows.cjs');
const { stations } = require('./stations.cjs');
const { names, stopId, stopLabel, createTour, tripFrame } = require('./travel.cjs');
const { companionBounds, localObstacle, startDrop, dropFrame } = require('./layout.cjs');
const rigFile = path.resolve(__dirname, '..', 'shared', 'dual-mascot-rig.js');
const troupe = require('../shared/troupe.js');
const { localDir } = require('../shared/profile.cjs');

const enabled = new Set(Object.keys(names).filter(name => process.argv.includes('--'+name)));
if (!enabled.size) for (const name of Object.keys(names)) enabled.add(name);
let pals;
const { encodeMascotSpec, parseMascotSpec } = require(rigFile);

const overlayUrl = 'moyupals-desktop://app/overlay.html';
const settingsUrl = 'moyupals-desktop://app/settings.html';
const pages = new Set(['/overlay.html', '/stage.css', '/stage.js', '/overlay.js', '/theme.css', '/theme.js', '/settings.html', '/settings.css', '/settings.js']);
const { normalizeBehavior, timings, weights, symbolWeights, presets } = require('./behavior.cjs');
const miniIds = ['cowboy', 'shades', 'wizard'];
const actorIds = ['clawd', 'cat', 'dragon', 'whale', ...miniIds];
const appearanceChoices = { original: '原版像素', soft: '柔光' };
const poseChoices = { auto: '自动', idle: '站立', sleep: '睡脸', peek: '探头', happy: '笑脸', wow: '惊讶', flat: '趴平' };
const miniPoseChoices = { auto: '自动', idle: '站立', walkB: '迈步', trick: '招手' };
const symbolChoices = { original: '角色原有特效', random: '随机', heart: '爱心', spark: '星芒', note: '音符' };
const rainbowChoices = { random: '随机', on: '始终开启', off: '关闭' };
const habitatChoices = { auto: '自动', cactus: '仙人掌', lamp: '小台灯', hourglass: '沙漏', hidden: '隐藏摆件' };
const motionModes = { auto: '随机动作', still: '安静待着' };
const miniMotions = { ...motionModes, walk: '散步', wave: '原地招手' };
const motionGroups = [
  { label: '散步与表情', choices: { walk: '散步', wave: '招手', stretch: '伸懒腰', yawn: '打哈欠', spinHop: '旋转跳', jiggle: '摇晃', tilt: '歪头', salute: '敬礼', pet: '高兴', worry: '担心', sulk: '生闷气', angry: '生气' } },
  { label: '道具与日常', choices: { write: '写字', polish: '擦杯子', eat: '吃饭', eatFish: '吃小鱼', nightSip: '慢慢喝咖啡', letter: '拆信', plant: '浇花', butterfly: '追蝴蝶', readAlong: '读书', feedDonut: '吃甜甜圈', feedCoffee: '喝热咖啡' } },
  { label: '演出与彩蛋', choices: { chatGreet: '打招呼', catRub: '贴贴', lookNod: '点头', cheerSticks: '挥荧光棒', rickroll: '麦克风演出', onFire: '火焰', siren: '警报灯' } },
  { label: '主题小剧场', choices: { slashPlan: '看蓝图', slashGoal: '燃起斗志', slashBoost: '冰晶与护目镜', slashTeam: '挥旗', slashBrowser: '冲浪', slashCompact: '压缩云朵', slashSchedule: '翻沙漏', slashGrill: '聚光灯', slashLearnBook: '打开书本', slashLearnBulb: '点亮灯泡' } },
];
const signatureMotions = {
  clawd: { carry: '张钳托举', balance: '张钳保持平衡' },
  cat: { groom: '理毛', chaseDot: '追光点', catStretch: '猫咪伸展', yawnStretch: '打哈欠伸懒腰' },
  dragon: { dragonFlame: '白龙喷火' },
  whale: { whaleSpout: '蓝鲸喷水' },
};
const sharedMotions = Object.assign({}, ...motionGroups.map(({ choices }) => choices));
const actorDefaults = { appearance: 'original', effect: true, pose: 'auto', idle: 'auto', symbol: 'random' };
const defaults = { mascot: troupe.roster, minis: [], pot: null, habitat: 'hidden', rainbow: 'off', behavior: normalizeBehavior(), presentation: {}, positions: {}, stacks: {} };

function allowed(choices, value, fallback) {
  return typeof value === 'string' && Object.hasOwn(choices, value) ? value : fallback;
}
const monitor = stations(enabled,screen,placeOverlay);
const tour = createTour();
let trip, tripTimer, availableStops = [], stageBusy = false;
let lastClientAt = Date.now();
app.setName('MoyuPals');
const profile = path.join(app.getPath('appData'), 'MoyuPals', 'Shared');
const settingsDir = path.join(localDir, 'Shared');
fs.mkdirSync(profile, { recursive: true });
app.setPath('userData', profile);
protocol.registerSchemesAsPrivileged([
  { scheme: 'moyupals-desktop', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

let overlay;
let config;
let configFile;
let settingsWindow;
let currentTheme;
let nextThemeSample = 0;
let lastHostTheme = null;
let quitting = false;
let timer;
let pointerTimer;
let capturing = false;
let pointerHit = false;
let ignoringMouse = null;
let nextPointerQuery = 0;
let pendingPointer = null;
let lastPointerCheck = 0;
let lastPolledX = NaN;
let lastPolledY = NaN;
let activeMenu = null;
let stopMenuMouse = null;
let editingLayout = false;
let lastObstacle = null;
let reducedMotion = false;
let drop = null;
let dropTimer;
let clientSession = null;
let stopClientWatch;
let hostInForeground = false;

function normalizeConfig(input) {
  const roster = parseMascotSpec(input?.mascot) ?? parseMascotSpec(defaults.mascot);
  const minis = roster.minis ? miniIds.filter((id) => !Array.isArray(input?.minis) || input.minis.includes(id)) : [];
  const mascot = encodeMascotSpec({ ...roster, minis: minis.length > 0 });
  const presentation = {};
  for (const id of actorIds) {
    const value = input?.presentation?.[id];
    if (!value) continue;
    const mini = miniIds.includes(id);
    presentation[id] = {
      appearance: allowed(appearanceChoices, value.appearance, actorDefaults.appearance),
      effect: value.effect !== false,
      pose: allowed(mini ? miniPoseChoices : poseChoices, value.pose, actorDefaults.pose),
      idle: allowed(mini ? miniMotions : { ...motionModes, ...signatureMotions[id], ...sharedMotions }, value.idle, actorDefaults.idle),
      symbol: allowed(symbolChoices, value.symbol, actorDefaults.symbol),
    };
  }
  let pot = null;
  if (Number.isInteger(input?.pot?.bottom)) {
    const bottom = Math.max(0, Math.min(1000, input.pot.bottom));
    if (Number.isFinite(input.pot.x)) pot = { x: Math.max(0, Math.min(1, input.pot.x)), bottom };
    else if (Number.isInteger(input.pot.right)) pot = { right: Math.max(0, Math.min(2000, input.pot.right)), bottom };
  }
  const positions = {cat:.74, clawd:.56, dragon:.91, whale:.42};
  for (const id of actorIds) {
    const value = input?.positions?.[id];
    if (Number.isFinite(value)) positions[id] = Math.max(0, Math.min(1, value));
  }
  const stacks = {};
  for (const id of actorIds) {
    const holder = input?.stacks?.[id];
    if (!actorIds.includes(holder) || Object.values(stacks).includes(holder)) continue;
    let ancestor = holder;
    while (ancestor && ancestor !== id) ancestor = stacks[ancestor];
    if (ancestor !== id) stacks[id] = holder;
  }
  return {
    mascot: mascot === 'off' ? defaults.mascot : mascot, minis: mascot === 'off' ? miniIds : minis,
    pot, habitat: allowed(habitatChoices, input?.habitat, defaults.habitat),
    rainbow: ['on', 'off', 'random'].includes(input?.rainbow) ? input.rainbow : defaults.rainbow,
    behavior: normalizeBehavior(input?.behavior), presentation, positions, stacks,
  };
}

function writeConfig(value) {
  const temporary = configFile + '.tmp';
  fs.mkdirSync(path.dirname(configFile), { recursive: true });
  fs.writeFileSync(temporary, JSON.stringify(value, null, 2) + '\n', 'utf8');
  fs.renameSync(temporary, configFile);
}

function readConfig() {
  let stored;
  try {
    stored = JSON.parse(fs.readFileSync(configFile, 'utf8'));
  } catch (error) {
    if (error instanceof SyntaxError) return normalizeConfig();
    if (error.code !== 'ENOENT') throw error;
  }
  const next = normalizeConfig(troupe.opening(stored));
  if (!stored?.behavior || stored.mascot !== next.mascot || stored.minis?.length) writeConfig(next);
  return next;
}

function setConfig(patch) {
  const next = normalizeConfig({ ...config, ...patch });
  writeConfig(troupe.opening(next));
  config = next;
  send('config', config);
  return config;
}

function send(channel, value) {
  if (overlay && !overlay.isDestroyed()) overlay.webContents.send(channel, value);
}

function syncMouseInput() {
  const ignore = !!trip || !(pointerHit || capturing || activeMenu);
  if (ignore !== ignoringMouse) {
    // Forwarded mouse moves can make the transparent Chromium window change the host's cursor.
    overlay.setIgnoreMouseEvents(ignore);
    ignoringMouse = ignore;
  }
  syncPointerPolling();
}

function localPointer() {
  const point = screen.getCursorScreenPoint();
  const bounds = overlay.getContentBounds();
  const x = point.x - bounds.x;
  const y = point.y - bounds.y;
  if (x < 0 || y < 0 || x >= bounds.width || y >= bounds.height) return null;
  return { x, y };
}

function syncPointerPolling() {
  const active = Boolean(!trip && overlay && !overlay.isDestroyed() && overlay.isVisible() && !capturing && !activeMenu);
  if (active && !pointerTimer) {
    pointerTimer = setInterval(pollPointer, 48);
  } else if (!active && pointerTimer) {
    clearInterval(pointerTimer);
    pointerTimer = null;
    lastPolledX = lastPolledY = NaN;
  }
}

function pollPointer() {
  if (!overlay || overlay.isDestroyed()) return;
  const point = !trip && overlay.isVisible() && !capturing && !activeMenu && localPointer();
  if (!point) {
    lastPolledX = lastPolledY = NaN;
    pendingPointer = null;
    pointerHit = false;
    syncMouseInput();
    return;
  }
  const now = performance.now();
  if (pendingPointer) {
    if (now - pendingPointer.sentAt < 120) return;
    pointerHit = false;
    syncMouseInput();
  }
  // 鼠标未移动时跳过 IPC 与 renderer 命中测试，消除静止空耗
  if (point.x === lastPolledX && point.y === lastPolledY && now - lastPointerCheck < 125) return;
  lastPointerCheck = now;
  lastPolledX = point.x;
  lastPolledY = point.y;
  const id = ++nextPointerQuery;
  pendingPointer = { id, point, sentAt: now };
  const zoom = overlay.webContents.getZoomFactor();
  send('overlay-pointer', { id, x: point.x / zoom, y: point.y / zoom });
}

function syncTheme(force = false) {
  const now = performance.now();
  if (!force && now < nextThemeSample) return;
  nextThemeSample = now + 8000;
  if (clientSession && (hostInForeground || lastHostTheme === null)) {
    lastHostTheme = clientTheme(clientSession, hostInForeground);
  }
  const theme = lastHostTheme ?? (nativeTheme.shouldUseDarkColors ? 'dark' : 'light');
  if (currentTheme === theme && !force) return;
  currentTheme = theme;
  send('pc-theme', theme);
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.setBackgroundColor(theme === 'dark' ? '#1e2028' : '#fbfbfc');
    settingsWindow.webContents.send('pc-theme', theme);
  }
}

function openSettings() {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.show();
    settingsWindow.focus();
    return;
  }
  const frame = clientSession && clientFrame(clientSession);
  const host = frame ? screen.screenToDipRect(null, frame) : overlay.getBounds();
  const area = screen.getDisplayMatching(host).workArea;
  const width = Math.min(540, area.width);
  const height = Math.min(664, area.height);
  const center = (origin, extent, size, low, room) => Math.max(low, Math.min(low + room - size, Math.round(origin + (extent - size) / 2)));
  const win = createWindow({
    title: '摸鱼搭子 · 伙伴设置', parent: overlay, frame: false, width, height,
    x: center(host.x, host.width, width, area.x, area.width), y: center(host.y, host.height, height, area.y, area.height),
    minWidth: Math.min(380, width), minHeight: Math.min(300, height), maximizable: false, minimizable: false,
    backgroundColor: currentTheme === 'dark' ? '#1e2028' : '#fbfbfc',
  });
  settingsWindow = win;
  let mayClose = false;
  win.on('close', (event) => {
    if (quitting || mayClose || win.webContents.isDestroyed() || win.webContents.isCrashed()) return;
    event.preventDefault();
    win.webContents.send('settings-request-close');
  });
  win.once('closed', () => { settingsWindow = null; send('settings-watch', false); });
  win.webContents.once('did-fail-load', () => { mayClose = true; win.close(); });
  win.once('ready-to-show', () => { if (!win.isDestroyed()) win.show(); });
  win.loadURL(settingsUrl).catch(() => { if (!win.isDestroyed()) { mayClose = true; win.close(); } });
}

function createWindow(options) {
  const window = new BrowserWindow({
    show: false,
    skipTaskbar: true,
    ...options,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  return window;
}

function createOverlay() {
  overlay = createWindow({
    title: '摸鱼搭子 · 桌面伙伴', width: 540, height: 270, frame: false, transparent: true,
    resizable: false, focusable: false, hasShadow: false, alwaysOnTop:true,
  });
  syncMouseInput();
  overlay.on('hide', () => {
    capturing = false;
    pointerHit = false;
    pendingPointer = null;
    closeCompanionMenu();
    syncMouseInput();
  });
  keepOffTaskbar(overlay.getNativeWindowHandle());
  overlay.setAlwaysOnTop(true, 'floating');
  return overlay.loadURL(overlayUrl);
}

const actorLabels = {
  clawd: 'Clawd螃蟹', cat: '小紫猫', dragon: 'GPT白龙', whale: 'DeepSeek蓝鲸',
  cowboy: '牛仔迷你蟹', shades: '墨镜迷你蟹', wizard: '巫师迷你蟹',
};
const mainKeys = { clawd: 'c', cat: 'k', dragon: 'd', whale: 'w' };

function openCompanionMenu(id, x, y, context) {
  if (editingLayout || !!trip || !overlay?.isVisible()) return;
  syncTheme(true);
  const roster = parseMascotSpec(config.mascot);
  const checked = (actor) => mainKeys[actor] ? Boolean(roster[mainKeys[actor]]) : config.minis.includes(actor);
  const count = actorIds.filter(checked).length;
  const ensureTrio = () => {
    if (!troupe.members.every(checked)) setConfig({ mascot: troupe.roster, minis: [], stacks: {} });
  };
  const toggle = (actor, label) => ({
    label, type: 'checkbox', checked: checked(actor), enabled: count > 1 || !checked(actor),
    click: () => {
      const next = { ...parseMascotSpec(config.mascot) };
      const key = mainKeys[actor];
      const enabled = key ? !next[key] : !config.minis.includes(actor);
      const minis = miniIds.filter((mini) => mini === actor ? enabled : config.minis.includes(mini));
      if (key) next[key] = enabled;
      setConfig({ mascot: encodeMascotSpec({ ...next, minis: minis.length > 0 }), minis });
    },
  });
  const rosterMenu = {
    label: '本次登场',
    submenu: [
      { label: '三位搭子', click: () => setConfig({ mascot: troupe.roster, minis: [], stacks: {} }) },
      ...actorIds.map((actor) => toggle(actor, actorLabels[actor])),
      { type: 'separator' },
      { label: '全员登场', click: () => setConfig({ mascot: 'quad-minis', minis: miniIds }) },
    ],
  };
  const radioRows = (choices, value, choose) => Object.entries(choices).map(([key, label]) => ({
    label, type: 'radio', checked: value === key, click: () => choose(key),
  }));
  const team = (label, command, enabled = true) => ({ label, enabled, click: () => send('team-action', command) });
  const interactions = [
    { label: '三宠叠罗汉', random: !context?.fullTower, click: () => {
      ensureTrio();
      arrange('stack');
    } },
    { ...team('落地集合', 'unstack'), random: context?.tower === true },
    team('伙伴小剧场', 'theater'),
    team('彩虹彩蛋', 'rainbow', checked('cat') && config.rainbow !== 'off' && config.presentation.cat?.effect !== false),
    team('换位领队', 'campSwitch', Object.keys(mainKeys).filter(checked).length > 1),
    { ...team('一起打盹', 'doze'), random: context?.dozing !== true },
    { ...team('醒醒啦', 'wake'), random: context?.dozing === true },
  ];
  const chooseInteraction = () => {
    const usable = interactions.filter((item) => item.enabled !== false && item.random !== false);
    const chosen = usable[Math.floor(Math.random() * usable.length)];
    if (!chosen) return;
    chosen.click();
  };
  const teamMenu = {
    label: '伙伴互动',
    submenu: [
      { label: '三宠小剧场', submenu: Object.entries(troupe.titles).map(([key, label]) => ({
        label, click: () => {
          ensureTrio();
          pals.signal(key);
        },
      })) },
      { label: '接力招手', click: () => pals.signal('wave') },
      { label: '一起喝咖啡', click: () => pals.signal('coffee') },
      { label: '全队庆祝', click: () => pals.signal('cheer') },
      { type: 'separator' },
      { label: '随机互动', click: chooseInteraction },
      ...interactions.map(({ random, ...item }) => item),
      { label: '回到默认布局', click: () => arrange('home') },
    ],
  };
  const actions = [teamMenu, rosterMenu, { label: '编辑默认布局…', click: () => {
    editingLayout = true;
    send('edit-layout');
  } }, { label: '自定义设置…', click: openSettings }];

  if (actorIds.includes(id)) {
    const current = config.presentation[id] ?? actorDefaults;
    const update = (patch) => setConfig({ presentation: { ...config.presentation, [id]: { ...current, ...patch } } });
    const mini = miniIds.includes(id);
    const actorAction = (label, action) => ({ label, click: () => send('character-action', { id, action }) });
    const chooseIdle = (idle) => {
      update({ idle });
      if (idle !== 'auto' && idle !== 'still') send('character-action', { id, action: idle });
    };
    actions.unshift(
      toggle(id, actorLabels[id] + '登场'),
      {
        label: '外观与造型',
        submenu: [
          ...radioRows(appearanceChoices, current.appearance, (appearance) => update({ appearance })),
          { type: 'separator' },
          { label: '待机造型', submenu: radioRows(mini ? miniPoseChoices : poseChoices, current.pose, (pose) => update({ pose })) },
        ],
      },
      {
        label: '动作',
        submenu: [
          actorAction('喂甜甜圈', 'donut'), actorAction('喝咖啡', 'coffee'), actorAction('抛起来', 'toss'),
          ...mini ? [] : [actorAction('杂耍抛球','juggle'),actorAction('墨镜太空步','moonwalk')],
          { type: 'separator' },
          {
            label: '待机动作',
            submenu: mini ? radioRows(miniMotions, current.idle, chooseIdle) : [
              ...radioRows(motionModes, current.idle, chooseIdle),
              { label: '专属动作', submenu: radioRows(signatureMotions[id], current.idle, chooseIdle) },
              ...motionGroups.map(({ label, choices }) => ({ label, submenu: radioRows(choices, current.idle, chooseIdle) })),
            ],
          },
        ],
      },
      { label: '角色特效', type: 'checkbox', checked: current.effect, click: () => update({ effect: !current.effect }) },
      ...(id === 'cat' ? [{
        label: '彩虹形态',
        submenu: radioRows(rainbowChoices, config.rainbow, (rainbow) => setConfig({ rainbow })),
      }] : []),
      {
        label: '特效样式',
        submenu: [
          ...radioRows(symbolChoices, current.symbol, (symbol) => {
            update({ symbol, effect: true });
            if (current.effect) send('preview-effect', id);
          }),
          { label: '预览特效', enabled: current.effect, click: () => send('preview-effect', id) },
        ],
      },
      { type: 'separator' },
    );
  }
  const habitatMenu = { label: '摆件', submenu: radioRows(habitatChoices, config.habitat, habitat => setConfig({ habitat })) };
  if (actorIds.includes(id)) actions.splice(actions.indexOf(rosterMenu) + 1, 0, habitatMenu);
  else actions.unshift(habitatMenu);
  if (availableStops.length > 1) {
    actions.unshift({label:'一起串门',submenu:availableStops.map(stop => ({
      label:stopLabel(stop), type:'radio', checked:stop.handle===clientSession?.handle,
      click:()=>{ tour.visit(stopId(stop)); placeOverlay(); },
    }))});
  }
  actions.unshift({ label: clientSession?.kind === 'antigravity' ? '摸鱼搭子 · 伙伴设置' : '摸鱼搭子 · 用量与翻译', click: openSettings });
  const handlers = [];
  const describe = (items) => items.map(({ click, submenu, ...entry }) => ({
    ...entry,
    ...(click && entry.enabled !== false ? { action: handlers.push(click) - 1 } : {}),
    ...(submenu ? { submenu: describe(submenu) } : {}),
  }));
  activeMenu = handlers;
  if (!stopMenuMouse) stopMenuMouse = watchMenuMouseDown(overlay, () => {
    if (!activeMenu) return;
    const pointer = screen.getCursorScreenPoint();
    const bounds = overlay.getBounds();
    if (pointer.x >= bounds.x && pointer.x < bounds.x + bounds.width
      && pointer.y >= bounds.y && pointer.y < bounds.y + bounds.height) return;
    const menu = activeMenu;
    setImmediate(() => { if (activeMenu === menu) closeCompanionMenu(); });
  });
  stopDrop();
  syncMouseInput();
  send('menu-open', { entries: describe(actions), origin: { x, y } });
}

function closeCompanionMenu() {
  if (!activeMenu) return;
  activeMenu = null;
  stopMenuMouse?.();
  stopMenuMouse = null;
  send('menu-close');
  pollPointer();
}

function arrange(command) {
  send('arrange', command);
}

function stopDrop() {
  clearInterval(dropTimer);
  dropTimer = undefined;
  drop = null;
}

function hideOverlay() {
  stopDrop();
  if (overlay.isVisible()) overlay.hide();
  syncPointerPolling();
}

function positionOverlay(next, animate = true) {
  const previous = overlay.getBounds();
  const floor = next.y + next.height;
  if (animate && drop?.motion.to === floor) {
    drop.target = next;
    return;
  }
  stopDrop();
  const from = previous.y + previous.height;
  if (animate && overlay.isVisible() && !reducedMotion && floor - from >= 24) {
    drop = { target: next, motion: startDrop(from, floor, performance.now()) };
    dropTimer = setInterval(() => {
      const { target, motion } = drop;
      const frame = dropFrame(motion, performance.now());
      overlay.setBounds({ ...target, y: frame.floor - target.height });
      if (frame.done) stopDrop();
    }, 16);
    return;
  }
  if (Object.keys(next).some((key) => previous[key] !== next[key])) overlay.setBounds(next);
}

function attachClient(client) {
  if (clientSession?.handle !== client.handle) {
    stopClientWatch?.();
    lastHostTheme = null;
    nextThemeSample = 0;
    stopClientWatch = watchClientWindow(client, placeOverlay);
  }
  clientSession = client;
  hostInForeground = client.foreground;
}

function stopTrip() {
  clearInterval(tripTimer);
  tripTimer = null;
  trip = null;
}

function beginTrip(next) {
  const from = overlay.getBounds();
  const distance = Math.hypot(from.x - next.x, from.y - next.y);
  if (reducedMotion || !overlay.isVisible()) {
    positionOverlay(next,false);
    return;
  }
  stopDrop();
  trip = { from, next, start:performance.now(), duration:Math.max(900, Math.min(3500, distance * 1.5)) };
  pointerHit = false;
  syncMouseInput();
  tripTimer = setInterval(() => {
    if (quitting || !trip || overlay.isDestroyed()) { stopTrip(); return; }
    const fraction = (performance.now()-trip.start)/trip.duration;
    overlay.setBounds(tripFrame(trip.from,trip.next,fraction));
    if (fraction >= 1) {
      stopTrip();
      placeOverlay();
    }
  }, pals.prefs.eco ? 34 : 17);
}

function placeOverlay() {
  if (quitting || !overlay || overlay.isDestroyed() || !pals) return;
  const now = Date.now();
  const { count, status, visible } = monitor.read(now);
  if (count) lastClientAt = now;
  if (!count && now-lastClientAt > 5000) { app.quit(); return; }
  const stops = [];
  for (const client of visible) {
    const anchor = screen.screenToDipRect(null, client.anchor);
    const work = screen.getDisplayMatching(anchor).workArea;
    const bounds = companionBounds(anchor,work);
    if (bounds) stops.push({...client,bounds});
  }
  availableStops = stops;
  const holding = capturing || activeMenu || editingLayout || settingsWindow || trip || stageBusy;
  const selected = tour.choose(stops,now,!!holding,pals.prefs.linked);
  if (!selected) {
    stopTrip();
    stopClientWatch?.();
    stopClientWatch = null;
    clientSession = null;
    hostInForeground = false;
    pals.report(status);
    if (count && overlay.isVisible()) {
      // Minimized and transiently unavailable inputs have no valid travel target.
      // Keep the last visible stage on screen until a composer reappears.
      const b = overlay.getBounds();
      const area = screen.getDisplayMatching(b).workArea;
      positionOverlay({ ...b, y:area.y+area.height-b.height },false);
    } else if (!count) hideOverlay();
    return;
  }
  const switched = clientSession && stopId(clientSession) !== stopId(selected);
  const movedWindow = clientSession?.handle !== selected.handle;
  if (movedWindow && trip) stopTrip();
  attachClient(selected);
  if (activeMenu || editingLayout || settingsWindow || movedWindow) syncTheme();
  if (switched && !capturing && !editingLayout && !settingsWindow && !activeMenu) beginTrip(selected.bounds);
  if (trip) trip.next = selected.bounds;
  pals.report(status, Boolean(trip));
  if (activeMenu || capturing || trip) return;
  positionOverlay(selected.bounds,!movedWindow);
  const blocked = selected.blocked && screen.screenToDipRect(null,selected.blocked);
  const obstacle = localObstacle(selected.bounds,blocked);
  const signature = JSON.stringify(obstacle);
  if (signature !== lastObstacle) {
    lastObstacle = signature;
    send('composer-obstacle',obstacle);
  }
  if (!overlay.isVisible()) overlay.showInactive();
  if (!overlay.isAlwaysOnTop()) overlay.setAlwaysOnTop(true, 'floating');
  syncPointerPolling();
}

function schedulePlaceOverlay() {
  if (quitting) return;
  clearTimeout(timer);
  const delay = !clientSession ? 500 : hostInForeground ? 350 : 700;
  timer = setTimeout(() => {
    placeOverlay();
    schedulePlaceOverlay();
  },delay);
}

function isSender(event) {
  return overlay && !overlay.isDestroyed() && event.sender === overlay.webContents
    && event.senderFrame === overlay.webContents.mainFrame && event.senderFrame.url === overlayUrl;
}

function settingsSender(event) {
  return settingsWindow && !settingsWindow.isDestroyed() && event.sender === settingsWindow.webContents
    && event.senderFrame === settingsWindow.webContents.mainFrame && event.senderFrame.url === settingsUrl;
}

function installIpc() {
  ipcMain.handle('get-theme', (event) => {
    if (!isSender(event) && !settingsSender(event)) throw new Error('Unknown window');
    syncTheme();
    return currentTheme;
  });
  ipcMain.handle('get-settings', (event) => {
    if (!settingsSender(event)) throw new Error('Unknown window');
    send('settings-watch', true);
    return { behavior: config.behavior, timings, weights, symbolWeights, presets };
  });
  ipcMain.handle('save-behavior', (event, value) => {
    if (!settingsSender(event)) throw new Error('Unknown window');
    return setConfig({ behavior: normalizeBehavior(value) }).behavior;
  });
  ipcMain.on('settings-toggle', (event) => { if (settingsSender(event)) send('team-action', 'togglePhase'); });
  ipcMain.on('settings-close', (event) => { if (settingsSender(event)) settingsWindow.destroy(); });
  ipcMain.on('cycle-status', (event, cycle) => {
    if (isSender(event) && settingsWindow && !settingsWindow.isDestroyed()) settingsWindow.webContents.send('cycle-status', cycle);
  });
  ipcMain.handle('get-config', (event) => {
    if (isSender(event)) return config;
    throw new Error('Unknown window');
  });
  ipcMain.handle('save-layout', (event, layout) => {
    if (!isSender(event) || !editingLayout || !layout) throw new Error('Layout editing is inactive');
    const next = setConfig({ positions: { ...config.positions, ...layout.positions }, stacks: layout.stacks, pot: layout.pot });
    editingLayout = false;
    return next;
  });
  ipcMain.on('cancel-layout', (event) => { if (isSender(event)) editingLayout = false; });
  ipcMain.on('open-menu', (event, id, x, y, context) => {
    if (isSender(event) && (id === null || actorIds.includes(id)) && Number.isFinite(x) && Number.isFinite(y)) {
      openCompanionMenu(id, x, y, context);
    }
  });
  ipcMain.on('menu-pick', (event, index) => {
    if (!isSender(event) || !Number.isInteger(index)) return;
    const activate = activeMenu?.[index];
    if (!activate) return;
    closeCompanionMenu();
    activate();
  });
  ipcMain.on('menu-dismiss', (event) => { if (isSender(event)) closeCompanionMenu(); });
  ipcMain.on('motion-preference', (event, reduced) => {
    if (!isSender(event)) return;
    reducedMotion = reduced === true;
    if (reducedMotion && drop) {
      stopDrop();
      placeOverlay();
    }
  });
  ipcMain.on('overlay-hit', (event, id, hit) => {
    if (!isSender(event) || !pendingPointer || pendingPointer.id !== id) return;
    const { point } = pendingPointer;
    pendingPointer = null;
    if (hit === true) {
      const current = localPointer();
      if (!current || Math.abs(current.x - point.x) > 3 || Math.abs(current.y - point.y) > 3) return;
    }
    pointerHit = hit === true;
    syncMouseInput();
  });
  ipcMain.on('stage-busy', (event,busy) => { if (isSender(event)) stageBusy = busy === true; });
  ipcMain.on('overlay-drag', (event, drag) => {
    if (!isSender(event)) return;
    capturing = !trip && overlay.isVisible() && drag === true;
    if (capturing && drop) stopDrop();
    pollPointer();
  });
}

if (!app.requestSingleInstanceLock() || process.argv.includes('--stop')) {
  app.quit();
} else {
  app.on('second-instance', (_event, args) => {
    if (args.includes('--stop')) app.quit();
  });
  app.on('window-all-closed', () => {});
  app.on('before-quit', () => {
    quitting = true;
    stopMenuMouse?.();
    stopMenuMouse = null;
    stopClientWatch?.();
    clearTimeout(timer);
    clearInterval(pointerTimer);
    stopDrop();
    stopTrip();
    monitor.close();
  });
  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null);
    protocol.handle('moyupals-desktop', (request) => {
      const url = new URL(request.url);
      const vendor = ['/vendor/dual-mascot-rig.js','/vendor/troupe.js','/vendor/activity.js'].includes(url.pathname);
      if (url.host !== 'app' || (!vendor && !pages.has(url.pathname))) return new Response(null, { status: 404 });
      const file = vendor ? path.join(__dirname,'..','shared',path.basename(url.pathname))
        : path.join(__dirname, 'renderer', url.pathname.slice(1));
      return net.fetch(pathToFileURL(file).href);
    });
    fs.mkdirSync(settingsDir, { recursive: true });
    for (const file of ['config.json', 'options.json']) {
      const newPath = path.join(settingsDir, file);
      if (fs.existsSync(newPath)) continue;
      const candidates = ['OpenAI','Claude'].flatMap(kind => [path.join(localDir,kind,file),path.join(app.getPath('appData'),'MoyuPals',kind,file)]);
      candidates.push(path.resolve(__dirname,'../antigravity/data',file==='config.json'?'pets.json':'settings.json'));
      const oldPath = candidates.find(name => fs.existsSync(name));
      if (oldPath) {
        const legacy = require('./usage.cjs').readSmall(oldPath);
        if (legacy && file === 'config.json') {
          legacy.habitat = 'hidden';
          legacy.stacks = {};
        }
        if (legacy) fs.writeFileSync(newPath, JSON.stringify(legacy,null,2),{flag:'wx'});
      }
    }
    configFile = path.join(settingsDir, 'config.json');
    config = readConfig();
    installIpc();
    pals = require('./pals.cjs').features({
      data: settingsDir, send, app, ipcMain, host: () => clientSession, fromSettings: settingsSender,
    });
    nativeTheme.on('updated', () => { lastHostTheme = null; syncTheme(true); });
    await createOverlay();
    pals.power();
    placeOverlay();
    schedulePlaceOverlay();
  }).catch((error) => {
    console.error(error);
    app.quit();
  });
}
