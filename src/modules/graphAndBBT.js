// MathInk Function Grapher & Calculus Oxy + Grade-12 Variation Table (BBT chuẩn SGK)
import { compile } from 'mathjs';
import katex from 'katex';

const QUICK_SYMBOLS = [
  { tex: 'x^2', val: 'x^2' },
  { tex: 'x^3', val: 'x^3' },
  { tex: 'x^n', val: '^' },
  { tex: '\\sqrt{\\Box}', val: 'sqrt()' },
  { tex: '|x|', val: 'abs(x)' },
  { tex: '(\\Box)', val: '()' },
  { tex: '\\frac{a}{b}', val: '/' },
  { tex: '\\pi', val: 'pi' },
  { tex: '\\sin', val: 'sin(x)' },
  { tex: '\\cos', val: 'cos(x)' },
  { tex: '\\tan', val: 'tan(x)' },
  { tex: '\\ln', val: 'ln(x)' },
  { tex: '\\log', val: 'log10(x)' },
  { tex: 'e^x', val: 'exp(x)' },
  { tex: 'x', val: 'x' }
];

const GRAPH_PRESETS = [
  { expr: '2x+1', tex: '2x+1' },
  { expr: 'x^2', tex: 'x^2' },
  { expr: 'x^3-3x', tex: 'x^3-3x' },
  { expr: 'x^4-2x^2', tex: 'x^4-2x^2' },
  { expr: '(2x+1)/(x-1)', tex: '\\frac{2x+1}{x-1}' },
  { expr: 'sin(x)', tex: '\\sin x' },
  { expr: '1/x', tex: '\\frac{1}{x}' },
  { expr: 'sqrt(x)', tex: '\\sqrt{x}' }
];

const BBT_PRESETS = [
  { expr: 'x^3-3x', tex: 'x^3-3x' },
  { expr: 'x^4-2x^2', tex: 'x^4-2x^2' },
  { expr: '(2x+1)/(x-1)', tex: '\\frac{2x+1}{x-1}' },
  { expr: '(x^2-x+1)/(x-1)', tex: '\\frac{x^2-x+1}{x-1}' },
  { expr: 'x^2-2', tex: 'x^2-2' },
  { expr: '-x^3+3x^2', tex: '-x^3+3x^2' },
  { expr: 'sqrt(4-x^2)', tex: '\\sqrt{4-x^2}' },
  { expr: 'ln(x)', tex: '\\ln x' }
];

const FUNC_COLORS = ['#0f4c81', '#dc2626', '#15803d', '#9333ea', '#ea580c'];

function texHtml(tex) {
  try {
    return katex.renderToString(tex, { throwOnError: false, displayMode: false });
  } catch {
    return tex;
  }
}

// Convert user-typed expression to KaTeX string for textbook live preview
function exprToLatex(raw) {
  let s = String(raw || '').trim();
  if (!s) return '';
  s = s.replace(/\s*\*\s*/g, '');
  // Convert simple parenthesized fraction (num)/(den)
  s = s.replace(/\(([^()]+)\)\s*\/\s*\(([^()]+)\)/g, '\\frac{$1}{$2}');
  s = s.replace(/([a-zA-Z0-9^]+)\s*\/\s*\(([^()]+)\)/g, '\\frac{$1}{$2}');
  s = s.replace(/\(([^()]+)\)\s*\/\s*([a-zA-Z0-9^]+)/g, '\\frac{$1}{$2}');
  s = s.replace(/\b(\d+)\s*\/\s*([a-zA-Z0-9]+)\b/g, '\\frac{$1}{$2}');
  s = s.replace(/\bsqrt\(([^()]+)\)/gi, '\\sqrt{$1}');
  s = s.replace(/\babs\(([^()]+)\)/gi, '|$1|');
  s = s.replace(/\bexp\(([^()]+)\)/gi, 'e^{$1}');
  s = s.replace(/\blog10\(/gi, '\\log(');
  s = s.replace(/\blog\(/gi, '\\ln(');
  s = s.replace(/\b(sin|cos|tan|ln)\(/gi, '\\$1(');
  s = s.replace(/\bpi\b/gi, '\\pi');
  s = s.replace(/\^\(([^()]+)\)/g, '^{$1}');
  s = s.replace(/\^([0-9a-zA-Z+-]+)/g, '^{$1}');
  return s;
}

// Convert raw expression to clean Unicode math for canvas legend
function toPrettyMath(raw) {
  const supMap = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻', 'x': 'ˣ', 'n': 'ⁿ' };
  return String(raw || '')
    .trim()
    .replace(/\s*\*\s*/g, '')
    .replace(/\^([0-9xn-]+)/g, (_, p) => p.split('').map((c) => supMap[c] || c).join(''))
    .replace(/\bsqrt\(/gi, '√(')
    .replace(/\bpi\b/gi, 'π')
    .replace(/\blog10\(/gi, 'log(')
    .replace(/-/g, '−');
}

function normalizeExpr(raw) {
  return raw
    .trim()
    .replace(/ln\(/gi, 'log(')
    .replace(/√\(/g, 'sqrt(')
    .replace(/π/g, 'pi')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/log10\(/gi, '__LOG10__(')
    .replace(/(\d)([a-zA-Z(])/g, '$1*$2')
    .replace(/\)(\d|[a-zA-Z(])/g, ')*$1')
    .replace(/__LOG10__\(/g, 'log10(');
}

function makeEvaluator(raw) {
  try {
    const expr = normalizeExpr(raw);
    if (!expr) return null;
    const compiled = compile(expr);
    return (x) => {
      try {
        const v = compiled.evaluate({ x, e: Math.E, pi: Math.PI });
        return typeof v === 'number' && isFinite(v) ? v : NaN;
      } catch {
        return NaN;
      }
    };
  } catch {
    return null;
  }
}

function deriv(fn, x, h = 1e-4) {
  const f1 = fn(x + h);
  const f0 = fn(x - h);
  if (isNaN(f1) || isNaN(f0)) return NaN;
  return (f1 - f0) / (2 * h);
}

function fmtNum(n) {
  if (!isFinite(n)) return n > 0 ? '+∞' : '−∞';
  if (Math.abs(n) < 1e-4) return '0';
  const rounded = Math.round(n * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/\.?0+$/, '');
}

function findExtrema(fn, xMin, xMax) {
  const extrema = [];
  const steps = 600;
  const dx = (xMax - xMin) / steps;
  let prevD = deriv(fn, xMin);

  for (let i = 1; i <= steps; i++) {
    const x = xMin + i * dx;
    const curD = deriv(fn, x);
    if (isFinite(prevD) && isFinite(curD) && Math.abs(prevD) < 500 && Math.abs(curD) < 500) {
      if (prevD * curD < 0 || Math.abs(curD) < 1e-4) {
        // Bisection refinement on derivative
        let a = x - dx, b = x;
        for (let k = 0; k < 20; k++) {
          const m = (a + b) / 2;
          const dm = deriv(fn, m);
          if (deriv(fn, a) * dm <= 0) b = m;
          else a = m;
        }
        const xr = (a + b) / 2;
        const yr = fn(xr);
        const leftD = deriv(fn, xr - 0.01);
        const rightD = deriv(fn, xr + 0.01);
        if (isFinite(yr) && isFinite(leftD) && isFinite(rightD) && leftD * rightD < 0) {
          if (!extrema.some((e) => Math.abs(e.x - xr) < 0.08)) {
            extrema.push({
              x: xr,
              y: yr,
              kind: leftD > 0 && rightD < 0 ? 'CĐ' : 'CT'
            });
          }
        }
      }
    }
    prevD = curD;
  }
  return extrema;
}

function findIntersections(f1, f2, xMin, xMax) {
  const pts = [];
  const steps = 500;
  const dx = (xMax - xMin) / steps;
  let prev = f1(xMin) - f2(xMin);
  for (let i = 1; i <= steps; i++) {
    const x = xMin + i * dx;
    const cur = f1(x) - f2(x);
    if (isFinite(prev) && isFinite(cur) && prev * cur <= 0 && Math.abs(cur - prev) < 40) {
      let a = x - dx, b = x;
      for (let k = 0; k < 18; k++) {
        const m = (a + b) / 2;
        const fm = f1(m) - f2(m);
        if ((f1(a) - f2(a)) * fm <= 0) b = m;
        else a = m;
      }
      const xr = (a + b) / 2;
      const yr = f1(xr);
      if (isFinite(yr) && !pts.some((p) => Math.abs(p.x - xr) < 0.08)) {
        pts.push({ x: xr, y: yr });
      }
    }
    prev = cur;
  }
  return pts;
}

function simpsonIntegral(fn, a, b, n = 200) {
  if (a === b) return 0;
  const h = (b - a) / n;
  let sum = fn(a) + fn(b);
  for (let i = 1; i < n; i++) {
    const y = fn(a + i * h);
    if (!isFinite(y)) return NaN;
    sum += (i % 2 === 0 ? 2 : 4) * y;
  }
  return (sum * h) / 3;
}

// ==================== GRAPH MODAL ====================

export function openGraphModal({ modalRoot, onInsert, onClose }) {
  const state = {
    funcs: ['x^3 - 3x + 1'],
    xMin: -5,
    xMax: 5,
    yMin: -5,
    yMax: 5,
    showGrid: true,
    showNumbers: true,
    showExtrema: true,
    showIntersections: true,
    showTable: false,
    showIntegral: false,
    intA: -1,
    intB: 2,
    activeInputIdx: 0
  };

  modalRoot.classList.remove('hidden');
  modalRoot.innerHTML = `
    <div class="modal-card xl">
      <div class="modal-header">
        <h2>Đồ thị hàm số &amp; Giải tích Oxy</h2>
        <button class="mini-btn" id="g-close">✕</button>
      </div>
      <div class="modal-body">
        <div class="split-2">
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
              <strong style="font-size:13px;">Danh sách hàm số y = f(x)</strong>
              <button class="btn btn-sm" id="g-add-fn">+ Thêm hàm</button>
            </div>
            <div id="g-fn-list" style="display:flex;flex-direction:column;gap:6px;margin-bottom:10px;"></div>

            <div class="field">
              <label>Chèn nhanh ký hiệu</label>
              <div class="chip-bar" id="g-syms"></div>
            </div>
            <div class="field">
              <label>Mẫu nhanh</label>
              <div class="chip-bar" id="g-presets"></div>
            </div>

            <div style="display:flex;justify-content:space-between;align-items:center;margin:8px 0 4px;">
              <strong style="font-size:12.5px;">Miền tọa độ Oxy</strong>
              <button class="mini-btn" id="g-reset-bounds">Mặc định (-5..5)</button>
            </div>
            <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-bottom:10px;">
              <div><label style="font-size:11px;">X min</label><input class="input input-mono" type="number" id="g-xmin" value="-5"/></div>
              <div><label style="font-size:11px;">X max</label><input class="input input-mono" type="number" id="g-xmax" value="5"/></div>
              <div><label style="font-size:11px;">Y min</label><input class="input input-mono" type="number" id="g-ymin" value="-5"/></div>
              <div><label style="font-size:11px;">Y max</label><input class="input input-mono" type="number" id="g-ymax" value="5"/></div>
            </div>

            <div style="display:grid;grid-template-columns:1fr 1fr;gap:2px 10px;">
              <label class="check-row"><input type="checkbox" id="g-grid" checked/> Hiện lưới</label>
              <label class="check-row"><input type="checkbox" id="g-nums" checked/> Hiện số Oxy</label>
              <label class="check-row"><input type="checkbox" id="g-ext" checked/> Điểm cực trị y₁ (CĐ, CT)</label>
              <label class="check-row"><input type="checkbox" id="g-inter" checked/> Giao điểm (y₁ = y₂)</label>
              <label class="check-row"><input type="checkbox" id="g-table"/> Bảng giá trị (x, y₁)</label>
            </div>
            <div class="check-row" style="margin-top:4px;flex-wrap:wrap;">
              <input type="checkbox" id="g-int"/>
              <span>Tô ∫ y₁ từ</span>
              <input class="input input-mono" type="number" step="0.5" id="g-inta" value="-1" style="width:68px;padding:4px 6px;"/>
              <span>đến</span>
              <input class="input input-mono" type="number" step="0.5" id="g-intb" value="2" style="width:68px;padding:4px 6px;"/>
            </div>
          </div>

          <div>
            <div class="preview-box" id="g-preview-wrap">
              <canvas id="g-canvas" width="640" height="540"></canvas>
            </div>
            <div id="g-summary" style="margin-top:8px;font-size:12.5px;color:var(--text-muted);line-height:1.5;"></div>
          </div>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn" id="g-cancel">Hủy</button>
        <button class="btn btn-primary" id="g-insert">Chèn đồ thị vào bảng</button>
      </div>
    </div>
  `;

  const fnListEl = modalRoot.querySelector('#g-fn-list');
  const cv = modalRoot.querySelector('#g-canvas');
  const summaryEl = modalRoot.querySelector('#g-summary');

  function renderFnInputs() {
    fnListEl.innerHTML = '';
    state.funcs.forEach((expr, i) => {
      const sub = '₁₂₃₄₅'[i] || String(i + 1);
      const wrap = document.createElement('div');
      wrap.style.cssText = 'display:flex;flex-direction:column;gap:4px;';
      wrap.innerHTML = `
        <div style="display:flex;align-items:center;gap:6px;">
          <span style="width:10px;height:10px;border-radius:3px;background:${FUNC_COLORS[i % FUNC_COLORS.length]};flex-shrink:0;"></span>
          <span style="font-weight:700;font-size:13.5px;white-space:nowrap;flex-shrink:0;min-width:34px;">y${sub} =</span>
          <input class="input" data-idx="${i}" value="${expr.replace(/"/g, '&quot;')}" placeholder="vd: x^3 - 3x + 1"/>
          ${state.funcs.length > 1 ? `<button class="mini-btn danger" data-del="${i}">✕</button>` : ''}
        </div>
        <div class="math-live-preview" data-prev="${i}">${expr.trim() ? texHtml(`y_${i + 1} = ${exprToLatex(expr)}`) : ''}</div>
      `;
      fnListEl.appendChild(wrap);
    });
    fnListEl.querySelectorAll('input').forEach((inp) => {
      inp.addEventListener('focus', () => { state.activeInputIdx = Number(inp.dataset.idx); });
      inp.addEventListener('input', () => {
        const idx = Number(inp.dataset.idx);
        state.funcs[idx] = inp.value;
        const prev = fnListEl.querySelector(`[data-prev="${idx}"]`);
        if (prev) prev.innerHTML = inp.value.trim() ? texHtml(`y_${idx + 1} = ${exprToLatex(inp.value)}`) : '';
        drawPreview();
      });
    });
    fnListEl.querySelectorAll('[data-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.funcs.splice(Number(btn.dataset.del), 1);
        state.activeInputIdx = Math.max(0, state.activeInputIdx - 1);
        renderFnInputs();
        drawPreview();
      });
    });
  }

  function drawPreview() {
    const W = cv.width;
    const H = state.showTable ? 620 : 540;
    if (cv.height !== H) cv.height = H;
    const ctx = cv.getContext('2d');
    const pad = 42;
    const plotH = state.showTable ? 490 : H - pad * 2;
    const plotW = W - pad * 2;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    const xMin = state.xMin;
    const xMax = Math.max(xMin + 0.5, state.xMax);
    const yMin = state.yMin;
    const yMax = Math.max(yMin + 0.5, state.yMax);

    const toX = (x) => pad + ((x - xMin) / (xMax - xMin)) * plotW;
    const toY = (y) => pad + ((yMax - y) / (yMax - yMin)) * plotH;

    // Grid
    if (state.showGrid) {
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      for (let x = Math.ceil(xMin); x <= Math.floor(xMax); x++) {
        const px = toX(x);
        ctx.beginPath();
        ctx.moveTo(px, pad);
        ctx.lineTo(px, pad + plotH);
        ctx.stroke();
      }
      for (let y = Math.ceil(yMin); y <= Math.floor(yMax); y++) {
        const py = toY(y);
        ctx.beginPath();
        ctx.moveTo(pad, py);
        ctx.lineTo(pad + plotW, py);
        ctx.stroke();
      }
    }

    // Integral shading for y1
    const evals = state.funcs.map(makeEvaluator);
    const notes = [];
    if (state.showIntegral && evals[0]) {
      const a = Math.min(state.intA, state.intB);
      const b = Math.max(state.intA, state.intB);
      ctx.save();
      ctx.beginPath();
      ctx.rect(pad, pad, plotW, plotH);
      ctx.clip();
      ctx.fillStyle = 'rgba(15, 76, 129, 0.2)';
      ctx.beginPath();
      ctx.moveTo(toX(a), toY(0));
      const steps = 140;
      for (let i = 0; i <= steps; i++) {
        const x = a + ((b - a) * i) / steps;
        const y = evals[0](x);
        if (isFinite(y)) ctx.lineTo(toX(x), toY(y));
      }
      ctx.lineTo(toX(b), toY(0));
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      const val = simpsonIntegral(evals[0], state.intA, state.intB);
      if (isFinite(val)) {
        notes.push(`∫[${state.intA}; ${state.intB}] y₁(x)dx ≈ <strong>${fmtNum(val)}</strong>`);
      }
    }

    // Axes
    const ox = toX(0);
    const oy = toY(0);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.8;
    if (oy >= pad && oy <= pad + plotH) {
      ctx.beginPath();
      ctx.moveTo(pad, oy);
      ctx.lineTo(pad + plotW + 10, oy);
      ctx.stroke();
      // Arrow
      ctx.beginPath();
      ctx.moveTo(pad + plotW + 10, oy);
      ctx.lineTo(pad + plotW + 2, oy - 4);
      ctx.lineTo(pad + plotW + 2, oy + 4);
      ctx.closePath();
      ctx.fillStyle = '#1e293b';
      ctx.fill();
      ctx.font = 'italic 700 14px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('x', pad + plotW + 14, oy + 5);
    }
    if (ox >= pad && ox <= pad + plotW) {
      ctx.beginPath();
      ctx.moveTo(ox, pad + plotH);
      ctx.lineTo(ox, pad - 10);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(ox, pad - 10);
      ctx.lineTo(ox - 4, pad - 2);
      ctx.lineTo(ox + 4, pad - 2);
      ctx.closePath();
      ctx.fillStyle = '#1e293b';
      ctx.fill();
      ctx.font = 'italic 700 14px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('y', ox + 8, pad - 4);
    }

    if (state.showNumbers) {
      ctx.fillStyle = '#475569';
      ctx.font = '500 11px "JetBrains Mono", monospace';
      for (let x = Math.ceil(xMin); x <= Math.floor(xMax); x++) {
        if (x === 0) continue;
        const px = toX(x);
        const yPos = oy >= pad && oy <= pad + plotH ? oy + 14 : pad + plotH + 14;
        ctx.fillText(String(x), px - 4, yPos);
      }
      for (let y = Math.ceil(yMin); y <= Math.floor(yMax); y++) {
        if (y === 0) continue;
        const py = toY(y);
        const xPos = ox >= pad && ox <= pad + plotW ? ox - 20 : pad - 22;
        ctx.fillText(String(y), xPos, py + 4);
      }
      if (ox >= pad && ox <= pad + plotW && oy >= pad && oy <= pad + plotH) {
        ctx.fillText('O', ox - 14, oy + 14);
      }
    }

    // Plot curves
    ctx.save();
    ctx.beginPath();
    ctx.rect(pad, pad, plotW, plotH);
    ctx.clip();

    evals.forEach((fn, idx) => {
      if (!fn) return;
      ctx.strokeStyle = FUNC_COLORS[idx % FUNC_COLORS.length];
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      let started = false;
      let prevY = null;
      const samples = 700;
      for (let i = 0; i <= samples; i++) {
        const x = xMin + ((xMax - xMin) * i) / samples;
        const y = fn(x);
        if (!isFinite(y) || Math.abs(y) > (yMax - yMin) * 15) {
          started = false;
          prevY = null;
          continue;
        }
        const px = toX(x);
        const py = toY(y);
        if (prevY !== null && Math.abs(y - prevY) > (yMax - yMin) * 1.4) {
          started = false;
        }
        if (!started) {
          ctx.moveTo(px, py);
          started = true;
        } else {
          ctx.lineTo(px, py);
        }
        prevY = y;
      }
      ctx.stroke();
    });
    ctx.restore();

    // Legend tags (pure Unicode math)
    let ly = pad + 14;
    state.funcs.forEach((expr, i) => {
      if (!expr.trim()) return;
      const sub = '₁₂₃₄₅'[i] || String(i + 1);
      const label = `y${sub} = ${toPrettyMath(expr)}`;
      ctx.font = 'italic 600 13.5px "Cambria Math", "Plus Jakarta Sans", serif';
      const tw = ctx.measureText(label).width + 26;
      ctx.fillStyle = 'rgba(255,255,255,0.94)';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.fillRect(pad + 8, ly - 13, tw, 22);
      ctx.strokeRect(pad + 8, ly - 13, tw, 22);
      ctx.fillStyle = FUNC_COLORS[i % FUNC_COLORS.length];
      ctx.beginPath();
      ctx.arc(pad + 18, ly - 2, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.fillText(label, pad + 27, ly + 2);
      ly += 25;
    });

    // Extrema callouts on y1
    if (state.showExtrema && evals[0]) {
      const exts = findExtrema(evals[0], xMin, xMax);
      exts.forEach((pt) => {
        if (pt.y < yMin || pt.y > yMax) return;
        const px = toX(pt.x);
        const py = toY(pt.y);
        // Dashed projections
        ctx.save();
        ctx.strokeStyle = '#7c3aed';
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1.2;
        if (ox >= pad && ox <= pad + plotW) {
          ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(ox, py); ctx.stroke();
        }
        if (oy >= pad && oy <= pad + plotH) {
          ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, oy); ctx.stroke();
        }
        ctx.restore();

        ctx.fillStyle = '#7c3aed';
        ctx.beginPath();
        ctx.arc(px, py, 5, 0, Math.PI * 2);
        ctx.fill();

        const tag = `${pt.kind} (${fmtNum(pt.x)}; ${fmtNum(pt.y)})`;
        ctx.font = '700 11.5px "Plus Jakarta Sans", sans-serif';
        const tw = ctx.measureText(tag).width + 14;
        const bx = Math.max(pad, Math.min(pad + plotW - tw, px - tw / 2));
        const by = pt.kind === 'CĐ' ? py - 28 : py + 10;
        ctx.fillStyle = '#f3e8ff';
        ctx.strokeStyle = '#9333ea';
        ctx.lineWidth = 1.2;
        ctx.fillRect(bx, by, tw, 20);
        ctx.strokeRect(bx, by, tw, 20);
        ctx.fillStyle = '#6b21a8';
        ctx.fillText(tag, bx + 7, by + 14);
        notes.push(`${tag}`);
      });
    }

    // Intersections y1 = y2
    if (state.showIntersections && evals[0] && evals[1]) {
      const ints = findIntersections(evals[0], evals[1], xMin, xMax);
      ints.forEach((pt) => {
        if (pt.y < yMin || pt.y > yMax) return;
        const px = toX(pt.x);
        const py = toY(pt.y);
        ctx.fillStyle = '#059669';
        ctx.beginPath();
        ctx.arc(px, py, 5, 0, Math.PI * 2);
        ctx.fill();
        const tag = `(${fmtNum(pt.x)}; ${fmtNum(pt.y)})`;
        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.fillText(tag, px + 7, py - 6);
        notes.push(`Giao điểm: ${tag}`);
      });
    }

    // Value table at bottom if checked
    if (state.showTable && evals[0]) {
      const ty = pad + plotH + 34;
      const xs = [-2, -1, 0, 1, 2];
      const cw = plotW / (xs.length + 1);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1;
      ctx.strokeRect(pad, ty, plotW, 56);
      ctx.beginPath();
      ctx.moveTo(pad, ty + 28);
      ctx.lineTo(pad + plotW, ty + 28);
      ctx.stroke();
      ctx.font = '700 12px "JetBrains Mono", monospace';
      ctx.fillStyle = '#0f172a';
      ctx.fillText('x', pad + cw / 2 - 4, ty + 18);
      ctx.fillText('y₁', pad + cw / 2 - 7, ty + 46);
      xs.forEach((xv, i) => {
        const cx = pad + cw * (i + 1);
        ctx.beginPath();
        ctx.moveTo(cx, ty);
        ctx.lineTo(cx, ty + 56);
        ctx.stroke();
        ctx.fillText(String(xv), cx + cw / 2 - 8, ty + 18);
        const yv = evals[0](xv);
        ctx.fillText(isFinite(yv) ? fmtNum(yv) : '∅', cx + cw / 2 - 12, ty + 46);
      });
    }

    summaryEl.innerHTML = notes.length
      ? `<strong>Phân tích tự động:</strong> ${notes.join(' · ')}`
      : 'Nhập hàm số hợp lệ để xem trước đồ thị.';
  }

  // Bind quick symbols & presets (rendered with KaTeX pure math!)
  const symWrap = modalRoot.querySelector('#g-syms');
  QUICK_SYMBOLS.forEach((s) => {
    const b = document.createElement('button');
    b.className = 'chip math-chip';
    b.innerHTML = texHtml(s.tex);
    b.addEventListener('click', () => {
      const idx = state.activeInputIdx;
      state.funcs[idx] = (state.funcs[idx] || '') + s.val;
      renderFnInputs();
      drawPreview();
    });
    symWrap.appendChild(b);
  });

  const preWrap = modalRoot.querySelector('#g-presets');
  GRAPH_PRESETS.forEach((p) => {
    const b = document.createElement('button');
    b.className = 'chip math-chip';
    b.innerHTML = texHtml(p.tex);
    b.addEventListener('click', () => {
      state.funcs[state.activeInputIdx] = p.expr;
      renderFnInputs();
      drawPreview();
    });
    preWrap.appendChild(b);
  });

  modalRoot.querySelector('#g-add-fn').addEventListener('click', () => {
    if (state.funcs.length >= 5) return;
    state.funcs.push('x');
    state.activeInputIdx = state.funcs.length - 1;
    renderFnInputs();
    drawPreview();
  });

  const bindNum = (id, key) => {
    modalRoot.querySelector(id).addEventListener('input', (e) => {
      const v = Number(e.target.value);
      if (isFinite(v)) { state[key] = v; drawPreview(); }
    });
  };
  bindNum('#g-xmin', 'xMin');
  bindNum('#g-xmax', 'xMax');
  bindNum('#g-ymin', 'yMin');
  bindNum('#g-ymax', 'yMax');
  bindNum('#g-inta', 'intA');
  bindNum('#g-intb', 'intB');

  modalRoot.querySelector('#g-reset-bounds').addEventListener('click', () => {
    state.xMin = -5; state.xMax = 5; state.yMin = -5; state.yMax = 5;
    modalRoot.querySelector('#g-xmin').value = -5;
    modalRoot.querySelector('#g-xmax').value = 5;
    modalRoot.querySelector('#g-ymin').value = -5;
    modalRoot.querySelector('#g-ymax').value = 5;
    drawPreview();
  });

  const bindChk = (id, key) => {
    modalRoot.querySelector(id).addEventListener('change', (e) => {
      state[key] = e.target.checked;
      drawPreview();
    });
  };
  bindChk('#g-grid', 'showGrid');
  bindChk('#g-nums', 'showNumbers');
  bindChk('#g-ext', 'showExtrema');
  bindChk('#g-inter', 'showIntersections');
  bindChk('#g-table', 'showTable');
  bindChk('#g-int', 'showIntegral');

  const close = () => {
    modalRoot.classList.add('hidden');
    modalRoot.innerHTML = '';
    onClose?.();
  };
  modalRoot.querySelector('#g-close').addEventListener('click', close);
  modalRoot.querySelector('#g-cancel').addEventListener('click', close);
  modalRoot.querySelector('#g-insert').addEventListener('click', () => {
    onInsert(cv.toDataURL('image/png'), cv.width * 0.85, cv.height * 0.85);
    close();
  });

  renderFnInputs();
  drawPreview();
}

// ==================== VARIATION TABLE (BBT CHUẨN SGK) ====================

export function openBBTModal({ modalRoot, onInsert, onClose }) {
  const arrowColors = ['#0f4c81', '#dc2626', '#15803d', '#0f172a'];
  const state = {
    expr: 'x^3 - 3x',
    arrowColor: '#0f4c81',
    mode: 'all', // all | segment
    a: -2,
    b: 3,
    scanMin: -10,
    scanMax: 10,
    highlightExtrema: true
  };

  modalRoot.classList.remove('hidden');
  modalRoot.innerHTML = `
    <div class="modal-card xl">
      <div class="modal-header">
        <h2>Vẽ Bảng biến thiên (BBT chuẩn SGK)</h2>
        <button class="mini-btn" id="bbt-close">✕</button>
      </div>
      <div class="modal-body">
        <div class="split-2">
          <div>
            <div class="field">
              <label>Hàm số khảo sát y = f(x)</label>
              <input class="input" id="bbt-expr" value="${state.expr}"/>
              <div class="math-live-preview" id="bbt-live-math">${texHtml(`y = ${exprToLatex(state.expr)}`)}</div>
            </div>
            <div class="field">
              <label>Chèn nhanh ký hiệu</label>
              <div class="chip-bar" id="bbt-syms"></div>
            </div>
            <div class="field">
              <label>Mẫu hàm Toán 12</label>
              <div class="chip-bar" id="bbt-presets"></div>
            </div>
            <div class="field">
              <label>Khoảng vẽ bảng biến thiên</label>
              <div style="display:flex;gap:6px;margin-bottom:8px;">
                <button class="btn btn-sm btn-primary" id="bbt-mode-all">Toàn tập (−∞; +∞)</button>
                <button class="btn btn-sm" id="bbt-mode-seg">Trên đoạn [a; b]</button>
              </div>
              <div id="bbt-seg-box" class="hidden" style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
                <span>Đoạn từ</span>
                <input class="input input-mono" type="number" step="0.5" id="bbt-a" value="-2" style="width:74px;"/>
                <span>đến</span>
                <input class="input input-mono" type="number" step="0.5" id="bbt-b" value="3" style="width:74px;"/>
              </div>
              <div class="chip-bar" id="bbt-intervals"></div>
            </div>
            <div class="field">
              <label>Màu mũi tên BBT</label>
              <div style="display:flex;gap:8px;" id="bbt-colors"></div>
            </div>
            <label class="check-row">
              <input type="checkbox" id="bbt-hl" checked/>
              Tô màu nổi bật các giá trị Cực đại / Cực tiểu
            </label>
          </div>

          <div>
            <div class="preview-box">
              <canvas id="bbt-canvas" width="680" height="270"></canvas>
            </div>
            <div id="bbt-analysis" style="margin-top:10px;font-size:12.5px;color:var(--text-muted);line-height:1.6;"></div>
          </div>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn" id="bbt-cancel">Hủy</button>
        <button class="btn btn-primary" id="bbt-insert">Chèn Bảng biến thiên vào bảng</button>
      </div>
    </div>
  `;

  const cv = modalRoot.querySelector('#bbt-canvas');
  const analysisEl = modalRoot.querySelector('#bbt-analysis');
  const exprInp = modalRoot.querySelector('#bbt-expr');
  const segBox = modalRoot.querySelector('#bbt-seg-box');

  function analyzeFunction(fn, lo, hi) {
    // Detect discontinuities / vertical asymptotes & critical points
    const steps = 600;
    const dx = (hi - lo) / steps;
    const poles = [];
    let prevY = fn(lo);
    for (let i = 1; i <= steps; i++) {
      const x = lo + i * dx;
      const y = fn(x);
      if (isFinite(prevY) && isFinite(y) && Math.abs(y - prevY) > 60 && prevY * y < 0) {
        const px = Math.round((x - dx / 2) * 10) / 10;
        if (!poles.some((p) => Math.abs(p - px) < 0.25)) poles.push(px);
      }
      prevY = y;
    }

    const extrema = findExtrema(fn, lo, hi).filter((e) => !poles.some((p) => Math.abs(p - e.x) < 0.2));

    const pts = [];
    for (const p of poles) pts.push({ x: p, type: 'pole' });
    for (const e of extrema) pts.push({ x: e.x, y: e.y, type: e.kind });
    pts.sort((a, b) => a.x - b.x);
    return pts;
  }

  function drawBBT() {
    const ctx = cv.getContext('2d');
    const W = cv.width;
    const H = cv.height;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    const fn = makeEvaluator(state.expr);
    if (!fn) {
      ctx.fillStyle = '#dc2626';
      ctx.font = '600 14px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('Biểu thức hàm số chưa hợp lệ.', 24, 48);
      analysisEl.innerHTML = '';
      return;
    }

    let lo = state.mode === 'segment' ? Math.min(state.a, state.b) : state.scanMin;
    let hi = state.mode === 'segment' ? Math.max(state.a, state.b) : state.scanMax;
    let loBounded = state.mode === 'segment';
    let hiBounded = state.mode === 'segment';

    // Clamp scan bounds to real domain when function is undefined at edges (e.g. ln(x), sqrt(4-x^2))
    if (!isFinite(fn(lo)) || !isFinite(fn(hi))) {
      const scanSteps = 400;
      let firstOk = null, lastOk = null;
      for (let i = 0; i <= scanSteps; i++) {
        const x = lo + ((hi - lo) * i) / scanSteps;
        if (isFinite(fn(x))) {
          if (firstOk === null) firstOk = x;
          lastOk = x;
        }
      }
      if (firstOk !== null && lastOk !== null && lastOk > firstOk) {
        if (!isFinite(fn(lo))) { lo = Math.round(firstOk * 10) / 10; loBounded = true; }
        if (!isFinite(fn(hi))) { hi = Math.round(lastOk * 10) / 10; hiBounded = true; }
      }
    }

    const critical = analyzeFunction(fn, lo, hi);

    // Build table nodes
    const nodes = [
      {
        label: loBounded ? fmtNum(lo) : '−∞',
        x: lo,
        edge: 'left',
        val: loBounded ? (isFinite(fn(lo)) ? fmtNum(fn(lo)) : limitLabel(fn, lo + 1e-4, 1, true)) : limitLabel(fn, lo, 1)
      },
      ...critical.map((c) => ({
        label: fmtNum(c.x),
        x: c.x,
        type: c.type,
        val: c.type === 'pole' ? '||' : fmtNum(c.y),
        valL: c.type === 'pole' ? limitLabel(fn, c.x - 1e-3, -1, true) : null,
        valR: c.type === 'pole' ? limitLabel(fn, c.x + 1e-3, 1, true) : null
      })),
      {
        label: hiBounded ? fmtNum(hi) : '+∞',
        x: hi,
        edge: 'right',
        val: hiBounded ? (isFinite(fn(hi)) ? fmtNum(fn(hi)) : limitLabel(fn, hi - 1e-4, -1, true)) : limitLabel(fn, hi, -1)
      }
    ];

    const col0 = 78;
    const rowX = 46;
    const rowDy = 46;
    const rowY = H - rowX - rowDy - 20;
    const top = 10;
    const left = 12;
    const tableW = W - 24;

    // Outer border & horizontal dividers
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(left, top, tableW, rowX + rowDy + rowY);
    ctx.beginPath();
    ctx.moveTo(left + col0, top);
    ctx.lineTo(left + col0, top + rowX + rowDy + rowY);
    ctx.moveTo(left, top + rowX);
    ctx.lineTo(left + tableW, top + rowX);
    ctx.moveTo(left, top + rowX + rowDy);
    ctx.lineTo(left + tableW, top + rowX + rowDy);
    ctx.stroke();

    // Row headers
    ctx.fillStyle = '#0f172a';
    ctx.font = 'italic 700 17px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('x', left + col0 / 2, top + 29);
    ctx.fillText("y'", left + col0 / 2, top + rowX + 29);
    ctx.fillText('y', left + col0 / 2, top + rowX + rowDy + rowY / 2 + 6);

    const innerLeft = left + col0 + 36;
    const innerRight = left + tableW - 36;
    const nCount = nodes.length;
    const nodeX = (i) => innerLeft + ((innerRight - innerLeft) * i) / Math.max(1, nCount - 1);

    // Draw x values & y' marks
    ctx.font = '600 15px "JetBrains Mono", monospace';
    nodes.forEach((nd, i) => {
      const px = nodeX(i);
      ctx.fillStyle = '#0f172a';
      ctx.fillText(nd.label, px, top + 29);

      if (nd.type === 'pole') {
        // Double vertical bar ||
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(px - 3, top + rowX);
        ctx.lineTo(px - 3, top + rowX + rowDy + rowY);
        ctx.moveTo(px + 3, top + rowX);
        ctx.lineTo(px + 3, top + rowX + rowDy + rowY);
        ctx.stroke();
      } else if (nd.type === 'CĐ' || nd.type === 'CT') {
        ctx.fillStyle = '#0f172a';
        ctx.fillText('0', px, top + rowX + 29);
      }
    });

    // Signs & Arrows on each interval
    const incList = [];
    const decList = [];
    const extList = [];

    const yTop = top + rowX + rowDy + 30;
    const yBot = top + rowX + rowDy + rowY - 22;

    for (let i = 0; i < nCount - 1; i++) {
      const a = nodes[i];
      const b = nodes[i + 1];
      const midX = (a.x + b.x) / 2;
      const dVal = deriv(fn, midX);
      const isUp = dVal >= 0;
      const px1 = nodeX(i);
      const px2 = nodeX(i + 1);
      const pm = (px1 + px2) / 2;

      ctx.fillStyle = isUp ? '#15803d' : '#dc2626';
      ctx.font = '700 18px "JetBrains Mono", monospace';
      ctx.fillText(isUp ? '+' : '−', pm, top + rowX + 30);

      const intText = `(${a.label}; ${b.label})`;
      if (isUp) incList.push(intText);
      else decList.push(intText);

      // Draw arrow in y row
      const ax1 = px1 + 24;
      const ax2 = px2 - 24;
      const ay1 = isUp ? yBot - 8 : yTop + 8;
      const ay2 = isUp ? yTop + 8 : yBot - 8;

      ctx.strokeStyle = state.arrowColor;
      ctx.fillStyle = state.arrowColor;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(ax1, ay1);
      ctx.lineTo(ax2, ay2);
      ctx.stroke();

      const ang = Math.atan2(ay2 - ay1, ax2 - ax1);
      ctx.beginPath();
      ctx.moveTo(ax2, ay2);
      ctx.lineTo(ax2 - 11 * Math.cos(ang - 0.45), ay2 - 11 * Math.sin(ang - 0.45));
      ctx.lineTo(ax2 - 11 * Math.cos(ang + 0.45), ay2 - 11 * Math.sin(ang + 0.45));
      ctx.closePath();
      ctx.fill();
    }

    // Draw y values at each node
    ctx.font = '700 15px "JetBrains Mono", monospace';
    nodes.forEach((nd, i) => {
      const px = nodeX(i);
      if (nd.type === 'pole') {
        const leftUp = deriv(fn, (nodes[i - 1].x + nd.x) / 2) >= 0;
        const rightUp = deriv(fn, (nd.x + nodes[i + 1].x) / 2) >= 0;
        ctx.fillStyle = '#0f172a';
        ctx.fillText(nd.valL || (leftUp ? '+∞' : '−∞'), px - 20, leftUp ? yTop : yBot);
        ctx.fillText(nd.valR || (rightUp ? '−∞' : '+∞'), px + 20, rightUp ? yBot : yTop);
      } else {
        let isHigh = false;
        if (nd.type === 'CĐ') isHigh = true;
        else if (nd.type === 'CT') isHigh = false;
        else if (i === 0) isHigh = deriv(fn, (nd.x + nodes[1].x) / 2) < 0;
        else isHigh = deriv(fn, (nodes[i - 1].x + nd.x) / 2) >= 0;

        const py = isHigh ? yTop : yBot;
        if (state.highlightExtrema && (nd.type === 'CĐ' || nd.type === 'CT')) {
          ctx.fillStyle = nd.type === 'CĐ' ? '#fef2f2' : '#eff6ff';
          ctx.strokeStyle = nd.type === 'CĐ' ? '#dc2626' : '#0284c7';
          ctx.lineWidth = 1.4;
          ctx.fillRect(px - 22, py - 15, 44, 22);
          ctx.strokeRect(px - 22, py - 15, 44, 22);
          ctx.fillStyle = nd.type === 'CĐ' ? '#dc2626' : '#0369a1';
          extList.push(`${nd.type} tại x = ${nd.label} (y = ${nd.val})`);
        } else {
          ctx.fillStyle = '#0f172a';
        }
        ctx.fillText(nd.val, px, py + 1);
      }
    });

    analysisEl.innerHTML = `
      <div><strong>Đồng biến trên:</strong> ${incList.length ? incList.join(', ') : 'Không có'}</div>
      <div><strong>Nghịch biến trên:</strong> ${decList.length ? decList.join(', ') : 'Không có'}</div>
      <div><strong>Cực trị:</strong> ${extList.length ? extList.join(' · ') : 'Không có cực trị trên khoảng xét'}</div>
    `;
  }

  function limitLabel(fn, x, dir, nearPole = false) {
    const v = fn(nearPole ? x : x * 4);
    if (!isFinite(v)) return '∅';
    if (Math.abs(v) > 25) return v > 0 ? '+∞' : '−∞';
    return fmtNum(v);
  }

  // Bind UI controls (KaTeX math chips!)
  const bbtLive = modalRoot.querySelector('#bbt-live-math');
  const syncBbtMath = () => {
    if (bbtLive) bbtLive.innerHTML = state.expr.trim() ? texHtml(`y = ${exprToLatex(state.expr)}`) : '';
  };

  const symWrap = modalRoot.querySelector('#bbt-syms');
  QUICK_SYMBOLS.forEach((s) => {
    const b = document.createElement('button');
    b.className = 'chip math-chip';
    b.innerHTML = texHtml(s.tex);
    b.addEventListener('click', () => {
      exprInp.value += s.val;
      state.expr = exprInp.value;
      syncBbtMath();
      drawBBT();
    });
    symWrap.appendChild(b);
  });

  const preWrap = modalRoot.querySelector('#bbt-presets');
  BBT_PRESETS.forEach((p) => {
    const b = document.createElement('button');
    b.className = 'chip math-chip';
    b.innerHTML = texHtml(p.tex);
    b.addEventListener('click', () => {
      exprInp.value = p.expr;
      state.expr = p.expr;
      syncBbtMath();
      drawBBT();
    });
    preWrap.appendChild(b);
  });

  const intWrap = modalRoot.querySelector('#bbt-intervals');
  [[-2, 3], [-3, 3], [0, 4], [-5, 5], [-3.14, 3.14]].forEach(([a, b]) => {
    const btn = document.createElement('button');
    btn.className = 'chip';
    btn.textContent = `[${a === -3.14 ? '−π' : a}; ${b === 3.14 ? 'π' : b}]`;
    btn.addEventListener('click', () => {
      state.mode = 'segment';
      state.a = a;
      state.b = b;
      modalRoot.querySelector('#bbt-a').value = a;
      modalRoot.querySelector('#bbt-b').value = b;
      segBox.classList.remove('hidden');
      modalRoot.querySelector('#bbt-mode-seg').classList.add('btn-primary');
      modalRoot.querySelector('#bbt-mode-all').classList.remove('btn-primary');
      drawBBT();
    });
    intWrap.appendChild(btn);
  });

  const colWrap = modalRoot.querySelector('#bbt-colors');
  arrowColors.forEach((c) => {
    const b = document.createElement('button');
    b.className = `swatch-btn ${c === state.arrowColor ? 'active' : ''}`;
    b.style.background = c;
    b.addEventListener('click', () => {
      state.arrowColor = c;
      colWrap.querySelectorAll('.swatch-btn').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      drawBBT();
    });
    colWrap.appendChild(b);
  });

  exprInp.addEventListener('input', () => { state.expr = exprInp.value; syncBbtMath(); drawBBT(); });
  modalRoot.querySelector('#bbt-mode-all').addEventListener('click', (e) => {
    state.mode = 'all';
    segBox.classList.add('hidden');
    e.target.classList.add('btn-primary');
    modalRoot.querySelector('#bbt-mode-seg').classList.remove('btn-primary');
    drawBBT();
  });
  modalRoot.querySelector('#bbt-mode-seg').addEventListener('click', (e) => {
    state.mode = 'segment';
    segBox.classList.remove('hidden');
    e.target.classList.add('btn-primary');
    modalRoot.querySelector('#bbt-mode-all').classList.remove('btn-primary');
    drawBBT();
  });
  modalRoot.querySelector('#bbt-a').addEventListener('input', (e) => { state.a = Number(e.target.value); drawBBT(); });
  modalRoot.querySelector('#bbt-b').addEventListener('input', (e) => { state.b = Number(e.target.value); drawBBT(); });
  modalRoot.querySelector('#bbt-hl').addEventListener('change', (e) => { state.highlightExtrema = e.target.checked; drawBBT(); });

  const close = () => {
    modalRoot.classList.add('hidden');
    modalRoot.innerHTML = '';
    onClose?.();
  };
  modalRoot.querySelector('#bbt-close').addEventListener('click', close);
  modalRoot.querySelector('#bbt-cancel').addEventListener('click', close);
  modalRoot.querySelector('#bbt-insert').addEventListener('click', () => {
    onInsert(cv.toDataURL('image/png'), cv.width * 0.92, cv.height * 0.92);
    close();
  });

  drawBBT();
}
