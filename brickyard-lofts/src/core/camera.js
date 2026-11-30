import * as THREE from 'three';

// Orbit-style camera rig. A pose is { target: [x, y, z], azimuth, polar, distance }.
// azimuth 0 looks at the building from straight in front (+Z); positive swings toward +X. polar is the angle above the horizon.
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2); // cubic in-out

export function createRig(camera, canvas) {
  const cur = { tx: 0, ty: 6, tz: 0, az: 0.5, po: 0.3, dist: 50 };
  let from = null, to = null, t = 0, dur = 1;
  const user = { az: 0, po: 0, zoom: 1 };           // drag / wheel offsets on top of the pose
  const userTo = { az: 0, po: 0, zoom: 1 };
  const shift = { x: 0, y: 0, tx: 0, ty: 0 };       // view offset (fractions of the viewport) to centre the scene in the free area
  const target = new THREE.Vector3();
  let moved = 0;

  const flat = (p) => ({ tx: p.target[0], ty: p.target[1], tz: p.target[2], az: p.azimuth, po: p.polar, dist: p.distance });
  function goTo(pose, duration = 1.2) {
    from = { ...cur }; to = flat(pose); t = 0; dur = Math.max(0.001, duration);
    userTo.az = 0; userTo.po = 0; userTo.zoom = 1;
  }
  function jump(pose) { Object.assign(cur, flat(pose)); from = to = null; user.az = user.po = userTo.az = userTo.po = 0; user.zoom = userTo.zoom = 1; }
  function setShift(x, y) { shift.tx = x; shift.ty = y; }

  // Pointer drag orbits. A drag of more than a few pixels is reported through wasDrag() so main.js can ignore the click.
  const ptr = { down: false, x: 0, y: 0, id: -1 };
  canvas.addEventListener('pointerdown', (e) => { ptr.down = true; ptr.x = e.clientX; ptr.y = e.clientY; ptr.id = e.pointerId; moved = 0; });
  window.addEventListener('pointermove', (e) => {
    if (!ptr.down || e.pointerId !== ptr.id) return;
    const dx = e.clientX - ptr.x, dy = e.clientY - ptr.y;
    ptr.x = e.clientX; ptr.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
    userTo.az = THREE.MathUtils.clamp(userTo.az - dx * 0.005, -1.1, 1.1);
    userTo.po = THREE.MathUtils.clamp(userTo.po + dy * 0.004, -0.25, 0.7);
  });
  const up = (e) => { if (e.pointerId === ptr.id) ptr.down = false; };
  window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); userTo.zoom = THREE.MathUtils.clamp(userTo.zoom * (e.deltaY > 0 ? 1.08 : 0.92), 0.55, 1.5); }, { passive: false });
  const wasDrag = () => moved > 8;

  function update(dt, w, h) {
    if (to) {
      t = Math.min(1, t + dt / dur);
      const k = ease(t);
      for (const key in cur) cur[key] = from[key] + (to[key] - from[key]) * k;
      if (t >= 1) from = to = null;
    }
    const s = Math.min(1, dt * 8);
    user.az += (userTo.az - user.az) * s; user.po += (userTo.po - user.po) * s; user.zoom += (userTo.zoom - user.zoom) * s;
    shift.x += (shift.tx - shift.x) * Math.min(1, dt * 5); shift.y += (shift.ty - shift.y) * Math.min(1, dt * 5);

    const az = cur.az + user.az, po = THREE.MathUtils.clamp(cur.po + user.po, 0.04, 1.35), d = cur.dist * user.zoom;
    target.set(cur.tx, cur.ty, cur.tz);
    camera.position.set(target.x + d * Math.sin(az) * Math.cos(po), Math.max(0.6, target.y + d * Math.sin(po)), target.z + d * Math.cos(az) * Math.cos(po));
    camera.lookAt(target);
    if (Math.abs(shift.x) > 0.001 || Math.abs(shift.y) > 0.001) camera.setViewOffset(w, h, -shift.x * w, -shift.y * h, w, h);
    else if (camera.view && camera.view.enabled) camera.clearViewOffset();
  }

  // True when the camera sits exactly on a named pose: no flight in progress and no drag or zoom offset.
  const near0 = (x) => Math.abs(x) < 0.004;
  const atPose = () => !to && near0(user.az) && near0(user.po) && near0(user.zoom - 1) && near0(userTo.az) && near0(userTo.po) && near0(userTo.zoom - 1);

  return { goTo, jump, setShift, update, wasDrag, get moving() { return !!to; }, get atPose() { return atPose(); } };
}
