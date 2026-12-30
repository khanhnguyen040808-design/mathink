// MathInk Multi-Page Handwriting, Vector Shape, Selection, Spacer & Export Engine
import { jsPDF } from 'jspdf';
import { drawShapeObject } from './shapes.js';

export const PAGE_W = 1120;
export const PAGE_H = 1580;

export const DEFAULT_PEN_SLOTS = [
  { type: 'fountain', color: '#dc2626', size: 3.5, lineStyle: 'solid' },
  { type: 'fountain', color: '#1d4ed8', size: 3.2, lineStyle: 'solid' },
  { type: 'fountain', color: '#15803d', size: 3.2, lineStyle: 'solid' },
  { type: 'highlighter', color: '#eab308', size: 18, lineStyle: 'solid' },
  { type: 'ballpoint', color: '#0f172a', size: 2.2, lineStyle: 'solid' },
  { type: 'fountain', color: '#0f172a', size: 3.4, lineStyle: 'solid' },
  { type: 'calligraphy', color: '#1e293b', size: 5.0, lineStyle: 'solid' },
  { type: 'pencil', color: '#ea580c', size: 3.6, lineStyle: 'solid' }
];

export const PAPER_TEMPLATES = [
  { id: 'ruled', label: 'Vở kẻ ngang', isDark: false },
  { id: 'grid', label: 'Ô ly Toán', isDark: false },
  { id: 'dot', label: 'Chấm bi', isDark: false },
  { id: 'blank', label: 'Giấy trắng', isDark: false },
  { id: 'blackboard', label: 'Bảng đen', isDark: true },
  { id: 'greenboard', label: 'Bảng xanh', isDark: true },
  { id: 'oxy', label: 'Hệ trục Oxy', isDark: false },
  { id: 'cornell', label: 'Giấy Cornell', isDark: false },
  { id: 'small_grid', label: 'Ô ly nhỏ Toán', isDark: false },
  { id: 'cream_ruled', label: 'Kẻ ngang vàng kem', isDark: false },
  { id: 'graph_mm', label: 'Graph mm', isDark: false },
  { id: 'split_ruled', label: 'Kẻ ngang 2 cột', isDark: false }
];

export const PEN_SWATCHES = [
  '#0f172a', '#334155', '#64748b', '#ffffff', '#dc2626', '#ea580c',
  '#d97706', '#eab308', '#16a34a', '#15803d', '#0d9488', '#0284c7',
  '#1d4ed8', '#4f46e5', '#7c3aed', '#db2777', '#92400e', '#facc15'
];

export class BoardEngine {
  constructor({ bgCanvas, inkCanvas, overlayCanvas, pageFrame, scroller, callbacks }) {
    this.bgCanvas = bgCanvas;
    this.inkCanvas = inkCanvas;
    this.overlayCanvas = overlayCanvas;
    this.pageFrame = pageFrame;
    this.scroller = scroller;
    this.cb = callbacks || {};

    this.bgCtx = bgCanvas.getContext('2d');
    this.inkCtx = inkCanvas.getContext('2d');
    this.ovCtx = overlayCanvas.getContext('2d');

    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.zoom = 1;

    this.doc = {
      id: null,
      title: 'Bài giảng mới',
      subject: 'Toán học',
      folder: '',
      paperType: 'ruled', // ruled | grid | dot | blank | blackboard | greenboard | oxy | cornell | small_grid | cream_ruled | graph_mm | split_ruled
      showMarginTitle: true,
      pages: [this.createEmptyPage()]
    };
    this.pageIndex = 0;

    this.tool = 'pen'; // pen | hand | select | eraser | laser | shape | tape
    this.selectSubMode = 'rect'; // rect | lasso | spacer1 | spacer2
    this.eraserMode = 'partial'; // partial | stroke
    this.eraserSize = 'medium'; // small | medium | large
    this.activeShapeId = null;
    this.tapeColor = '#fde047';

    this.penSlots = this.hydratePenSlots(DEFAULT_PEN_SLOTS);
    this.activeSlot = 0;

    this.settings = {
      holdToSnap: true,
      autoReturnPen: true,
      penOnly: false,
      pressureSensitivity: 'balanced',
      eraserTip: true
    };

    this.geometryRef = null; // linked to GeometryToolkit
    this.pdfPageRenderer = null; // lazy PDF page renderer (pdfKey, pageNum) => Promise<dataUrl>
    this.pdfRestorer = null; // restores pdfBytes into pdfRegistry on load
    this._pdfInFlight = new Map();

    // Selection & clipboard
    this.selectedIds = new Set();
    this.clipboard = [];
    this.imageCache = new Map();

    // Pointer interaction state
    this.isDrawing = false;
    this.activePointerId = null;
    this.currentStroke = null;
    this.shapeDraft = null;
    this.tapeDraft = null;
    this.tapeGesture = null;
    this.selectDraft = null;
    this.spacerStart = null;
    this.dragState = null;
    this.panState = null;
    this.holdTimer = null;

    // Laser trail & hover cursor
    this.laserPoints = [];
    this.laserHover = null;
    this.laserAnim = null;

    this.setupCanvases();
    this.bindPointerEvents();
    this.renderAll();
  }

  createEmptyPage(bgImage = null) {
    return {
      id: `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      bgImage,
      strokes: [],
      objects: [], // shapes & images (graphs, BBT, KaTeX, PDF crops)
      undoStack: [],
      redoStack: []
    };
  }

  get page() {
    return this.doc.pages[this.pageIndex];
  }

  get activePen() {
    return this.penSlots[this.activeSlot];
  }

  hydratePenSlots(slots = DEFAULT_PEN_SLOTS) {
    return DEFAULT_PEN_SLOTS.map((d, i) => {
      const s = Array.isArray(slots) ? slots[i] : null;
      return {
        ...d,
        ...(s || {}),
        lineStyle: s?.lineStyle || d.lineStyle || 'solid'
      };
    });
  }

  setTapeColor(color) {
    if (color) this.tapeColor = color;
  }

  revealAllTapes(reveal = true) {
    const target = Boolean(reveal);
    const tapes = this.page.objects.filter((o) => o.kind === 'tape');
    if (!tapes.some((t) => Boolean(t.revealed) !== target)) return false;
    this.snapshotPage();
    for (const t of tapes) {
      t.revealed = target;
    }
    this.renderInk();
    this.notifyChanged();
    return true;
  }

  setupCanvases() {
    for (const cv of [this.bgCanvas, this.inkCanvas, this.overlayCanvas]) {
      cv.width = PAGE_W * this.dpr;
      cv.height = PAGE_H * this.dpr;
    }
    this.applyZoom(this.zoom);
  }

  applyZoom(z) {
    this.zoom = Math.max(0.45, Math.min(2.4, z));
    this.pageFrame.style.width = `${Math.round(PAGE_W * this.zoom)}px`;
    this.pageFrame.style.height = `${Math.round(PAGE_H * this.zoom)}px`;
    this.cb.onZoomChange?.(this.zoom);
  }

  fitWidth() {
    const avail = Math.max(360, this.scroller.clientWidth - 64);
    const z = Math.min(1.15, Math.max(0.5, avail / PAGE_W));
    this.applyZoom(Number(z.toFixed(2)));
  }

  // ==================== HISTORY ====================

  snapshotPage(pg = this.page) {
    const clone = {
      strokes: JSON.parse(JSON.stringify(pg.strokes)),
      objects: JSON.parse(JSON.stringify(pg.objects))
    };
    pg.undoStack.push(clone);
    if (pg.undoStack.length > 50) pg.undoStack.shift();
    pg.redoStack = [];
  }

  undo() {
    const pg = this.page;
    if (!pg.undoStack.length) return false;
    pg.redoStack.push({
      strokes: JSON.parse(JSON.stringify(pg.strokes)),
      objects: JSON.parse(JSON.stringify(pg.objects))
    });
    const prev = pg.undoStack.pop();
    pg.strokes = prev.strokes;
    pg.objects = prev.objects;
    this.clearSelection();
    this.renderInk();
    this.notifyChanged();
    return true;
  }

  redo() {
    const pg = this.page;
    if (!pg.redoStack.length) return false;
    pg.undoStack.push({
      strokes: JSON.parse(JSON.stringify(pg.strokes)),
      objects: JSON.parse(JSON.stringify(pg.objects))
    });
    const next = pg.redoStack.pop();
    pg.strokes = next.strokes;
    pg.objects = next.objects;
    this.clearSelection();
    this.renderInk();
    this.notifyChanged();
    return true;
  }

  // ==================== PAGES ====================

  addPage(switchTo = true) {
    this.doc.pages.push(this.createEmptyPage());
    if (switchTo) this.pageIndex = this.doc.pages.length - 1;
    this.clearSelection();
    this.renderAll();
    this.notifyChanged();
  }

  duplicatePage(idx) {
    const src = this.doc.pages[idx];
    if (!src) return;
    const copy = this.createEmptyPage();
    copy.strokes = JSON.parse(JSON.stringify(src.strokes));
    copy.objects = JSON.parse(JSON.stringify(src.objects));
    this.doc.pages.splice(idx + 1, 0, copy);
    this.pageIndex = idx + 1;
    this.clearSelection();
    this.renderAll();
    this.notifyChanged();
  }

  deletePage(idx) {
    if (this.doc.pages.length <= 1) {
      this.clearCurrentPage();
      return;
    }
    this.doc.pages.splice(idx, 1);
    this.pageIndex = Math.max(0, Math.min(this.pageIndex, this.doc.pages.length - 1));
    this.clearSelection();
    this.renderAll();
    this.notifyChanged();
  }

  goToPage(idx) {
    if (idx < 0 || idx >= this.doc.pages.length) return;
    this.pageIndex = idx;
    this.clearSelection();
    this.renderAll();
    this.prefetchAdjacentPages();
    this.cb.onPageChange?.();
  }

  ensurePdfPageLoaded(pg) {
    if (!pg || pg.bgImage || !pg.pdfKey || !pg.pdfPageNum || !this.pdfPageRenderer) {
      return Promise.resolve(pg?.bgImage || null);
    }
    if (this._pdfInFlight.has(pg.id)) return this._pdfInFlight.get(pg.id);
    const p = Promise.resolve(this.pdfPageRenderer(pg.pdfKey, pg.pdfPageNum))
      .then((url) => {
        this._pdfInFlight.delete(pg.id);
        if (!url) return null;
        pg.bgImage = url;
        this.getCachedImage(url);
        if (this.page === pg) this.renderPaper();
        this.cb.onThumbnailDirty?.();
        return url;
      })
      .catch(() => {
        this._pdfInFlight.delete(pg.id);
        return null;
      });
    this._pdfInFlight.set(pg.id, p);
    return p;
  }

  prefetchAdjacentPages() {
    const next = this.doc.pages[this.pageIndex + 1];
    if (next?.pdfKey && !next.bgImage) {
      setTimeout(() => this.ensurePdfPageLoaded(next), 120);
    }
  }

  clearCurrentPage() {
    this.snapshotPage();
    this.page.strokes = [];
    this.page.objects = [];
    this.clearSelection();
    this.renderInk();
    this.notifyChanged();
  }

  // ==================== PAPER RENDERING ====================

  renderPaper(ctx = this.bgCtx, paperType = this.doc.paperType, showMargin = this.doc.showMarginTitle, pg = this.page) {
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // Full-bleed PDF / image background (Inkodo-style direct annotation)
    if (pg?.bgImage) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, PAGE_W, PAGE_H);
      const entry = this.getCachedImage(pg.bgImage);
      if (entry.loaded && entry.img.naturalWidth && entry.img.naturalHeight) {
        const scale = Math.min(PAGE_W / entry.img.naturalWidth, PAGE_H / entry.img.naturalHeight);
        const dw = entry.img.naturalWidth * scale;
        const dh = entry.img.naturalHeight * scale;
        ctx.drawImage(entry.img, (PAGE_W - dw) / 2, (PAGE_H - dh) / 2, dw, dh);
      }
      ctx.restore();
      return;
    }

    if (pg?.pdfKey && pg?.pdfPageNum) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, PAGE_W, PAGE_H);
      ctx.fillStyle = '#64748b';
      ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`Đang tải trang ${pg.pdfPageNum}...`, PAGE_W / 2, PAGE_H / 2);
      ctx.restore();
      if (ctx === this.bgCtx) this.ensurePdfPageLoaded(pg);
      return;
    }

    const isDarkBoard = paperType === 'blackboard' || paperType === 'greenboard';
    const bgColor =
      paperType === 'blackboard'
        ? '#171c21'
        : paperType === 'greenboard'
          ? '#164e3b'
          : paperType === 'cream_ruled'
            ? '#fdf6e3'
            : '#ffffff';

    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);

    // Subtle texture for chalkboards
    if (isDarkBoard) {
      ctx.fillStyle = 'rgba(255,255,255,0.02)';
      for (let i = 0; i < 6; i++) {
        ctx.fillRect(0, i * 260, PAGE_W, 120);
      }
    }

    const lineColor = isDarkBoard ? 'rgba(255,255,255,0.09)' : '#dbe6f2';
    const majorColor = isDarkBoard ? 'rgba(255,255,255,0.16)' : '#c5d6ea';

    if (paperType === 'ruled') {
      const startY = showMargin ? 148 : 56;
      const step = 42;
      ctx.strokeStyle = lineColor;
      ctx.lineWidth = 1.2;
      for (let y = startY; y < PAGE_H - 24; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(PAGE_W, y);
        ctx.stroke();
      }
    } else if (paperType === 'cream_ruled') {
      const startY = showMargin ? 148 : 56;
      const step = 42;
      ctx.strokeStyle = '#e6dec8';
      ctx.lineWidth = 1.2;
      for (let y = startY; y < PAGE_H - 24; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(PAGE_W, y);
        ctx.stroke();
      }
    } else if (paperType === 'split_ruled') {
      const startY = showMargin ? 148 : 56;
      const step = 42;
      ctx.strokeStyle = '#dbe6f2';
      ctx.lineWidth = 1.2;
      for (let y = startY; y < PAGE_H - 24; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(PAGE_W, y);
        ctx.stroke();
      }
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(PAGE_W / 2, 0);
      ctx.lineTo(PAGE_W / 2, PAGE_H);
      ctx.stroke();
    } else if (paperType === 'grid') {
      const step = 32;
      ctx.lineWidth = 1;
      for (let x = 0; x <= PAGE_W; x += step) {
        ctx.strokeStyle = x % (step * 5) === 0 ? majorColor : lineColor;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, PAGE_H);
        ctx.stroke();
      }
      for (let y = 0; y <= PAGE_H; y += step) {
        ctx.strokeStyle = y % (step * 5) === 0 ? majorColor : lineColor;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(PAGE_W, y);
        ctx.stroke();
      }
    } else if (paperType === 'small_grid') {
      const step = 20;
      ctx.lineWidth = 1;
      for (let x = 0; x <= PAGE_W; x += step) {
        ctx.strokeStyle = x % 100 === 0 ? '#bfd1e5' : '#e2e8f0';
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, PAGE_H);
        ctx.stroke();
      }
      for (let y = 0; y <= PAGE_H; y += step) {
        ctx.strokeStyle = y % 100 === 0 ? '#bfd1e5' : '#e2e8f0';
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(PAGE_W, y);
        ctx.stroke();
      }
    } else if (paperType === 'graph_mm') {
      const step = 8;
      for (let x = 0; x <= PAGE_W; x += step) {
        if (x % 80 === 0) {
          ctx.strokeStyle = '#8cc4b8';
          ctx.lineWidth = 1.2;
        } else if (x % 40 === 0) {
          ctx.strokeStyle = '#c2e0d9';
          ctx.lineWidth = 1;
        } else {
          ctx.strokeStyle = '#e6f2ef';
          ctx.lineWidth = 0.8;
        }
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, PAGE_H);
        ctx.stroke();
      }
      for (let y = 0; y <= PAGE_H; y += step) {
        if (y % 80 === 0) {
          ctx.strokeStyle = '#8cc4b8';
          ctx.lineWidth = 1.2;
        } else if (y % 40 === 0) {
          ctx.strokeStyle = '#c2e0d9';
          ctx.lineWidth = 1;
        } else {
          ctx.strokeStyle = '#e6f2ef';
          ctx.lineWidth = 0.8;
        }
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(PAGE_W, y);
        ctx.stroke();
      }
    } else if (paperType === 'oxy') {
      const cx = 560;
      const cy = 790;
      // 20px subtle sub-grid & 40px Cartesian grid centered on (cx, cy)
      for (let x = cx % 20; x <= PAGE_W; x += 20) {
        const isMajor = Math.abs(x - cx) % 40 === 0;
        ctx.strokeStyle = isMajor ? '#e2e8f0' : '#f1f5f9';
        ctx.lineWidth = isMajor ? 1 : 0.8;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, PAGE_H);
        ctx.stroke();
      }
      for (let y = cy % 20; y <= PAGE_H; y += 20) {
        const isMajor = Math.abs(y - cy) % 40 === 0;
        ctx.strokeStyle = isMajor ? '#e2e8f0' : '#f1f5f9';
        ctx.lineWidth = isMajor ? 1 : 0.8;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(PAGE_W, y);
        ctx.stroke();
      }
      // X and Y axes
      ctx.strokeStyle = '#334155';
      ctx.fillStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(28, cy);
      ctx.lineTo(PAGE_W - 28, cy);
      ctx.moveTo(cx, PAGE_H - 28);
      ctx.lineTo(cx, 28);
      ctx.stroke();
      // Arrowheads
      ctx.beginPath();
      ctx.moveTo(PAGE_W - 20, cy);
      ctx.lineTo(PAGE_W - 34, cy - 6);
      ctx.lineTo(PAGE_W - 34, cy + 6);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx, 20);
      ctx.lineTo(cx - 6, 34);
      ctx.lineTo(cx + 6, 34);
      ctx.closePath();
      ctx.fill();
      // Tick marks every 40px along both axes
      ctx.lineWidth = 1.5;
      for (let x = cx % 40; x <= PAGE_W - 44; x += 40) {
        if (x < 40 || x === cx) continue;
        ctx.beginPath();
        ctx.moveTo(x, cy - 5);
        ctx.lineTo(x, cy + 5);
        ctx.stroke();
      }
      for (let y = cy % 40; y <= PAGE_H - 44; y += 40) {
        if (y < 44 || y === cy) continue;
        ctx.beginPath();
        ctx.moveTo(cx - 5, y);
        ctx.lineTo(cx + 5, y);
        ctx.stroke();
      }
      // Labels O, x, y
      ctx.save();
      ctx.fillStyle = '#334155';
      ctx.font = 'italic 700 16px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText('O', cx - 8, cy + 7);
      ctx.fillText('x', PAGE_W - 22, cy + 10);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('y', cx + 12, 22);
      ctx.restore();
    } else if (paperType === 'cornell') {
      const headerY = showMargin ? 112 : 84;
      const summaryY = PAGE_H - 240; // 1340
      const cueX = 320;
      // Horizontal ruled lines in notes column and summary zone
      ctx.strokeStyle = '#dbe6f2';
      ctx.lineWidth = 1.2;
      for (let y = headerY + 40; y < summaryY; y += 40) {
        ctx.beginPath();
        ctx.moveTo(cueX, y);
        ctx.lineTo(PAGE_W, y);
        ctx.stroke();
      }
      for (let y = summaryY + 40; y <= PAGE_H - 24; y += 40) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(PAGE_W, y);
        ctx.stroke();
      }
      // Cornell structural dividers
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      if (!showMargin) {
        ctx.moveTo(0, headerY);
        ctx.lineTo(PAGE_W, headerY);
      }
      ctx.moveTo(cueX, headerY);
      ctx.lineTo(cueX, summaryY);
      ctx.moveTo(0, summaryY);
      ctx.lineTo(PAGE_W, summaryY);
      ctx.stroke();
      // Faint helper labels
      ctx.save();
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('Từ khóa', 24, headerY + 12);
      ctx.fillText('Ghi chú', cueX + 20, headerY + 12);
      ctx.fillText('Tóm tắt', 24, summaryY + 12);
      ctx.restore();
    } else if (paperType === 'dot') {
      const step = 34;
      ctx.fillStyle = isDarkBoard ? 'rgba(255,255,255,0.22)' : '#94a3b8';
      for (let y = 34; y < PAGE_H - 20; y += step) {
        for (let x = 34; x < PAGE_W - 20; x += step) {
          ctx.beginPath();
          ctx.arc(x, y, 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    if (showMargin) {
      const omitRedMargin =
        paperType === 'oxy' ||
        paperType === 'cornell' ||
        paperType === 'graph_mm' ||
        paperType === 'split_ruled';
      if (!omitRedMargin) {
        // Red vertical margin line
        ctx.strokeStyle = isDarkBoard ? 'rgba(248, 113, 113, 0.45)' : 'rgba(239, 68, 68, 0.45)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(96, 0);
        ctx.lineTo(96, PAGE_H);
        ctx.stroke();
      }

      // Dashed TITLE header band
      ctx.save();
      ctx.strokeStyle = isDarkBoard ? 'rgba(226, 232, 240, 0.25)' : '#cbd5e1';
      ctx.setLineDash([7, 6]);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, 44);
      ctx.lineTo(PAGE_W, 44);
      ctx.moveTo(0, 112);
      ctx.lineTo(PAGE_W, 112);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.fillStyle = isDarkBoard ? 'rgba(226, 232, 240, 0.45)' : '#94a3b8';
      ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText('TITLE', 110, 68);
      ctx.restore();
    }

    ctx.restore();
  }

  // ==================== STROKE & OBJECT RENDERING ====================

  applyStrokeDash(ctx, stroke) {
    const lw = Math.max(1, stroke.size || 1);
    const style = stroke.lineStyle || 'solid';
    if (style === 'dashed') {
      ctx.setLineDash([Math.max(8, lw * 3.2), Math.max(6, lw * 2.2)]);
    } else if (style === 'dotted') {
      ctx.lineCap = 'round';
      ctx.setLineDash([0.5, Math.max(5, lw * 2.3)]);
    } else {
      ctx.setLineDash([]);
    }
  }

  drawStroke(ctx, stroke) {
    const pts = stroke.points;
    if (!pts || pts.length === 0) return;

    const lineStyle = stroke.lineStyle || 'solid';
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = stroke.color;
    ctx.fillStyle = stroke.color;

    if (stroke.type === 'highlighter') {
      ctx.globalAlpha = 0.34;
      ctx.lineWidth = stroke.size;
      this.applyStrokeDash(ctx, stroke);
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        const midX = (pts[i - 1].x + pts[i].x) / 2;
        const midY = (pts[i - 1].y + pts[i].y) / 2;
        ctx.quadraticCurveTo(pts[i - 1].x, pts[i - 1].y, midX, midY);
      }
      ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (stroke.type === 'calligraphy') {
      if (lineStyle !== 'solid') {
        if (pts.length === 1) {
          ctx.beginPath();
          ctx.arc(pts[0].x, pts[0].y, Math.max(1, stroke.size / 2), 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.lineWidth = Math.max(1, stroke.size * 1.1);
          this.applyStrokeDash(ctx, stroke);
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length; i++) {
            const midX = (pts[i - 1].x + pts[i].x) / 2;
            const midY = (pts[i - 1].y + pts[i].y) / 2;
            ctx.quadraticCurveTo(pts[i - 1].x, pts[i - 1].y, midX, midY);
          }
          ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
          ctx.stroke();
        }
        ctx.restore();
        return;
      }
      // 45° chisel nib ribbon
      const half = Math.max(2, stroke.size * 0.9);
      const dx = half * Math.cos(Math.PI / 4);
      const dy = -half * Math.sin(Math.PI / 4);
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        ctx.beginPath();
        ctx.moveTo(a.x - dx, a.y - dy);
        ctx.lineTo(a.x + dx, a.y + dy);
        ctx.lineTo(b.x + dx, b.y + dy);
        ctx.lineTo(b.x - dx, b.y - dy);
        ctx.closePath();
        ctx.fill();
      }
      if (pts.length === 1) {
        const a = pts[0];
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(a.x - dx, a.y - dy);
        ctx.lineTo(a.x + dx, a.y + dy);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (stroke.type === 'pencil') {
      ctx.globalAlpha = 0.78;
      ctx.lineWidth = Math.max(1.2, stroke.size * 0.92);
      this.applyStrokeDash(ctx, stroke);
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.stroke();
      if (lineStyle === 'solid') {
        // Subtle grain pass
        ctx.globalAlpha = 0.25;
        ctx.setLineDash([1.5, 2.5]);
        ctx.lineWidth = stroke.size * 1.25;
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (stroke.type === 'fountain') {
      if (lineStyle !== 'solid') {
        if (pts.length === 1) {
          ctx.beginPath();
          ctx.arc(pts[0].x, pts[0].y, Math.max(1, stroke.size / 2), 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.lineWidth = Math.max(1, stroke.size);
          this.applyStrokeDash(ctx, stroke);
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length; i++) {
            const midX = (pts[i - 1].x + pts[i].x) / 2;
            const midY = (pts[i - 1].y + pts[i].y) / 2;
            ctx.quadraticCurveTo(pts[i - 1].x, pts[i - 1].y, midX, midY);
          }
          ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
          ctx.stroke();
        }
        ctx.restore();
        return;
      }
      if (pts.length > 2) {
        // Variable-width calligraphic fountain pen using pressure & velocity
        for (let i = 1; i < pts.length; i++) {
          const p0 = pts[i - 1];
          const p1 = pts[i];
          const w = stroke.size * (p1.w || 1);
          ctx.lineWidth = Math.max(0.8, w);
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
        ctx.restore();
        return;
      }
    }

    // Ballpoint or single-point dot
    ctx.lineWidth = stroke.size;
    if (pts.length === 1) {
      ctx.beginPath();
      ctx.arc(pts[0].x, pts[0].y, stroke.size / 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      this.applyStrokeDash(ctx, stroke);
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        const midX = (pts[i - 1].x + pts[i].x) / 2;
        const midY = (pts[i - 1].y + pts[i].y) / 2;
        ctx.quadraticCurveTo(pts[i - 1].x, pts[i - 1].y, midX, midY);
      }
      ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
      ctx.stroke();
    }
    ctx.restore();
  }

  getCachedImage(src) {
    let entry = this.imageCache.get(src);
    if (!entry) {
      const img = new Image();
      entry = { img, loaded: false };
      img.onload = () => {
        entry.loaded = true;
        if (this.page?.bgImage === src) this.renderPaper();
        this.renderInk();
        this.cb.onThumbnailDirty?.();
      };
      img.src = src;
      this.imageCache.set(src, entry);
    }
    return entry;
  }

  drawTapeObject(ctx, tape) {
    const b = this.getObjectBox(tape);
    const color = tape.color || '#fde047';
    ctx.save();
    if (!tape.revealed) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = color;
      ctx.fillRect(b.x, b.y, b.w, b.h);

      // Subtle diagonal tape stripe pattern
      ctx.save();
      ctx.beginPath();
      ctx.rect(b.x, b.y, b.w, b.h);
      ctx.clip();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.08)';
      ctx.lineWidth = 4;
      for (let offset = -b.h; offset < b.w + b.h; offset += 14) {
        ctx.beginPath();
        ctx.moveTo(b.x + offset, b.y + b.h);
        ctx.lineTo(b.x + offset + b.h, b.y);
        ctx.stroke();
      }
      ctx.restore();

      // Crisp border
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(b.x, b.y, b.w, b.h);

      // Subtle centered lock/reveal bar cue
      const barW = Math.max(12, Math.min(36, b.w * 0.35));
      const barH = 4;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.fillRect(b.x + (b.w - barW) / 2, b.y + (b.h - barH) / 2, barW, barH);
    } else {
      ctx.globalAlpha = 0.14;
      ctx.fillStyle = color;
      ctx.fillRect(b.x, b.y, b.w, b.h);

      ctx.globalAlpha = 0.75;
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(b.x, b.y, b.w, b.h);
    }
    ctx.restore();
  }

  drawObject(ctx, obj) {
    if (obj.kind === 'shape') {
      drawShapeObject(ctx, obj);
    } else if (obj.kind === 'tape') {
      this.drawTapeObject(ctx, obj);
    } else if (obj.kind === 'image') {
      const entry = this.getCachedImage(obj.src);
      if (entry.loaded) {
        ctx.drawImage(entry.img, obj.x, obj.y, obj.w, obj.h);
      } else {
        ctx.save();
        ctx.strokeStyle = '#94a3b8';
        ctx.setLineDash([4, 4]);
        ctx.strokeRect(obj.x, obj.y, obj.w, obj.h);
        ctx.restore();
      }
    }
  }

  renderInk(ctx = this.inkCtx, pg = this.page, scale = this.dpr) {
    ctx.save();
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, PAGE_W, PAGE_H);

    // 1. Highlighters first (underneath)
    for (const s of pg.strokes) {
      if (s.type === 'highlighter') this.drawStroke(ctx, s);
    }
    // 2. Non-tape objects (images & shapes)
    for (const obj of pg.objects) {
      if (obj.kind !== 'tape') this.drawObject(ctx, obj);
    }
    // 3. Regular ink strokes on top
    for (const s of pg.strokes) {
      if (s.type !== 'highlighter') this.drawStroke(ctx, s);
    }
    // 4. Tape objects above ink & images
    for (const obj of pg.objects) {
      if (obj.kind === 'tape') this.drawTapeObject(ctx, obj);
    }
    // 5. Live current stroke
    if (pg === this.page && this.currentStroke) {
      this.drawStroke(ctx, this.currentStroke);
    }

    ctx.restore();
    if (pg === this.page) this.renderOverlay();
  }

  renderOverlay() {
    const ctx = this.ovCtx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, PAGE_W, PAGE_H);

    // Live shape preview
    if (this.shapeDraft) {
      drawShapeObject(ctx, this.shapeDraft);
    }

    // Live tape preview
    if (this.tapeDraft) {
      this.drawTapeObject(ctx, this.tapeDraft);
      ctx.save();
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(this.tapeDraft.x, this.tapeDraft.y, this.tapeDraft.w, this.tapeDraft.h);
      ctx.restore();
    }

    // Selection marquee / lasso
    if (this.selectDraft) {
      ctx.strokeStyle = '#0284c7';
      ctx.fillStyle = 'rgba(2, 132, 199, 0.1)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([6, 4]);
      if (this.selectDraft.mode === 'rect') {
        const { x, y, w, h } = this.selectDraft;
        ctx.fillRect(x, y, w, h);
        ctx.strokeRect(x, y, w, h);
      } else if (this.selectDraft.mode === 'lasso' && this.selectDraft.points.length > 1) {
        ctx.beginPath();
        ctx.moveTo(this.selectDraft.points[0].x, this.selectDraft.points[0].y);
        for (const p of this.selectDraft.points) ctx.lineTo(p.x, p.y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    // Spacer guide line
    if (this.spacerStart) {
      const y0 = this.spacerStart.y;
      const y1 = this.spacerStart.curY;
      ctx.fillStyle = 'rgba(2, 132, 199, 0.12)';
      ctx.fillRect(0, Math.min(y0, y1), PAGE_W, Math.abs(y1 - y0));
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(0, y1);
      ctx.lineTo(PAGE_W, y1);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Selected bounding box + resize handle
    if (this.selectedIds.size > 0) {
      const box = this.getSelectionBounds();
      if (box) {
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(box.x - 6, box.y - 6, box.w + 12, box.h + 12);
        ctx.setLineDash([]);
        // Bottom-right resize handle
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(box.x + box.w + 6, box.y + box.h + 6, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Laser pointer glowing trail & persistent hover dot
    if (this.laserPoints.length > 0) {
      const now = performance.now();
      this.laserPoints = this.laserPoints.filter((p) => now - p.t < 750);
      for (let i = 1; i < this.laserPoints.length; i++) {
        const a = this.laserPoints[i - 1];
        const b = this.laserPoints[i];
        if (b.start) continue;
        const age = 1 - (now - b.t) / 750;
        ctx.strokeStyle = `rgba(239, 68, 68, ${Math.max(0, age * 0.9)})`;
        ctx.lineWidth = 6 * age + 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
    const laserDot = (this.tool === 'laser' && this.laserHover) || this.laserPoints[this.laserPoints.length - 1];
    if (laserDot) {
      ctx.fillStyle = '#ef4444';
      ctx.shadowColor = '#ef4444';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(laserDot.x, laserDot.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    ctx.restore();
  }

  renderAll() {
    this.renderPaper();
    this.renderInk();
  }

  // ==================== OBJECT INSERTION HELPERS ====================

  insertImage(src, width, height, x = null, y = null) {
    const maxW = PAGE_W - 180;
    let w = width;
    let h = height;
    if (w > maxW) {
      const r = maxW / w;
      w = maxW;
      h *= r;
    }
    const stagger = (this.page.objects.length % 5) * 42;
    const baseY = Math.max(145, this.scroller.scrollTop / this.zoom + 120);
    const px = x ?? Math.round(Math.max(108, Math.min(PAGE_W - w - 32, (PAGE_W - w) / 2 + stagger - 40)));
    const py = y ?? Math.round(Math.min(PAGE_H - h - 50, baseY + stagger));

    this.snapshotPage();
    const obj = {
      id: `obj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      kind: 'image',
      src,
      x: px,
      y: py,
      w: Math.round(w),
      h: Math.round(h)
    };
    this.page.objects.push(obj);
    this.selectedIds = new Set([obj.id]);
    this.getCachedImage(src);
    this.renderInk();
    this.cb.onSelectionChange?.(this.selectedIds.size);
    this.notifyChanged();
    return obj;
  }

  insertCircleStroke(cx, cy, r) {
    const pts = [];
    const steps = 96;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      pts.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a), w: 1 });
    }
    this.snapshotPage();
    this.page.strokes.push({
      id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      type: 'ballpoint',
      color: this.activePen.color,
      size: Math.max(2, this.activePen.size),
      lineStyle: this.activePen.lineStyle || 'solid',
      points: pts
    });
    this.renderInk();
    this.notifyChanged();
  }

  // ==================== HOLD-TO-SNAP AUTO-SHAPE ====================

  tryAutoSnapStroke(stroke) {
    const pts = stroke.points;
    if (pts.length < 10) return false;
    const first = pts[0];
    const last = pts[pts.length - 1];

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    let totalLen = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
      if (i > 0) totalLen += Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y);
    }

    const chord = Math.hypot(last.x - first.x, last.y - first.y);
    const w = maxX - minX;
    const h = maxY - minY;
    if (totalLen < 35) return false;

    // 1. Straight line detection
    if (chord / totalLen > 0.91) {
      let fx = last.x;
      let fy = last.y;
      // Snap nearly horizontal/vertical
      const angle = Math.atan2(fy - first.y, fx - first.x);
      const deg = (angle * 180) / Math.PI;
      if (Math.abs(deg) < 6 || Math.abs(Math.abs(deg) - 180) < 6) fy = first.y;
      else if (Math.abs(Math.abs(deg) - 90) < 6) fx = first.x;

      stroke.points = [
        { x: first.x, y: first.y, w: 1 },
        { x: fx, y: fy, w: 1 }
      ];
      return 'Đoạn thẳng';
    }

    // 2. Closed shape detection (Circle / Rectangle / Triangle)
    if (chord < Math.max(45, totalLen * 0.22) && w > 30 && h > 30) {
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      const rx = w / 2;
      const ry = h / 2;

      // Measure ellipse radial fit
      let radialErr = 0;
      for (const p of pts) {
        const d = Math.hypot((p.x - cx) / rx, (p.y - cy) / ry);
        radialErr += Math.abs(d - 1);
      }
      radialErr /= pts.length;

      if (radialErr < 0.16) {
        const isCircle = Math.abs(rx - ry) / Math.max(rx, ry) < 0.2;
        const rX = isCircle ? (rx + ry) / 2 : rx;
        const rY = isCircle ? (rx + ry) / 2 : ry;
        const circlePts = [];
        for (let i = 0; i <= 72; i++) {
          const a = (i / 72) * Math.PI * 2;
          circlePts.push({ x: cx + rX * Math.cos(a), y: cy + rY * Math.sin(a), w: 1 });
        }
        stroke.points = circlePts;
        return isCircle ? 'Đường tròn' : 'Hình elip';
      }

      // Measure rectangle perimeter fit
      let rectErr = 0;
      for (const p of pts) {
        const dx = Math.min(Math.abs(p.x - minX), Math.abs(p.x - maxX));
        const dy = Math.min(Math.abs(p.y - minY), Math.abs(p.y - maxY));
        rectErr += Math.min(dx, dy);
      }
      rectErr /= pts.length;

      if (rectErr < Math.min(w, h) * 0.14) {
        stroke.points = [
          { x: minX, y: minY, w: 1 },
          { x: maxX, y: minY, w: 1 },
          { x: maxX, y: maxY, w: 1 },
          { x: minX, y: maxY, w: 1 },
          { x: minX, y: minY, w: 1 }
        ];
        return 'Hình chữ nhật';
      }
    }
    return false;
  }

  // ==================== POINTER INPUT ====================

  getCanvasCoords(e) {
    const rect = this.inkCanvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * PAGE_W,
      y: ((e.clientY - rect.top) / rect.height) * PAGE_H
    };
  }

  bindPointerEvents() {
    const cv = this.inkCanvas;

    cv.addEventListener('pointerdown', (e) => {
      if (e.button === 2) return;
      // Pen-Only palm rejection for drawing/erasing
      if (
        this.settings.penOnly &&
        e.pointerType === 'touch' &&
        (this.tool === 'pen' || this.tool === 'eraser' || this.tool === 'shape' || this.tool === 'tape')
      ) {
        return;
      }

      cv.setPointerCapture(e.pointerId);
      this.activePointerId = e.pointerId;
      const pt = this.getCanvasCoords(e);

      // Stylus eraser tip support
      const isStylusEraser = this.settings.eraserTip && e.pointerType === 'pen' && e.buttons === 32;
      const activeTool = isStylusEraser ? 'eraser' : this.tool;

      if (activeTool === 'hand') {
        // Double-tap / click on object in hand mode selects it for moving
        const hitObj = this.hitTestObject(pt);
        if (hitObj) {
          if (hitObj.kind === 'tape') {
            this.dragState = { mode: 'move', start: pt, origPt: pt, hitTape: hitObj, moved: false };
            return;
          }
          this.selectedIds = new Set([hitObj.id]);
          this.cb.onSelectionChange?.(1);
          this.dragState = { mode: 'move', start: pt, origBounds: this.getSelectionBounds(), moved: false };
          this.snapshotPage();
          this.renderOverlay();
          return;
        }
        this.panState = {
          sx: e.clientX,
          sy: e.clientY,
          sl: this.scroller.scrollLeft,
          st: this.scroller.scrollTop
        };
        return;
      }

      if (activeTool === 'tape') {
        this.clearSelection();
        this.isDrawing = true;
        const hitTape = this.hitTestTape(pt);
        this.tapeGesture = { startPt: pt, curPt: pt, hitTape };
        this.tapeDraft = null;
        return;
      }

      if (activeTool === 'laser') {
        this.isDrawing = true;
        this.laserHover = pt;
        this.pushLaserPoint(pt, true);
        return;
      }

      if (activeTool === 'shape' && this.activeShapeId) {
        this.isDrawing = true;
        this.shapeDraft = {
          id: `obj_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          kind: 'shape',
          shapeId: this.activeShapeId,
          x: pt.x,
          y: pt.y,
          w: 2,
          h: 2,
          color: this.activePen.color,
          lineWidth: Math.max(2, this.activePen.size * 0.85)
        };
        return;
      }

      if (activeTool === 'select') {
        if (this.selectSubMode === 'spacer1' || this.selectSubMode === 'spacer2') {
          this.isDrawing = true;
          this.snapshotPage();
          this.spacerStart = { y: pt.y, curY: pt.y, mode: this.selectSubMode };
          return;
        }

        // Check resize handle or inside current selection
        const box = this.getSelectionBounds();
        if (box) {
          const hx = box.x + box.w + 6;
          const hy = box.y + box.h + 6;
          if (Math.hypot(pt.x - hx, pt.y - hy) <= 14) {
            this.snapshotPage();
            this.dragState = { mode: 'resize', start: pt, origBounds: box };
            return;
          }
          if (pt.x >= box.x - 8 && pt.x <= box.x + box.w + 8 && pt.y >= box.y - 8 && pt.y <= box.y + box.h + 8) {
            this.snapshotPage();
            this.dragState = { mode: 'move', start: pt, origBounds: box };
            return;
          }
        }

        // Click directly on an object?
        const hitObj = this.hitTestObject(pt);
        if (hitObj) {
          this.selectedIds = new Set([hitObj.id]);
          this.cb.onSelectionChange?.(1);
          this.snapshotPage();
          this.dragState = { mode: 'move', start: pt, origBounds: this.getSelectionBounds() };
          this.renderOverlay();
          return;
        }

        this.clearSelection();
        this.isDrawing = true;
        this.selectDraft =
          this.selectSubMode === 'lasso'
            ? { mode: 'lasso', points: [pt] }
            : { mode: 'rect', sx: pt.x, sy: pt.y, x: pt.x, y: pt.y, w: 0, h: 0 };
        return;
      }

      if (activeTool === 'eraser') {
        this.isDrawing = true;
        this.snapshotPage();
        this.eraseAt(pt);
        return;
      }

      // Default: PEN
      this.clearSelection();
      this.isDrawing = true;
      const snapped = this.geometryRef ? this.geometryRef.snapPoint(pt) : { x: pt.x, y: pt.y, snapped: false };
      const pen = this.activePen;
      this.currentStroke = {
        id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        type: pen.type,
        color: pen.color,
        size: pen.size,
        lineStyle: pen.lineStyle || 'solid',
        points: [{ x: snapped.x, y: snapped.y, w: this.computePressureWeight(e, null, snapped), t: performance.now() }],
        rulerSnapped: snapped.snapped
      };
      this.renderInk();
    });

    cv.addEventListener('pointermove', (e) => {
      if (this.tool === 'laser') {
        this.laserHover = this.getCanvasCoords(e);
        if (!this.isDrawing) this.renderOverlay();
      }
      if (this.activePointerId !== e.pointerId) return;
      const pt = this.getCanvasCoords(e);

      if (this.panState) {
        this.scroller.scrollLeft = this.panState.sl - (e.clientX - this.panState.sx);
        this.scroller.scrollTop = this.panState.st - (e.clientY - this.panState.sy);
        return;
      }

      if (this.dragState) {
        if (this.dragState.hitTape && !this.dragState.moved) {
          if (Math.hypot(pt.x - this.dragState.origPt.x, pt.y - this.dragState.origPt.y) < 6) {
            return;
          }
          this.dragState.moved = true;
          this.snapshotPage();
          this.selectedIds = new Set([this.dragState.hitTape.id]);
          this.cb.onSelectionChange?.(1);
          this.dragState.origBounds = this.getSelectionBounds();
          this.translateSelection(pt.x - this.dragState.origPt.x, pt.y - this.dragState.origPt.y);
          this.dragState.start = pt;
          this.renderInk();
          return;
        }
        const dx = pt.x - this.dragState.start.x;
        const dy = pt.y - this.dragState.start.y;
        if (this.dragState.mode === 'move') {
          this.translateSelection(dx, dy);
          this.dragState.start = pt;
        } else if (this.dragState.mode === 'resize') {
          this.resizeSelection(pt);
        }
        this.renderInk();
        return;
      }

      if (!this.isDrawing) return;

      const isStylusEraser = this.settings.eraserTip && e.pointerType === 'pen' && e.buttons === 32;
      const activeTool = isStylusEraser ? 'eraser' : this.tool;

      if (activeTool === 'laser') {
        this.pushLaserPoint(pt);
        return;
      }

      if (this.tapeGesture) {
        this.tapeGesture.curPt = pt;
        const startPt = this.tapeGesture.startPt;
        const dx = pt.x - startPt.x;
        const dy = pt.y - startPt.y;
        if (Math.hypot(dx, dy) >= 8) {
          if (Math.abs(dy) < 34) {
            this.tapeDraft = {
              id: `tape_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              kind: 'tape',
              x: Math.min(startPt.x, pt.x),
              y: startPt.y - 18,
              w: Math.max(48, Math.abs(dx)),
              h: 36,
              color: this.tapeColor,
              revealed: false
            };
          } else {
            this.tapeDraft = {
              id: `tape_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              kind: 'tape',
              x: Math.min(startPt.x, pt.x),
              y: Math.min(startPt.y, pt.y),
              w: Math.max(48, Math.abs(dx)),
              h: Math.max(34, Math.abs(dy)),
              color: this.tapeColor,
              revealed: false
            };
          }
          this.renderOverlay();
        }
        return;
      }

      if (this.shapeDraft) {
        this.shapeDraft.w = pt.x - this.shapeDraft.x;
        this.shapeDraft.h = pt.y - this.shapeDraft.y;
        this.renderOverlay();
        return;
      }

      if (this.spacerStart) {
        const delta = pt.y - this.spacerStart.curY;
        this.spacerStart.curY = pt.y;
        this.applySpacerDelta(this.spacerStart.y, delta, this.spacerStart.mode === 'spacer2');
        this.renderInk();
        return;
      }

      if (this.selectDraft) {
        if (this.selectDraft.mode === 'rect') {
          this.selectDraft.x = Math.min(this.selectDraft.sx, pt.x);
          this.selectDraft.y = Math.min(this.selectDraft.sy, pt.y);
          this.selectDraft.w = Math.abs(pt.x - this.selectDraft.sx);
          this.selectDraft.h = Math.abs(pt.y - this.selectDraft.sy);
        } else {
          this.selectDraft.points.push(pt);
        }
        this.renderOverlay();
        return;
      }

      if (activeTool === 'eraser') {
        this.eraseAt(pt);
        return;
      }

      if (this.currentStroke) {
        const pts = this.currentStroke.points;
        const prev = pts[pts.length - 1];
        const snapped = this.geometryRef ? this.geometryRef.snapPoint(pt) : { x: pt.x, y: pt.y, snapped: false };
        const dist = Math.hypot(snapped.x - prev.x, snapped.y - prev.y);
        if (dist < 1.5) return;

        if (snapped.snapped) this.currentStroke.rulerSnapped = true;
        const w = this.computePressureWeight(e, prev, snapped);
        pts.push({ x: snapped.x, y: snapped.y, w, t: performance.now() });
        this.renderInk();

        // Hold-to-Snap Auto-Shape timer
        clearTimeout(this.holdTimer);
        if (this.settings.holdToSnap && !this.currentStroke.rulerSnapped && this.currentStroke.type !== 'highlighter') {
          this.holdTimer = setTimeout(() => {
            if (!this.isDrawing || !this.currentStroke) return;
            const kind = this.tryAutoSnapStroke(this.currentStroke);
            if (kind) {
              this.renderInk();
              this.cb.onToast?.(`Tự nắn hình: ${kind}`);
            }
          }, 420);
        }
      }
    });

    const finishPointer = (e) => {
      if (this.activePointerId !== e.pointerId) return;
      clearTimeout(this.holdTimer);
      this.activePointerId = null;

      if (this.panState) {
        this.panState = null;
        return;
      }

      if (this.dragState) {
        const ds = this.dragState;
        this.dragState = null;
        if (ds.hitTape && !ds.moved) {
          if (e.type === 'pointerup') {
            this.snapshotPage();
            ds.hitTape.revealed = !ds.hitTape.revealed;
            this.clearSelection();
            this.renderInk();
            this.notifyChanged();
          }
          return;
        }
        this.notifyChanged();
        return;
      }

      if (!this.isDrawing) return;
      this.isDrawing = false;

      if (this.tapeGesture) {
        const gesture = this.tapeGesture;
        const draft = this.tapeDraft;
        this.tapeGesture = null;
        this.tapeDraft = null;
        if (e.type === 'pointerup') {
          const dist = Math.hypot(gesture.curPt.x - gesture.startPt.x, gesture.curPt.y - gesture.startPt.y);
          if (!draft && gesture.hitTape) {
            this.snapshotPage();
            gesture.hitTape.revealed = !gesture.hitTape.revealed;
            this.renderInk();
            this.notifyChanged();
            return;
          }
          if (draft && dist >= 14) {
            this.snapshotPage();
            this.page.objects.push(draft);
            this.renderInk();
            this.notifyChanged();
            return;
          }
        }
        this.renderOverlay();
        return;
      }

      if (this.shapeDraft) {
        if (Math.hypot(this.shapeDraft.w, this.shapeDraft.h) > 12) {
          this.snapshotPage();
          this.page.objects.push(this.shapeDraft);
          this.notifyChanged();
        }
        this.shapeDraft = null;
        if (this.settings.autoReturnPen) {
          this.setTool('pen');
          this.cb.onToolChange?.('pen');
        }
        this.renderInk();
        return;
      }

      if (this.spacerStart) {
        this.spacerStart = null;
        this.renderOverlay();
        this.notifyChanged();
        return;
      }

      if (this.selectDraft) {
        this.finalizeSelection(this.selectDraft);
        this.selectDraft = null;
        this.renderOverlay();
        return;
      }

      if (this.currentStroke) {
        this.snapshotPage();
        this.page.strokes.push(this.currentStroke);
        this.currentStroke = null;
        this.renderInk();
        this.notifyChanged();
      } else if (this.tool === 'eraser') {
        this.notifyChanged();
      }
    };

    cv.addEventListener('pointerup', finishPointer);
    cv.addEventListener('pointercancel', finishPointer);
    cv.addEventListener('pointerleave', () => {
      if (this.laserHover) {
        this.laserHover = null;
        this.renderOverlay();
      }
    });
  }

  computePressureWeight(e, prev, cur) {
    const sens = this.settings.pressureSensitivity;
    const mult = sens === 'light' ? 1.35 : sens === 'heavy' ? 0.72 : 1.0;

    if (e.pointerType === 'pen' && e.pressure > 0 && e.pressure !== 0.5) {
      return Math.max(0.45, Math.min(1.65, e.pressure * 1.45 * mult));
    }
    if (!prev) return 1.0;
    const dt = Math.max(4, performance.now() - (prev.t || 0));
    const speed = Math.hypot(cur.x - prev.x, cur.y - prev.y) / dt;
    // Slower stroke => thicker fountain line, faster => sleeker taper
    const velWeight = 1.25 - Math.min(0.65, speed * 0.45);
    return Math.max(0.55, Math.min(1.4, velWeight * mult));
  }

  // ==================== LASER ====================

  pushLaserPoint(pt, isStart = false) {
    this.laserPoints.push({ x: pt.x, y: pt.y, t: performance.now(), start: isStart });
    if (!this.laserAnim) {
      const tick = () => {
        this.renderOverlay();
        if (this.laserPoints.length > 0) {
          this.laserAnim = requestAnimationFrame(tick);
        } else {
          this.laserAnim = null;
        }
      };
      this.laserAnim = requestAnimationFrame(tick);
    }
  }

  // ==================== ERASER ====================

  getEraserRadius() {
    if (this.eraserSize === 'small') return 12;
    if (this.eraserSize === 'large') return 38;
    return 22;
  }

  eraseAt(pt) {
    const r = this.getEraserRadius();
    const pg = this.page;
    let changed = false;

    if (this.eraserMode === 'stroke') {
      const beforeS = pg.strokes.length;
      pg.strokes = pg.strokes.filter((s) => !s.points.some((p) => Math.hypot(p.x - pt.x, p.y - pt.y) <= r + s.size / 2));
      const beforeO = pg.objects.length;
      pg.objects = pg.objects.filter((o) => {
        if (o.kind !== 'shape' && o.kind !== 'tape') return true;
        const b = this.getObjectBox(o);
        return !(pt.x >= b.x - r && pt.x <= b.x + b.w + r && pt.y >= b.y - r && pt.y <= b.y + b.h + r);
      });
      changed = pg.strokes.length !== beforeS || pg.objects.length !== beforeO;
    } else {
      // Partial smooth eraser: split strokes around erased segments
      const nextStrokes = [];
      for (const s of pg.strokes) {
        let segPts = [];
        let splitCount = 0;
        for (const p of s.points) {
          if (Math.hypot(p.x - pt.x, p.y - pt.y) <= r) {
            changed = true;
            if (segPts.length >= 2) {
              nextStrokes.push({ ...s, id: `${s.id}_${splitCount++}`, points: segPts });
            }
            segPts = [];
          } else {
            segPts.push(p);
          }
        }
        if (segPts.length >= 2) {
          nextStrokes.push(splitCount === 0 ? s : { ...s, id: `${s.id}_${splitCount}`, points: segPts });
        } else if (segPts.length === 1 && s.points.length === 1) {
          nextStrokes.push(s);
        }
      }
      pg.strokes = nextStrokes;
      const beforeO = pg.objects.length;
      pg.objects = pg.objects.filter((o) => {
        if (o.kind !== 'tape') return true;
        const b = this.getObjectBox(o);
        return !(pt.x >= b.x - r && pt.x <= b.x + b.w + r && pt.y >= b.y - r && pt.y <= b.y + b.h + r);
      });
      if (pg.objects.length !== beforeO) changed = true;
    }

    if (changed) this.renderInk();
  }

  // ==================== SELECTION & SPACER ====================

  getObjectBox(obj) {
    return {
      x: Math.min(obj.x, obj.x + obj.w),
      y: Math.min(obj.y, obj.y + obj.h),
      w: Math.abs(obj.w),
      h: Math.abs(obj.h)
    };
  }

  hitTestTape(pt) {
    const objs = this.page.objects;
    for (let i = objs.length - 1; i >= 0; i--) {
      if (objs[i].kind !== 'tape') continue;
      const b = this.getObjectBox(objs[i]);
      if (pt.x >= b.x && pt.x <= b.x + b.w && pt.y >= b.y && pt.y <= b.y + b.h) {
        return objs[i];
      }
    }
    return null;
  }

  hitTestObject(pt) {
    const hitTape = this.hitTestTape(pt);
    if (hitTape) return hitTape;
    const objs = this.page.objects;
    for (let i = objs.length - 1; i >= 0; i--) {
      if (objs[i].kind === 'tape') continue;
      const b = this.getObjectBox(objs[i]);
      if (pt.x >= b.x && pt.x <= b.x + b.w && pt.y >= b.y && pt.y <= b.y + b.h) {
        return objs[i];
      }
    }
    return null;
  }

  pointInPolygon(pt, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i].x, yi = poly[i].y;
      const xj = poly[j].x, yj = poly[j].y;
      const intersect = yi > pt.y !== yj > pt.y && pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-6) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  finalizeSelection(draft) {
    const ids = new Set();
    const inArea = (p) => {
      if (draft.mode === 'rect') {
        return p.x >= draft.x && p.x <= draft.x + draft.w && p.y >= draft.y && p.y <= draft.y + draft.h;
      }
      return draft.points.length >= 3 && this.pointInPolygon(p, draft.points);
    };

    for (const s of this.page.strokes) {
      if (s.points.some(inArea)) ids.add(s.id);
    }
    for (const o of this.page.objects) {
      const b = this.getObjectBox(o);
      const center = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
      if (inArea(center) || inArea({ x: b.x, y: b.y }) || inArea({ x: b.x + b.w, y: b.y + b.h })) {
        ids.add(o.id);
      }
    }
    this.selectedIds = ids;
    this.cb.onSelectionChange?.(ids.size);
  }

  getSelectionBounds() {
    if (!this.selectedIds.size) return null;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const s of this.page.strokes) {
      if (!this.selectedIds.has(s.id)) continue;
      for (const p of s.points) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
    }
    for (const o of this.page.objects) {
      if (!this.selectedIds.has(o.id)) continue;
      const b = this.getObjectBox(o);
      if (b.x < minX) minX = b.x;
      if (b.y < minY) minY = b.y;
      if (b.x + b.w > maxX) maxX = b.x + b.w;
      if (b.y + b.h > maxY) maxY = b.y + b.h;
    }
    if (!isFinite(minX)) return null;
    return { x: minX, y: minY, w: Math.max(20, maxX - minX), h: Math.max(20, maxY - minY) };
  }

  translateSelection(dx, dy) {
    for (const s of this.page.strokes) {
      if (!this.selectedIds.has(s.id)) continue;
      for (const p of s.points) {
        p.x += dx;
        p.y += dy;
      }
    }
    for (const o of this.page.objects) {
      if (!this.selectedIds.has(o.id)) continue;
      o.x += dx;
      o.y += dy;
    }
  }

  resizeSelection(pt) {
    const b = this.getSelectionBounds();
    if (!b) return;
    const scaleX = Math.max(0.2, (pt.x - b.x) / Math.max(24, b.w));
    const scaleY = Math.max(0.2, (pt.y - b.y) / Math.max(24, b.h));
    for (const s of this.page.strokes) {
      if (!this.selectedIds.has(s.id)) continue;
      for (const p of s.points) {
        p.x = b.x + (p.x - b.x) * scaleX;
        p.y = b.y + (p.y - b.y) * scaleY;
      }
    }
    for (const o of this.page.objects) {
      if (!this.selectedIds.has(o.id)) continue;
      o.x = b.x + (o.x - b.x) * scaleX;
      o.y = b.y + (o.y - b.y) * scaleY;
      o.w *= scaleX;
      o.h *= scaleY;
      if (o.kind === 'tape') {
        o.w = Math.max(32, o.w);
        o.h = Math.max(24, o.h);
      }
    }
  }

  applySpacerDelta(thresholdY, dy, twoPages = false) {
    const shiftPage = (pg, minY) => {
      for (const s of pg.strokes) {
        const avgY = s.points.reduce((acc, p) => acc + p.y, 0) / (s.points.length || 1);
        if (avgY >= minY) {
          for (const p of s.points) p.y += dy;
        }
      }
      for (const o of pg.objects) {
        if (o.y >= minY) o.y += dy;
      }
    };
    shiftPage(this.page, thresholdY);
    if (twoPages && this.doc.pages[this.pageIndex + 1]) {
      shiftPage(this.doc.pages[this.pageIndex + 1], 0);
    }
  }

  clearSelection() {
    if (this.selectedIds.size > 0) {
      this.selectedIds.clear();
      this.cb.onSelectionChange?.(0);
      this.renderOverlay();
    }
  }

  copySelection() {
    if (!this.selectedIds.size) return;
    this.clipboard = {
      strokes: JSON.parse(JSON.stringify(this.page.strokes.filter((s) => this.selectedIds.has(s.id)))),
      objects: JSON.parse(JSON.stringify(this.page.objects.filter((o) => this.selectedIds.has(o.id))))
    };
  }

  deleteSelection() {
    if (!this.selectedIds.size) return;
    this.snapshotPage();
    this.page.strokes = this.page.strokes.filter((s) => !this.selectedIds.has(s.id));
    this.page.objects = this.page.objects.filter((o) => !this.selectedIds.has(o.id));
    this.clearSelection();
    this.renderInk();
    this.notifyChanged();
  }

  cutSelection() {
    this.copySelection();
    this.deleteSelection();
  }

  pasteSelection(offset = 28) {
    if (!this.clipboard || (!this.clipboard.strokes?.length && !this.clipboard.objects?.length)) return;
    this.snapshotPage();
    const newIds = new Set();
    for (const s of this.clipboard.strokes) {
      const clone = JSON.parse(JSON.stringify(s));
      clone.id = `st_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      for (const p of clone.points) {
        p.x += offset;
        p.y += offset;
      }
      this.page.strokes.push(clone);
      newIds.add(clone.id);
    }
    for (const o of this.clipboard.objects) {
      const clone = JSON.parse(JSON.stringify(o));
      clone.id = `obj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      clone.x += offset;
      clone.y += offset;
      this.page.objects.push(clone);
      newIds.add(clone.id);
    }
    this.selectedIds = newIds;
    this.renderInk();
    this.cb.onSelectionChange?.(newIds.size);
    this.notifyChanged();
  }

  cloneSelection() {
    this.copySelection();
    this.pasteSelection(32);
  }

  // ==================== TOOL CONTROL ====================

  setTool(tool) {
    this.tool = tool;
    if (this.tapeDraft || this.tapeGesture) {
      this.tapeDraft = null;
      this.tapeGesture = null;
      this.renderOverlay();
    }
    if (tool !== 'select') this.clearSelection();
    if (tool !== 'laser' && this.laserHover) {
      this.laserHover = null;
      this.renderOverlay();
    }
    const cursorMap = {
      pen: 'crosshair',
      shape: 'crosshair',
      tape: 'crosshair',
      eraser: 'cell',
      hand: 'grab',
      select: 'default',
      laser: 'none'
    };
    this.inkCanvas.style.cursor = cursorMap[tool] || 'crosshair';
  }

  // ==================== THUMBNAILS & EXPORT ====================

  renderCompositePageToCanvas(pg, scale = 1) {
    const out = document.createElement('canvas');
    out.width = Math.round(PAGE_W * scale);
    out.height = Math.round(PAGE_H * scale);
    const ctx = out.getContext('2d');
    const prevDpr = this.dpr;
    this.dpr = scale;
    this.renderPaper(ctx, this.doc.paperType, this.doc.showMarginTitle, pg);
    // Draw ink on top without clearing paper
    ctx.save();
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    for (const s of pg.strokes) if (s.type === 'highlighter') this.drawStroke(ctx, s);
    for (const o of pg.objects) if (o.kind !== 'tape') this.drawObject(ctx, o);
    for (const s of pg.strokes) if (s.type !== 'highlighter') this.drawStroke(ctx, s);
    for (const o of pg.objects) if (o.kind === 'tape') this.drawTapeObject(ctx, o);
    ctx.restore();
    this.dpr = prevDpr;
    return out;
  }

  getPageThumbnail(idx) {
    const pg = this.doc.pages[idx];
    if (!pg) return '';
    return this.renderCompositePageToCanvas(pg, 0.16).toDataURL('image/jpeg', 0.72);
  }

  exportCurrentPagePNG(filename) {
    const cv = this.renderCompositePageToCanvas(this.page, 1.5);
    const a = document.createElement('a');
    a.href = cv.toDataURL('image/png');
    a.download = `${filename || this.doc.title}_trang_${this.pageIndex + 1}.png`;
    a.click();
  }

  async exportFullPDF(filename) {
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
    const pw = pdf.internal.pageSize.getWidth();
    const ph = pdf.internal.pageSize.getHeight();
    for (let idx = 0; idx < this.doc.pages.length; idx++) {
      const pg = this.doc.pages[idx];
      if (pg.pdfKey && !pg.bgImage) {
        await this.ensurePdfPageLoaded(pg);
      }
      if (pg.bgImage) {
        const entry = this.getCachedImage(pg.bgImage);
        if (!entry.loaded) {
          await new Promise((r) => {
            entry.img.addEventListener('load', r, { once: true });
            entry.img.addEventListener('error', r, { once: true });
          });
        }
      }
      if (idx > 0) pdf.addPage();
      const cv = this.renderCompositePageToCanvas(pg, 1.35);
      pdf.addImage(cv.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, pw, ph);
    }
    pdf.save(`${filename || this.doc.title}.pdf`);
  }

  serializeDocument(forJsonFile = false) {
    return {
      id: this.doc.id,
      title: this.doc.title,
      subject: this.doc.subject,
      folder: this.doc.folder,
      paperType: this.doc.paperType,
      showMarginTitle: this.doc.showMarginTitle,
      pdfFiles: forJsonFile ? undefined : (this.doc.pdfFiles || null),
      thumbnail: this.getPageThumbnail(0),
      pages: this.doc.pages.map((p) => ({
        id: p.id,
        pdfKey: p.pdfKey || null,
        pdfPageNum: p.pdfPageNum || null,
        bgImage: (!forJsonFile && p.pdfKey) ? null : (p.bgImage || null),
        strokes: p.strokes,
        objects: p.objects
      }))
    };
  }

  loadDocument(data) {
    const pdfFiles = data.pdfFiles || {};
    if (this.pdfRestorer) {
      for (const [k, bytes] of Object.entries(pdfFiles)) {
        if (bytes) this.pdfRestorer(k, bytes);
      }
    }
    this.doc = {
      id: data.id || null,
      title: data.title || 'Bài giảng mới',
      subject: data.subject || 'Toán học',
      folder: data.folder || '',
      paperType: data.paperType || 'ruled',
      showMarginTitle: data.showMarginTitle !== false,
      pdfFiles,
      pages:
        Array.isArray(data.pages) && data.pages.length
          ? data.pages.map((p) => ({
              id: p.id || `p_${Math.random().toString(36).slice(2, 7)}`,
              pdfKey: p.pdfKey || null,
              pdfPageNum: p.pdfPageNum || null,
              bgImage: p.bgImage || null,
              strokes: p.strokes || [],
              objects: p.objects || [],
              undoStack: [],
              redoStack: []
            }))
          : [this.createEmptyPage()]
    };
    this.pageIndex = 0;
    this.clearSelection();
    this.renderAll();
    this.prefetchAdjacentPages();
    this.cb.onDocumentLoaded?.();
  }

  notifyChanged() {
    this.cb.onDocumentChange?.();
  }
}
