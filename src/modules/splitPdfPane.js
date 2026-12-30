// MathInk Split-Screen PDF Pane Controller (PDF Left — Board Right)
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const MIN_PANE_W = 280;
const MIN_VIEWPORT_W = 380;
const MIN_SCALE = 0.6;
const MAX_SCALE = 2.6;
const SCALE_STEP = 0.2;
const HI_DPI = 1.5;

export class SplitPdfController {
  constructor({ paneEl, resizerEl, workspaceEl, onCropInsert, onLayoutChange, onToast }) {
    this.paneEl = paneEl;
    this.resizerEl = resizerEl;
    this.workspaceEl = workspaceEl;
    this.onCropInsert = onCropInsert;
    this.onLayoutChange = onLayoutChange;
    this.onToast = onToast;

    this.pdfDoc = null;
    this.renderTask = null;
    this.renderSeq = 0;
    this.loadSeq = 0;
    this.pageNum = 1;
    this.scale = 1.15;
    this.cropMode = false;
    this._open = false;
    this._resizeRaf = null;
    this._abort = new AbortController();

    this._renderShell();
    this._bindEvents();
  }

  _renderShell() {
    if (!this.paneEl) return;
    this.paneEl.innerHTML = `
      <div class="sp-header">
        <div class="sp-title-wrap">
          <span class="sp-title" id="sp-title" title="Đề PDF">Đề PDF</span>
        </div>
        <div class="sp-controls">
          <button type="button" class="mini-btn primary" id="sp-open" title="Chọn tệp PDF đề bài">Mở PDF</button>
          <input type="file" id="sp-file" accept="application/pdf,.pdf" hidden />
          <div class="sp-nav">
            <button type="button" class="mini-btn" id="sp-prev" title="Trang trước" disabled>◀</button>
            <span class="sp-page" id="sp-page">0/0</span>
            <button type="button" class="mini-btn" id="sp-next" title="Trang sau" disabled>▶</button>
          </div>
          <div class="sp-zoom">
            <button type="button" class="mini-btn" id="sp-zout" title="Thu nhỏ PDF">−</button>
            <button type="button" class="mini-btn" id="sp-zin" title="Phóng to PDF">+</button>
          </div>
          <button type="button" class="mini-btn sp-crop-btn" id="sp-crop-toggle" title="Bật/Tắt chế độ cắt câu hỏi chèn lên bảng" aria-pressed="false">✂ Cắt câu</button>
          <button type="button" class="mini-btn danger" id="sp-close" title="Thoát chế độ chia đôi màn hình">✕</button>
        </div>
      </div>
      <div class="sp-crop-hint hidden" id="sp-crop-hint">
        Kéo khoanh vùng trên trang PDF — thả tay để cắt và chèn lên bảng viết.
      </div>
      <div class="sp-body" id="sp-body">
        <div class="sp-empty" id="sp-empty">
          <div class="sp-empty-icon" aria-hidden="true">📄</div>
          <p class="sp-empty-text">Mở đề bài PDF ở khung bên trái để vừa xem đề vừa giải trên bảng bên phải.</p>
          <button type="button" class="btn btn-primary" id="sp-empty-open">Chọn tệp PDF đề bài</button>
        </div>
        <div class="sp-stage hidden" id="sp-stage">
          <div class="sp-canvas-wrap" id="sp-canvas-wrap">
            <canvas class="sp-canvas" id="sp-canvas"></canvas>
            <div class="sp-crop-box" id="sp-crop-box"></div>
          </div>
        </div>
      </div>
    `;

    this._els = {
      title: this.paneEl.querySelector('#sp-title'),
      openBtn: this.paneEl.querySelector('#sp-open'),
      fileInput: this.paneEl.querySelector('#sp-file'),
      prevBtn: this.paneEl.querySelector('#sp-prev'),
      pageLabel: this.paneEl.querySelector('#sp-page'),
      nextBtn: this.paneEl.querySelector('#sp-next'),
      zoutBtn: this.paneEl.querySelector('#sp-zout'),
      zinBtn: this.paneEl.querySelector('#sp-zin'),
      cropBtn: this.paneEl.querySelector('#sp-crop-toggle'),
      closeBtn: this.paneEl.querySelector('#sp-close'),
      cropHint: this.paneEl.querySelector('#sp-crop-hint'),
      body: this.paneEl.querySelector('#sp-body'),
      empty: this.paneEl.querySelector('#sp-empty'),
      emptyOpenBtn: this.paneEl.querySelector('#sp-empty-open'),
      stage: this.paneEl.querySelector('#sp-stage'),
      canvasWrap: this.paneEl.querySelector('#sp-canvas-wrap'),
      canvas: this.paneEl.querySelector('#sp-canvas'),
      cropBox: this.paneEl.querySelector('#sp-crop-box')
    };
  }

  _bindEvents() {
    const signal = this._abort.signal;
    const {
      openBtn, emptyOpenBtn, fileInput, prevBtn, nextBtn,
      zoutBtn, zinBtn, cropBtn, closeBtn, stage, canvas, cropBox
    } = this._els;

    const triggerPick = () => fileInput?.click();
    openBtn?.addEventListener('click', triggerPick, { signal });
    emptyOpenBtn?.addEventListener('click', triggerPick, { signal });

    fileInput?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (file) await this.loadPdfFile(file);
    }, { signal });

    prevBtn?.addEventListener('click', () => {
      if (this.pdfDoc && this.pageNum > 1) {
        this.pageNum -= 1;
        if (stage) stage.scrollTop = 0;
        this.renderPdfPage();
      }
    }, { signal });

    nextBtn?.addEventListener('click', () => {
      if (this.pdfDoc && this.pageNum < this.pdfDoc.numPages) {
        this.pageNum += 1;
        if (stage) stage.scrollTop = 0;
        this.renderPdfPage();
      }
    }, { signal });

    zoutBtn?.addEventListener('click', () => {
      this.scale = Math.max(MIN_SCALE, Number((this.scale - SCALE_STEP).toFixed(2)));
      if (this.pdfDoc) this.renderPdfPage();
    }, { signal });

    zinBtn?.addEventListener('click', () => {
      this.scale = Math.min(MAX_SCALE, Number((this.scale + SCALE_STEP).toFixed(2)));
      if (this.pdfDoc) this.renderPdfPage();
    }, { signal });

    cropBtn?.addEventListener('click', () => {
      this._setCropMode(!this.cropMode);
    }, { signal });

    closeBtn?.addEventListener('click', () => {
      this.close();
    }, { signal });

    // Drag-to-crop on #sp-stage when cropMode is enabled
    let crop = null;
    const resetCropBox = () => {
      crop = null;
      if (cropBox) {
        cropBox.style.display = 'none';
        cropBox.style.width = '0px';
        cropBox.style.height = '0px';
      }
    };

    stage?.addEventListener('pointerdown', (e) => {
      if (!this.cropMode || !this.pdfDoc || !canvas) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) return;
      e.preventDefault();
      try { stage.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      const sx = Math.max(0, Math.min(r.width, e.clientX - r.left));
      const sy = Math.max(0, Math.min(r.height, e.clientY - r.top));
      crop = { pointerId: e.pointerId, sx, sy, x: sx, y: sy, w: 0, h: 0 };
      cropBox.style.left = `${sx}px`;
      cropBox.style.top = `${sy}px`;
      cropBox.style.width = '0px';
      cropBox.style.height = '0px';
      cropBox.style.display = 'block';
    }, { signal });

    stage?.addEventListener('pointermove', (e) => {
      if (!crop || e.pointerId !== crop.pointerId || !canvas) return;
      const r = canvas.getBoundingClientRect();
      const cx = Math.max(0, Math.min(r.width, e.clientX - r.left));
      const cy = Math.max(0, Math.min(r.height, e.clientY - r.top));
      crop.x = Math.min(crop.sx, cx);
      crop.y = Math.min(crop.sy, cy);
      crop.w = Math.abs(cx - crop.sx);
      crop.h = Math.abs(cy - crop.sy);
      cropBox.style.left = `${crop.x}px`;
      cropBox.style.top = `${crop.y}px`;
      cropBox.style.width = `${crop.w}px`;
      cropBox.style.height = `${crop.h}px`;
    }, { signal });

    stage?.addEventListener('pointerup', (e) => {
      if (!crop || e.pointerId !== crop.pointerId) return;
      const { x, y, w, h } = crop;
      try {
        if (stage.hasPointerCapture?.(e.pointerId)) stage.releasePointerCapture(e.pointerId);
      } catch { /* ignore */ }
      resetCropBox();
      if (!canvas || w < 16 || h < 16 || !canvas.clientWidth || !canvas.clientHeight) return;

      const ratioX = canvas.width / canvas.clientWidth;
      const ratioY = canvas.height / canvas.clientHeight;
      const sw = Math.max(1, Math.round(w * ratioX));
      const sh = Math.max(1, Math.round(h * ratioY));
      const sx = Math.max(0, Math.min(canvas.width - sw, Math.round(x * ratioX)));
      const sy = Math.max(0, Math.min(canvas.height - sh, Math.round(y * ratioY)));

      const out = document.createElement('canvas');
      out.width = sw;
      out.height = sh;
      out.getContext('2d').drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
      this.onCropInsert?.(out.toDataURL('image/png'), out.width * 0.85, out.height * 0.85);
      this.onToast?.('Đã cắt câu hỏi chèn lên bảng!');
    }, { signal });

    stage?.addEventListener('pointercancel', (e) => {
      if (!crop || e.pointerId !== crop.pointerId) return;
      resetCropBox();
    }, { signal });

    // Resizer drag
    let resizing = null;
    this.resizerEl?.addEventListener('pointerdown', (e) => {
      if (!this._open || !this.workspaceEl) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      try { this.resizerEl.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      resizing = { pointerId: e.pointerId };
      this.resizerEl.classList.add('dragging');
      this.workspaceEl.classList.add('is-resizing-split');
    }, { signal });

    this.resizerEl?.addEventListener('pointermove', (e) => {
      if (!resizing || e.pointerId !== resizing.pointerId || !this.workspaceEl) return;
      const wsRect = this.workspaceEl.getBoundingClientRect();
      const sidebarW = this._getVisibleSidebarWidth();
      const maxW = Math.max(MIN_PANE_W, wsRect.width - sidebarW - MIN_VIEWPORT_W);
      const rawW = e.clientX - wsRect.left - sidebarW;
      const clampedW = Math.round(Math.max(MIN_PANE_W, Math.min(maxW, rawW)));
      this.workspaceEl.style.setProperty('--split-pdf-w', `${clampedW}px`);
    }, { signal });

    const finishResize = (e) => {
      if (!resizing || e.pointerId !== resizing.pointerId) return;
      resizing = null;
      this.resizerEl?.classList.remove('dragging');
      this.workspaceEl?.classList.remove('is-resizing-split');
      try {
        if (this.resizerEl?.hasPointerCapture?.(e.pointerId)) {
          this.resizerEl.releasePointerCapture(e.pointerId);
        }
      } catch { /* ignore */ }
      this.onLayoutChange?.();
    };
    this.resizerEl?.addEventListener('pointerup', finishResize, { signal });
    this.resizerEl?.addEventListener('pointercancel', finishResize, { signal });

    // Window resize while split-mode is active
    window.addEventListener('resize', () => {
      if (!this._open) return;
      this._clampPaneWidth();
      if (this._resizeRaf) cancelAnimationFrame(this._resizeRaf);
      this._resizeRaf = requestAnimationFrame(() => {
        this._resizeRaf = null;
        if (this._open) this.onLayoutChange?.();
      });
    }, { signal });
  }

  _getVisibleSidebarWidth() {
    const sidebar = this.workspaceEl?.querySelector('#sidebar') || document.getElementById('sidebar');
    if (!sidebar || sidebar.classList.contains('collapsed')) return 0;
    return sidebar.getBoundingClientRect().width || 0;
  }

  _clampPaneWidth() {
    if (!this.workspaceEl) return;
    const raw = this.workspaceEl.style.getPropertyValue('--split-pdf-w').trim();
    if (!raw || !raw.endsWith('px')) return;
    const current = parseFloat(raw);
    if (!Number.isFinite(current)) return;
    const wsWidth = this.workspaceEl.getBoundingClientRect().width;
    if (!wsWidth) return;
    const maxW = Math.max(MIN_PANE_W, wsWidth - this._getVisibleSidebarWidth() - MIN_VIEWPORT_W);
    const clamped = Math.round(Math.max(MIN_PANE_W, Math.min(maxW, current)));
    if (clamped !== current) {
      this.workspaceEl.style.setProperty('--split-pdf-w', `${clamped}px`);
    }
  }

  _setCropMode(enabled) {
    this.cropMode = Boolean(enabled);
    const { cropBtn, stage, cropHint, cropBox } = this._els || {};
    cropBtn?.classList.toggle('active', this.cropMode);
    cropBtn?.setAttribute('aria-pressed', String(this.cropMode));
    stage?.classList.toggle('crop-active', this.cropMode);
    cropHint?.classList.toggle('hidden', !this.cropMode);
    if (!this.cropMode && cropBox) cropBox.style.display = 'none';
  }

  _updateNavState() {
    const { prevBtn, nextBtn, pageLabel } = this._els || {};
    const total = this.pdfDoc?.numPages || 0;
    if (pageLabel) pageLabel.textContent = total ? `${this.pageNum}/${total}` : '0/0';
    if (prevBtn) prevBtn.disabled = !this.pdfDoc || this.pageNum <= 1;
    if (nextBtn) nextBtn.disabled = !this.pdfDoc || this.pageNum >= total;
  }

  _cancelActiveRender() {
    this.renderSeq += 1;
    if (this.renderTask) {
      try { this.renderTask.cancel(); } catch { /* ignore */ }
      this.renderTask = null;
    }
  }

  async loadPdfFile(file) {
    if (!file) return;
    const myLoadSeq = ++this.loadSeq;
    this._cancelActiveRender();

    if (this.pdfDoc) {
      try { await this.pdfDoc.destroy(); } catch { /* ignore */ }
      this.pdfDoc = null;
    }

    try {
      this.onToast?.('Đang mở PDF...');
      const buf = new Uint8Array(await file.arrayBuffer());
      if (myLoadSeq !== this.loadSeq) return;

      const doc = await pdfjsLib.getDocument({ data: buf }).promise;
      if (myLoadSeq !== this.loadSeq) {
        try { await doc.destroy(); } catch { /* ignore */ }
        return;
      }

      this.pdfDoc = doc;
      this.pageNum = 1;

      const { title, empty, stage } = this._els || {};
      const displayName = file.name || 'Đề PDF';
      if (title) {
        title.textContent = displayName;
        title.title = displayName;
      }
      empty?.classList.add('hidden');
      stage?.classList.remove('hidden');
      if (stage) stage.scrollTop = 0;
      this._updateNavState();

      await this.renderPdfPage();
      if (myLoadSeq === this.loadSeq) {
        this.onToast?.(`Đã mở PDF (${doc.numPages} trang)`);
      }
    } catch (err) {
      if (err?.name !== 'RenderingCancelledException' && myLoadSeq === this.loadSeq) {
        this.onToast?.(`Không đọc được PDF: ${err?.message || err}`);
      }
    }
  }

  async renderPdfPage() {
    if (!this.pdfDoc || !this.paneEl) return;
    const seq = ++this.renderSeq;
    if (this.renderTask) {
      try { this.renderTask.cancel(); } catch { /* ignore */ }
      this.renderTask = null;
    }
    this._updateNavState();

    try {
      const page = await this.pdfDoc.getPage(this.pageNum);
      if (seq !== this.renderSeq || !this.pdfDoc) return;

      const cv = this._els?.canvas;
      if (!cv) return;
      const vp = page.getViewport({ scale: this.scale * HI_DPI });
      cv.width = Math.round(vp.width);
      cv.height = Math.round(vp.height);
      cv.style.width = `${Math.round(vp.width / HI_DPI)}px`;
      cv.style.height = `${Math.round(vp.height / HI_DPI)}px`;

      const task = page.render({ canvasContext: cv.getContext('2d'), viewport: vp });
      this.renderTask = task;
      await task.promise;
      if (this.renderTask === task) this.renderTask = null;
      if (seq !== this.renderSeq) return;

      this._updateNavState();
    } catch (err) {
      if (err?.name !== 'RenderingCancelledException' && seq === this.renderSeq) {
        this.onToast?.(`Lỗi hiển thị trang PDF: ${err?.message || err}`);
      }
    }
  }

  open() {
    if (this._open) return;
    this._open = true;

    const sidebar = this.workspaceEl?.querySelector('#sidebar') || document.getElementById('sidebar');
    if (sidebar && !sidebar.classList.contains('collapsed')) {
      sidebar.classList.add('collapsed');
    }

    this.paneEl?.classList.remove('hidden');
    this.resizerEl?.classList.remove('hidden');
    this.workspaceEl?.classList.add('split-mode');
    this._clampPaneWidth();
    this.onLayoutChange?.();
  }

  close() {
    if (!this._open) return;
    this._open = false;

    this.paneEl?.classList.add('hidden');
    this.resizerEl?.classList.add('hidden');
    this.workspaceEl?.classList.remove('split-mode');
    this.onLayoutChange?.();
  }

  toggle() {
    if (this._open) this.close();
    else this.open();
    return this._open;
  }

  isOpen() {
    return this._open;
  }

  destroy() {
    this.loadSeq += 1;
    this._cancelActiveRender();
    if (this._resizeRaf) {
      cancelAnimationFrame(this._resizeRaf);
      this._resizeRaf = null;
    }
    this._abort.abort();
    if (this.pdfDoc) {
      try { this.pdfDoc.destroy(); } catch { /* ignore */ }
      this.pdfDoc = null;
    }
    this._open = false;
    this.paneEl?.classList.add('hidden');
    this.resizerEl?.classList.add('hidden');
    this.workspaceEl?.classList.remove('split-mode');
    if (this.paneEl) this.paneEl.innerHTML = '';
  }
}
