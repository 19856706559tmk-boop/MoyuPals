// MoyuPals · Pixel Companion derivative, modified 2026-12-25. GPL-3.0-only.
const koffi = require('koffi');
const path = require('node:path');

const user32 = koffi.load('user32.dll');
const gdi32 = koffi.load('gdi32.dll');
const kernel32 = koffi.load('kernel32.dll');
const dwm = koffi.load('dwmapi.dll');
const flushDesktop = dwm.func('long __stdcall DwmFlush()');

// A single one-shot clock for all detached sprites. DwmFlush waits off the
// UI thread and follows the compositor even when the overlay is on another
// display. Ordinary walks and idle poses still use their low-rate timers.
function frameClock(tick,wait=done=>flushDesktop.async(done)) {
  let timer, armed=false, pending=false;
  function cancel() {
    clearTimeout(timer);
    timer=null;
    armed=false;
  }
  function wake() {
    cancel();
    tick();
  }
  function after(ms) {
    cancel();
    timer=setTimeout(wake,ms);
  }
  function frame() {
    if(armed)return;
    // A sleeping display or a remote session may stop returning frames.
    // Keep at most one wait outstanding, even after the watchdog fires.
    after(pending?8:22);
    armed=true;
    if(pending)return;
    pending=true;
    const start=performance.now();
    function done(error,status) {
      pending=false;
      if(!armed)return;
      // Some sessions acknowledge immediately without waiting for a refresh.
      if(error || status!==0 || performance.now()-start<1)after(8);
      else wake();
    }
    try{wait(done);}catch(error){done(error);}
  }
  return {frame,after,cancel};
}

const RECT = koffi.struct('PrismRect', { left: 'long', top: 'long', right: 'long', bottom: 'long' });
const POINT = koffi.struct('PrismPoint', { x: 'long', y: 'long' });
const RawInputDevice = koffi.struct('PrismRawInputDevice', { usagePage: 'uint16_t', usage: 'uint16_t', flags: 'uint32_t', target: 'uintptr_t' });
const RawInputHeader = koffi.struct('PrismRawInputHeader', { type: 'uint32_t', size: 'uint32_t', device: 'uintptr_t', input: 'uintptr_t' });
const RawMouse = koffi.struct('PrismRawMouse', { flags: 'uint16_t', buttons: 'uint32_t', rawButtons: 'uint32_t', x: 'long', y: 'long', extra: 'uint32_t' });
const registerRawInput = user32.func('int __stdcall RegisterRawInputDevices(const PrismRawInputDevice *devices, uint32_t count, uint32_t size)');
const getRawInputData = user32.func('uint32_t __stdcall GetRawInputData(void *input, uint32_t command, void *data, _Inout_ uint32_t *size, uint32_t headerSize)');
const getWindow = user32.func('void * __stdcall GetWindow(void *window, uint32_t command)');
const setWindowStyle = user32.func('intptr_t __stdcall SetWindowLongPtrW(void *window, int index, intptr_t style)');
const getWindowStyle = user32.func('intptr_t __stdcall GetWindowLongPtrW(void *window, int index)');
const setWindowPos = user32.func('int __stdcall SetWindowPos(void *window, void *after, int x, int y, int width, int height, uint32_t flags)');
const getForegroundWindow = user32.func('void * __stdcall GetForegroundWindow()');
const isWindow = user32.func('int __stdcall IsWindow(void *window)');
const isIconic = user32.func('int __stdcall IsIconic(void *window)');
const isVisible = user32.func('int __stdcall IsWindowVisible(void *window)');
const getWindowProcess = user32.func('uint32_t __stdcall GetWindowThreadProcessId(void *window, _Out_ uint32_t *pid)');
const getClientRect = user32.func('int __stdcall GetClientRect(void *window, _Out_ PrismRect *rect)');
const clientToScreen = user32.func('int __stdcall ClientToScreen(void *window, _Inout_ PrismPoint *point)');
const getWindowRect = user32.func('int __stdcall GetWindowRect(void *window, _Out_ PrismRect *rect)');
const frameBounds = dwm.func('long __stdcall DwmGetWindowAttribute(void *window, uint32_t attribute, _Out_ PrismRect *value, uint32_t size)');
const getPoint = user32.func('int __stdcall GetCursorPos(_Out_ PrismPoint *point)');
const keyState = user32.func('int16_t __stdcall GetAsyncKeyState(int key)');
const metrics = user32.func('int __stdcall GetSystemMetrics(int key)');
function pointer() {
  const p={};
  return getPoint(p) ? p : null;
}
function pressed() {return keyState(metrics(23)?2:1)<0;}

// Preserve Z order for occlusion. No window text or screen capture is needed.
function ledges() {
  const items=[];
  enumWindows(h=>{
    if (!isVisible(h)||isIconic(h)||!isMainSurface(h)) return 1;
    const hidden=[0], r={};
    if (!getDwmColor(h,14,hidden,4) && hidden[0]) return 1;
    if (frameBounds(h,9,r,16)!==0 && !getWindowRect(h,r)) return 1;
    if(r.right-r.left>=128 && r.bottom-r.top>=72)items.push({...r,handle:h});
    return items.length<100?1:0;
  },0);
  return items;
}

const getDwmColor = dwm.func('long __stdcall DwmGetWindowAttribute(void *window, uint32_t attribute, _Out_ uint32_t *value, uint32_t size)');
const windowAt = user32.func('void * __stdcall WindowFromPoint(PrismPoint point)');
const getAncestor = user32.func('void * __stdcall GetAncestor(void *window, uint32_t flag)');
const getDC = user32.func('void * __stdcall GetDC(void *window)');
const releaseDC = user32.func('int __stdcall ReleaseDC(void *window, void *dc)');
const getPixel = gdi32.func('uint32_t __stdcall GetPixel(void *dc, int x, int y)');
const openProcess = kernel32.func('void * __stdcall OpenProcess(uint32_t access, int inherit, uint32_t pid)');
const getProcessImage = kernel32.func('int __stdcall QueryFullProcessImageNameW(void *process, uint32_t flags, _Out_ uint8_t *image, _Inout_ uint32_t *length)');
const closeHandle = kernel32.func('int __stdcall CloseHandle(void *process)');
const openEvent = kernel32.func('void * __stdcall OpenEventW(uint32_t access, int inherit, const char16_t *name)');
function hasAdapter(id) {
  if (!/^[a-f0-9]{32}$/.test(id)) return false;
  const event=openEvent(0x100000,0,'Local\\MoyuPalsAGY-'+id);
  if (!event) return false;
  closeHandle(event);
  return true;
}
const enumProc = koffi.proto('int __stdcall PrismEnumWindow(void *window, intptr_t data)');
const enumWindows = user32.func('EnumWindows', 'int', [koffi.pointer(enumProc), 'intptr_t']);
const winEvent = koffi.proto('void __stdcall PrismWinEvent(void *hook, uint32_t event, void *window, int32_t object, int32_t child, uint32_t thread, uint32_t time)');
const hookEvents = user32.func('void * __stdcall SetWinEventHook(uint32_t first, uint32_t last, void *module, PrismWinEvent *callback, uint32_t process, uint32_t thread, uint32_t flags)');
const unhookEvents = user32.func('int __stdcall UnhookWinEvent(void *hook)');

function identifyClient(executable) {
  const file = path.win32.normalize(executable).toLowerCase();
  if (/\\windowsapps\\(?:anthropic|claude)[^\\]*\\(?:app\\)?claude\.exe$/.test(file) ||
      /\\(?:anthropic)?claude\\(?:app-[^\\]+\\)?claude\.exe$/.test(file)) return 'claude';
  if (/\\(?:programs|program files)\\antigravity\\antigravity\.exe$/.test(file)) return 'antigravity';
  if (/\\windowsapps\\openai\.(codex|chatgpt)_[^\\]+\\(?:app\\)?(?:codex|chatgpt)\.exe$/.test(file) ||
      /\\programs\\(chatgpt|codex)\\\1\.exe$/.test(file)) return 'openai';
  return null;
}

const PROCESS_IMAGE_BUF = Buffer.allocUnsafe(2048);

const processCache = new Map();
function clientKind(pid, now) {
  const cached = processCache.get(pid);
  if (cached && cached.until > now) return cached.kind;
  let kind = null;
  const handle = openProcess(0x1000, 0, pid);
  if (handle) {
    try {
      const length = [PROCESS_IMAGE_BUF.length / 2];
      if (getProcessImage(handle, 0, PROCESS_IMAGE_BUF, length)) {
        kind = identifyClient(PROCESS_IMAGE_BUF.toString('utf16le', 0, length[0] * 2));
      }
    } finally { closeHandle(handle); }
  }
  processCache.set(pid, { kind, until: now + 8000 });
  return kind;
}

function isMainSurface(window) {
  if (getWindow(window, 4)) return false; // GW_OWNER
  const style = Number(getWindowStyle(window, -16));
  const extendedStyle = Number(getWindowStyle(window, -20));
  // The Codex tray menu is an ownerless tool window in the same process.
  if ((style & 0x40000000) || (extendedStyle & (0x80 | 0x08000000))) return false;
  return !(style & 0x80000000) || Boolean(style & 0x40000);
}

// Retain minimized hosts as activity sources. Use only visible windows for travel.
function clientWindows(enabled) {
  const list = [];
  const now = Date.now();
  const front = getForegroundWindow();
  for (const [id, item] of processCache) if (item.until <= now) processCache.delete(id);
  enumWindows(window => {
    if (!isVisible(window) || !isMainSurface(window)) return 1;
    const id = [0];
    getWindowProcess(window, id);
    const kind = id[0] && clientKind(id[0], now);
    if (!enabled.has(kind)) return 1;
    const frame = {};
    if (!getWindowRect(window, frame)) return 1;
    if (!isIconic(window) && (frame.right - frame.left < 250 || frame.bottom - frame.top < 170)) return 1;
    list.push({ kind, handle: window, pid: id[0], foreground: window === front });
    return 1;
  }, 0);
  return list;
}

function isClientWindowOpen(client) {
  if (!isWindow(client.handle)) return false;
  const processId = [0];
  return Boolean(getWindowProcess(client.handle, processId)) && processId[0] === client.pid;
}

function isClientVisible(client) {
  return isVisible(client.handle) && !isIconic(client.handle);
}

function clientFrame(client) {
  const rect = {};
  const origin = { x: 0, y: 0 };
  if (!getClientRect(client.handle, rect) || !clientToScreen(client.handle, origin)) return null;
  return { ...origin, width: rect.right - rect.left, height: rect.bottom - rect.top };
}

// 优先读取零开销的 DWM 窗口属性，仅在系统未提供标题栏色时回退到 3 点像素采样，避免周期性 GetPixel 触发 DWM 显存回读
function clientTheme(client, sampleBackground) {
  if (!client || !isClientVisible(client)) return null;
  const window = client.handle;
  function luminance(color) {
    return .2126 * (color & 255) + .7152 * ((color >>> 8) & 255) + .0722 * ((color >>> 16) & 255);
  }
  const color = [0];
  if (getDwmColor(window, 35, color, 4) === 0 && color[0] <= 0xffffff) return luminance(color[0]) < 140 ? 'dark' : 'light';
  if (getDwmColor(window, 20, color, 4) === 0 && color[0]) return 'dark';
  const frame = sampleBackground && clientFrame(client);
  if (frame) {
    const dc = getDC(null);
    let dark = 0, light = 0;
    try {
      if (dc) for (const [x, y] of [[.57, .13], [.78, .36], [.64, .72]]) {
        const point = { x: Math.round(frame.x + frame.width * x), y: Math.round(frame.y + frame.height * y) };
        const hit = windowAt(point);
        if (!hit || getAncestor(hit, 2) !== window) continue;
        const px = getPixel(dc, point.x, point.y);
        if (px === 0xffffffff) continue;
        const channels = [px & 255, (px >>> 8) & 255, (px >>> 16) & 255];
        if (Math.max(...channels) - Math.min(...channels) > 40) continue;
        const level = luminance(px);
        if (level < 105) dark++;
        if (level > 175) light++;
      }
    } finally { if (dc) releaseDC(null, dc); }
    if (dark >= 2 || light >= 2) return dark >= 2 ? 'dark' : 'light';
  }
  return null;
}

function watchClientWindow(client, onChange) {
  let queued;
  const callback = koffi.register((_hook, _event, window, object, child) => {
    if (window !== client.handle || object !== 0 || child !== 0 || queued) return;
    queued = setImmediate(() => { queued = undefined; onChange(); });
  }, koffi.pointer(winEvent));
  // Minimize lifecycle, show/hide and native position changes for this process.
  const hooks = [[0x03, 0x03], [0x16, 0x17], [0x8002, 0x8003], [0x800b, 0x800b]]
    .map(([first, last]) => hookEvents(first, last, null, callback, client.pid, 0, 0)).filter(Boolean);
  return () => {
    clearImmediate(queued);
    hooks.forEach((hook) => unhookEvents(hook));
    koffi.unregister(callback);
  };
}

// Electron uses device-independent coordinates. Position the small transparent
// surface in physical desktop coordinates so a scale change at a monitor seam
// cannot shift the pets' feet vertically.
function moveStage(handle,rect) {
  return !!setWindowPos(handle,null,rect.x,rect.y,rect.width,rect.height,0x4 | 0x10 | 0x200);
}

function keepOffTaskbar(owner) {
  const window = owner.readBigUInt64LE(0);
  const style = Number(getWindowStyle(window, -20));
  const tool = (style | 0x80 | 0x08000000) & ~0x40000; // TOOLWINDOW, NOACTIVATE
  if (style !== tool) {
    setWindowStyle(window, -20, tool);
    setWindowPos(window, null, 0, 0, 0, 0, 0x1 | 0x2 | 0x4 | 0x10 | 0x20);
  }
}

function watchMenuMouseDown(window, onPress) {
  const wmInput = 0xff;
  const ridInput = 0x10000003;
  const mouseButtonDown = 0x155;
  const headerSize = koffi.sizeof(RawInputHeader);
  const buttonOffset = headerSize + koffi.offsetof(RawMouse, 'buttons');
  const packet = Buffer.alloc(headerSize + koffi.sizeof(RawMouse));
  const mouse = { usagePage: 1, usage: 2 };
  const deviceSize = koffi.sizeof(RawInputDevice);
  const target = window.getNativeWindowHandle().readBigUInt64LE(0);
  if (!registerRawInput({ ...mouse, flags: 0x100, target }, 1, deviceSize)) return null;
  window.hookWindowMessage(wmInput, (_wParam, lParam) => {
    const handle = lParam.readBigUInt64LE(0);
    const bytes = getRawInputData(handle, ridInput, packet, [packet.length], headerSize);
    if (bytes !== packet.length || packet.readUInt32LE(0) !== 0) return;
    if (packet.readUInt16LE(buttonOffset) & mouseButtonDown) onPress();
  });
  return () => {
    registerRawInput({ ...mouse, flags: 1, target: 0 }, 1, deviceSize);
    if (!window.isDestroyed()) window.unhookWindowMessage(wmInput);
  };
}

module.exports = { clientTheme, clientFrame, clientWindows, identifyClient, isClientWindowOpen, moveStage, hasAdapter, pointer, pressed, ledges, frameClock,
  isClientVisible, watchClientWindow, keepOffTaskbar, watchMenuMouseDown,
  isForeground: client => !!client && getForegroundWindow() === client.handle };
