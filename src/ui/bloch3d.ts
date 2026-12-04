export interface Vec3 { x: number; y: number; z: number }
export interface BlochOptions {
  label: string;
  dark?: boolean;
  reducedMotion?: boolean;
  onViewChange?: (yaw: number, pitch: number) => void;
}
export interface BlochSphere {
  setVector(v: Vec3, anim?: { duration: number; rotation?: { axis: Vec3; angle: number } }): void;
  setView(yaw: number, pitch: number): void;
  resetView(): void;
  destroy(): void;
}

interface Projection { x: number; y: number; depth: number }
interface VectorAnimation {
  from: Vec3; to: Vec3; fromLength: number; toLength: number;
  start: number; duration: number;
  rotation: { axis: Vec3; angle: number } | null;
}
interface ViewAnimation { fromYaw: number; fromPitch: number; toYaw: number; start: number }

const TAU = Math.PI * 2;
const DEFAULT_YAW = Math.PI / 6;
const DEFAULT_PITCH = Math.PI / 9;
const MAX_PITCH = Math.PI * 4 / 9;
const FONT = 'ui-monospace, "JetBrains Mono", monospace';
const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));
const magnitude = (v: Vec3) => Math.hypot(v.x, v.y, v.z);
const scale = (v: Vec3, n: number): Vec3 => ({ x: v.x * n, y: v.y * n, z: v.z * n });
const ease = (t: number) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

function normalized(v: Vec3): Vec3 {
  const length = magnitude(v);
  return length > 1e-12 ? scale(v, 1 / length) : { x: 0, y: 0, z: 0 };
}
function rotate(v: Vec3, axis: Vec3, angle: number): Vec3 {
  const c = Math.cos(angle), s = Math.sin(angle);
  const dot = axis.x * v.x + axis.y * v.y + axis.z * v.z;
  return {
    x: v.x * c + (axis.y * v.z - axis.z * v.y) * s + axis.x * dot * (1 - c),
    y: v.y * c + (axis.z * v.x - axis.x * v.z) * s + axis.y * dot * (1 - c),
    z: v.z * c + (axis.x * v.y - axis.y * v.x) * s + axis.z * dot * (1 - c),
  };
}

export function createBlochSphere(container: HTMLElement, opts: BlochOptions): BlochSphere {
  const canvas = document.createElement("canvas");
  const ctx2d = canvas.getContext("2d");
  if (!ctx2d) throw new Error("Canvas 2D is not available");
  const ctx: CanvasRenderingContext2D = ctx2d; // keeps the narrowing inside closures
  const dark = opts.dark === true, reducedMotion = opts.reducedMotion === true;
  const arrowColor = dark ? "#C9C4FF" : "#2A2550";
  const frontLine = dark ? "rgba(255,255,255,.18)" : "#D1D1D6";
  const backLine = dark ? "rgba(255,255,255,.18)" : "#E5E5EA";
  const labelColor = dark ? "rgba(255,255,255,.55)" : "#8E8E93";
  canvas.style.width = "100%";
  canvas.style.display = "block";
  canvas.style.touchAction = "none";
  canvas.setAttribute("role", "img");
  container.appendChild(canvas);

  let size = 1, dpr = 1, raf = 0, lastFrame = 0;
  let destroyed = false, dragging = false, moved = false;
  let current: Vec3 = { x: 0, y: 0, z: 1 };
  let yaw = DEFAULT_YAW, pitch = DEFAULT_PITCH;
  let vectorAnimation: VectorAnimation | null = null;
  let viewAnimation: ViewAnimation | null = null;
  let trail: Vec3[] = [];
  let pointerId = -1, lastX = 0, lastY = 0, downX = 0, downY = 0, lastMoveTime = 0;
  let yawVelocity = 0, pitchVelocity = 0;
  let lastTap = 0, lastTapX = 0, lastTapY = 0;

  function project(v: Vec3): Projection {
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const radius = size * 0.34;
    return {
      x: size / 2 + radius * (-sy * v.x + cy * v.y),
      y: size / 2 + radius * (sp * cy * v.x + sp * sy * v.y - cp * v.z),
      depth: cp * cy * v.x + cp * sy * v.y + sp * v.z,
    };
  }
  function invalidate(): void {
    if (!destroyed && raf === 0) raf = requestAnimationFrame(tick);
  }
  function resize(): void {
    if (destroyed) return;
    size = Math.max(1, container.getBoundingClientRect().width);
    dpr = window.devicePixelRatio || 1;
    canvas.style.height = `${size}px`;
    const pixels = Math.max(1, Math.round(size * dpr));
    if (canvas.width !== pixels || canvas.height !== pixels) {
      canvas.width = pixels;
      canvas.height = pixels;
    }
    invalidate();
  }

  function updateVector(now: number): void {
    const animation = vectorAnimation;
    if (!animation) return;
    const t = clamp((now - animation.start) / animation.duration, 0, 1);
    if (t === 1) {
      current = { ...animation.to };
      vectorAnimation = null;
      trail = [];
      return;
    }
    const e = ease(t);
    if (animation.rotation) {
      const turned = rotate(animation.from, animation.rotation.axis, animation.rotation.angle * e);
      const length = animation.fromLength + (animation.toLength - animation.fromLength) * e;
      const direction = animation.fromLength > 1e-12
        ? scale(turned, 1 / animation.fromLength) : normalized(animation.to);
      current = scale(direction, length);
      trail.push({ ...current });
      if (trail.length > 56) trail.shift();
    } else {
      current = {
        x: animation.from.x + (animation.to.x - animation.from.x) * e,
        y: animation.from.y + (animation.to.y - animation.from.y) * e,
        z: animation.from.z + (animation.to.z - animation.from.z) * e,
      };
    }
  }
  function notifyView(): void { opts.onViewChange?.(yaw, pitch); }
  function updateView(now: number, dt: number): void {
    if (viewAnimation) {
      const animation = viewAnimation;
      const t = clamp((now - animation.start) / 420, 0, 1), e = ease(t);
      yaw = animation.fromYaw + (animation.toYaw - animation.fromYaw) * e;
      pitch = animation.fromPitch + (DEFAULT_PITCH - animation.fromPitch) * e;
      if (t === 1) {
        yaw = DEFAULT_YAW; pitch = DEFAULT_PITCH; viewAnimation = null;
      }
      notifyView();
    } else if (!dragging && !reducedMotion && dt > 0) {
      yaw += yawVelocity * dt;
      const nextPitch = pitch + pitchVelocity * dt;
      pitch = clamp(nextPitch, -MAX_PITCH, MAX_PITCH);
      if (pitch !== nextPitch) pitchVelocity = 0;
      const friction = Math.exp(-4.8 * dt);
      yawVelocity *= friction; pitchVelocity *= friction;
      if (Math.abs(yawVelocity) < 0.015) yawVelocity = 0;
      if (Math.abs(pitchVelocity) < 0.015) pitchVelocity = 0;
      if (yawVelocity !== 0 || pitchVelocity !== 0) notifyView();
    }
  }
  function tick(now: number): void {
    raf = 0;
    if (destroyed) return;
    const dt = lastFrame === 0 ? 0 : Math.min((now - lastFrame) / 1000, 0.05);
    lastFrame = now;
    updateVector(now);
    updateView(now, dt);
    if (destroyed) return;
    draw();
    const inertia = !dragging && Math.abs(yawVelocity) + Math.abs(pitchVelocity) > 0;
    if (vectorAnimation || viewAnimation || inertia) invalidate();
    else lastFrame = 0;
  }

  function pointerDown(event: PointerEvent): void {
    if (destroyed || dragging || event.button !== 0) return;
    event.preventDefault();
    dragging = true; moved = false; pointerId = event.pointerId;
    lastX = downX = event.clientX; lastY = downY = event.clientY;
    lastMoveTime = event.timeStamp;
    yawVelocity = 0; pitchVelocity = 0; viewAnimation = null;
    canvas.setPointerCapture(event.pointerId);
  }
  function pointerMove(event: PointerEvent): void {
    if (!dragging || event.pointerId !== pointerId) return;
    const dx = event.clientX - lastX, dy = event.clientY - lastY;
    const dt = Math.max(8, event.timeStamp - lastMoveTime) / 1000;
    const dyaw = dx * 0.008, dpitch = dy * 0.008;
    yaw += dyaw;
    pitch = clamp(pitch + dpitch, -MAX_PITCH, MAX_PITCH);
    yawVelocity = yawVelocity * 0.55 + dyaw / dt * 0.45;
    pitchVelocity = pitchVelocity * 0.55 + dpitch / dt * 0.45;
    moved ||= Math.hypot(event.clientX - downX, event.clientY - downY) > 6;
    lastX = event.clientX; lastY = event.clientY; lastMoveTime = event.timeStamp;
    notifyView();
    if (!destroyed) invalidate();
  }
  function endPointer(event: PointerEvent): void {
    if (!dragging || event.pointerId !== pointerId) return;
    dragging = false; pointerId = -1;
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    if (reducedMotion || event.timeStamp - lastMoveTime > 90) {
      yawVelocity = 0; pitchVelocity = 0;
    }
    invalidate();
  }
  function pointerUp(event: PointerEvent): void {
    const tap = dragging && !moved && event.pointerType !== "mouse";
    endPointer(event);
    if (!tap || destroyed) return;
    const now = performance.now();
    if (now - lastTap < 320 && Math.hypot(event.clientX - lastTapX, event.clientY - lastTapY) < 28) {
      lastTap = 0;
      resetView();
    } else {
      lastTap = now; lastTapX = event.clientX; lastTapY = event.clientY;
    }
  }
  function doubleClick(event: MouseEvent): void {
    event.preventDefault();
    resetView();
  }

  function setVector(v: Vec3, anim?: { duration: number; rotation?: { axis: Vec3; angle: number } }): void {
    if (destroyed) return;
    trail = [];
    if (reducedMotion || !anim || !(anim.duration > 0)) {
      current = { ...v }; vectorAnimation = null;
    } else {
      const axis = anim.rotation ? normalized(anim.rotation.axis) : { x: 0, y: 0, z: 0 };
      vectorAnimation = {
        from: { ...current }, to: { ...v },
        fromLength: magnitude(current), toLength: magnitude(v),
        start: performance.now(), duration: anim.duration,
        rotation: anim.rotation && magnitude(axis) > 0
          ? { axis, angle: anim.rotation.angle } : null,
      };
      if (vectorAnimation.rotation) trail = [{ ...current }];
    }
    invalidate();
  }
  function setView(nextYaw: number, nextPitch: number): void {
    if (destroyed) return;
    yaw = nextYaw; pitch = clamp(nextPitch, -MAX_PITCH, MAX_PITCH);
    yawVelocity = 0; pitchVelocity = 0; viewAnimation = null;
    invalidate();
  }
  function resetView(): void {
    if (destroyed) return;
    yawVelocity = 0; pitchVelocity = 0;
    if (reducedMotion) {
      yaw = DEFAULT_YAW; pitch = DEFAULT_PITCH; viewAnimation = null;
      notifyView();
    } else {
      viewAnimation = {
        fromYaw: yaw, fromPitch: pitch,
        toYaw: DEFAULT_YAW + Math.round((yaw - DEFAULT_YAW) / TAU) * TAU,
        start: performance.now(),
      };
    }
    invalidate();
  }

  function strokeSegments(points: Projection[], front: boolean, color: string, width: number): void {
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = width;
    ctx.globalAlpha = front || !dark ? 1 : 0.55;
    if (!front) ctx.setLineDash([2.5, 3.5]);
    ctx.beginPath();
    for (let i = 1; i < points.length; i++) {
      if (((points[i - 1].depth + points[i].depth) >= 0) !== front) continue;
      ctx.moveTo(points[i - 1].x, points[i - 1].y);
      ctx.lineTo(points[i].x, points[i].y);
    }
    ctx.stroke();
    ctx.restore();
  }
  function drawCurve(point: (t: number) => Vec3): void {
    const points: Projection[] = [];
    for (let i = 0; i <= 128; i++) points.push(project(point(i / 128 * TAU)));
    strokeSegments(points, false, backLine, 0.75);
    strokeSegments(points, true, frontLine, 0.8);
  }
  function drawAxis(v: Vec3): void {
    const points = [project(scale(v, -1.03)), project({ x: 0, y: 0, z: 0 }), project(scale(v, 1.03))];
    strokeSegments(points, false, backLine, 0.7);
    strokeSegments(points, true, frontLine, 0.8);
  }
  function drawLabel(text: string, v: Vec3): void {
    const p = project(scale(v, 1.19));
    ctx.save();
    ctx.fillStyle = labelColor;
    ctx.globalAlpha = 0.35 + 0.65 * clamp(p.depth * 2 + 0.5, 0, 1);
    ctx.font = `11px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(text, p.x, p.y);
    ctx.restore();
  }
  function drawTrail(): void {
    if (trail.length < 2) return;
    ctx.save();
    ctx.strokeStyle = arrowColor; ctx.lineWidth = 1.4;
    for (let i = 1; i < trail.length; i++) {
      const a = project(trail[i - 1]), b = project(trail[i]);
      ctx.globalAlpha = 0.24 * i / (trail.length - 1) * (b.depth < 0 ? 0.55 : 1);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    ctx.restore();
  }

  function drawArrow(): void {
    const length = magnitude(current);
    const centre = project({ x: 0, y: 0, z: 0 });
    ctx.save();
    ctx.strokeStyle = arrowColor; ctx.fillStyle = arrowColor;
    if (length < 0.02) {
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(centre.x, centre.y, 3.2, 0, TAU); ctx.stroke();
      ctx.restore();
      return;
    }
    const tip = project(current);
    const shadow = project({ x: current.x, y: current.y, z: 0 });
    ctx.globalAlpha = 0.24; ctx.lineWidth = 0.8; ctx.setLineDash([2, 3]);
    ctx.beginPath(); ctx.moveTo(tip.x, tip.y); ctx.lineTo(shadow.x, shadow.y); ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(shadow.x, shadow.y, 1.7, 0, TAU); ctx.fill();
    const dx = tip.x - centre.x, dy = tip.y - centre.y;
    const screenLength = Math.hypot(dx, dy);
    const foreshortening = clamp(screenLength / (length * size * 0.34), 0, 1);
    ctx.globalAlpha = tip.depth < 0 ? 0.6 : 1;
    ctx.lineWidth = 2.5; ctx.lineCap = "round";
    if (screenLength > 0.5) {
      const ux = dx / screenLength, uy = dy / screenLength;
      const headLength = Math.min(5 + 4 * foreshortening, screenLength * 0.45);
      const halfWidth = 2.1 + 1.8 * foreshortening;
      const bx = tip.x - ux * headLength, by = tip.y - uy * headLength;
      ctx.beginPath(); ctx.moveTo(centre.x, centre.y); ctx.lineTo(bx, by); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
      ctx.lineTo(bx - uy * halfWidth, by + ux * halfWidth);
      ctx.lineTo(bx + uy * halfWidth, by - ux * halfWidth);
      ctx.closePath(); ctx.fill();
    }
    ctx.beginPath(); ctx.arc(tip.x, tip.y, 2.2, 0, TAU); ctx.fill();
    ctx.restore();
  }

  function draw(): void {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    const centre = size / 2, radius = size * 0.34;
    const fill = ctx.createRadialGradient(centre - radius * 0.35, centre - radius * 0.4,
      radius * 0.08, centre, centre, radius);
    fill.addColorStop(0, dark ? "rgba(255,255,255,.08)" : "#FAFAFC");
    fill.addColorStop(1, dark ? "rgba(255,255,255,.04)" : "#EFEFF4");
    ctx.fillStyle = fill;
    ctx.beginPath(); ctx.arc(centre, centre, radius, 0, TAU); ctx.fill();
    ctx.strokeStyle = frontLine; ctx.lineWidth = 0.9; ctx.stroke();
    drawCurve(t => ({ x: Math.cos(t), y: Math.sin(t), z: 0 }));
    drawCurve(t => ({ x: Math.cos(t), y: 0, z: Math.sin(t) }));
    drawCurve(t => ({ x: 0, y: Math.cos(t), z: Math.sin(t) }));
    drawAxis({ x: 1, y: 0, z: 0 }); drawAxis({ x: 0, y: 1, z: 0 }); drawAxis({ x: 0, y: 0, z: 1 });
    drawLabel("|0⟩", { x: 0, y: 0, z: 1 }); drawLabel("|1⟩", { x: 0, y: 0, z: -1 });
    drawLabel("|+⟩", { x: 1, y: 0, z: 0 }); drawLabel("|+i⟩", { x: 0, y: 1, z: 0 });
    drawTrail(); drawArrow();
    ctx.fillStyle = labelColor; ctx.font = `11px ${FONT}`;
    ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.fillText(opts.label, 12, 14);
    const fixed = (n: number) => (Math.abs(n) < 0.005 ? 0 : n).toFixed(2);
    canvas.setAttribute("aria-label", `${opts.label}: x ${fixed(current.x)}, y ${fixed(current.y)}, z ${fixed(current.z)}, length ${magnitude(current).toFixed(2)}`);
  }

  function destroy(): void {
    if (destroyed) return;
    destroyed = true;
    if (raf !== 0) cancelAnimationFrame(raf);
    observer.disconnect();
    if (pointerId !== -1 && canvas.hasPointerCapture(pointerId)) canvas.releasePointerCapture(pointerId);
    canvas.removeEventListener("pointerdown", pointerDown);
    canvas.removeEventListener("pointermove", pointerMove);
    canvas.removeEventListener("pointerup", pointerUp);
    canvas.removeEventListener("pointercancel", endPointer);
    canvas.removeEventListener("dblclick", doubleClick);
    canvas.remove();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  canvas.addEventListener("pointerdown", pointerDown);
  canvas.addEventListener("pointermove", pointerMove);
  canvas.addEventListener("pointerup", pointerUp);
  canvas.addEventListener("pointercancel", endPointer);
  canvas.addEventListener("dblclick", doubleClick);
  resize();
  return { setVector, setView, resetView, destroy };
}
