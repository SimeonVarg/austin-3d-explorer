// Lady Bird Lake approach, local metres. Use the same path for playback and offline review.
export function lakePose(t) {
  t = Math.max(0, Math.min(1, t));
  const u = t*t*(3-2*t), s = Math.sin(Math.PI*u);
  const eye = [-205-213*u+65*s, 310-77*u, 4230-770*u];
  const target = [-460+429*u+60*s, 40+120*u, 2150+614*u];
  const [x,y,z] = eye.map((v,i)=>v-target[i]);
  return {target, distance:Math.hypot(x,y,z), polarDeg:Math.atan2(Math.hypot(x,z),y)*180/Math.PI, azimuthDeg:Math.atan2(x,z)*180/Math.PI};
}

export async function installLake(view) {
  const draw = t => {
    const pose = lakePose(t);
    // Keep the tower in the portrait crop, even at the lake end.
    const narrow = Math.max(0, 1-innerWidth/innerHeight);
    pose.azimuthDeg -= narrow * 23 * (1 - t*t*(3-2*t));
    view.placeCamera(pose);
    view.redraw();
  };
  const button = document.createElement('button');
  button.id = 'lake-flight';
  button.type = 'button';
  const css = document.createElement('style');
  css.textContent = `
    #lake-flight {position:fixed;left:50%;transform:translateX(-50%);bottom:calc(76px + env(safe-area-inset-bottom));z-index:30;
      background:#13252cec;border:1px solid #ffffff80;color:white;padding:13px 21px;border-radius:30px;
      white-space:nowrap;font:600 14px system-ui;cursor:pointer;box-shadow:0 4px 18px #06202940}
    #lake-flight:hover {background:#143c49}
    .lake-running :is(#labels,#hud,#controls-hint,#markers){visibility:hidden!important}`;
  let handle = 0;
  const stop = () => {
    cancelAnimationFrame(handle);
    handle = 0;
    document.body.classList.remove('lake-running');
    button.textContent = '↻  Fly to Waterline';
  };
  const start = () => {
    if (handle) return stop();
    let lastTime, elapsed = 0;
    button.textContent = 'Take control';
    document.body.classList.add('lake-running');
    const frame = now => {
      // Avoid skipping entire sections if a shader compiles or the tab was hidden.
      elapsed += Math.min(100, now - (lastTime ?? now));
      lastTime = now;
      const t = Math.min(1, elapsed/8000);
      draw(t);
      if (t === 1) stop();
      else handle = requestAnimationFrame(frame);
    };
    handle = requestAnimationFrame(frame);
  };
  let touched = false;
  for (const event of ['keydown','wheel','pointerdown']) {
    window.addEventListener(event, e => {
      if (e.target === button && e.key !== 'Escape') return;
      touched = true;
      if (handle) stop();
    }, {capture:true,passive:true});
  }
  await view.ready;
  if (!touched) {
    draw(0);
    // Warm the actual lake viewpoint before offering playback. Never trap manual input.
    const deadline = performance.now()+12000;
    let calm = 0;
    while (!touched && calm < 3 && performance.now()<deadline) {
      await new Promise(resolve=>setTimeout(resolve,250));
      const s = view.tiles();
      calm = s.loading || s.wanting || s.fading ? 0 : calm+1;
    }
  }
  button.textContent = 'Fly to Waterline';
  button.onclick = start;
  document.head.append(css);
  document.body.append(button);
}
