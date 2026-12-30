// MathInk Teaching & Document Utilities:
// KaTeX Formula & Text, PDF Question Cropper, Document Splitter (PDF/DOCX/TXT/Image),
// Answer Curtain, Countdown Timer, Floating Web Frame, Screen+Mic Recorder
import katex from 'katex';
import mammoth from 'mammoth';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PAGE_W, PAGE_H } from './canvasEngine.js';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const FORMULA_SYMBOLS = [
  ['a/b', '\\frac{a}{b}'], ['√x', '\\sqrt{x}'], ['ⁿ√x', '\\sqrt[n]{x}'], ['x²', 'x^2'],
  ['xₙ', 'x_n'], ['∫', '\\int_{a}^{b} f(x)\\,dx'], ['∑', '\\sum_{i=1}^{n}'], ['lim', '\\lim_{x\\to\\infty}'],
  ['⃗F', '\\vec{F}'], ['α', '\\alpha'], ['β', '\\beta'], ['γ', '\\gamma'],
  ['Δ', '\\Delta'], ['θ', '\\theta'], ['λ', '\\lambda'], ['ω', '\\omega'],
  ['π', '\\pi'], ['∞', '\\infty'], ['±', '\\pm'], ['≤', '\\le'],
  ['≥', '\\ge'], ['≠', '\\ne'], ['≈', '\\approx'], ['⇒', '\\Rightarrow'],
  ['⇔', '\\Leftrightarrow'], ['∈', '\\in'], ['⊂', '\\subset'], ['∪', '\\cup'],
  ['∩', '\\cap'], ['∀', '\\forall'], ['∃', '\\exists'], ['⊥', '\\perp'],
  ['∥', '\\parallel'], ['∠', '\\angle'], ['°', '^{\\circ}'], ['Ω', '\\Omega']
];

const FORMULA_COLORS = ['#0f172a', '#dc2626', '#1d4ed8', '#15803d', '#7c3aed', '#ea580c', '#ffffff'];

function makeFloatDraggable(winEl, handleEl, resizeGrip = null) {
  let drag = null;
  handleEl.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, input, select, label')) return;
    handleEl.setPointerCapture(e.pointerId);
    const r = winEl.getBoundingClientRect();
    drag = { sx: e.clientX, sy: e.clientY, ox: r.left, oy: r.top };
  });
  handleEl.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const x = Math.max(6, Math.min(window.innerWidth - 100, drag.ox + (e.clientX - drag.sx)));
    const y = Math.max(56, Math.min(window.innerHeight - 60, drag.oy + (e.clientY - drag.sy)));
    winEl.style.left = `${x}px`;
    winEl.style.top = `${y}px`;
  });
  handleEl.addEventListener('pointerup', () => { drag = null; });

  if (resizeGrip) {
    let rs = null;
    resizeGrip.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      resizeGrip.setPointerCapture(e.pointerId);
      const r = winEl.getBoundingClientRect();
      rs = { sx: e.clientX, sy: e.clientY, ow: r.width, oh: r.height };
    });
    resizeGrip.addEventListener('pointermove', (e) => {
      if (!rs) return;
      winEl.style.width = `${Math.max(300, rs.ow + (e.clientX - rs.sx))}px`;
      winEl.style.height = `${Math.max(220, rs.oh + (e.clientY - rs.sy))}px`;
    });
    resizeGrip.addEventListener('pointerup', () => { rs = null; });
  }
}

function renderTextToDataUrl(text, fontSize, color) {
  const lines = text.split(/\r?\n/);
  const pad = 14;
  const lineH = Math.round(fontSize * 1.32);
  const probe = document.createElement('canvas').getContext('2d');
  const font = `600 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
  probe.font = font;
  const maxW = Math.max(60, ...lines.map((l) => probe.measureText(l || ' ').width));

  const scale = 2;
  const w = Math.ceil(maxW + pad * 2);
  const h = Math.ceil(lines.length * lineH + pad * 2);
  const cv = document.createElement('canvas');
  cv.width = w * scale;
  cv.height = h * scale;
  const ctx = cv.getContext('2d');
  ctx.scale(scale, scale);
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textBaseline = 'top';
  lines.forEach((line, i) => ctx.fillText(line, pad, pad + i * lineH));
  return { url: cv.toDataURL('image/png'), w, h };
}

async function renderLatexToDataUrl(latex, fontSize, color) {
  // Render MathML inside SVG foreignObject so Chromium/Firefox rasterize fractions, radicals & integrals with zero external font CORS issues
  const mathml = katex.renderToString(latex, {
    output: 'mathml',
    displayMode: true,
    throwOnError: false
  });

  // Measure actual rendered size in a temporary offscreen container
  const probe = document.createElement('div');
  probe.style.cssText = `position:fixed;left:-9999px;top:-9999px;font-size:${fontSize}px;color:${color};font-family:"Cambria Math","STIX Two Math","Times New Roman",serif;padding:12px 18px;display:inline-block;line-height:1.3;`;
  probe.innerHTML = mathml;
  document.body.appendChild(probe);
  const rect = probe.getBoundingClientRect();
  probe.remove();

  const w = Math.max(80, Math.ceil(rect.width + 16));
  const h = Math.max(48, Math.ceil(rect.height + 12));

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <foreignObject width="100%" height="100%">
      <div xmlns="http://www.w3.org/1999/xhtml" style="font-size:${fontSize}px;color:${color};font-family:'Cambria Math','STIX Two Math','Times New Roman',serif;padding:8px 14px;display:inline-flex;align-items:center;justify-content:center;line-height:1.3;">
        ${mathml}
      </div>
    </foreignObject>
  </svg>`;

  const svgUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = 2;
      const cv = document.createElement('canvas');
      cv.width = w * scale;
      cv.height = h * scale;
      const ctx = cv.getContext('2d');
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0, w, h);
      resolve({ url: cv.toDataURL('image/png'), w, h });
    };
    img.onerror = () => resolve(renderTextToDataUrl(latex, fontSize, color));
    img.src = svgUrl;
  });
}

// ==================== 1. KATEX & TEXT MODAL ====================

export function openFormulaModal({ modalRoot, onInsert, onClose }) {
  const state = {
    tab: 'latex',
    latex: '\\int_{0}^{1} (3x^2 - 2x + 1)\\,dx = 1',
    text: 'Định lý Pi-ta-go: a² + b² = c²',
    size: 32,
    color: '#0f172a'
  };

  modalRoot.classList.remove('hidden');
  modalRoot.innerHTML = `
    <div class="modal-card wide">
      <div class="modal-header">
        <h2>Chèn chữ &amp; Công thức Toán (KaTeX)</h2>
        <button class="mini-btn" id="fm-close">✕</button>
      </div>
      <div class="modal-body">
        <div class="tab-strip">
          <button class="tab-btn active" data-tab="latex">Công thức LaTeX (KaTeX)</button>
          <button class="tab-btn" data-tab="text">Chữ thường</button>
        </div>
        <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin-bottom:10px;">
          <div style="display:flex;align-items:center;gap:6px;">
            <label style="font-size:12.5px;font-weight:600;color:var(--text-muted);">Cỡ chữ:</label>
            <select class="select" id="fm-size" style="width:92px;padding:5px 8px;">
              ${[24, 32, 40, 48, 56].map((s) => `<option value="${s}" ${s === state.size ? 'selected' : ''}>${s}px</option>`).join('')}
            </select>
          </div>
          <div style="display:flex;align-items:center;gap:6px;" id="fm-colors">
            <label style="font-size:12.5px;font-weight:600;color:var(--text-muted);">Màu:</label>
            ${FORMULA_COLORS.map((c) => `<button class="swatch-btn ${c === state.color ? 'active' : ''}" data-c="${c}" style="background:${c};width:24px;height:24px;"></button>`).join('')}
          </div>
        </div>

        <div id="fm-latex-pane">
          <div class="field">
            <label>Biểu thức LaTeX</label>
            <textarea class="textarea input-mono" id="fm-latex-input" rows="3">${state.latex}</textarea>
          </div>
          <div class="field">
            <label>36 ký hiệu Toán &amp; Lý nhanh</label>
            <div class="chip-bar" id="fm-syms"></div>
          </div>
        </div>

        <div id="fm-text-pane" class="hidden">
          <div class="field">
            <label>Nội dung chữ cần chèn</label>
            <textarea class="textarea" id="fm-text-input" rows="4">${state.text}</textarea>
          </div>
        </div>

        <div class="field">
          <label>Xem trước trực tiếp</label>
          <div class="preview-box" id="fm-preview" style="min-height:110px;background:${state.color === '#ffffff' ? '#171c21' : '#ffffff'};"></div>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn" id="fm-cancel">Hủy</button>
        <button class="btn btn-primary" id="fm-insert">Chèn lên bảng</button>
      </div>
    </div>
  `;

  const latexIn = modalRoot.querySelector('#fm-latex-input');
  const textIn = modalRoot.querySelector('#fm-text-input');
  const preview = modalRoot.querySelector('#fm-preview');

  function updatePreview() {
    preview.style.background = state.color === '#ffffff' ? '#171c21' : '#ffffff';
    preview.style.color = state.color;
    preview.style.fontSize = `${Math.min(44, state.size)}px`;
    if (state.tab === 'latex') {
      try {
        katex.render(state.latex || ' ', preview, { displayMode: true, throwOnError: false });
      } catch {
        preview.textContent = state.latex;
      }
    } else {
      preview.style.whiteSpace = 'pre-wrap';
      preview.style.fontWeight = '600';
      preview.textContent = state.text || ' ';
    }
  }

  const symWrap = modalRoot.querySelector('#fm-syms');
  FORMULA_SYMBOLS.forEach(([label, tex]) => {
    const b = document.createElement('button');
    b.className = 'chip';
    b.textContent = label;
    b.title = tex;
    b.addEventListener('click', () => {
      const start = latexIn.selectionStart ?? latexIn.value.length;
      const end = latexIn.selectionEnd ?? latexIn.value.length;
      latexIn.value = latexIn.value.slice(0, start) + tex + latexIn.value.slice(end);
      state.latex = latexIn.value;
      latexIn.focus();
      updatePreview();
    });
    symWrap.appendChild(b);
  });

  modalRoot.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.tab = btn.dataset.tab;
      modalRoot.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('active', b === btn));
      modalRoot.querySelector('#fm-latex-pane').classList.toggle('hidden', state.tab !== 'latex');
      modalRoot.querySelector('#fm-text-pane').classList.toggle('hidden', state.tab !== 'text');
      updatePreview();
    });
  });

  modalRoot.querySelector('#fm-size').addEventListener('change', (e) => {
    state.size = Number(e.target.value);
    updatePreview();
  });

  modalRoot.querySelectorAll('#fm-colors [data-c]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.color = btn.dataset.c;
      modalRoot.querySelectorAll('#fm-colors [data-c]').forEach((b) => b.classList.toggle('active', b === btn));
      updatePreview();
    });
  });

  latexIn.addEventListener('input', () => { state.latex = latexIn.value; updatePreview(); });
  textIn.addEventListener('input', () => { state.text = textIn.value; updatePreview(); });

  const close = () => {
    modalRoot.classList.add('hidden');
    modalRoot.innerHTML = '';
    onClose?.();
  };
  modalRoot.querySelector('#fm-close').addEventListener('click', close);
  modalRoot.querySelector('#fm-cancel').addEventListener('click', close);
  modalRoot.querySelector('#fm-insert').addEventListener('click', async () => {
    const res =
      state.tab === 'latex'
        ? await renderLatexToDataUrl(state.latex.trim() || 'x', state.size, state.color)
        : renderTextToDataUrl(state.text.trim() || ' ', state.size, state.color);
    onInsert(res.url, res.w, res.h);
    close();
  });

  updatePreview();
}

// ==================== 2. PDF QUESTION CROPPER WIDGET ====================

export class PdfCropperWidget {
  constructor(floatingEl, { onCropInsert, onToast }) {
    this.floatingEl = floatingEl;
    this.onCropInsert = onCropInsert;
    this.onToast = onToast;
    this.el = null;
    this.pdfDoc = null;
    this.renderTask = null;
    this.pageNum = 1;
    this.scale = 1.3;
  }

  open() {
    if (this.el) return;
    const win = document.createElement('div');
    win.className = 'float-win';
    win.style.cssText = 'left:170px;top:72px;width:540px;height:620px;';
    win.innerHTML = `
      <div class="float-header" id="pdfc-drag">
        <span class="float-title">✂️ Cắt từng câu từ PDF</span>
        <div class="float-actions">
          <button type="button" class="mini-btn primary" id="pdfc-open-btn">Mở PDF</button>
          <input type="file" id="pdfc-file" accept="application/pdf,.pdf" hidden />
          <button class="mini-btn" id="pdfc-prev">◀</button>
          <span id="pdfc-page" style="font-size:11.5px;font-family:var(--font-mono);min-width:44px;text-align:center;">0/0</span>
          <button class="mini-btn" id="pdfc-next">▶</button>
          <button class="mini-btn" id="pdfc-zout">−</button>
          <button class="mini-btn" id="pdfc-zin">+</button>
          <button class="mini-btn danger" id="pdfc-close">✕</button>
        </div>
      </div>
      <div style="padding:6px 10px;font-size:12px;color:var(--text-muted);background:var(--bg-subtle);border-bottom:1px solid var(--border);">
        Kéo khoanh vùng câu hỏi trên trang PDF — thả tay ra sẽ tự động chèn lên bảng viết.
      </div>
      <div id="pdfc-body" style="flex:1;overflow:auto;position:relative;background:#cbd5e1;padding:12px;display:flex;justify-content:center;align-items:flex-start;">
        <div id="pdfc-stage" style="position:relative;display:inline-block;cursor:crosshair;">
          <canvas id="pdfc-canvas" style="display:block;background:#fff;box-shadow:0 2px 10px rgba(0,0,0,0.2);"></canvas>
          <div id="pdfc-box" style="position:absolute;border:2px dashed #0284c7;background:rgba(2,132,199,0.16);display:none;pointer-events:none;"></div>
        </div>
      </div>
      <div class="resize-grip" id="pdfc-grip">◢</div>
    `;
    this.floatingEl.appendChild(win);
    this.el = win;
    makeFloatDraggable(win, win.querySelector('#pdfc-drag'), win.querySelector('#pdfc-grip'));

    const cv = win.querySelector('#pdfc-canvas');
    const box = win.querySelector('#pdfc-box');
    const stage = win.querySelector('#pdfc-stage');
    const fileInput = win.querySelector('#pdfc-file');

    win.querySelector('#pdfc-close').addEventListener('click', () => this.close());
    win.querySelector('#pdfc-open-btn').addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      try {
        this.onToast?.('Đang mở PDF...');
        const buf = new Uint8Array(await file.arrayBuffer());
        if (this.renderTask) { this.renderTask.cancel(); this.renderTask = null; }
        this.pdfDoc = await pdfjsLib.getDocument({ data: buf }).promise;
        this.pageNum = 1;
        await this.renderPdfPage();
        this.onToast?.(`Đã mở PDF (${this.pdfDoc.numPages} trang)`);
      } catch (err) {
        if (err?.name !== 'RenderingCancelledException') {
          this.onToast?.(`Không đọc được PDF: ${err?.message || err}`);
        }
      }
    });

    win.querySelector('#pdfc-prev').addEventListener('click', () => {
      if (this.pdfDoc && this.pageNum > 1) { this.pageNum--; this.renderPdfPage(); }
    });
    win.querySelector('#pdfc-next').addEventListener('click', () => {
      if (this.pdfDoc && this.pageNum < this.pdfDoc.numPages) { this.pageNum++; this.renderPdfPage(); }
    });
    win.querySelector('#pdfc-zout').addEventListener('click', () => {
      this.scale = Math.max(0.7, Number((this.scale - 0.2).toFixed(2)));
      this.renderPdfPage();
    });
    win.querySelector('#pdfc-zin').addEventListener('click', () => {
      this.scale = Math.min(2.6, Number((this.scale + 0.2).toFixed(2)));
      this.renderPdfPage();
    });

    // Drag-to-crop on canvas
    let crop = null;
    stage.addEventListener('pointerdown', (e) => {
      if (!this.pdfDoc) return;
      stage.setPointerCapture(e.pointerId);
      const r = cv.getBoundingClientRect();
      crop = { sx: e.clientX - r.left, sy: e.clientY - r.top, x: 0, y: 0, w: 0, h: 0 };
      box.style.display = 'block';
    });
    stage.addEventListener('pointermove', (e) => {
      if (!crop) return;
      const r = cv.getBoundingClientRect();
      const cx = Math.max(0, Math.min(r.width, e.clientX - r.left));
      const cy = Math.max(0, Math.min(r.height, e.clientY - r.top));
      crop.x = Math.min(crop.sx, cx);
      crop.y = Math.min(crop.sy, cy);
      crop.w = Math.abs(cx - crop.sx);
      crop.h = Math.abs(cy - crop.sy);
      box.style.left = `${crop.x}px`;
      box.style.top = `${crop.y}px`;
      box.style.width = `${crop.w}px`;
      box.style.height = `${crop.h}px`;
    });
    stage.addEventListener('pointerup', () => {
      if (!crop) return;
      box.style.display = 'none';
      const { x, y, w, h } = crop;
      crop = null;
      if (w < 16 || h < 16 || !cv.clientWidth || !cv.clientHeight) return;
      const ratioX = cv.width / cv.clientWidth;
      const ratioY = cv.height / cv.clientHeight;
      const out = document.createElement('canvas');
      out.width = Math.round(w * ratioX);
      out.height = Math.round(h * ratioY);
      out.getContext('2d').drawImage(cv, x * ratioX, y * ratioY, out.width, out.height, 0, 0, out.width, out.height);
      this.onCropInsert?.(out.toDataURL('image/png'), Math.min(PAGE_W - 180, out.width * 0.85), out.height * 0.85);
      this.onToast?.('Đã cắt câu hỏi chèn lên bảng!');
    });
  }

  async renderPdfPage() {
    if (!this.pdfDoc || !this.el) return;
    if (this.renderTask) {
      this.renderTask.cancel();
      this.renderTask = null;
    }
    try {
      const page = await this.pdfDoc.getPage(this.pageNum);
      const vp = page.getViewport({ scale: this.scale * 1.4 });
      const cv = this.el?.querySelector('#pdfc-canvas');
      if (!cv) return;
      cv.width = vp.width;
      cv.height = vp.height;
      cv.style.width = `${Math.round(vp.width / 1.4)}px`;
      cv.style.height = `${Math.round(vp.height / 1.4)}px`;
      this.renderTask = page.render({ canvasContext: cv.getContext('2d'), viewport: vp });
      await this.renderTask.promise;
      this.renderTask = null;
      const pgLabel = this.el?.querySelector('#pdfc-page');
      if (pgLabel) pgLabel.textContent = `${this.pageNum}/${this.pdfDoc.numPages}`;
    } catch (err) {
      if (err?.name !== 'RenderingCancelledException') {
        this.onToast?.(`Lỗi hiển thị trang PDF: ${err?.message || err}`);
      }
    }
  }

  close() {
    if (this.renderTask) { this.renderTask.cancel(); this.renderTask = null; }
    if (this.el) { this.el.remove(); this.el = null; }
  }
}

// ==================== 3. IMPORT & SPLIT QUESTIONS (PDF / DOCX / TXT / IMAGE) ====================

function renderQuestionBlockToImage(text, maxWidth = 920) {
  const fontSize = 22;
  const lineH = 32;
  const pad = 18;
  const probe = document.createElement('canvas').getContext('2d');
  probe.font = `500 ${fontSize}px "Plus Jakarta Sans", sans-serif`;

  const wrapped = [];
  for (const para of text.split(/\r?\n/)) {
    const words = para.split(/\s+/);
    let line = '';
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (probe.measureText(test).width > maxWidth - pad * 2 && line) {
        wrapped.push(line);
        line = w;
      } else {
        line = test;
      }
    }
    if (line) wrapped.push(line);
  }

  const w = maxWidth;
  const h = Math.max(64, wrapped.length * lineH + pad * 2);
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, w - 2, h - 2);
  ctx.fillStyle = '#0f4c81';
  ctx.fillRect(0, 0, 5, h);

  ctx.fillStyle = '#0f172a';
  ctx.font = `500 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
  ctx.textBaseline = 'top';
  wrapped.forEach((line, i) => ctx.fillText(line, pad + 4, pad + i * lineH));
  return { url: cv.toDataURL('image/png'), w, h };
}

function splitTextIntoQuestions(rawText) {
  const clean = rawText.replace(/\r/g, '').trim();
  if (!clean) return [];
  const parts = clean.split(/(?=(?:^|\n)\s*(?:Câu|Bài|Question|Phần)\s+\d+[\.:)]?)/i).map((s) => s.trim()).filter(Boolean);
  if (parts.length > 1) return parts;
  return clean.split(/\n{2,}/).map((s) => s.trim()).filter(Boolean);
}

// ==================== LAZY PDF REGISTRY (INKODO-STYLE INSTANT LOAD) ====================

const pdfRegistry = new Map(); // pdfKey -> Promise<PDFDocumentProxy>

export function registerPdfBytes(pdfKey, bytes) {
  if (!pdfRegistry.has(pdfKey)) {
    const data = bytes instanceof Uint8Array ? bytes.slice() : new Uint8Array(bytes);
    pdfRegistry.set(pdfKey, pdfjsLib.getDocument({ data }).promise);
  }
  return pdfRegistry.get(pdfKey);
}

export async function renderLazyPdfPage(pdfKey, pageNum, scale = 1.45) {
  const pdfPromise = pdfRegistry.get(pdfKey);
  if (!pdfPromise) return null;
  const pdf = await pdfPromise;
  const page = await pdf.getPage(pageNum);
  const vp = page.getViewport({ scale });
  const cv = document.createElement('canvas');
  cv.width = vp.width;
  cv.height = vp.height;
  await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
  return cv.toDataURL('image/jpeg', 0.86);
}

export async function importDocumentToBoard(file, engine, { splitQuestions = false, onToast }) {
  const ext = (file.name.split('.').pop() || '').toLowerCase();

  if (file.type.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext)) {
    const url = await new Promise((res) => {
      const fr = new FileReader();
      fr.onload = () => res(fr.result);
      fr.readAsDataURL(file);
    });
    const img = await new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = url; });
    engine.insertImage(url, img.naturalWidth, img.naturalHeight, 110, 140);
    onToast?.(`Đã chèn ảnh ${file.name}`);
    return;
  }

  if (ext === 'txt' || ext === 'docx') {
    let text = '';
    if (ext === 'txt') {
      text = await file.text();
    } else {
      const buf = await file.arrayBuffer();
      const res = await mammoth.extractRawText({ arrayBuffer: buf });
      text = res.value || '';
    }
    const blocks = splitQuestions ? splitTextIntoQuestions(text) : [text.trim()];
    if (!blocks.length) {
      onToast?.('Tệp không có nội dung văn bản.');
      return;
    }
    const startIdx = engine.pageIndex;
    let curY = 148;
    blocks.forEach((blk, idx) => {
      const img = renderQuestionBlockToImage(blk, PAGE_W - 170);
      const reserve = splitQuestions ? 320 : 40;
      if (idx > 0 && curY + img.h + reserve > PAGE_H - 60) {
        engine.addPage(true);
        curY = 148;
      }
      engine.insertImage(img.url, img.w, img.h, 112, curY);
      curY += img.h + reserve;
    });
    engine.goToPage(startIdx);
    onToast?.(splitQuestions ? `Đã tách ${blocks.length} câu & chừa chỗ chữa!` : `Đã nhập ${file.name}`);
    return;
  }

  if (ext === 'pdf') {
    const buf = new Uint8Array(await file.arrayBuffer());
    const pdfKey = `pdf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const pdf = await registerPdfBytes(pdfKey, buf);
    const total = pdf.numPages;
    const startIdx = engine.pageIndex;

    if (!splitQuestions) {
      // Instant lazy load: attach all pages immediately, render on demand when viewed
      engine.doc.pdfFiles = engine.doc.pdfFiles || {};
      engine.doc.pdfFiles[pdfKey] = buf;
      for (let p = 1; p <= total; p++) {
        if (p > 1) engine.addPage(false);
        const pg = engine.doc.pages[startIdx + p - 1];
        pg.pdfKey = pdfKey;
        pg.pdfPageNum = p;
        pg.bgImage = null;
      }
      engine.goToPage(startIdx);
      engine.notifyChanged();
      onToast?.(`Đã nhập đủ ${total} trang PDF!`);
      return;
    }

    if (total > 10) onToast?.(`Đang tách ${total} trang PDF...`);
    for (let p = 1; p <= total; p++) {
      if (p > 1) engine.addPage(true);
      if (total > 10 && p % 10 === 0) onToast?.(`Đang xử lý trang ${p}/${total}...`);
      const page = await pdf.getPage(p);
      const vp = page.getViewport({ scale: 1.5 });
      const cv = document.createElement('canvas');
      cv.width = vp.width;
      cv.height = vp.height;
      await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;

      // Slice page into top & bottom halves across pages with writing room below each
      const halfH = Math.floor(cv.height / 2);
      for (let part = 0; part < 2; part++) {
        if (part === 1) engine.addPage(true);
        const slice = document.createElement('canvas');
        slice.width = cv.width;
        slice.height = halfH;
        slice.getContext('2d').drawImage(cv, 0, part * halfH, cv.width, halfH, 0, 0, cv.width, halfH);
        const w = Math.min(PAGE_W - 160, slice.width);
        const h = (slice.height / slice.width) * w;
        engine.insertImage(slice.toDataURL('image/jpeg', 0.86), w, h, 108, 130);
      }
    }
    engine.goToPage(startIdx);
    onToast?.(`Đã tách đủ ${total} trang PDF (chừa sẵn chỗ chữa)`);
  }
}

// Direct full-bleed PDF annotation mode (Inkodo-style: instant open, lazy on-demand page render)
export async function importPdfAsBackground(file, engine, { onToast }) {
  const buf = new Uint8Array(await file.arrayBuffer());
  const pdfKey = `pdf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const pdf = await registerPdfBytes(pdfKey, buf);
  const total = pdf.numPages;
  const pages = [];
  for (let p = 1; p <= total; p++) {
    pages.push({
      id: `${pdfKey}_${p}`,
      pdfKey,
      pdfPageNum: p,
      bgImage: null,
      strokes: [],
      objects: []
    });
  }
  engine.loadDocument({
    id: null,
    title: file.name.replace(/\.pdf$/i, ''),
    subject: engine.doc.subject || 'Toán học',
    paperType: 'blank',
    showMarginTitle: false,
    pdfFiles: { [pdfKey]: buf },
    pages
  });
  engine.fitWidth();
  onToast?.(`Đã mở đủ ${total} trang PDF — viết thẳng lên đề!`);
}

// ==================== 4. ANSWER CURTAIN ====================

export class AnswerCurtainWidget {
  constructor(floatingEl) {
    this.floatingEl = floatingEl;
    this.el = null;
  }

  toggle() {
    if (this.el) { this.el.remove(); this.el = null; return false; }
    const el = document.createElement('div');
    el.className = 'curtain-overlay';
    el.style.height = '45vh';
    el.innerHTML = `
      <div class="curtain-handle" id="curtain-drag">
        <span>☰ Kéo lên / xuống để mở dần lời giải</span>
        <button class="mini-btn danger" id="curtain-close">Đóng rèm ✕</button>
      </div>
    `;
    this.floatingEl.appendChild(el);
    this.el = el;

    el.querySelector('#curtain-close').addEventListener('click', () => this.toggle());
    const handle = el.querySelector('#curtain-drag');
    let dragging = false;
    handle.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      dragging = true;
      handle.setPointerCapture(e.pointerId);
    });
    handle.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const h = Math.max(48, Math.min(window.innerHeight - 60, window.innerHeight - e.clientY));
      el.style.height = `${h}px`;
    });
    handle.addEventListener('pointerup', () => { dragging = false; });
    return true;
  }
}

// ==================== 5. COUNTDOWN TIMER ====================

export class CountdownTimerWidget {
  constructor(floatingEl, { onToast }) {
    this.floatingEl = floatingEl;
    this.onToast = onToast;
    this.el = null;
    this.totalSec = 180;
    this.leftSec = 180;
    this.running = false;
    this.iv = null;
  }

  toggle() {
    if (this.el) { this.close(); return false; }
    const win = document.createElement('div');
    win.className = 'float-win';
    win.style.cssText = 'left:180px;top:82px;width:270px;';
    win.innerHTML = `
      <div class="float-header" id="tm-drag">
        <span class="float-title">⏱️ Đồng hồ đếm ngược</span>
        <button class="mini-btn danger" id="tm-close">✕</button>
      </div>
      <div style="padding:12px;text-align:center;">
        <div id="tm-disp" style="font-family:var(--font-mono);font-size:38px;font-weight:700;letter-spacing:1px;margin-bottom:8px;">03:00</div>
        <div style="display:flex;justify-content:center;gap:6px;margin-bottom:10px;">
          <button class="chip" data-s="60">1p</button>
          <button class="chip" data-s="180">3p</button>
          <button class="chip" data-s="300">5p</button>
          <button class="chip" data-s="600">10p</button>
        </div>
        <div style="display:flex;gap:6px;justify-content:center;">
          <button class="btn btn-primary btn-sm" id="tm-start" style="flex:1;">Chạy</button>
          <button class="btn btn-sm" id="tm-reset">Đặt lại</button>
        </div>
      </div>
    `;
    this.floatingEl.appendChild(win);
    this.el = win;
    makeFloatDraggable(win, win.querySelector('#tm-drag'));

    const update = () => {
      if (!this.el) return;
      const m = String(Math.floor(this.leftSec / 60)).padStart(2, '0');
      const s = String(this.leftSec % 60).padStart(2, '0');
      const disp = this.el.querySelector('#tm-disp');
      disp.textContent = `${m}:${s}`;
      disp.style.color = this.leftSec <= 10 ? '#dc2626' : 'var(--text-main)';
      this.el.querySelector('#tm-start').textContent = this.running ? 'Tạm dừng' : 'Chạy';
    };

    const beep = () => {
      try {
        const ac = new AudioContext();
        const osc = ac.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = 880;
        osc.connect(ac.destination);
        osc.start();
        setTimeout(() => { osc.stop(); ac.close(); }, 350);
      } catch { /* audio optional */ }
    };

    win.querySelector('#tm-close').addEventListener('click', () => this.close());
    win.querySelectorAll('[data-s]').forEach((b) => {
      b.addEventListener('click', () => {
        this.running = false;
        clearInterval(this.iv);
        this.totalSec = Number(b.dataset.s);
        this.leftSec = this.totalSec;
        update();
      });
    });
    win.querySelector('#tm-reset').addEventListener('click', () => {
      this.running = false;
      clearInterval(this.iv);
      this.leftSec = this.totalSec;
      update();
    });
    win.querySelector('#tm-start').addEventListener('click', () => {
      if (this.running) {
        this.running = false;
        clearInterval(this.iv);
      } else {
        if (this.leftSec <= 0) this.leftSec = this.totalSec;
        this.running = true;
        this.iv = setInterval(() => {
          this.leftSec--;
          update();
          if (this.leftSec <= 0) {
            this.running = false;
            clearInterval(this.iv);
            beep();
            this.onToast?.('⏰ Hết giờ!');
            update();
          }
        }, 1000);
      }
      update();
    });
    update();
    return true;
  }

  close() {
    clearInterval(this.iv);
    this.running = false;
    if (this.el) { this.el.remove(); this.el = null; }
  }
}

// ==================== 6. FLOATING WEB FRAME ====================

export class FloatingWebWidget {
  constructor(floatingEl) {
    this.floatingEl = floatingEl;
    this.el = null;
  }

  toggle() {
    if (this.el) { this.el.remove(); this.el = null; return false; }
    const win = document.createElement('div');
    win.className = 'float-win';
    win.style.cssText = 'left:180px;top:76px;width:660px;height:500px;';
    const initial = 'https://www.desmos.com/calculator?lang=vi';
    win.innerHTML = `
      <div class="float-header" id="wf-drag">
        <span class="float-title">🌐 Khung Web nổi</span>
        <div class="float-actions">
          <button class="mini-btn" data-url="https://www.desmos.com/calculator?lang=vi">Desmos</button>
          <button class="mini-btn" data-url="https://www.geogebra.org/3d">GeoGebra 3D</button>
          <button class="mini-btn" data-url="https://vi.wikipedia.org">Wikipedia</button>
          <button class="mini-btn" data-url="https://www.bing.com">Bing</button>
          <button class="mini-btn" id="wf-ext" title="Mở tab mới">↗</button>
          <button class="mini-btn danger" id="wf-close">✕</button>
        </div>
      </div>
      <div style="display:flex;gap:6px;padding:6px 8px;background:var(--bg-subtle);border-bottom:1px solid var(--border);">
        <input class="input" id="wf-url" value="${initial}" style="height:30px;padding:4px 8px;font-size:12.5px;" />
        <button class="btn btn-primary btn-sm" id="wf-go">Đi tới</button>
      </div>
      <iframe id="wf-frame" src="${initial}" style="flex:1;width:100%;border:none;background:#fff;" sandbox="allow-scripts allow-same-origin allow-forms allow-popups"></iframe>
      <div class="resize-grip" id="wf-grip">◢</div>
    `;
    this.floatingEl.appendChild(win);
    this.el = win;
    makeFloatDraggable(win, win.querySelector('#wf-drag'), win.querySelector('#wf-grip'));

    const urlIn = win.querySelector('#wf-url');
    const frame = win.querySelector('#wf-frame');
    const loadUrl = (u) => {
      const norm = /^https?:\/\//i.test(u) ? u : `https://${u}`;
      urlIn.value = norm;
      frame.src = norm;
    };

    win.querySelector('#wf-close').addEventListener('click', () => this.toggle());
    win.querySelector('#wf-go').addEventListener('click', () => loadUrl(urlIn.value.trim()));
    urlIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') loadUrl(urlIn.value.trim()); });
    win.querySelector('#wf-ext').addEventListener('click', () => window.open(urlIn.value, '_blank', 'noopener'));
    win.querySelectorAll('[data-url]').forEach((b) => b.addEventListener('click', () => loadUrl(b.dataset.url)));
    return true;
  }
}

// ==================== 7. SCREEN + MIC LECTURE RECORDER ====================

export class LectureRecorderWidget {
  constructor(floatingEl, { onToast }) {
    this.floatingEl = floatingEl;
    this.onToast = onToast;
    this.recorder = null;
    this.streams = [];
    this.chunks = [];
    this.pill = null;
    this.sec = 0;
    this.iv = null;
  }

  async toggle(docTitle = 'bai-giang') {
    if (this.recorder) {
      this.stop();
      return;
    }
    try {
      const screen = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      this.streams = [screen];
      const tracks = [...screen.getVideoTracks(), ...screen.getAudioTracks()];
      try {
        const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
        this.streams.push(mic);
        tracks.push(...mic.getAudioTracks());
      } catch { /* mic optional */ }

      const combined = new MediaStream(tracks);
      this.chunks = [];
      this.recorder = new MediaRecorder(combined, { mimeType: 'video/webm' });
      this.recorder.ondataavailable = (e) => { if (e.data.size > 0) this.chunks.push(e.data); };
      this.recorder.onstop = () => {
        const blob = new Blob(this.chunks, { type: 'video/webm' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `${docTitle.replace(/\s+/g, '_')}_recording.webm`;
        a.click();
        this.cleanup();
        this.onToast?.('Đã lưu video bài giảng (.webm)');
      };
      screen.getVideoTracks()[0].onended = () => this.stop();
      this.recorder.start(500);
      this.mountPill();
    } catch {
      this.onToast?.('Đã hủy ghi hình hoặc trình duyệt chưa cấp quyền.');
      this.cleanup();
    }
  }

  mountPill() {
    this.sec = 0;
    const pill = document.createElement('div');
    pill.className = 'rec-pill';
    pill.innerHTML = `
      <span class="rec-dot"></span>
      <span id="rec-time">REC 00:00</span>
      <button class="mini-btn" id="rec-pause">Tạm dừng</button>
      <button class="mini-btn primary" id="rec-stop">Dừng &amp; Lưu</button>
    `;
    this.floatingEl.appendChild(pill);
    this.pill = pill;

    this.iv = setInterval(() => {
      if (this.recorder?.state === 'recording') {
        this.sec++;
        const m = String(Math.floor(this.sec / 60)).padStart(2, '0');
        const s = String(this.sec % 60).padStart(2, '0');
        const el = pill.querySelector('#rec-time');
        if (el) el.textContent = `REC ${m}:${s}`;
      }
    }, 1000);

    pill.querySelector('#rec-pause').addEventListener('click', (e) => {
      if (!this.recorder) return;
      if (this.recorder.state === 'recording') {
        this.recorder.pause();
        e.target.textContent = 'Tiếp tục';
      } else if (this.recorder.state === 'paused') {
        this.recorder.resume();
        e.target.textContent = 'Tạm dừng';
      }
    });
    pill.querySelector('#rec-stop').addEventListener('click', () => this.stop());
  }

  stop() {
    if (this.recorder && this.recorder.state !== 'inactive') {
      this.recorder.stop();
    } else {
      this.cleanup();
    }
  }

  cleanup() {
    clearInterval(this.iv);
    this.streams.forEach((s) => s.getTracks().forEach((t) => t.stop()));
    this.streams = [];
    this.recorder = null;
    if (this.pill) { this.pill.remove(); this.pill = null; }
  }
}
