import { growthAt, seededRandom } from './growth';
import { bindGardenInteraction } from './interaction';
import { isNightHour } from './lighting';
import type { GardenHandle, GardenOptions } from './types';

/** A small procedural illustration for browsers with WebGL disabled. */
export function createFallbackGarden(host: HTMLElement, initial: GardenOptions): GardenHandle {
  const canvas = document.createElement('canvas');
  canvas.className = 'garden-canvas';
  canvas.setAttribute('role', 'img');
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:pan-y pinch-zoom;';
  host.append(canvas);
  let options = { ...initial };
  let disposed = false;
  let turn = 0;
  const draw = (target: HTMLCanvasElement) => {
    const ctx = target.getContext('2d');
    if (!ctx) return;
    const width = target.width;
    const height = target.height;
    const scale = Math.min(width / 600, height / 650);
    const night = isNightHour(options.hour ?? new Date().getHours());
    const backdrop = ctx.createLinearGradient(0, 0, width, height);
    backdrop.addColorStop(0, night ? '#7b8577' : '#f0e8d7');
    backdrop.addColorStop(1, night ? '#505c53' : '#d6dcc7');
    ctx.fillStyle = backdrop;
    ctx.fillRect(0, 0, width, height);
    ctx.save();
    ctx.translate(width / 2, height / 2 + 190 * scale);
    ctx.scale(scale, scale);
    ctx.strokeStyle = night ? '#a5aa8b' : '#b9bfa8';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, -320, 200, Math.PI, 0);
    ctx.lineTo(200, 20);
    ctx.moveTo(-200, -320);
    ctx.lineTo(-200, 20);
    ctx.moveTo(0, -520);
    ctx.lineTo(0, 20);
    ctx.moveTo(-200, -280);
    ctx.lineTo(200, -280);
    ctx.stroke();
    ctx.fillStyle = night ? '#394d3b44' : '#75827322';
    ctx.beginPath();
    ctx.ellipse(0, 40, 165, 28, 0, 0, Math.PI * 2);
    ctx.fill();
    const growth = growthAt(options.ageDays);
    const random = seededRandom(options.seed);
    options.flowers.slice(0, 5).forEach((flower, index) => {
      const spacing = index - (options.flowers.length - 1) / 2;
      const root = spacing * 22 * Math.cos(turn) + Math.sin(index * 2.4) * 26 * Math.sin(turn);
      const lean = spacing * 42 * Math.cos(turn) + Math.cos(index * 2.4) * 38 * Math.sin(turn);
      const tall = (240 + random() * 100) * growth.stem;
      const topX = root + lean * growth.stem;
      const topY = -80 - tall;
      ctx.strokeStyle = '#4e6950';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(root, -65);
      ctx.bezierCurveTo(root, -100 - tall * 0.3, topX, topY + 80, topX, topY);
      ctx.stroke();
      for (let n = 0; n < 4; n++) {
        const t = 0.2 + n * 0.17;
        const x = root + (topX - root) * t;
        const y = -80 - tall * t;
        const leafLength = (25 + random() * 18) * growth.leaves;
        const side = n % 2 ? -1 : 1;
        ctx.fillStyle = n % 2 ? '#71865c' : '#587659';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.bezierCurveTo(x + side * leafLength * 0.5, y - leafLength * 0.6, x + side * leafLength, y - leafLength * 0.3, x + side * leafLength * 1.2, y - leafLength * 0.65);
        ctx.bezierCurveTo(x + side * leafLength * 0.9, y + leafLength * 0.15, x + side * leafLength * 0.4, y + leafLength * 0.2, x, y);
        ctx.fill();
      }
      if (growth.bud > 0) {
        ctx.save();
        ctx.translate(topX, topY);
        ctx.fillStyle = flower.color;
        const size = 7 + 22 * growth.bloom;
        const petals = flower.form === 'daisy' ? 14 : flower.form === 'star' ? 6 : 7;
        for (let petal = 0; petal < petals; petal++) {
          ctx.save();
          ctx.rotate((petal / petals) * Math.PI * 2);
          ctx.beginPath();
          ctx.ellipse(0, -size * 0.6, size * 0.36, size, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = flower.form === 'rose' ? '#b66c59' : '#c6a352';
        ctx.beginPath();
        ctx.arc(0, 0, size * 0.28, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    });
    const color = options.pot === 'terracotta' ? '#b77961' : options.pot === 'celadon' ? '#8da89a' : '#d7c9ab';
    const potGradient = ctx.createLinearGradient(-80, 0, 90, 0);
    potGradient.addColorStop(0, color);
    potGradient.addColorStop(0.52, options.pot === 'terracotta' ? '#cc9377' : options.pot === 'celadon' ? '#b6c8b8' : '#e9ddc1');
    potGradient.addColorStop(1, color);
    ctx.fillStyle = potGradient;
    ctx.beginPath();
    ctx.moveTo(-78, -78);
    ctx.lineTo(-61, 28);
    ctx.quadraticCurveTo(0, 51, 61, 28);
    ctx.lineTo(78, -78);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#776b4b22';
    for (let x = -60; x <= 60; x += 10) {
      ctx.beginPath();
      ctx.moveTo(x * 1.15, -70);
      ctx.lineTo(x * 0.85, 27);
      ctx.stroke();
    }
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(0, -78, 80, 17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#514b3a';
    ctx.beginPath();
    ctx.ellipse(0, -78, 69, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  const resize = () => {
    if (disposed) return;
    const rect = host.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    canvas.width = Math.max(1, Math.round((rect.width || 600) * dpr));
    canvas.height = Math.max(1, Math.round((rect.height || 650) * dpr));
    draw(canvas);
  };
  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  observer?.observe(host);
  window.addEventListener('resize', resize);
  const disposeInteraction = bindGardenInteraction(host, canvas, (radians) => {
    turn += radians;
    if (!disposed) draw(canvas);
  });
  resize();
  return {
    canvas,
    isFallback: true,
    update(next) { options = { ...options, ...next }; if (!disposed) draw(canvas); },
    render() { if (!disposed) draw(canvas); },
    capture(width, height) {
      const capture = document.createElement('canvas');
      capture.width = Math.min(4096, Math.max(1, Math.round(width)));
      capture.height = Math.min(4096, Math.max(1, Math.round(height)));
      draw(capture);
      return capture;
    },
    dispose() { disposed = true; disposeInteraction(); observer?.disconnect(); window.removeEventListener('resize', resize); canvas.remove(); },
  };
}
