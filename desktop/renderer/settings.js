// MoyuPals · Pixel Companion derivative, modified 2026-12-25. GPL-3.0-only.
const byId = (id) => document.getElementById(id);
const rows = [];
const presetButtons = new Map();
const phaseLabels = { roam: '自由活动', return: '返回默认布局', rest: '默认布局休息', edit: '编辑布局' };
let model;
let behavior;
let pending;
let saving;
let closing = false;

function showError(message = '') {
  byId('error').textContent = message;
  byId('error').hidden = !message;
}

function flush() {
  if (!saving && pending) {
    saving = (async () => {
      while (pending) {
        const value = pending;
        pending = null;
        try { await companion.saveBehavior(value); }
        catch (error) { pending ??= value; throw error; }
      }
    })().finally(() => { saving = null; });
  }
  return saving ?? Promise.resolve();
}

function change(next) {
  behavior = next;
  render();
  pending = structuredClone(behavior);
  showError();
  flush().catch(() => showError('设置保存失败，点「完成」重试。'));
}

function render() {
  for (const { group, key, unit, input, output } of rows) {
    const value = group === 'timings' ? behavior[key] : behavior[group][key];
    input.value = value;
    let text = value + (unit ?? '');
    if (!unit) {
      const sum = Object.values(behavior[group]).reduce((a, b) => a + b, 0);
      text = (sum ? Number((100 * value / sum).toFixed(1)) : 0) + '%';
    }
    output.value = text;
    input.setAttribute('aria-valuetext', unit ? text : '权重' + value + '，占比' + text);
  }
  for (const [key, button] of presetButtons) {
    button.setAttribute('aria-pressed', String(JSON.stringify(behavior) === JSON.stringify(model.presets[key].value)));
  }
}

function addRow(group, { key, label, min = 0, max = 100, step = 1, unit }) {
  const row = document.createElement('div');
  row.className = 'row';
  const name = document.createElement('label');
  const input = document.createElement('input');
  const output = document.createElement('output');
  input.id = group + '-' + key;
  Object.assign(input, { type: 'range', min, max, step });
  name.htmlFor = input.id;
  name.textContent = label;
  output.htmlFor.add(input.id);
  input.addEventListener('input', () => {
    if (group === 'timings') behavior[key] = input.valueAsNumber;
    else behavior[group][key] = input.valueAsNumber;
    change(behavior);
  });
  row.append(name, input, output);
  byId(group).append(row);
  rows.push({ group, key, input, output, unit });
}

async function finish() {
  if (closing) return;
  closing = true;
  try { await flush(); companion.closeSettings(); }
  catch { closing = false; showError('设置保存失败，点「完成」重试。'); }
}
companion.onSettingsClose(finish);
byId('close').onclick = byId('done').onclick = finish;
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') { event.preventDefault(); finish(); }
});
byId('switch').onclick = () => companion.togglePhase();
companion.onCycle((state) => {
  if (!state) return;
  const seconds = Math.max(0, Math.ceil(state.remaining / 1000));
  byId('phase').textContent = (phaseLabels[state.phase] ?? '等待伙伴') + ' · ' + Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  byId('switch').disabled = state.phase === 'edit';
});
companion.getSettings().then((data) => {
  model = data;
  behavior = data.behavior;
  for (const [key, preset] of Object.entries(model.presets)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = preset.label;
    button.onclick = () => change(structuredClone(preset.value));
    presetButtons.set(key, button);
    byId('presets').append(button);
  }
  for (const def of model.timings) addRow('timings', def);
  for (const group of ['weights', 'symbolWeights']) {
    for (const [key, label] of Object.entries(model[group])) addRow(group, { key, label });
  }
  byId('reset').onclick = () => change(structuredClone(model.presets.balanced.value));
  render();
}).catch(() => showError('无法读取伙伴设置，请关闭并重新打开。'));

function selectTab(usage) {
  byId('overview').hidden = !usage;
  byId('behavior').hidden = usage;
  byId('reset').hidden = usage;
  byId('show-usage').setAttribute('aria-pressed', String(usage));
  byId('show-behavior').setAttribute('aria-pressed', String(!usage));
  document.querySelector('main').scrollTop = 0;
}
byId('show-usage').onclick = () => selectTab(true);
byId('show-behavior').onclick = () => selectTab(false);

const format = new Intl.NumberFormat('en-US');
const dateTime = n => new Date(n).toLocaleString('zh-CN', { month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit', hour12:false });
function showUsage(data) {
  byId('client').textContent = data.client;
  const atAntigravity = data.client === 'Antigravity';
  byId('english').closest('section').hidden = atAntigravity;
  byId('five').closest('section').hidden = atAntigravity;
  byId('show-usage').textContent = atAntigravity ? '队伍状态' : '用量与翻译';
  byId('account').hidden = data.client !== 'Claude';
  byId('plan').value = data.prefs.plan;
  for (const key of ['roam', 'eco','interact','trails','gravity']) byId(key).checked = data.prefs[key];
  for (const key of ['five', 'week']) {
    const q = data[key];
    byId(key).textContent = q ? q.left + '%' : '暂无';
    byId('bar-' + key).value = q?.left || 0;
    byId('bar-' + key).classList.toggle('warn', !!q && q.left <= 20);
    byId('reset-' + key).textContent = q?.reset ? dateTime(q.reset) + ' 重置' : '';
  }
  const ctx = data.context;
  byId('ctx').textContent = ctx ? format.format(ctx.used) + ' / ' + format.format(ctx.max) + ' · ' + ctx.percent + '%' : '暂无';
  byId('bar-ctx').value = ctx?.percent || 0;
  byId('bar-ctx').classList.toggle('warn', !!ctx && ctx.percent >= 80);
  const at = data.at ? ' · ' + dateTime(data.at) : '';
  let source = '客户端暂无可用的用量数据';
  if (data.client === 'Codex') source = data.at ? '本机最近一次 Codex 请求估算，可能来自其他会话' : '暂无近期 Codex 用量记录';
  if (data.client === 'Claude') source = data.free ? '免费账号 · 仅显示客户端返回的 5 小时额度' : 'Claude Code 最近一次用量回报';
  byId('source').textContent = source + at;
  const names = {dragon:'白龙',clawd:'螃蟹',cat:'紫猫'};
  const workers = Object.entries(data.jobs).map(([id,job])=>names[id]+' · '+(globalThis.MoyuActivity.labels[job] || '工作中')).join('，');
  byId('relay').textContent = (workers || '当前搭子空闲中') +
    ' · 已连接 ' + data.stations.join('、');
}
async function refreshUsage() {
  if (document.hidden || byId('overview').hidden) return;
  try { showUsage(await companion.status()); } catch { showError('暂时无法读取用量'); }
}
for (const key of ['eco', 'roam', 'interact', 'trails', 'gravity', 'plan']) {
  byId(key).onchange = async () => {
    try { showUsage(await companion.options({ [key]: key === 'plan' ? byId(key).value : byId(key).checked })); }
    catch { showError('保存失败，请重试'); }
  };
}
byId('wave').onclick = () => {
  companion.signal('wave');
  byId('relay').textContent = '已发出招手动作';
};
byId('selection').onclick = async () => {
  const selected = await companion.selection().catch(() => '');
  if (selected) byId('english').value = selected;
  byId('translation-status').textContent = selected ? '已读取选区' : '未读取到选区，可直接粘贴英文';
};
byId('translate').onclick = async () => {
  const input = byId('english').value.trim();
  if (!input) { byId('english').focus(); return; }
  const label = byId('translation-status');
  byId('translate').disabled = true;
  byId('zh').hidden = true;
  label.textContent = '本机翻译中…';
  try {
    const text = await companion.translate(input);
    if (input === byId('english').value.trim()) {
      byId('zh').textContent = text;
      byId('zh').hidden = false;
      byId('zh').scrollIntoView({ block: 'nearest' });
    }
    label.textContent = '';
  } catch { label.textContent = '翻译失败，请检查本机语言包'; }
  finally { byId('translate').disabled = false; }
};
byId('english').oninput = () => { byId('zh').hidden = true; };
void refreshUsage();
setInterval(refreshUsage, 5000);
