// MoyuPals · Pixel Companion derivative, modified 2026-12-25. GPL-3.0-only.
const { app, BrowserWindow, ipcMain, Menu, nativeTheme, session, screen } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { clientTheme, clientFrame, moveStage, keepOffTaskbar, watchClientWindow, watchMenuMouseDown } = require('./windows.cjs');
const { stations } = require('./stations.cjs');
const { names, createFollower } = require('./travel.cjs');
const { width:stageWidth,height:stageHeight,displaysFor,nearest,stageAt } = require('./layout.cjs');
const { createWalker } = require('./walk.cjs');
const { outings } = require('./outings.cjs');
const rosterFile = path.resolve(__dirname, '..', 'shared', 'roster.js');
const troupe = require('../shared/troupe.js');
const trail = require('../shared/trail.js');
const { localDir } = require('../shared/profile.cjs');

const enabled = new Set(Object.keys(names).filter(name => process.argv.includes('--'+name)));
if (!enabled.size) for (const name of Object.keys(names)) enabled.add(name);
let pals, field, lastHand, lastLandmark, lastApproach=0, outsideMenu, visibleClients=[];
const { encodeMascotSpec, parseMascotSpec } = require(rosterFile);

// Serve only the bundled local files. No fetch stack or second sprite catalogue
// in the main process. Renderer isolation and the page CSP remain enabled.
const uiURL = file => pathToFileURL(path.join(__dirname,'renderer',file)).href;
const overlayUrl = uiURL('overlay.html');
const settingsUrl = uiURL('settings.html');
const allowedFiles = new Set(['overlay.html','stage.css','stage.js','overlay.js','theme.css','theme.js',
  'settings.html','settings.css','settings.js','../../shared/dual-mascot-rig.js','../../shared/troupe.js',
  '../../shared/activity.js','../../shared/roster.js','../../shared/bodies.js','../../shared/trail.js'].map(uiURL));
const { normalizeBehavior, migrateBehavior, timings, weights, symbolWeights, presets } = require('./behavior.cjs');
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
const walker = createWalker();
const trails=troupe.rotation(Object.keys(trail.titles));
let wide=null, trailSerial=0, nextTrail=Date.now()+65000+Math.random()*40000;
const follower = createFollower();
let walkTimer, overlayHandle, lastBox, displays = [], stageBusy = false;
let lastStep=0;
let lastClientAt = Date.now();
app.setName('MoyuPals');
const profile = path.join(app.getPath('appData'), 'MoyuPals', 'Shared');
const settingsDir = path.join(localDir, 'Shared');
fs.mkdirSync(profile, { recursive: true });
app.setPath('userData', profile);
// The small pixel surface needs no 3D context. Keep the same animation
// cadence and allow a driver-specific override without editing source.
if (process.env.MOYUPALS_RENDERER !== 'gpu') app.disableHardwareAcceleration();

let overlay;
let config;
let configFile;
let settingsWindow;
let currentTheme;
let nextThemeSample = 0;
let lastHostTheme = null;
let quitting = false;
let exitRequested = false;
// Matched by MoyuPalsWatcher.cs. Ordinary client closures must keep auto-start alive.
const userExitCode = 42;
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
  const next = normalizeConfig({ ...troupe.opening(stored), behavior:migrateBehavior(stored?.behavior) });
  if (stored?.behavior?.showSpeed === undefined || stored.mascot !== next.mascot || stored.minis?.length) writeConfig(next);
  return next;
}

function setConfig(patch) {
  const next = normalizeConfig({ ...config, ...patch });
  const recast=next.mascot!==config.mascot || next.minis.join()!==config.minis.join();
  // Changing the cast only affects this session. Keep saved layouts and preferences.
  if (Object.keys(patch).some(key => key !== 'mascot' && key !== 'minis')) writeConfig(troupe.opening(next));
  config = next;
  send('config', config);
  if(recast)field?.refresh(onStage);
  if (patch.mascot !== undefined || patch.minis !== undefined) pals?.power();
  return config;
}

function send(channel, value) {
  if (overlay && !overlay.isDestroyed()) overlay.webContents.send(channel, value);
}

function syncMouseInput() {
  const ignore = !(pointerHit || capturing || activeMenu);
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
  const active = Boolean(overlay && !overlay.isDestroyed() && overlay.isVisible() && !capturing && !activeMenu);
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
  const point = overlay.isVisible() && !capturing && !activeMenu && localPointer();
  if(point && !editingLayout && !stageBusy && !outsideMenu && pals?.prefs.interact && !reducedMotion){
    const now=performance.now();
    if(!lastHand || now-lastHand.t>95) {
      const speed=lastHand ? Math.hypot(point.x-lastHand.x,point.y-lastHand.y)/(now-lastHand.t) : 0;
      if((!lastHand || speed>.025) && now-lastApproach>160) {
        send('encounter',{...point,y:point.y-stageHeight+(lastBox?.inset||0),speed,type:'mouse'});
        lastApproach=now;
      }
      lastHand={...point,t:now};
    }
  } else lastHand=null;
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
  win.once('closed', () => { settingsWindow = null; pals.closePanel(); send('settings-watch', false); });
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
    title: '摸鱼搭子 · 桌面伙伴', width: stageWidth, height: stageHeight, frame: false, transparent: true,
    resizable: false, focusable: false, hasShadow: false, alwaysOnTop:true,
  });
  syncMouseInput();
  overlay.on('will-resize', event=>event.preventDefault());
  overlay.on('hide', () => {
    abortTrail();
    field?.clear();
    capturing = false;
    pointerHit = false;
    pendingPointer = null;
    closeCompanionMenu();
    syncMouseInput();
  });
  keepOffTaskbar(overlay.getNativeWindowHandle());
  overlayHandle=overlay.getNativeWindowHandle().readBigUInt64LE(0);
  field=outings({owner:overlayHandle,displays:()=>displays,stage:()=>lastBox,send,
    floor:()=>!wide && walker.state().phase==='home' && hostInForeground ? clientSession?.anchor : null,
    prefs:()=>({...pals.prefs,reduce:reducedMotion,still:id=>config.presentation[id]?.idle==='still'}),
    menu:pet=>openCompanionMenu(pet.id,0,0,{freeActors:actorIds.filter(onStage).length},pet),
    release:()=>{
      capturing=false;
      send('outside-state',{action:'released'});
      pollPointer();
    },
    guide:p=>field.gather(()=>{walker.request('to',p);placeOverlay();}),
  });
  overlay.setAlwaysOnTop(true, 'floating');
  return overlay.loadURL(overlayUrl);
}

const actorLabels = {
  clawd: 'Clawd螃蟹', cat: '小紫猫', dragon: 'GPT白龙', whale: 'DeepSeek蓝鲸',
  cowboy: '牛仔迷你蟹', shades: '墨镜迷你蟹', wizard: '巫师迷你蟹',
};
const mainKeys = { clawd: 'c', cat: 'k', dragon: 'd', whale: 'w' };

function onStage(actor) {
  const key = mainKeys[actor];
  return key ? Boolean(parseMascotSpec(config.mascot)?.[key]) : config.minis.includes(actor);
}

function exitAll() {
  if (quitting || exitRequested) return;
  exitRequested = true;
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    // Let the settings page finish saving pending changes before leaving.
    settingsWindow.once('closed', () => app.quit());
    settingsWindow.close();
  } else app.quit();
}

function openCompanionMenu(id, x, y, context, away=null) {
  if (editingLayout || !overlay?.isVisible()) return;
  syncTheme(true);
  const checked = onStage;
  const present = actorIds.filter(checked);
  const count = present.length;
  const fullTrio = troupe.members.every(checked);
  const canPair = (context?.freeActors ?? 0) >= 2;
  const setPresent = (actor, enabled) => {
    if (!actorIds.includes(actor) || checked(actor) === enabled) return;
    if (!enabled && actorIds.filter(checked).length===1) return exitAll();
    const next = parseMascotSpec(config.mascot);
    const key = mainKeys[actor];
    const minis = miniIds.filter(mini => mini === actor ? enabled : config.minis.includes(mini));
    if (key) next[key] = enabled;
    setConfig({ mascot: encodeMascotSpec({ ...next, minis: minis.length > 0 }), minis });
  };
  const toggle = (actor, label) => ({
    label, type: 'checkbox', checked: checked(actor), enabled: count > 1 || !checked(actor),
    click: () => setPresent(actor, !checked(actor)),
  });
  const ordered = present.includes(id) ? [id,...present.filter(actor=>actor!==id)] : present;
  const exitMenu = {
    label: '退出宠物',
    submenu: [
      ...ordered.map(actor => ({
        label: (actor===id ? '退出这只 · ' : '退出 ') + actorLabels[actor] + (count===1 ? '（最后一只）' : ''),
        hint: count===1 ? '这是最后一只，退出后将关闭摸鱼搭子' : '可在「本次登场」中重新叫回',
        click: () => setPresent(actor,false),
      })),
      { type:'separator' },
      { label:'全部退出', danger:true, hint:'关闭摸鱼搭子，保留所有客户端和开机启动设置', click:exitAll },
    ],
  };
  const rosterMenu = {
    label: '本次登场',
    submenu: [
      { label: '三位搭子', click: () => setConfig({ mascot: troupe.roster, minis: [] }) },
      ...actorIds.map((actor) => toggle(actor, actorLabels[actor])),
      { type: 'separator' },
      { label: '全员登场', click: () => setConfig({ mascot: 'quad-minis', minis: miniIds }) },
    ],
  };
  const radioRows = (choices, value, choose) => Object.entries(choices).map(([key, label]) => ({
    label, type: 'radio', checked: value === key, click: () => choose(key),
  }));
  const team = (label, command, enabled = true) => ({ label, enabled, click: () => field.gather(()=>send('team-action', command)) });
  const play=key=>field.gather(()=>pals.signal(key));
  const bump=team('撞个满怀','bump',count>=2&&!reducedMotion);
  const interactions = [
    { label: '三宠叠罗汉', enabled:fullTrio, random: !context?.fullTower, click: () => arrange('stack') },
    { ...team('落地集合', 'unstack'), random: context?.tower === true },
    team('伙伴小剧场', 'theater'),
    team('彩虹彩蛋', 'rainbow', checked('cat') && config.rainbow !== 'off' && config.presentation.cat?.effect !== false),
    team('换位领队', 'campSwitch', Object.keys(mainKeys).filter(checked).length > 1),
    { ...team('一起打盹', 'doze'), random: context?.dozing !== true },
    { ...team('醒醒啦', 'wake'), random: context?.dozing === true },
  ];
  const chooseInteraction = () => {
    if (count>=2 && Math.random()<.7) { play('shuffleShow'); return; }
    const usable = [bump,...interactions].filter((item) => item.enabled !== false && item.random !== false);
    const chosen = usable[Math.floor(Math.random() * usable.length)];
    if (!chosen) return;
    chosen.click();
  };
  const teamMenu = {
    label: '伙伴互动',
    submenu: [
      ...(wide?[{label:wide.local?(wide.key==='tug'?'结束拔河':'结束小剧场'):'结束横屏，走回去',click:()=>send('trail',{recall:true})}]:[{
        label:'横屏大冒险',enabled:count>=2&&!reducedMotion,
        submenu:[{label:'随机来一场',click:()=>field.gather(()=>startTrail())},
          ...Object.entries(trail.titles).map(([key,label])=>({label,click:()=>field.gather(()=>startTrail(key))}))],
      }]),
      {label:'全员一起玩',enabled:count>=2,hint:'当前登场的搭子一起参加，工作提示保留',
        submenu:Object.entries(troupe.groupTitles).map(([key,label])=>({label,click:()=>play(key)}))},
      bump,
      { label: '双宠小剧场', enabled:canPair, hint:'按住 Shift 单击一只空闲搭子，可邀请最近的伙伴', submenu: Object.entries(troupe.duetTitles).map(([key,label])=>({
        label, click:()=>play(key),
      })) },
      { label: '三宠小剧场', enabled:fullTrio, submenu: Object.entries(troupe.titles).map(([key, label]) => ({
        label, click: () => play(key),
      })) },
      { label: '接力招手', click: () => play('wave') },
      { label: '一起喝咖啡', click: () => play('coffee') },
      { label: '全队庆祝', click: () => play('cheer') },
      { type: 'separator' },
      { label: '随机互动', click: chooseInteraction },
      ...interactions.map(({ random, ...item }) => item),
      { label: '回到默认布局', click: () => arrange('home') },
    ],
  };
  const actions = [{ label: '编辑默认布局…', click: () => {
    field.clear();
    editingLayout = true;
    send('edit-layout');
  } }, { label: '自定义设置…', click: openSettings }];

  if (actorIds.includes(id)) {
    const current = config.presentation[id] ?? actorDefaults;
    const update = (patch) => setConfig({ presentation: { ...config.presentation, [id]: { ...current, ...patch } } });
    const mini = miniIds.includes(id);
    const actorAction = (label, action) => ({ label, click: () => {
      if(!field.perform(id,action))send('character-action',{id,action});
    }});
    const chooseIdle = (idle) => {
      update({ idle });
      if (idle !== 'auto' && idle !== 'still') send('character-action', { id, action: idle });
    };
    actions.unshift(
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
  const guide = (type,value) => field.gather(()=>{
    if(wide)send('trail',{recall:true});
    walker.request(type,value);
    placeOverlay();
  });
  const destinations=field.destinations(walker.state().at,visibleClients);
  const walks = [
    {label:'叫回散开的伙伴',enabled:field.size>0,click:()=>field.gather()},
    { label:'出去走走',enabled:!reducedMotion,click:()=>guide('out') },
    ...Object.entries({window:'去窗沿探头',icon:'去看桌面图标',bar:'去任务栏歇脚'})
      .filter(([key])=>destinations[key])
      .map(([key,label])=>({label,click:()=>guide('visit',destinations[key])})),
    { label:'回到落脚点',click:()=>guide('home') },
    ...(displays.length>1 ? displays.map((d,i)=>({
      label:'去显示器 '+(i+1)+' 散步', enabled:!reducedMotion,click:()=>guide('screen',d.id)
    })) : []),
  ];
  actions.unshift({label:'结伴散步',submenu:walks}, teamMenu, rosterMenu, exitMenu, {type:'separator'}, habitatMenu);
  actions.unshift({ label: clientSession?.kind === 'antigravity' ? '摸鱼搭子 · 伙伴设置' : '摸鱼搭子 · 用量与翻译', click: openSettings });
  if(away){
    const convert=({submenu,click,label,type,enabled=true,checked=false})=>type==='separator'?{type}:
      {label,enabled,...(type?{type,checked}:{}),...(submenu?{submenu:submenu.map(convert)}:{click})};
    const native=Menu.buildFromTemplate([
      {label:'让这只走回去',click:()=>field.returnOne(away)},
      {label:'留在这里',type:'checkbox',checked:!!away.pinned,click:item=>{
        away.pinned=item.checked;
        if(!item.checked)away.returnAt=Date.now()+60000;
      }},
      {type:'separator'},...actions.map(convert),
    ]);
    outsideMenu=native;
    native.popup({window:overlay,callback:()=>{if(outsideMenu===native)outsideMenu=null;}});
    return;
  }
  const handlers = [];
  const describe = (items) => items.map(({ click, submenu, ...entry }) => ({
    ...entry,
    ...(click && entry.enabled !== false ? { action: handlers.push(click) - 1 } : {}),
    ...(submenu ? { submenu: describe(submenu) } : {}),
  }));
  activeMenu = handlers;
  if (!stopMenuMouse) stopMenuMouse = watchMenuMouseDown(overlay, () => {
    if (!activeMenu) return;
    const menu = activeMenu;
    const local=localPointer();
    if(local)send('menu-check',local);
    else setImmediate(() => { if (activeMenu === menu) closeCompanionMenu(); });
  });
  stopWalking();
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
  field.gather(()=>send('arrange', command));
}

function stopWalking() {
  clearInterval(walkTimer);
  walkTimer = null;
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

function paintWalk(state) {
  if (!state.at || wide) return;
  const box = stageAt(state.at,nearest(displays,state.at));
  const changed = !lastBox || ['x','y','width','height'].some(k=>lastBox[k]!==box[k]);
  if (changed && !moveStage(overlayHandle,box)) return;
  if (lastBox?.inset !== box.inset) send('stage-inset',box.inset);
  lastBox = box;
}

// Expand only the horizontal strip containing the feet, maintaining the
// normal stage's local coordinate system and the original monitor DPI.
function startTrail(key,auto=false,players) {
  const state=walker.state();
  if(wide || reducedMotion || editingLayout || !lastBox || !state.at || !overlay.isVisible() || (!players&&field.size))return;
  const area=nearest(displays,state.at);
  // Local shows can borrow a strip beside the spectators. The stage and
  // the client anchor retain their original desktop coordinates.
  const extra=Math.ceil(troupe.extraRoom(players?.length)*area.scale);
  const x=players?Math.max(area.x,lastBox.x-extra):area.x;
  const right=players?Math.min(area.x+area.width,lastBox.x+lastBox.width+extra):area.x+area.width;
  const width=Math.round((right-x)/area.scale);
  const offset=(lastBox.x-x)/area.scale;
  if((!players&&width<640) || offset<-1 || offset+stageWidth>width+1)return;
  const token=++trailSerial;
  stopWalking();
  // A non-resizable Electron window also pins its Win32 min/max track
  // width. Relax that constraint only for this temporary strip.
  overlay.setResizable(true);
  if(!moveStage(overlayHandle,{...lastBox,x,width:right-x})){
    overlay.setResizable(false);
    return;
  }
  wide={token,started:Date.now(),auto,local:!!players,key};
  if(state.walking)placeOverlay();
  if(!key)key=trails.take();
  else if(!players)trails.seen(key);
  send('trail',{key,auto,token,width,offset,players,reverse:auto && Math.random()<.4});
}
function finishTrail(token,accepted=true){
  if(!wide || token!==wide.token)return;
  const local=wide.local;
  wide=null;
  if(lastBox && overlayHandle && !quitting){
    moveStage(overlayHandle,lastBox);
    overlay.setResizable(false);
  }
  const now=Date.now();
  if(!local)nextTrail=now+(accepted ? 185000+Math.random()*115000 : 12000+Math.random()*10000);
  if(accepted)walker.postpone(now);
  stageBusy=false;
}
function abortTrail(){
  if(!wide)return;
  send('trail',{abort:true});
  finishTrail(wide.token);
}
function holdPosition() {
  return !!(wide || activeMenu || outsideMenu || field?.busy || capturing || editingLayout || settingsWindow || stageBusy);
}

function walkFrame() {
  if (quitting || !overlay || overlay.isDestroyed()) { stopWalking(); return; }
  if (holdPosition()) { stopWalking(); placeOverlay(); return; }
  lastStep=performance.now();
  const before = walker.state();
  const state = walker.step(Date.now());
  paintWalk(state);
  if (!state.walking || state.direction!==before.direction) placeOverlay();
}

function placeOverlay() {
  if (quitting || !overlay || overlay.isDestroyed() || !pals || !overlayHandle) return;
  const now = Date.now();
  const { count, status, visible } = monitor.read(now);
  visibleClients=visible;
  if (!count) {
    stopWalking();
    if (overlay.isVisible()) overlay.hide();
    if (now-lastClientAt > 5000) app.quit();
    return;
  }
  lastClientAt = now;
  const hold = holdPosition();
  const selected = follower.choose(visible,now,hold);
  if (selected) {
    const movedWindow=clientSession?.handle!==selected.handle;
    attachClient(selected);
    if (activeMenu || editingLayout || settingsWindow || movedWindow) syncTheme();
  } else {
    hostInForeground=false;
    if (clientSession) clientSession.foreground=false;
  }
  if (!displays.length) displays=displaysFor(screen);
  if (!displays.length) return;
  walker.sync({host:selected,displays,available:visible,hold,roam:pals.prefs.roam,reduce:reducedMotion,
    scenic:pals.prefs.interact?field.scenic:null,warm:field.warm,supported:field.supported},now);
  const state = walkTimer && walker.state().walking ? walker.state() : walker.step(now);
  pals.report(status,state.walking,state.direction,state.phase);
  if (!state.at) return;
  paintWalk(state);
  if(wide){
    if(reducedMotion || now-wide.started>72000)abortTrail();
    else if(wide.auto&&(!pals.prefs.roam||!pals.prefs.trails || !config.behavior.weights.theater))send('trail',{recall:true});
  }else if(!hold && now>=nextTrail && !state.walking && !field.size && !reducedMotion &&
           overlay.isVisible() && pals.prefs.roam && pals.prefs.trails && config.behavior.weights.theater>0){
    nextTrail=now+12000;
    const actors=actorIds.filter(onStage);
    if(actors.length>=2 && !pals.working() && actors.every(id=>(config.presentation[id]?.idle??'auto')==='auto'))
      startTrail(undefined,true);
  }
  const environment=state.phase==='rest' && pals.prefs.interact && state.at.landmark;
  if(environment && environment!==lastLandmark)send('encounter',{type:environment,x:state.at.focus});
  lastLandmark=environment;
  if (state.walking && !walkTimer) {
    // If display callbacks stall during a monitor change, keep walking.
    lastStep=performance.now();
    walkTimer = setInterval(()=>{
      if (performance.now()-lastStep>(pals.prefs.eco?55:30)) walkFrame();
    },pals.prefs.eco?33:17);
  } else if (!state.walking && walkTimer) stopWalking();

  let obstacle=null;
  if (state.phase==='home' && selected?.blocked) {
    const {x,y,width,height}=selected.blocked;
    const scale=nearest(displays,state.at).scale;
    obstacle={x:(x-lastBox.x)/scale,y:(y-state.at.y)/scale,width:width/scale,height:height/scale};
  }
  const signature = JSON.stringify(obstacle);
  if (signature !== lastObstacle) {
    lastObstacle = signature;
    send('composer-obstacle',obstacle);
  }
  if (!overlay.isVisible()) overlay.showInactive();
  if (!overlay.isAlwaysOnTop()) overlay.setAlwaysOnTop(true,'floating');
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
    if (pals) placeOverlay();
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
    if(pointerHit && !capturing && !editingLayout && !activeMenu)field?.warm();
    syncMouseInput();
  });
  ipcMain.on('stage-busy', (event,busy) => { if (isSender(event)) stageBusy = busy === true; });
  ipcMain.on('show-room',(event,key,ids)=>{
    if(!isSender(event)||typeof key!=='string'||!Array.isArray(ids)||ids.length<2||ids.length>7||
        new Set(ids).size!==ids.length||!ids.every(id=>actorIds.includes(id)&&onStage(id)))return;
    const allowed=Object.hasOwn(troupe.groupTitles,key) ||
      ((Object.hasOwn(troupe.duetTitles,key)||key==='catRub')&&ids.length===2&&ids.every(id=>Object.hasOwn(mainKeys,id))) ||
      (Object.hasOwn(troupe.titles,key)&&ids.length===3&&troupe.members.every(id=>ids.includes(id)));
    if(allowed)startTrail(key,false,ids);
  });
  ipcMain.on('trail-end',(event,token,accepted)=>{
    if(isSender(event))finishTrail(token,accepted===true);
  });
  ipcMain.on('outside-lift',(event,id,grip,near)=>{
    if(!isSender(event)||!actorIds.includes(id)||!onStage(id))return;
    if(!capturing || editingLayout || !lastBox){send('outside-state',{id,action:'dock'});return;}
    field.lift(id,grip);
    if(Array.isArray(near))field.localBodies(near.slice(0,7).filter(
      b=>actorIds.includes(b?.id)&&Number.isFinite(b.x)&&Number.isFinite(b.y)));
  });
  ipcMain.on('outside-paint',(event,id,frame)=>{if(isSender(event))field.update(id,frame);});
  ipcMain.on('local-bodies',(event,list)=>{
    if(isSender(event)&&field.size&&Array.isArray(list))field.localBodies(list.slice(0,7).filter(
      b=>actorIds.includes(b?.id)&&Number.isFinite(b.x)&&Number.isFinite(b.y)));
  });
  ipcMain.on('walk-frame', event=>{
    if (!walkTimer || !isSender(event)) return;
    // A valid high-refresh frame can arrive less than 5 ms after the last.
    if (performance.now()-lastStep>(walker.state().phase==='down'?1:5)) walkFrame();
  });
  ipcMain.on('walk-to-cursor',event=>{
    if (isSender(event) && capturing && !editingLayout && !reducedMotion) {
      const p=screen.dipToScreenPoint(screen.getCursorScreenPoint());
      field.gather(()=>walker.request('to',p));
    }
  });
  ipcMain.on('overlay-drag', (event, drag) => {
    if (!isSender(event)) return;
    capturing = overlay.isVisible() && drag === true;
    if (capturing) stopWalking();
    else field.released();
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
  app.on('before-quit', event => {
    if (quitting) return;
    quitting = true;
    field?.close();
    stopMenuMouse?.();
    stopMenuMouse = null;
    stopClientWatch?.();
    clearTimeout(timer);
    clearInterval(pointerTimer);
    stopWalking();
    const cleanup=monitor.close();
    if (cleanup || exitRequested) {
      event.preventDefault();
      const finish = () => exitRequested ? app.exit(userExitCode) : app.quit();
      const timeout = setTimeout(finish,1800);
      Promise.resolve(cleanup).finally(()=>{ clearTimeout(timeout); finish(); });
    }
  });
  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null);
    session.defaultSession.webRequest.onBeforeRequest((request,done)=>{
      done({cancel: !allowedFiles.has(request.url)});
    });
    session.defaultSession.setPermissionRequestHandler((_wc,_name,respond)=>respond(false));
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
      data: settingsDir, send, app, ipcMain, host: () => clientSession, fromSettings: settingsSender, onStage,
    });
    nativeTheme.on('updated', () => { lastHostTheme = null; syncTheme(true); });
    for (const name of ['display-added','display-removed','display-metrics-changed']) {
      screen.on(name,()=>{ abortTrail(); field?.clear(); displays=[]; lastBox=null; placeOverlay(); });
    }
    await createOverlay();
    pals.power();
    placeOverlay();
    schedulePlaceOverlay();
  }).catch((error) => {
    console.error(error);
    app.quit();
  });
}
