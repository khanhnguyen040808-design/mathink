// MathInk On-Canvas Interactive Geometry Toolkit: Straight Ruler (snap-to-edge), 180° Protractor & Compass
import { PAGE_W, PAGE_H } from './canvasEngine.js';

export class GeometryToolkit {
  constructor(layerEl, floatingEl, engine) {
    this.layer = layerEl;
    this.floating = floatingEl;
    this.engine = engine;
    engine.geometryRef = this;

    this.ruler = { active: false, x: 520, y: 420, width: 520, height: 68, angle: 0, el: null };
    this.protractor = { active: false, x: 520, y: 540, radius: 170, angle: 0, el: null };
    this.compass = { active: false, cx: 540, cy: 480, radius: 120, el: null, barEl: null };
  }

  toggleRuler() {
    this.ruler.active = !this.ruler.active;
    if (this.ruler.active) this.mountRuler();
    else this.unmountRuler();
    return this.ruler.active;
  }

  toggleProtractor() {
    this.protractor.active = !this.protractor.active;
    if (this.protractor.active) this.mountProtractor();
    else this.unmountProtractor();
    return this.protractor.active;
  }

  toggleCompass() {
    this.compass.active = !this.compass.active;
    if (this.compass.active) this.mountCompass();
    else this.unmountCompass();
    return this.compass.active;
  }

  // ==================== STRAIGHT RULER (SNAP-TO-EDGE) ====================

  mountRuler() {
    this.unmountRuler();
    const r = this.ruler;
    const el = document.createElement('div');
    el.className = 'geo-tool geo-ruler';
    el.style.width = `${r.width}px`;
    el.style.height = `${r.height}px`;

    // Build crisp cm/mm ruler SVG ticks
    let ticks = '';
    const pxPerCm = 30;
    const totalMm = Math.floor((r.width - 20) / (pxPerCm / 10));
    for (let i = 0; i <= totalMm; i++) {
      const tx = 10 + i * (pxPerCm / 10);
      const isCm = i % 10 === 0;
      const isHalf = i % 5 === 0;
      const h = isCm ? 16 : isHalf ? 11 : 7;
      ticks += `<line x1="${tx}" y1="0" x2="${tx}" y2="${h}" stroke="#0f172a" stroke-width="${isCm ? 1.4 : 0.8}"/>`;
      ticks += `<line x1="${tx}" y1="${r.height}" x2="${tx}" y2="${r.height - h}" stroke="#0f172a" stroke-width="${isCm ? 1.4 : 0.8}"/>`;
      if (isCm) {
        ticks += `<text x="${tx}" y="27" text-anchor="middle" font-size="10" font-weight="700" fill="#0f172a" font-family="JetBrains Mono, monospace">${i / 10}</text>`;
      }
    }

    el.innerHTML = `
      <svg width="${r.width}" height="${r.height}" viewBox="0 0 ${r.width} ${r.height}" style="display:block;pointer-events:none;">
        ${ticks}
      </svg>
      <div class="geo-angle-pill" data-role="angle">0°</div>
      <button class="geo-handle rotate" data-role="rotate" title="Xoay thước">↻</button>
      <button class="geo-handle close" data-role="close" title="Đóng thước">×</button>
    `;

    this.layer.appendChild(el);
    r.el = el;
    this.syncRulerTransform();

    // Drag & rotate handlers
    this.bindTransformDrag(el, r, () => this.syncRulerTransform(), () => this.toggleRuler());
  }

  syncRulerTransform() {
    const r = this.ruler;
    if (!r.el) return;
    const z = this.engine.zoom;
    r.el.style.left = `${(r.x - r.width / 2) * z}px`;
    r.el.style.top = `${(r.y - r.height / 2) * z}px`;
    r.el.style.transform = `scale(${z}) rotate(${r.angle}deg)`;
    const pill = r.el.querySelector('[data-role="angle"]');
    if (pill) pill.textContent = `${Math.round(((r.angle % 360) + 360) % 360)}°`;
  }

  unmountRuler() {
    if (this.ruler.el) {
      this.ruler.el.remove();
      this.ruler.el = null;
    }
  }

  // Snap pen points cleanly onto top or bottom edge of the straight ruler!
  snapPoint(pt) {
    if (!this.ruler.active) return { x: pt.x, y: pt.y, snapped: false };
    const r = this.ruler;
    const rad = (r.angle * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const dx = pt.x - r.x;
    const dy = pt.y - r.y;
    // Transform into ruler-local coordinates
    const lx = dx * cos + dy * sin;
    const ly = -dx * sin + dy * cos;

    const halfW = r.width / 2 + 12;
    const halfH = r.height / 2;
    const snapMargin = 20;

    if (Math.abs(lx) <= halfW) {
      if (Math.abs(ly - -halfH) <= snapMargin) {
        const sly = -halfH - 2;
        return {
          x: r.x + lx * cos - sly * sin,
          y: r.y + lx * sin + sly * cos,
          snapped: true
        };
      }
      if (Math.abs(ly - halfH) <= snapMargin) {
        const sly = halfH + 2;
        return {
          x: r.x + lx * cos - sly * sin,
          y: r.y + lx * sin + sly * cos,
          snapped: true
        };
      }
    }
    return { x: pt.x, y: pt.y, snapped: false };
  }

  // ==================== 180° PROTRACTOR ====================

  mountProtractor() {
    this.unmountProtractor();
    const p = this.protractor;
    const R = p.radius;
    const W = R * 2 + 16;
    const H = R + 24;
    const cx = W / 2;
    const cy = H - 12;

    let marks = '';
    for (let deg = 0; deg <= 180; deg += 5) {
      const rad = (deg * Math.PI) / 180;
      const isMajor = deg % 10 === 0;
      const r1 = R;
      const r2 = isMajor ? R - 14 : R - 8;
      const x1 = cx + r1 * Math.cos(Math.PI - rad);
      const y1 = cy - r1 * Math.sin(Math.PI - rad);
      const x2 = cx + r2 * Math.cos(Math.PI - rad);
      const y2 = cy - r2 * Math.sin(Math.PI - rad);
      marks += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#0f4c81" stroke-width="${isMajor ? 1.4 : 0.8}"/>`;
      if (deg % 20 === 0) {
        const rt = R - 25;
        const tx = cx + rt * Math.cos(Math.PI - rad);
        const ty = cy - rt * Math.sin(Math.PI - rad);
        marks += `<text x="${tx}" y="${ty + 3}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#0f4c81" font-family="JetBrains Mono, monospace">${deg}</text>`;
      }
    }

    const el = document.createElement('div');
    el.className = 'geo-tool';
    el.style.width = `${W}px`;
    el.style.height = `${H}px`;
    el.style.cursor = 'move';
    el.style.transformOrigin = '50% 92%';
    el.innerHTML = `
      <svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="display:block;pointer-events:none;">
        <path d="M ${cx - R} ${cy} A ${R} ${R} 0 0 1 ${cx + R} ${cy} Z" fill="rgba(56, 189, 248, 0.22)" stroke="#0284c7" stroke-width="2"/>
        <path d="M ${cx - R * 0.55} ${cy} A ${R * 0.55} ${R * 0.55} 0 0 1 ${cx + R * 0.55} ${cy}" fill="none" stroke="rgba(2,132,199,0.45)" stroke-width="1"/>
        <line x1="${cx - 12}" y1="${cy}" x2="${cx + 12}" y2="${cy}" stroke="#dc2626" stroke-width="2"/>
        <line x1="${cx}" y1="${cy - 12}" x2="${cx}" y2="${cy + 6}" stroke="#dc2626" stroke-width="2"/>
        ${marks}
      </svg>
      <div class="geo-angle-pill" data-role="angle" style="top:64%;">0°</div>
      <button class="geo-handle rotate" data-role="rotate" style="right:42px;top:76%;" title="Xoay thước đo độ">↻</button>
      <button class="geo-handle close" data-role="close" style="right:10px;top:76%;" title="Đóng thước đo độ">×</button>
    `;

    this.layer.appendChild(el);
    p.el = el;
    p.W = W;
    p.H = H;
    this.syncProtractorTransform();
    this.bindTransformDrag(el, p, () => this.syncProtractorTransform(), () => this.toggleProtractor());
  }

  syncProtractorTransform() {
    const p = this.protractor;
    if (!p.el) return;
    const z = this.engine.zoom;
    p.el.style.left = `${(p.x - p.W / 2) * z}px`;
    p.el.style.top = `${(p.y - p.H * 0.92) * z}px`;
    p.el.style.transform = `scale(${z}) rotate(${p.angle}deg)`;
    const pill = p.el.querySelector('[data-role="angle"]');
    if (pill) pill.textContent = `${Math.round(((p.angle % 360) + 360) % 360)}°`;
  }

  unmountProtractor() {
    if (this.protractor.el) {
      this.protractor.el.remove();
      this.protractor.el = null;
    }
  }

  // ==================== COMPASS ====================

  mountCompass() {
    this.unmountCompass();
    const c = this.compass;
    const el = document.createElement('div');
    el.className = 'geo-tool';
    el.style.cursor = 'move';
    this.layer.appendChild(el);
    c.el = el;

    const bar = document.createElement('div');
    bar.className = 'compass-bar';
    bar.innerHTML = `
      <span style="font-weight:700;font-size:12.5px;font-family:var(--font-mono);" id="compass-readout">R = ${c.radius}px (${(c.radius / 30).toFixed(1)}cm)</span>
      <input type="range" id="compass-slider" min="30" max="360" value="${c.radius}" style="width:150px;accent-color:var(--accent);" />
      <button class="btn btn-primary btn-sm" id="compass-draw">Vẽ đường tròn lên bảng</button>
      <button class="mini-btn danger" id="compass-close">✕</button>
    `;
    this.floating.appendChild(bar);
    c.barEl = bar;

    bar.querySelector('#compass-slider').addEventListener('input', (e) => {
      c.radius = Number(e.target.value);
      bar.querySelector('#compass-readout').textContent = `R = ${c.radius}px (${(c.radius / 30).toFixed(1)}cm)`;
      this.syncCompass();
    });
    bar.querySelector('#compass-draw').addEventListener('click', () => {
      this.engine.insertCircleStroke(c.cx, c.cy, c.radius);
    });
    bar.querySelector('#compass-close').addEventListener('click', () => this.toggleCompass());

    // Drag center O
    let drag = null;
    el.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      el.setPointerCapture(e.pointerId);
      drag = { sx: e.clientX, sy: e.clientY, ox: c.cx, oy: c.cy };
    });
    el.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const z = this.engine.zoom;
      c.cx = Math.max(40, Math.min(PAGE_W - 40, drag.ox + (e.clientX - drag.sx) / z));
      c.cy = Math.max(40, Math.min(PAGE_H - 40, drag.oy + (e.clientY - drag.sy) / z));
      this.syncCompass();
    });
    el.addEventListener('pointerup', () => { drag = null; });

    this.syncCompass();
  }

  syncCompass() {
    const c = this.compass;
    if (!c.el) return;
    const z = this.engine.zoom;
    const pad = 28;
    const size = (c.radius + pad) * 2;
    const mid = size / 2;
    c.el.style.width = `${size}px`;
    c.el.style.height = `${size}px`;
    c.el.style.left = `${(c.cx - mid) * z}px`;
    c.el.style.top = `${(c.cy - mid) * z}px`;
    c.el.style.transformOrigin = 'top left';
    c.el.style.transform = `scale(${z})`;
    c.el.innerHTML = `
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="display:block;pointer-events:none;">
        <circle cx="${mid}" cy="${mid}" r="${c.radius}" fill="none" stroke="#dc2626" stroke-width="2" stroke-dasharray="7 5"/>
        <line x1="${mid}" y1="${mid}" x2="${mid + c.radius}" y2="${mid}" stroke="#0284c7" stroke-width="2.5"/>
        <line x1="${mid}" y1="${mid}" x2="${mid + c.radius * 0.48}" y2="${mid - Math.max(60, c.radius * 0.7)}" stroke="#334155" stroke-width="4" stroke-linecap="round"/>
        <line x1="${mid + c.radius}" y1="${mid}" x2="${mid + c.radius * 0.48}" y2="${mid - Math.max(60, c.radius * 0.7)}" stroke="#0284c7" stroke-width="4" stroke-linecap="round"/>
        <circle cx="${mid}" cy="${mid}" r="6" fill="#dc2626" stroke="#ffffff" stroke-width="2"/>
        <circle cx="${mid + c.radius}" cy="${mid}" r="6" fill="#0284c7" stroke="#ffffff" stroke-width="2"/>
        <text x="${mid - 22}" y="${mid + 20}" font-size="13" font-weight="700" fill="#dc2626" font-family="Plus Jakarta Sans, sans-serif">Tâm O</text>
      </svg>
    `;
  }

  unmountCompass() {
    if (this.compass.el) {
      this.compass.el.remove();
      this.compass.el = null;
    }
    if (this.compass.barEl) {
      this.compass.barEl.remove();
      this.compass.barEl = null;
    }
  }

  // ==================== SHARED DRAG / ROTATE ====================

  bindTransformDrag(el, state, syncFn, closeFn) {
    let mode = null;
    let start = null;

    el.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      const role = e.target.closest('[data-role]')?.dataset?.role;
      if (role === 'close') {
        closeFn();
        return;
      }
      el.setPointerCapture(e.pointerId);
      if (role === 'rotate') {
        mode = 'rotate';
        const rect = this.engine.inkCanvas.getBoundingClientRect();
        const cx = rect.left + (state.x / PAGE_W) * rect.width;
        const cy = rect.top + (state.y / PAGE_H) * rect.height;
        start = {
          cx,
          cy,
          a0: Math.atan2(e.clientY - cy, e.clientX - cx),
          origAngle: state.angle
        };
      } else {
        mode = 'move';
        start = { sx: e.clientX, sy: e.clientY, ox: state.x, oy: state.y };
      }
    });

    el.addEventListener('pointermove', (e) => {
      if (!mode || !start) return;
      if (mode === 'move') {
        const z = this.engine.zoom;
        state.x = Math.max(40, Math.min(PAGE_W - 40, start.ox + (e.clientX - start.sx) / z));
        state.y = Math.max(40, Math.min(PAGE_H - 40, start.oy + (e.clientY - start.sy) / z));
        syncFn();
      } else if (mode === 'rotate') {
        const a1 = Math.atan2(e.clientY - start.cy, e.clientX - start.cx);
        let deg = start.origAngle + ((a1 - start.a0) * 180) / Math.PI;
        // Gentle magnetic snap every 15°
        const nearest = Math.round(deg / 15) * 15;
        if (Math.abs(deg - nearest) < 2.2) deg = nearest;
        state.angle = deg;
        syncFn();
      }
    });

    el.addEventListener('pointerup', () => {
      mode = null;
      start = null;
    });
  }

  onZoomChange() {
    this.syncRulerTransform();
    this.syncProtractorTransform();
    this.syncCompass();
  }
}
