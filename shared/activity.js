// Adapted 2026-12-26 from claude-pet (MIT, see claude/LICENSE).
// Tool categories and pixel props are shared by all three characters.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MoyuActivity = api;
})(globalThis, function () {
  const pets = { openai:'dragon', claude:'clawd', antigravity:'cat' };
  const labels = {
    busy:'工作中', think:'思考中', terminal:'运行命令', read:'读文件', search:'搜索中',
    web:'上网查询', code:'写代码', plan:'列计划', magic:'用技能', ask:'等你确认',
    summon:'派出分身', tool:'用工具', done:'搞定啦', error:'出错了', stopped:'已中断',
  };
  const poses = {
    busy:'write', think:'gaze', terminal:'lookNod', read:'lookNod', search:'gaze',
    web:'slashBrowser', code:'write', plan:'lookNod', magic:'salute', ask:'wave',
    summon:'happy', tool:'jiggle', done:'cheerSticks', error:'worry', stopped:'tilt',
    juggle:'wave', moonwalk:'walk',
  };
  function category(tool) {
    const name = String(tool || '').toLowerCase();
    if (/askuser|request_user_input|exitplan|approval/.test(name)) return 'ask';
    if (/bash|powershell|command|shell|stdin|terminal/.test(name)) return 'terminal';
    if (/^agent$|^task$|spawn_agent|workflow|sendmessage|subagent|collabagent/.test(name)) return 'summon';
    if (/todo|taskcreate|taskupdate|tasklist|plan/.test(name)) return 'plan';
    if (/patch|filechange|write|edit/.test(name)) return 'code';
    if (/web|browser|chrome/.test(name)) return 'web';
    if (/grep|glob|search|__find|^ls$/.test(name)) return 'search';
    if (/read|imageview|view_image/.test(name)) return 'read';
    if (/skill/.test(name)) return 'magic';
    return name ? 'tool' : 'busy';
  }
  function pose(job, tick) {
    if (job === 'think' && tick % 48 > 33) return 'slashLearnBulb';
    if (job === 'busy' && tick % 58 > 38) return 'readAlong';
    return poses[job] || 'idle';
  }
  const colors = { clawd:'#dd7958', cat:'#9d86db', dragon:'#c5d4eb' };
  function draw(ctx, job, id, t, separateLabel=false) {
    const ink = '#353149', paper = '#fffbf2', accent = colors[id] || '#65a3eb';
    const rect = (x,y,w,h,c) => {
      ctx.fillStyle = c;
      ctx.fillRect(Math.round(x),Math.round(y),w,h);
    };
    if (labels[job] && !separateLabel) {
      const label = labels[job];
      const width = 14 + label.length * 11;
      const y = ['magic','think','done','web'].includes(job) ? 3 : 17;
      const left = Math.round(48-width/2);
      rect(left+2,y,width-4,18,ink);
      rect(left,y+2,width,14,ink);
      rect(left+2,y+2,2,14,accent);
      rect(45,y+18,6,2,ink);
      rect(47,y+20,2,2,ink);
      ctx.fillStyle = paper;
      ctx.font = '600 10.5px "Microsoft YaHei UI",sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label,49,y+13);
    }
    const blink = Math.floor(t/3)%2;
    if (job === 'terminal' || job === 'busy' || job === 'code') {
      rect(61,55,25,19,'#60596a');
      rect(63,57,21,15,'#182533');
      rect(57,74,32,3,ink);
      if (job === 'code') {
        for (let i=0;i<5;i++) {
          rect(65+Math.abs(2-i),60+2*i,2,2,'#6fccfc');
          rect(80-Math.abs(2-i),60+2*i,2,2,'#6fccfc');
          rect(74-i,60+2*i,2,2,blink?'#f49d86':paper);
        }
      } else {
        for (let row=0; row<3; row++) {
          const length = Math.min(15,Math.max(0,(t%24-row*7)*2));
          if (length) rect(65,59+row*4,length,2,row===1?'#6fccfc':'#6ee48a');
        }
        if (blink) rect(79,68,3,2,paper);
      }
    } else if (job === 'think') {
      for (let i=0;i<3;i++) {
        const y = 37-Math.max(0,Math.sin(t*.45-i))*6;
        rect(65+8*i,y,5,5,ink);
        rect(66+8*i,y+1,3,3,paper);
      }
    } else if (job === 'web') {
      const y=31+blink;
      rect(69,y,12,20,ink);rect(65,y+4,20,12,ink);
      rect(70,y+2,10,16,'#62bafa');rect(67,y+5,16,10,'#62bafa');
      rect(68,y+9,14,2,paper);
      rect(74+Math.round(Math.sin(t*.25)*4),y+2,2,16,paper);
      rect(78,y+13,2,10,ink);rect(80,y+15,2,6,ink);rect(82,y+17,2,3,ink);
    } else if (job === 'tool') {
      for (let i=0;i<7;i++) rect(60+2*i,70-2*i+blink*2,5,5,ink);
      rect(70,49+blink*2,13,12,ink);
      rect(74,49+blink*2,5,7,paper);
      for (let i=0;i<7;i++) rect(61+2*i,71-2*i+blink*2,3,3,'#abbad0');
    } else if (job === 'read' || job === 'plan') {
      const y = 53 - (job==='read' && t%20>=17 ? 3 : 0);
      rect(62,y,21,24,ink);rect(64,y+2,17,20,paper);
      if (job==='plan') rect(68,y-1,9,4,'#e8aa54');
      for (let i=0;i<3;i++) {
        const step = Math.floor(t/5)%5;
        rect(69,y+6+5*i,10-i,2,i===step?'#5b68e4':'#a7a4ba');
        rect(65,y+6+5*i,3,3,step>i?'#00aa83':accent);
      }
    } else if (job === 'search') {
      const x=64+Math.sin(t*.45)*5, y=48+2*blink;
      for (let i=0;i<5;i++) rect(x+4-2*i,y+11+2*i,4,4,ink);
      rect(x,y,14,14,ink);rect(x-2,y+3,18,8,ink);
      rect(x+2,y+2,10,10,'#84d1ff');rect(x+3,y+3,4,3,paper);
    } else if (job === 'ask') {
      rect(71,48,3,30,'#996440');
      rect(63,37,20,23,ink);rect(65,39,16,19,paper);
      ctx.font='bold 18px "Segoe UI"';ctx.fillStyle='#c63760';ctx.textAlign='center';ctx.fillText('?',73,55);
    } else if (job === 'magic') {
      for (let i=0;i<5;i++) rect(45-3*i,32+3*i,6+6*i,3,i===3?'#f9b638':'#6445bf');
      rect(30,46,36,3,'#47368b');
      for (let i=0;i<6;i++) rect(66+2*i,56-(2+blink)*i,3,3,'#975735');
      rect(72,45-blink*6,11,3,'#fbb82b');rect(76,41-blink*6,3,11,'#fbb82b');
    } else if (job === 'summon') {
      for (const x of [8,74]) {
        const y = 64+((x===8?blink:1-blink)*3);
        rect(x,y,14,9,accent);rect(x-2,y+5,18,3,accent);
        for (const dx of [3,9]) {rect(x+dx,y+2,2,3,ink);rect(x+dx,y+9,2,3,accent);}
      }
    } else if (job === 'juggle') {
      for (let i=0;i<3;i++) {
        const f = (t/17+i/3)%1;
        const u = Math.min(1,f/.75);
        const x = f < .75 ? 67 - 44*u : 23 + 44*(f-.75)*4;
        const y = 41-4*27*u*(1-u);
        rect(x,y,6,6,['#ef5168','#ffbe29','#3b9ff1'][i]);rect(x+1,y+1,2,2,paper);
      }
    } else if (job === 'moonwalk') {
      const y = Math.min(59,29+t*5);
      rect(30,y,36,3,ink);
      for (const x of [33,51]) {rect(x,y,12,7,ink);if (t%10 < 3) rect(x+2,y+1,3,2,paper);}
    }
  }
  return { pets, labels, category, pose, draw };
});
