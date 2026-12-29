// MoyuPals · Pixel Companion derivative, modified 2026-12-25. GPL-3.0-only.
const mascotModule = globalThis.__agDualMascotRig;

function createStage(element) {
  let rig = null;
  let config = { mascot: 'off', minis: [], pot: null, presentation: {}, positions: {}, stacks: {} };
  let draft = null;
  let power = { active:false, eco:true, jobs:{}, travelling:false };
  // Use display timestamps for desktop walking as well as on-stage motion.
  // A fixed 33 ms interval can round up to 47 ms on Windows.
  let stepRequest=0, nextStep=0;
  function clockWalk(now) {
    stepRequest=0;
    if (!power.travelling) return;
    // Keep group falls on display frames. Throttle ordinary walks only.
    if (power.phase==='down') {
      nextStep=0;
      companion.walkFrame();
    } else if (now+.5>=nextStep) {
      const ms=1000/(power.eco ? 30 : 60);
      nextStep=nextStep && now<nextStep+ms ? nextStep+ms : now+ms;
      companion.walkFrame();
    }
    stepRequest=requestAnimationFrame(clockWalk);
  }
  const mountOptions = {
    camp: 'gpt', troupe: globalThis.MoyuTroupe, activity:globalThis.MoyuActivity,
    keepTowerSilhouettes:true, prismTower:true, freeRoam:true, retainFrameWhenHidden:true,
    eco: () => power.eco, onFeature: value => companion.stageBusy(value)
  };
  // Copy only the pet's small pixel canvas, never any desktop content.
  let buffer,ctx;
  mountOptions.lift=(id,grip,near)=>companion.lift(id,grip,near);
  mountOptions.localBodies=companion.localBodies;
  function closeTrail(token,accepted=true){
    document.documentElement.removeAttribute('data-trail');
    element.style.left='';
    companion.trailEnd(token,accepted);
  }
  mountOptions.onTrailEnd=closeTrail;
  mountOptions.onShowRoom=companion.showRoom;
  companion.onTrail(info=>{
    if(info.abort){rig?.stopTrail();return;}
    if(info.recall){rig?.recallTrail();return;}
    document.documentElement.setAttribute('data-trail','');
    element.style.left=info.offset+'px';
    if(!rig?.beginTrail(info))closeTrail(info.token,false);
  });
  mountOptions.paintPet=(ent,cx,busy)=>{
    const mini=ent.kind==='mini', width=mini?40:96,height=mini?32:84;
    if(!buffer){
      buffer=document.createElement('canvas');
      buffer.width=96;buffer.height=84;
      ctx=buffer.getContext('2d',{willReadFrequently:true});
      ctx.imageSmoothingEnabled=false;
    }
    ctx.clearRect(0,0,width,height);
    ctx.save();
    if(ent.outside.action==='dangle' && ent.outside.dir) {
      ctx.translate(width/2,height-5);
      ctx.rotate(-ent.outside.dir*.12);
      ctx.translate(-width/2,5-height);
    }
    ctx.drawImage(ent.canvas,0,0,width,height);
    ctx.restore();
    if(ent.actionLayer && !ent.actionLayer.hidden)ctx.drawImage(ent.actionLayer,0,0,width,height);
    if(ent.outside.snap){
      // Two small in-facing notches indicate a valid seat on the next pet.
      for(const side of [-1,1]){
        for(let k=-2;k<=2;k++){
          const x=width/2+side*((mini?12:26)+Math.abs(k)*2)-1;
          const y=height-(mini?15:11)+k*2;
          ctx.fillStyle='#254368';
          ctx.fillRect(x-1,y-1,5,4);
          ctx.fillStyle='#64ffcf';
          ctx.fillRect(x,y,3,2);
        }
      }
    }
    companion.paintPet(ent.id,{cx,busy,width,height,data:ctx.getImageData(0,0,width,height).data});
  };
  function applyPower() {
    element.toggleAttribute('data-away', !power.active);
    element.dataset.host = power.kind || '';
    element.dataset.travelling = String(power.travelling);
    element.dataset.location = power.phase || 'home';
    mountOptions.camp = {openai:'gpt',claude:'claude',antigravity:'gemini'}[power.kind] || 'gpt';
    rig?.setState({ camp:mountOptions.camp, jobs:power.jobs, travelling:power.travelling, direction:power.direction });
    rig?.syncPowerState();
  }
  companion.onPower(state => {
    power = state;
    applyPower();
    if (power.travelling && !stepRequest) stepRequest=requestAnimationFrame(clockWalk);
    else if (!power.travelling) {
      cancelAnimationFrame(stepRequest);
      stepRequest=nextStep=0;
    }
  });
  companion.onInset(px => { element.style.bottom = px + 'px'; });
  companion.onCue(action => {
    rig?.teamCue(action);
  });
  mountOptions.onPlace = (id, position) => {
    if (draft) draft.positions[id] = position;
  };
  function clearOfObstacle(center, half, top, bottom, min, max) {
    const obstacle = mountOptions.obstacle;
    if (!obstacle || top >= obstacle.y + obstacle.height || bottom <= obstacle.y) return center;
    const left = Math.floor(obstacle.x - half - 6);
    const right = Math.ceil(obstacle.x + obstacle.width + half + 6);
    if (center <= left || center >= right) return center;
    if (left >= min && (right > max || center - left <= right - center)) return left;
    return right <= max ? right : center;
  }
  mountOptions.avoidObstacle = clearOfObstacle;

  let habitatPosition = null;
  let drag = null;
  mountOptions.isPropDragging = () => Boolean(drag);
  let habitatReturnTimer;
  const propSelector = '.ag-v2-habitat-prop';

  mountOptions.onReturnHome = () => {
    if (!draft && !drag && habitatPosition !== config.pot) {
      const prop = element.querySelector(propSelector);
      if (prop) {
        clearTimeout(habitatReturnTimer);
        prop.dataset.returning = '1';
        habitatReturnTimer = setTimeout(() => { delete prop.dataset.returning; }, 900);
      }
      habitatPosition = config.pot;
    }
    requestAnimationFrame(positionHabitat);
  };

  function habitatCenter(width) {
    if (Number.isFinite(habitatPosition?.x)) return habitatPosition.x * width;
    if (habitatPosition) return width - 12 - habitatPosition.right;
    return 22;
  }

  function positionHabitat() {
    const prop = element.querySelector(propSelector);
    if (!rig || !prop || drag || element.clientWidth < 32) return;
    if (config.habitat === 'hidden') {
      delete mountOptions.roamLeft;
      rig.refreshPlacement();
      return;
    }
    const width = element.clientWidth;
    const bottom = Math.max(0, Math.min(element.clientHeight - 30, habitatPosition?.bottom ?? 2));
    const cx = Math.max(14, Math.min(width - 14, habitatCenter(width)));
    const safe = clearOfObstacle(cx, 12, -bottom - 30, -bottom, 14, width - 14);
    prop.style.left = 'auto';
    prop.style.right = (width - 12 - safe) + 'px';
    prop.style.bottom = bottom + 'px';
    const left = Math.round(safe + 12);
    if (mountOptions.roamLeft !== left) {
      mountOptions.roamLeft = left;
      rig.refreshPlacement();
    }
  }

  const resize = new ResizeObserver(() => {
    rig?.refreshPlacement();
    requestAnimationFrame(positionHabitat);
  });
  resize.observe(element);

  element.addEventListener('pointerdown', (event) => {
    const prop = event.target.closest(propSelector);
    if (event.button !== 0 || !prop) return;
    const style = getComputedStyle(prop);
    const right = parseFloat(style.right);
    const bottom = parseFloat(style.bottom);
    if (prop.dataset.returning) {
      prop.style.right = `${right}px`;
      prop.style.bottom = `${bottom}px`;
    }
    clearTimeout(habitatReturnTimer);
    delete prop.dataset.returning;
    drag = {
      prop, id: event.pointerId, x: event.clientX, y: event.clientY,
      right, bottom, width: element.clientWidth, height: element.clientHeight,
      lastX: event.clientX, lastAt: performance.now(), tilt: 0, moved: false,
    };
    try { prop.setPointerCapture(event.pointerId); } catch {}
    event.preventDefault();
  });
  window.addEventListener('pointermove', (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 2) return;
    drag.moved = true;
    drag.prop.dataset.dragging = '1';
    const { width, height } = drag;
    const now = performance.now();
    const speed = (event.clientX - drag.lastX) * 16 / Math.max(8, now - drag.lastAt);
    drag.tilt += (Math.max(-12, Math.min(12, -speed * .65)) - drag.tilt) * .42;
    drag.lastX = event.clientX;
    drag.lastAt = now;
    habitatPosition = {
      x: Math.max(14, Math.min(width - 14, width - 12 - drag.right + dx)) / width,
      bottom: Math.max(0, Math.min(height - 30, Math.round(drag.bottom - dy))),
    };
    const tx = habitatPosition.x * width - (width - 12 - drag.right);
    const ty = drag.bottom - habitatPosition.bottom;
    drag.prop.style.transform = 'translate3d(' + tx + 'px,' + ty + 'px,0) rotate(' + drag.tilt.toFixed(2) + 'deg)';
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    window.addEventListener(type, (event) => {
      if (!drag || drag.id !== event.pointerId) return;
      delete drag.prop.dataset.dragging;
      if (drag.moved && draft) draft.pot = habitatPosition;
      drag.prop.style.transform = '';
      drag = null;
      positionHabitat();
    });
  }

  function update(next) {
    if (!next) return;
    const changed = next.mascot !== config.mascot || next.minis.join() !== config.minis.join();
    const previousBehavior = config.behavior;
    const previousPresentation = config.presentation;
    const habitatChanged = next.habitat !== config.habitat;
    const needsMount = changed || !rig;
    if (!drag && !draft && (needsMount || JSON.stringify(next.pot) !== JSON.stringify(config.pot))) habitatPosition = next.pot;
    config = next;
    mountOptions.behavior = next.behavior;
    mountOptions.presentation = next.presentation;
    mountOptions.positions = draft?.positions ?? next.positions;
    mountOptions.stacks = draft?.stacks ?? next.stacks;
    mountOptions.rainbow = next.rainbow;
    if (needsMount) {
      rig?.dispose();
      companion.stageBusy(false);
      mountOptions.mascot = next.mascot;
      mountOptions.miniCrabIds = next.minis;
      rig = next.mascot === 'off' ? null : mascotModule.mountDualMascotStage(element, mountOptions);
      applyPower();
    }
    if (needsMount || habitatChanged) rig?.setHabitatPreview(next.habitat);
    if (rig) {
      for (const actor of element.querySelectorAll('[data-mascot-id], [data-mini-crab]')) {
        const id = actor.dataset.mascotId || actor.dataset.miniCrab;
        actor.dataset.appearance = next.presentation[id]?.appearance ?? 'original';
      }
    }
    if (rig && !needsMount && JSON.stringify(previousBehavior) !== JSON.stringify(next.behavior)) rig.refreshBehavior(previousBehavior);
    if (rig && JSON.stringify(previousPresentation) !== JSON.stringify(next.presentation)) {
      rig.refreshPresentation();
      for (const id of Object.keys(previousPresentation)) {
        if (previousPresentation[id]?.effect === false && next.presentation[id]?.effect !== false) rig.previewCharacter(id);
      }
    }
    requestAnimationFrame(positionHabitat);
  }

  function arrange(command) {
    if (!rig) return;
    if (command === 'stack') {
      rig.stackTrio();
    } else if (command === 'home') rig.returnHome();
    requestAnimationFrame(positionHabitat);
  }

  function setObstacle(obstacle) {
    mountOptions.obstacle = obstacle;
    rig?.refreshPlacement();
    requestAnimationFrame(positionHabitat);
  }

  function teamAction(action) {
    if (!rig) return;
    if (action === 'togglePhase') rig.togglePhase();
    else if (action === 'rainbow') rig.playRainbow();
    else if (action === 'unstack' && rig.stepDown()) return;
    else rig.triggerDemo(action);
    if (action === 'campSwitch') mountOptions.camp = rig.getLayoutSnapshot().camp;
    if (action === 'unstack') requestAnimationFrame(positionHabitat);
  }

  function beginLayout() {
    if (!rig || draft) return false;
    draft = { positions: { ...config.positions }, stacks: { ...config.stacks }, pot: config.pot };
    mountOptions.editingLayout = true;
    mountOptions.positions = draft.positions;
    mountOptions.stacks = draft.stacks;
    habitatPosition = draft.pot;
    clearTimeout(habitatReturnTimer);
    const prop = element.querySelector(propSelector);
    if (prop) delete prop.dataset.returning;
    rig.showHome(true);
    requestAnimationFrame(positionHabitat);
    return true;
  }

  function getLayout() {
    const width = element.clientWidth;
    const center = Math.max(14, Math.min(width - 14, habitatCenter(width)));
    return { ...rig.captureLayout(), pot: { x: center / width, bottom: habitatPosition?.bottom ?? 2 } };
  }

  function endLayout(saved = config) {
    draft = null;
    mountOptions.editingLayout = false;
    habitatPosition = saved.pot;
    update(saved);
    rig?.showHome();
  }

  function interactionState() {
    const state = rig?.getLayoutSnapshot();
    const count = (state?.actors.length ?? 0) + (state?.minis.length ?? 0);
    return {
      dozing: state?.dozing === true,
      freeActors: state?.actors.filter(a=>!state.jobs[a.id]).length ?? 0,
      tower: Boolean(state?.towers.length),
      fullTower: state?.towers.some((members) => members.length === count) === true,
    };
  }

  return {
    update, arrange, setObstacle, teamAction, beginLayout, getLayout, endLayout, interactionState,
    outside: msg=>rig?.outside(msg),
    encounter: event=>rig?.encounter(event),
    snapshot: () => rig?.getLayoutSnapshot(),
    cycleStatus: () => rig?.getCycleStatus(),
    characterAction: (id, action) => rig?.performCharacter(id, action),
    preview: (id) => rig?.previewCharacter(id),
  };
}
