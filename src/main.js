// MathInk v2.3.0 — Main Application Controller
import './styles.css';
import { createIcons, icons } from 'lucide';
import {
  loadSettings, saveSettings, loadSubjects, addSubject,
  getCurrentUser, registerUser, loginUser, logoutUser,
  saveLecture, listLectures, getLecture, deleteLecture,
  saveDraft, loadDraft
} from './modules/storage.js';
import { BoardEngine, PEN_SWATCHES, PAPER_TEMPLATES } from './modules/canvasEngine.js';
import { SHAPE_CATALOG, SHAPE_TABS, getShapeIconSvg } from './modules/shapes.js';
import { GeometryToolkit } from './modules/geometryTools.js';
import { openGraphModal, openBBTModal } from './modules/graphAndBBT.js';
import {
  openFormulaModal, PdfCropperWidget, importDocumentToBoard, importPdfAsBackground,
  registerPdfBytes, renderLazyPdfPage,
  AnswerCurtainWidget, CountdownTimerWidget, FloatingWebWidget, LectureRecorderWidget
} from './modules/teachingTools.js';
import { SplitPdfController } from './modules/splitPdfPane.js';

const $ = (id) => document.getElementById(id);

const popoverLayer = $('popover-layer');
const popoverBackdrop = $('popover-backdrop');
const floatingLayer = $('floating-layer');
const modalRoot = $('modal-root');
const toastRoot = $('toast-root');

let activePopoverKey = null;
let settings = loadSettings();
let draftTimer = null;
let thumbTimer = null;

function refreshIcons() {
  createIcons({ icons });
}

function showToast(msg) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  toastRoot.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

// ==================== BOARD ENGINE & TOOLKITS ====================

let geoToolkit = null;

const engine = new BoardEngine({
  bgCanvas: $('bg-canvas'),
  inkCanvas: $('ink-canvas'),
  overlayCanvas: $('overlay-canvas'),
  pageFrame: $('page-frame'),
  scroller: $('stage-scroller'),
  callbacks: {
    onToast: showToast,
    onZoomChange: (z) => {
      $('btn-zoom-reset').textContent = `${Math.round(z * 100)}%`;
      geoToolkit?.onZoomChange();
    },
    onToolChange: (t) => syncToolButtons(t),
    onSelectionChange: (count) => {
      const bar = $('selection-bar');
      bar.classList.toggle('hidden', count === 0);
      $('sel-count').textContent = `${count} mục đã chọn`;
    },
    onPageChange: () => {
      updateHeaderAndSidebar();
    },
    onDocumentLoaded: () => {
      updateHeaderAndSidebar();
      showToast(`Đã mở: ${engine.doc.title}`);
    },
    onThumbnailDirty: () => scheduleSidebarRefresh(),
    onDocumentChange: () => {
      updateHeaderAndSidebar(false);
      scheduleSidebarRefresh();
      scheduleAutoSave();
    }
  }
});

geoToolkit = new GeometryToolkit($('geometry-layer'), floatingLayer, engine);
engine.pdfPageRenderer = renderLazyPdfPage;
engine.pdfRestorer = registerPdfBytes;
const pdfCropper = new PdfCropperWidget(floatingLayer, {
  onCropInsert: (url, w, h) => engine.insertImage(url, w, h),
  onToast: showToast
});
const answerCurtain = new AnswerCurtainWidget(floatingLayer);
const countdownTimer = new CountdownTimerWidget(floatingLayer, { onToast: showToast });
const floatingWeb = new FloatingWebWidget(floatingLayer);
const lectureRecorder = new LectureRecorderWidget(floatingLayer, { onToast: showToast });
const splitPdf = new SplitPdfController({
  paneEl: $('split-pdf-pane'),
  resizerEl: $('split-resizer'),
  workspaceEl: $('workspace'),
  onCropInsert: (dataUrl, w, h) => {
    engine.insertImage(dataUrl, w, h);
    showToast('Đã cắt đề PDF sang bảng giải');
  },
  onLayoutChange: () => {
    $('btn-split-screen')?.classList.toggle('active', splitPdf.isOpen());
    engine.fitWidth();
  },
  onToast: showToast
});

// ==================== SETTINGS & THEME ====================

function applySettings() {
  document.body.dataset.theme = settings.theme || 'light';
  engine.settings = { ...engine.settings, ...settings };
  engine.doc.showMarginTitle = settings.showMarginTitle;
  $('stage-scroller').classList.toggle('pen-locked', Boolean(settings.penOnly));
  $('btn-pen-only-quick').classList.toggle('active', Boolean(settings.penOnly));

  const themeBtn = $('btn-theme');
  if (themeBtn) {
    themeBtn.innerHTML = `<i data-lucide="${settings.theme === 'dark' ? 'sun' : 'moon'}"></i>`;
  }
  engine.renderPaper();
  refreshIcons();
}

function toggleTheme() {
  settings.theme = settings.theme === 'dark' ? 'light' : 'dark';
  saveSettings(settings);
  applySettings();
}

function persistPenSlots() {
  settings.penSlots = engine.penSlots.map((s) => ({ ...s }));
  saveSettings(settings);
}

function scheduleAutoSave() {
  if (!settings.autoSave) return;
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => {
    saveDraft(engine.serializeDocument());
  }, 900);
}

function scheduleSidebarRefresh() {
  clearTimeout(thumbTimer);
  thumbTimer = setTimeout(() => renderSidebarPages(), 260);
}

// ==================== POPOVER HELPER ====================

function closePopover() {
  popoverLayer.innerHTML = '';
  popoverBackdrop.classList.add('hidden');
  activePopoverKey = null;
}

popoverBackdrop.addEventListener('click', closePopover);

function openPopover(key, anchorEl, html, extraClass = '') {
  if (activePopoverKey === key) {
    closePopover();
    return null;
  }
  closePopover();
  activePopoverKey = key;
  popoverBackdrop.classList.remove('hidden');

  const pop = document.createElement('div');
  pop.className = `popover ${extraClass}`;
  pop.innerHTML = html;
  popoverLayer.appendChild(pop);

  const rect = anchorEl.getBoundingClientRect();
  const popRect = pop.getBoundingClientRect();
  let left = rect.left;
  if (left + popRect.width > window.innerWidth - 12) {
    left = Math.max(12, window.innerWidth - popRect.width - 12);
  }
  const top = Math.min(window.innerHeight - popRect.height - 12, rect.bottom + 8);
  pop.style.left = `${left}px`;
  pop.style.top = `${Math.max(58, top)}px`;
  refreshIcons();
  return pop;
}

// ==================== PEN & HIGHLIGHTER TOOLS ====================

const PEN_SLOT_IDX = 0;
const HIGHLIGHTER_SLOT_IDX = 3;
const HIGHLIGHTER_SWATCHES = ['#eab308', '#4ade80', '#38bdf8', '#fb7185', '#fb923c', '#c084fc'];

function renderPenSlots() {
  const penBar = $('pen-color-bar');
  const hlBar = $('hl-color-bar');
  if (penBar && engine.penSlots[PEN_SLOT_IDX]) {
    penBar.style.background = engine.penSlots[PEN_SLOT_IDX].color;
  }
  if (hlBar && engine.penSlots[HIGHLIGHTER_SLOT_IDX]) {
    hlBar.style.background = engine.penSlots[HIGHLIGHTER_SLOT_IDX].color;
  }
}

function openPenPopover(anchorEl) {
  const slot = engine.penSlots[PEN_SLOT_IDX];
  if (slot.type === 'highlighter') slot.type = 'fountain';
  const penTypes = [
    ['fountain', 'Bút mực thanh đậm'],
    ['ballpoint', 'Bút bi nét đều'],
    ['calligraphy', 'Thư pháp vát 45°'],
    ['pencil', 'Bút chì']
  ];
  const lineStyles = [
    ['solid', 'Nét liền'],
    ['dashed', 'Đứt gạch'],
    ['dotted', 'Đứt chấm']
  ];
  const curStyle = slot.lineStyle || 'solid';
  const pop = openPopover(
    'pen_opts',
    anchorEl,
    `
      <div class="pop-title">Loại bút</div>
      <div class="pen-type-grid">
        ${penTypes.map(([id, label]) => `<button class="pen-type-btn ${slot.type === id ? 'active' : ''}" data-pt="${id}">${label}</button>`).join('')}
      </div>
      <div class="pop-title">Kiểu nét</div>
      <div class="line-style-row">
        ${lineStyles.map(([id, label]) => `
          <button class="ls-btn ${curStyle === id ? 'active' : ''}" data-ls="${id}">
            <span class="ls-sample ls-${id}"></span>
            <span>${label}</span>
          </button>
        `).join('')}
      </div>
      <div class="pop-title">Màu mực (18 màu &amp; tự chọn)</div>
      <div class="swatch-grid">
        ${PEN_SWATCHES.map((c) => `<button class="swatch-btn ${slot.color.toLowerCase() === c ? 'active' : ''}" data-col="${c}" style="background:${c};"></button>`).join('')}
      </div>
      <div class="range-row" style="margin-bottom:8px;">
        <span style="font-size:12px;color:var(--text-muted);">Màu tự do:</span>
        <input type="color" id="pen-custom-color" value="${slot.color}" style="width:42px;height:26px;border:none;background:none;cursor:pointer;" />
      </div>
      <div class="pop-title">Kích cỡ nét</div>
      <div class="range-row">
        <input type="range" id="pen-size-range" min="1" max="16" step="0.5" value="${Math.min(16, slot.size)}" />
        <span class="range-val" id="pen-size-val">${slot.size}px</span>
      </div>
    `
  );
  if (!pop) return;

  pop.querySelectorAll('[data-pt]').forEach((b) => {
    b.addEventListener('click', () => {
      slot.type = b.dataset.pt;
      persistPenSlots();
      renderPenSlots();
      pop.querySelectorAll('[data-pt]').forEach((el) => el.classList.toggle('active', el === b));
    });
  });
  pop.querySelectorAll('[data-ls]').forEach((b) => {
    b.addEventListener('click', () => {
      slot.lineStyle = b.dataset.ls;
      persistPenSlots();
      renderPenSlots();
      pop.querySelectorAll('[data-ls]').forEach((el) => el.classList.toggle('active', el === b));
    });
  });
  pop.querySelectorAll('[data-col]').forEach((b) => {
    b.addEventListener('click', () => {
      slot.color = b.dataset.col;
      persistPenSlots();
      renderPenSlots();
      pop.querySelectorAll('[data-col]').forEach((el) => el.classList.toggle('active', el === b));
      pop.querySelector('#pen-custom-color').value = slot.color;
    });
  });
  pop.querySelector('#pen-custom-color').addEventListener('input', (e) => {
    slot.color = e.target.value;
    persistPenSlots();
    renderPenSlots();
  });
  pop.querySelector('#pen-size-range').addEventListener('input', (e) => {
    slot.size = Number(e.target.value);
    pop.querySelector('#pen-size-val').textContent = `${slot.size}px`;
    persistPenSlots();
    renderPenSlots();
  });
}

function openHighlighterPopover(anchorEl) {
  const slot = engine.penSlots[HIGHLIGHTER_SLOT_IDX];
  slot.type = 'highlighter';
  const pop = openPopover(
    'hl_opts',
    anchorEl,
    `
      <div class="pop-title">Màu bút dạ quang (Highlight)</div>
      <div class="swatch-grid">
        ${HIGHLIGHTER_SWATCHES.map((c) => `<button class="swatch-btn ${slot.color.toLowerCase() === c ? 'active' : ''}" data-col="${c}" style="background:${c};"></button>`).join('')}
      </div>
      <div class="range-row" style="margin-bottom:8px;">
        <span style="font-size:12px;color:var(--text-muted);">Màu tự do:</span>
        <input type="color" id="hl-custom-color" value="${slot.color}" style="width:42px;height:26px;border:none;background:none;cursor:pointer;" />
      </div>
      <div class="pop-title">Độ dày nét dạ quang</div>
      <div class="range-row">
        <input type="range" id="hl-size-range" min="8" max="36" step="1" value="${Math.max(8, slot.size)}" />
        <span class="range-val" id="hl-size-val">${slot.size}px</span>
      </div>
    `
  );
  if (!pop) return;

  pop.querySelectorAll('[data-col]').forEach((b) => {
    b.addEventListener('click', () => {
      slot.color = b.dataset.col;
      persistPenSlots();
      renderPenSlots();
      pop.querySelectorAll('[data-col]').forEach((el) => el.classList.toggle('active', el === b));
      pop.querySelector('#hl-custom-color').value = slot.color;
    });
  });
  pop.querySelector('#hl-custom-color').addEventListener('input', (e) => {
    slot.color = e.target.value;
    persistPenSlots();
    renderPenSlots();
  });
  pop.querySelector('#hl-size-range').addEventListener('input', (e) => {
    slot.size = Number(e.target.value);
    pop.querySelector('#hl-size-val').textContent = `${slot.size}px`;
    persistPenSlots();
    renderPenSlots();
  });
}

// ==================== HEADER & SIDEBAR ====================

function syncToolButtons(tool) {
  document.querySelectorAll('.tool-mode').forEach((btn) => {
    if (btn.dataset.tool === 'pen') {
      btn.classList.toggle('active', tool === 'pen' && engine.activeSlot !== HIGHLIGHTER_SLOT_IDX);
    } else if (btn.dataset.tool === 'highlighter') {
      btn.classList.toggle('active', tool === 'pen' && engine.activeSlot === HIGHLIGHTER_SLOT_IDX);
    } else {
      btn.classList.toggle('active', btn.dataset.tool === tool);
    }
  });
  $('btn-shapes').classList.toggle('active', tool === 'shape');
  renderPenSlots();
  renderShapesDock();
}

function updateHeaderAndSidebar(withThumbs = true) {
  $('doc-title-text').textContent = engine.doc.title || 'Bài giảng mới';
  $('page-counter').textContent = `(${engine.pageIndex + 1}/${engine.doc.pages.length})`;
  if (withThumbs) renderSidebarPages();
}

function renderSidebarPages() {
  if ($('sidebar').classList.contains('collapsed')) return;
  const list = $('page-list');
  list.innerHTML = '';
  engine.doc.pages.forEach((pg, idx) => {
    const item = document.createElement('div');
    item.className = `page-thumb-item ${idx === engine.pageIndex ? 'active' : ''}`;
    const thumbHtml =
      pg.pdfKey && !pg.bgImage
        ? `<div class="page-thumb-placeholder">Trang ${idx + 1}</div>`
        : `<img src="${engine.getPageThumbnail(idx)}" alt="Trang ${idx + 1}" />`;
    item.innerHTML = `
      <span class="page-thumb-num">${idx + 1}</span>
      <div class="page-thumb-card">
        ${thumbHtml}
        <div class="page-thumb-actions">
          <button class="thumb-act-btn dup" title="Nhân bản trang"><i data-lucide="copy"></i></button>
          <button class="thumb-act-btn del" title="Xóa trang"><i data-lucide="trash-2"></i></button>
        </div>
      </div>
    `;
    item.addEventListener('click', (e) => {
      if (e.target.closest('.dup')) { engine.duplicatePage(idx); return; }
      if (e.target.closest('.del')) { engine.deletePage(idx); return; }
      engine.goToPage(idx);
    });
    list.appendChild(item);
  });
  refreshIcons();
}

// ==================== POPOVERS: MENU, PAPER, RULER, SHAPES, GRAPH, UTILS, SELECT, ERASER ====================

$('btn-menu').addEventListener('click', (e) => {
  const isDarkTheme = settings.theme === 'dark';
  const pop = openPopover(
    'main_menu',
    e.currentTarget,
    `
      <div class="pop-title">Bài giảng &amp; Tệp</div>
      <button class="menu-item" id="m-new-doc"><i data-lucide="file-plus-2"></i> Bài giảng mới <span class="kbd">Ctrl+N</span></button>
      <button class="menu-item" id="m-library"><i data-lucide="folder-open"></i> Mở bài giảng (Thư viện)</button>
      <button class="menu-item" id="m-save"><i data-lucide="save"></i> Lưu &amp; Xuất (.pdf / .png / .mathink) <span class="kbd">Ctrl+S</span></button>
      <button class="menu-item" id="m-open-file"><i data-lucide="file-up"></i> Mở tệp .mathink từ máy</button>
      <button class="menu-item" id="m-paste"><i data-lucide="clipboard-paste"></i> Dán ảnh từ Clipboard <span class="kbd">Ctrl+V</span></button>
      <div class="menu-divider"></div>
      <div class="pop-title">Đề bài &amp; Tài liệu</div>
      <button class="menu-item" id="m-pdf-bg"><i data-lucide="file-text"></i> Mở PDF viết trực tiếp (nguyên trang)</button>
      <button class="menu-item" id="m-pdf-crop"><i data-lucide="scissors"></i> Cắt từng câu từ PDF</button>
      <button class="menu-item" id="m-split-doc"><i data-lucide="file-spreadsheet"></i> Tách câu đề bài &amp; Chừa chỗ chữa</button>
      <button class="menu-item" id="m-import-doc"><i data-lucide="file-input"></i> Nhập đề bài (PDF / Word / TXT / Ảnh)</button>
      <div class="menu-divider"></div>
      <button class="menu-item" id="m-theme"><i data-lucide="${isDarkTheme ? 'sun' : 'moon'}"></i> Giao diện: ${isDarkTheme ? 'Đang tối (Chuyển sáng)' : 'Đang sáng (Chuyển tối)'}</button>
      <button class="menu-item" id="m-settings"><i data-lucide="settings"></i> Cài đặt bút &amp; Bảng vẽ</button>
      <button class="menu-item" id="m-check-update"><i data-lucide="refresh-cw"></i> Kiểm tra cập nhật <span class="kbd">v${APP_VERSION}</span></button>
      <button class="menu-item danger" id="m-clear-page"><i data-lucide="trash-2"></i> Xóa sạch trang hiện tại</button>
    `
  );
  if (!pop) return;
  pop.querySelector('#m-new-doc').addEventListener('click', () => { closePopover(); createNewDocument(); });
  pop.querySelector('#m-library').addEventListener('click', () => { closePopover(); openLibraryModal(); });
  pop.querySelector('#m-save').addEventListener('click', () => { closePopover(); openSaveExportModal(); });
  pop.querySelector('#m-open-file').addEventListener('click', () => { closePopover(); $('input-open-mathink').click(); });
  pop.querySelector('#m-paste').addEventListener('click', () => { closePopover(); pasteFromClipboard(); });
  pop.querySelector('#m-pdf-bg').addEventListener('click', () => { closePopover(); $('input-pdf-bg').click(); });
  pop.querySelector('#m-pdf-crop').addEventListener('click', () => { closePopover(); pdfCropper.open(); });
  pop.querySelector('#m-split-doc').addEventListener('click', () => { closePopover(); $('input-split-doc').click(); });
  pop.querySelector('#m-import-doc').addEventListener('click', () => { closePopover(); $('input-import-doc').click(); });
  pop.querySelector('#m-theme').addEventListener('click', () => { closePopover(); toggleTheme(); });
  pop.querySelector('#m-settings').addEventListener('click', () => { closePopover(); openSettingsModal(); });
  pop.querySelector('#m-check-update').addEventListener('click', () => { closePopover(); checkForUpdates(true, true); });
  pop.querySelector('#m-clear-page').addEventListener('click', () => {
    closePopover();
    engine.clearCurrentPage();
    showToast('Đã xóa sạch trang hiện tại');
  });
});

$('btn-paper').addEventListener('click', (e) => {
  const pop = openPopover(
    'paper',
    e.currentTarget,
    `
      <div class="pop-title">Mẫu giấy &amp; Bảng phấn (12 mẫu)</div>
      <div class="paper-grid">
        ${PAPER_TEMPLATES.map((tpl) => `
          <button class="paper-opt ${engine.doc.paperType === tpl.id ? 'active' : ''}" data-paper="${tpl.id}">
            <span class="paper-preview ${tpl.id}"></span>
            <span>${tpl.label}</span>
          </button>
        `).join('')}
      </div>
      <label class="check-row">
        <input type="checkbox" id="paper-margin" ${engine.doc.showMarginTitle ? 'checked' : ''} />
        Hiện lề đỏ &amp; khung TITLE
      </label>
    `,
    'paper-popover'
  );
  if (!pop) return;
  pop.querySelectorAll('[data-paper]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = btn.dataset.paper;
      const tpl = PAPER_TEMPLATES.find((t) => t.id === p);
      engine.doc.paperType = p;
      // Auto-switch ink to white chalk when selecting dark boards
      if (tpl?.isDark && engine.activePen.color === '#0f172a') {
        engine.activePen.color = '#ffffff';
        persistPenSlots();
        renderPenSlots();
      }
      engine.renderPaper();
      scheduleSidebarRefresh();
      scheduleAutoSave();
      closePopover();
    });
  });
  pop.querySelector('#paper-margin').addEventListener('change', (ev) => {
    engine.doc.showMarginTitle = ev.target.checked;
    settings.showMarginTitle = ev.target.checked;
    saveSettings(settings);
    engine.renderPaper();
    scheduleSidebarRefresh();
  });
});

$('btn-ruler').addEventListener('click', (e) => {
  const pop = openPopover(
    'ruler',
    e.currentTarget,
    `
      <div class="pop-title">Bộ dụng cụ Hình học (R)</div>
      <button class="menu-item ${geoToolkit.ruler.active ? 'active' : ''}" id="geo-ruler"><i data-lucide="ruler"></i> Thước thẳng (bám nét cm/mm)</button>
      <button class="menu-item ${geoToolkit.protractor.active ? 'active' : ''}" id="geo-pro"><i data-lucide="compass"></i> Thước đo độ 180°</button>
      <button class="menu-item ${geoToolkit.compass.active ? 'active' : ''}" id="geo-comp"><i data-lucide="circle-dot"></i> Compa (vẽ đường tròn tâm O)</button>
    `
  );
  if (!pop) return;
  pop.querySelector('#geo-ruler').addEventListener('click', () => { geoToolkit.toggleRuler(); closePopover(); });
  pop.querySelector('#geo-pro').addEventListener('click', () => { geoToolkit.toggleProtractor(); closePopover(); });
  pop.querySelector('#geo-comp').addEventListener('click', () => { geoToolkit.toggleCompass(); closePopover(); });
});

let currentShapeTab = 'math3d';
const DOCK_SHAPE_TABS = [
  { id: 'math3d', label: '3D' },
  { id: 'math2d', label: '2D' },
  { id: 'physics', label: 'Lý' },
  { id: 'vectors', label: 'Lực' }
];

function renderShapesDock() {
  const dock = $('shapes-dock');
  if (!dock || dock.classList.contains('hidden')) return;
  const items = SHAPE_CATALOG[currentShapeTab] || [];
  dock.innerHTML = `
    <div class="shapes-dock-head">
      <span>Hình mẫu 2D / 3D</span>
      <button class="mini-btn" id="shapes-dock-close" title="Đóng bảng hình mẫu (S)">✕</button>
    </div>
    <div class="shapes-dock-tabs">
      ${DOCK_SHAPE_TABS.map((t) => `<button class="shapes-dock-tab ${currentShapeTab === t.id ? 'active' : ''}" data-dtab="${t.id}">${t.label}</button>`).join('')}
    </div>
    <div class="shapes-dock-body">
      <div class="shapes-dock-grid">
        ${items.map((it) => `
          <button class="shape-btn ${engine.tool === 'shape' && engine.activeShapeId === it.id ? 'active' : ''}" data-shape="${it.id}">
            ${getShapeIconSvg(it.id)}
            <span>${it.label}</span>
          </button>
        `).join('')}
      </div>
    </div>
    <div class="shapes-dock-tip">Chọn hình rồi kéo thả lên bảng</div>
  `;
  dock.querySelector('#shapes-dock-close').addEventListener('click', () => toggleShapesDock(false));
  dock.querySelectorAll('[data-dtab]').forEach((b) => {
    b.addEventListener('click', () => {
      currentShapeTab = b.dataset.dtab;
      renderShapesDock();
    });
  });
  dock.querySelectorAll('[data-shape]').forEach((b) => {
    b.addEventListener('click', () => {
      engine.activeShapeId = b.dataset.shape;
      engine.setTool('shape');
      syncToolButtons('shape');
      renderShapesDock();
      showToast('Kéo thả trên bảng để vẽ hình mẫu');
    });
  });
}

function toggleShapesDock(forceState) {
  const dock = $('shapes-dock');
  const shouldOpen = typeof forceState === 'boolean' ? forceState : dock.classList.contains('hidden');
  dock.classList.toggle('hidden', !shouldOpen);
  $('btn-shapes').classList.toggle('active-soft', shouldOpen);
  if (shouldOpen) {
    closePopover();
    renderShapesDock();
  }
  setTimeout(() => engine.fitWidth(), 30);
}

$('btn-shapes').addEventListener('click', () => toggleShapesDock());

$('btn-graph').addEventListener('click', (e) => {
  const pop = openPopover(
    'graph',
    e.currentTarget,
    `
      <div class="pop-title">Đồ thị &amp; Khảo sát hàm số (G)</div>
      <button class="menu-item" id="gr-oxy"><i data-lucide="line-chart"></i> Đồ thị hàm số &amp; Giải tích Oxy</button>
      <button class="menu-item" id="gr-bbt"><i data-lucide="table-2"></i> Vẽ Bảng biến thiên (BBT chuẩn SGK)</button>
    `
  );
  if (!pop) return;
  pop.querySelector('#gr-oxy').addEventListener('click', () => {
    closePopover();
    openGraphModal({ modalRoot, onInsert: (url, w, h) => engine.insertImage(url, w, h) });
  });
  pop.querySelector('#gr-bbt').addEventListener('click', () => {
    closePopover();
    openBBTModal({ modalRoot, onInsert: (url, w, h) => engine.insertImage(url, w, h) });
  });
});

$('btn-calc').addEventListener('click', (e) => {
  const pop = openPopover(
    'calc_dl',
    e.currentTarget,
    `
      <div class="pop-title">Máy tính Casio fx-580VN X</div>
      <div style="font-size:12.5px;color:var(--text-muted);line-height:1.45;margin:4px 4px 10px;">
        Tải bộ cài <strong>ClassWiz Emulator fx-580VN X</strong> (.zip) về máy tính Windows để dùng trực tiếp song song với bảng MathInk.
      </div>
      <a class="btn btn-primary" id="btn-dl-fx580" href="/downloads/ClassWiz-Emulator-Subscription-for-fx-580VN-X-Ver-2-00.zip" download="ClassWiz-Emulator-Subscription-for-fx-580VN-X-Ver-2-00.zip" style="width:100%;text-decoration:none;margin-bottom:8px;">
        <i data-lucide="download"></i> Tải fx-580VN X (.zip)
      </a>
      <div style="font-size:11.5px;color:var(--text-faint);padding:0 4px;">
        Mẹo: Sau khi mở máy tính, bấm chụp màn hình rồi <strong>Ctrl+V</strong> để dán kết quả thẳng lên bảng.
      </div>
    `
  );
  pop?.querySelector('#btn-dl-fx580')?.addEventListener('click', () => {
    showToast('Đang tải Casio fx-580VN X (.zip)...');
    closePopover();
  });
});

$('btn-split-screen').addEventListener('click', () => {
  closePopover();
  splitPdf.toggle();
});

$('btn-utils').addEventListener('click', (e) => {
  const pop = openPopover(
    'utils',
    e.currentTarget,
    `
      <div class="pop-title">Tiện ích giảng dạy</div>
      <button class="menu-item ${splitPdf.isOpen() ? 'active' : ''}" id="u-split-screen"><i data-lucide="columns-2"></i> Chia đôi màn hình (PDF | Bảng)</button>
      <button class="menu-item" id="u-katex"><i data-lucide="sigma"></i> Chèn chữ &amp; Công thức Toán (KaTeX)</button>
      <button class="menu-item" id="u-pdf-bg"><i data-lucide="file-text"></i> Mở PDF viết trực tiếp (nguyên trang)</button>
      <button class="menu-item" id="u-pdf-crop"><i data-lucide="scissors"></i> Cắt từng câu từ PDF</button>
      <button class="menu-item" id="u-split"><i data-lucide="file-spreadsheet"></i> Tách câu đề bài &amp; Chừa chỗ chữa</button>
      <button class="menu-item" id="u-import"><i data-lucide="file-up"></i> Nhập đề bài (PDF / Word / TXT / Ảnh)</button>
      <div class="menu-divider"></div>
      <button class="menu-item" id="u-curtain"><i data-lucide="panel-bottom"></i> Rèm che đáp án</button>
      <button class="menu-item" id="u-timer"><i data-lucide="timer"></i> Đồng hồ đếm ngược</button>
      <button class="menu-item" id="u-web"><i data-lucide="globe"></i> Khung Web nổi (Desmos, GeoGebra...)</button>
      <button class="menu-item" id="u-rec"><i data-lucide="video"></i> Ghi hình bài giảng (Video + Mic)</button>
    `
  );
  if (!pop) return;
  pop.querySelector('#u-split-screen').addEventListener('click', () => { closePopover(); splitPdf.toggle(); });
  pop.querySelector('#u-katex').addEventListener('click', () => {
    closePopover();
    openFormulaModal({ modalRoot, onInsert: (url, w, h) => engine.insertImage(url, w, h) });
  });
  pop.querySelector('#u-pdf-bg').addEventListener('click', () => { closePopover(); $('input-pdf-bg').click(); });
  pop.querySelector('#u-pdf-crop').addEventListener('click', () => { closePopover(); pdfCropper.open(); });
  pop.querySelector('#u-split').addEventListener('click', () => { closePopover(); $('input-split-doc').click(); });
  pop.querySelector('#u-import').addEventListener('click', () => { closePopover(); $('input-import-doc').click(); });
  pop.querySelector('#u-curtain').addEventListener('click', () => { closePopover(); answerCurtain.toggle(); });
  pop.querySelector('#u-timer').addEventListener('click', () => { closePopover(); countdownTimer.toggle(); });
  pop.querySelector('#u-web').addEventListener('click', () => { closePopover(); floatingWeb.toggle(); });
  pop.querySelector('#u-rec').addEventListener('click', () => { closePopover(); lectureRecorder.toggle(engine.doc.title); });
});

// ==================== INTERACTION MODE BUTTONS ====================

$('btn-tool-pen').addEventListener('click', (e) => {
  const already = engine.tool === 'pen' && engine.activeSlot === PEN_SLOT_IDX;
  engine.activeSlot = PEN_SLOT_IDX;
  engine.setTool('pen');
  syncToolButtons('pen');
  if (!already) { closePopover(); return; }
  openPenPopover(e.currentTarget);
});

$('btn-tool-highlighter').addEventListener('click', (e) => {
  const already = engine.tool === 'pen' && engine.activeSlot === HIGHLIGHTER_SLOT_IDX;
  engine.activeSlot = HIGHLIGHTER_SLOT_IDX;
  engine.penSlots[HIGHLIGHTER_SLOT_IDX].type = 'highlighter';
  engine.setTool('pen');
  syncToolButtons('pen');
  if (!already) { closePopover(); return; }
  openHighlighterPopover(e.currentTarget);
});

$('btn-tool-hand').addEventListener('click', () => {
  closePopover();
  engine.setTool('hand');
  syncToolButtons('hand');
});

$('btn-tool-laser').addEventListener('click', () => {
  closePopover();
  engine.setTool('laser');
  syncToolButtons('laser');
});

function openTapePopover(anchorEl) {
  const tapeColors = [
    ['#fde047', 'Vàng'],
    ['#bae6fd', 'Xanh dương'],
    ['#cbd5e1', 'Xám']
  ];
  const pop = openPopover(
    'tape_opts',
    anchorEl,
    `
      <div class="pop-title">Băng keo che đáp án (T)</div>
      <div style="font-size:12px;color:var(--text-muted);padding:0 4px 6px;">Kéo trên bảng để tạo băng keo che đáp án; bấm vào băng keo để mở/che.</div>
      <div class="pop-title">Màu băng keo</div>
      <div class="tape-swatch-row">
        ${tapeColors.map(([c, label]) => `
          <button class="tape-swatch ${engine.tapeColor === c ? 'active' : ''}" data-tc="${c}" title="${label}" style="background:${c};"></button>
        `).join('')}
      </div>
      <div class="menu-divider"></div>
      <button class="menu-item" id="tape-reveal-all"><i data-lucide="eye"></i> Mở tất cả trên trang</button>
      <button class="menu-item" id="tape-hide-all"><i data-lucide="eye-off"></i> Che tất cả trên trang</button>
    `
  );
  if (!pop) return;
  pop.querySelectorAll('[data-tc]').forEach((b) => {
    b.addEventListener('click', () => {
      engine.setTapeColor(b.dataset.tc);
      pop.querySelectorAll('[data-tc]').forEach((el) => el.classList.toggle('active', el === b));
      closePopover();
    });
  });
  pop.querySelector('#tape-reveal-all').addEventListener('click', () => {
    engine.revealAllTapes(true);
    closePopover();
  });
  pop.querySelector('#tape-hide-all').addEventListener('click', () => {
    engine.revealAllTapes(false);
    closePopover();
  });
}

$('btn-tool-tape').addEventListener('click', (e) => {
  const already = engine.tool === 'tape';
  engine.setTool('tape');
  syncToolButtons('tape');
  if (!already) { closePopover(); return; }
  openTapePopover(e.currentTarget);
});

$('btn-tool-select').addEventListener('click', (e) => {
  const already = engine.tool === 'select';
  engine.setTool('select');
  syncToolButtons('select');
  if (!already) { closePopover(); return; }
  const pop = openPopover(
    'select_opts',
    e.currentTarget,
    `
      <div class="pop-title">Chế độ Chọn vùng &amp; Giãn dòng (L)</div>
      <button class="menu-item ${engine.selectSubMode === 'rect' ? 'active' : ''}" data-sm="rect"><i data-lucide="box-select"></i> Chọn hình chữ nhật</button>
      <button class="menu-item ${engine.selectSubMode === 'lasso' ? 'active' : ''}" data-sm="lasso"><i data-lucide="lasso"></i> Khoanh tự do (Lasso)</button>
      <div class="menu-divider"></div>
      <button class="menu-item ${engine.selectSubMode === 'spacer1' ? 'active' : ''}" data-sm="spacer1"><i data-lucide="move-vertical"></i> Giãn khoảng trống (1 trang)</button>
      <button class="menu-item ${engine.selectSubMode === 'spacer2' ? 'active' : ''}" data-sm="spacer2"><i data-lucide="unfold-vertical"></i> Giãn khoảng trống (2 trang)</button>
    `
  );
  pop?.querySelectorAll('[data-sm]').forEach((b) => {
    b.addEventListener('click', () => {
      engine.selectSubMode = b.dataset.sm;
      closePopover();
      showToast(`Chế độ: ${b.textContent.trim()}`);
    });
  });
});

$('btn-tool-eraser').addEventListener('click', (e) => {
  const already = engine.tool === 'eraser';
  engine.setTool('eraser');
  syncToolButtons('eraser');
  if (!already) { closePopover(); return; }
  const pop = openPopover(
    'eraser_opts',
    e.currentTarget,
    `
      <div class="pop-title">Kiểu tẩy (E)</div>
      <button class="menu-item ${engine.eraserMode === 'partial' ? 'active' : ''}" data-em="partial"><i data-lucide="eraser"></i> Tẩy từng phần (Mịn)</button>
      <button class="menu-item ${engine.eraserMode === 'stroke' ? 'active' : ''}" data-em="stroke"><i data-lucide="zap"></i> Tẩy nguyên nét</button>
      <div class="menu-divider"></div>
      <div class="pop-title">Cỡ đầu tẩy</div>
      <div style="display:flex;gap:6px;">
        <button class="btn btn-sm ${engine.eraserSize === 'small' ? 'btn-primary' : ''}" data-es="small" style="flex:1;">Nhỏ</button>
        <button class="btn btn-sm ${engine.eraserSize === 'medium' ? 'btn-primary' : ''}" data-es="medium" style="flex:1;">Vừa</button>
        <button class="btn btn-sm ${engine.eraserSize === 'large' ? 'btn-primary' : ''}" data-es="large" style="flex:1;">Lớn</button>
      </div>
    `
  );
  pop?.querySelectorAll('[data-em]').forEach((b) => {
    b.addEventListener('click', () => { engine.eraserMode = b.dataset.em; closePopover(); });
  });
  pop?.querySelectorAll('[data-es]').forEach((b) => {
    b.addEventListener('click', () => { engine.eraserSize = b.dataset.es; closePopover(); });
  });
});

// ==================== MODALS: SAVE/EXPORT, LIBRARY, SETTINGS, FREE ACCOUNT ====================

function closeModal() {
  modalRoot.classList.add('hidden');
  modalRoot.innerHTML = '';
}

function openSaveExportModal() {
  const subjects = loadSubjects();
  modalRoot.classList.remove('hidden');
  modalRoot.innerHTML = `
    <div class="modal-card">
      <div class="modal-header">
        <h2>Lưu &amp; Xuất bài giảng</h2>
        <button class="mini-btn" id="sv-close">✕</button>
      </div>
      <div class="modal-body">
        <div class="field">
          <label>Tên bài giảng</label>
          <input class="input" id="sv-title" value="${(engine.doc.title || '').replace(/"/g, '&quot;')}" />
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <div class="field">
            <label>Môn học</label>
            <select class="select" id="sv-subject">
              ${subjects.map((s) => `<option value="${s}" ${s === engine.doc.subject ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label>Thư mục / Lớp (tùy chọn)</label>
            <input class="input" id="sv-folder" value="${(engine.doc.folder || '').replace(/"/g, '&quot;')}" placeholder="vd: Toán 12 - Chương 1" />
          </div>
        </div>
        <div style="display:flex;gap:8px;margin-bottom:16px;">
          <button class="btn btn-primary" id="sv-save-lib" style="flex:1;">Lưu vào Thư viện (Offline)</button>
        </div>
        <div class="pop-title" style="padding-left:0;">Xuất tệp về thiết bị</div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;">
          <button class="btn" id="sv-pdf">📄 PDF cả bài</button>
          <button class="btn" id="sv-png">🖼️ Ảnh trang (.png)</button>
          <button class="btn" id="sv-json">💾 Dự án (.mathink)</button>
        </div>
      </div>
    </div>
  `;

  const syncMeta = () => {
    engine.doc.title = modalRoot.querySelector('#sv-title').value.trim() || 'Bài giảng mới';
    engine.doc.subject = modalRoot.querySelector('#sv-subject').value;
    engine.doc.folder = modalRoot.querySelector('#sv-folder').value.trim();
    updateHeaderAndSidebar(false);
  };

  modalRoot.querySelector('#sv-close').addEventListener('click', closeModal);
  modalRoot.querySelector('#sv-save-lib').addEventListener('click', async () => {
    syncMeta();
    const saved = await saveLecture(engine.serializeDocument());
    engine.doc.id = saved.id;
    showToast(`Đã lưu "${saved.title}" vào Thư viện!`);
    closeModal();
  });
  modalRoot.querySelector('#sv-pdf').addEventListener('click', () => {
    syncMeta();
    engine.exportFullPDF(engine.doc.title);
    showToast('Đang tải file PDF...');
  });
  modalRoot.querySelector('#sv-png').addEventListener('click', () => {
    syncMeta();
    engine.exportCurrentPagePNG(engine.doc.title);
    showToast('Đã xuất ảnh PNG trang hiện tại');
  });
  modalRoot.querySelector('#sv-json').addEventListener('click', () => {
    syncMeta();
    const blob = new Blob([JSON.stringify(engine.serializeDocument(true), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${engine.doc.title}.mathink`;
    a.click();
    showToast('Đã tải tệp dự án .mathink');
  });
}

async function openLibraryModal() {
  let activeSubj = 'Tất cả';
  let query = '';
  let items = await listLectures();

  modalRoot.classList.remove('hidden');
  const render = () => {
    const subjects = ['Tất cả', ...loadSubjects()];
    const filtered = items.filter((it) => {
      if (activeSubj !== 'Tất cả' && it.subject !== activeSubj) return false;
      if (query) {
        const hay = `${it.title} ${it.subject} ${it.folder || ''}`.toLowerCase();
        if (!hay.includes(query.toLowerCase())) return false;
      }
      return true;
    });

    modalRoot.innerHTML = `
      <div class="modal-card wide">
        <div class="modal-header">
          <h2>Thư viện bài giảng</h2>
          <div style="display:flex;gap:6px;">
            <button class="btn btn-sm" id="lib-open-file">Mở tệp .mathink</button>
            <button class="mini-btn" id="lib-close">✕</button>
          </div>
        </div>
        <div class="modal-body">
          <div class="lib-layout">
            <div>
              <div class="pop-title">Môn học</div>
              <div id="lib-subjs" style="display:flex;flex-direction:column;gap:4px;">
                ${subjects.map((s) => `<button class="menu-item ${activeSubj === s ? 'active' : ''}" data-subj="${s}">${s}</button>`).join('')}
              </div>
              <button class="btn btn-sm" id="lib-add-subj" style="width:100%;margin-top:8px;">+ Thêm môn mới</button>
            </div>
            <div>
              <div class="field">
                <input class="input" id="lib-search" placeholder="Tìm theo tên bài giảng, môn học, thư mục..." value="${query.replace(/"/g, '&quot;')}" />
              </div>
              ${
                filtered.length
                  ? `<div class="lib-grid">
                      ${filtered.map((it) => `
                        <div class="lib-card">
                          <div class="lib-thumb">${it.thumbnail ? `<img src="${it.thumbnail}" alt="" />` : '<span>📄</span>'}</div>
                          <div class="lib-meta">
                            <div class="lib-title" title="${it.title}">${it.title}</div>
                            <div class="lib-sub">${it.subject}${it.folder ? ` · ${it.folder}` : ''} · ${it.pages?.length || 1} trang</div>
                            <div class="lib-acts">
                              <button class="btn btn-primary btn-sm" data-open="${it.id}">Mở</button>
                              <button class="btn btn-sm" data-ren="${it.id}">Đổi tên</button>
                              <button class="btn btn-sm btn-danger" data-del="${it.id}">Xóa</button>
                            </div>
                          </div>
                        </div>
                      `).join('')}
                    </div>`
                  : `<div style="padding:36px;text-align:center;color:var(--text-faint);">Chưa có bài giảng nào trong mục này. Bấm <strong>Ctrl+S</strong> để lưu bài giảng hiện tại.</div>`
              }
            </div>
          </div>
        </div>
      </div>
    `;

    modalRoot.querySelector('#lib-close').addEventListener('click', closeModal);
    modalRoot.querySelector('#lib-open-file').addEventListener('click', () => { closeModal(); $('input-open-mathink').click(); });
    modalRoot.querySelector('#lib-search').addEventListener('input', (e) => { query = e.target.value; render(); });
    modalRoot.querySelectorAll('[data-subj]').forEach((b) => {
      b.addEventListener('click', () => { activeSubj = b.dataset.subj; render(); });
    });
    modalRoot.querySelector('#lib-add-subj').addEventListener('click', () => {
      const name = prompt('Nhập tên môn học mới:');
      if (name && name.trim()) { addSubject(name); render(); }
    });
    modalRoot.querySelectorAll('[data-open]').forEach((b) => {
      b.addEventListener('click', async () => {
        const doc = await getLecture(b.dataset.open);
        if (doc) { engine.loadDocument(doc); closeModal(); }
      });
    });
    modalRoot.querySelectorAll('[data-ren]').forEach((b) => {
      b.addEventListener('click', async () => {
        const doc = await getLecture(b.dataset.ren);
        if (!doc) return;
        const next = prompt('Tên bài giảng mới:', doc.title);
        if (next && next.trim()) {
          doc.title = next.trim();
          await saveLecture(doc);
          items = await listLectures();
          render();
        }
      });
    });
    modalRoot.querySelectorAll('[data-del]').forEach((b) => {
      b.addEventListener('click', async () => {
        await deleteLecture(b.dataset.del);
        items = await listLectures();
        render();
        showToast('Đã xóa bài giảng');
      });
    });
  };
  render();
}

function openSettingsModal() {
  modalRoot.classList.remove('hidden');
  modalRoot.innerHTML = `
    <div class="modal-card">
      <div class="modal-header">
        <h2>Cài đặt Bút &amp; Bảng vẽ</h2>
        <button class="mini-btn" id="st-close">✕</button>
      </div>
      <div class="modal-body">
        <div class="pop-title" style="padding-left:0;">Lưu bài &amp; Trải nghiệm giấy</div>
        <label class="check-row"><input type="checkbox" id="st-autosave" ${settings.autoSave ? 'checked' : ''} /> Tự động lưu bài viết dở trên trình duyệt</label>
        <label class="check-row"><input type="checkbox" id="st-margin" ${settings.showMarginTitle ? 'checked' : ''} /> Hiện khung TITLE &amp; lề đỏ trên trang vở</label>
        <label class="check-row"><input type="checkbox" id="st-autoreturn" ${settings.autoReturnPen ? 'checked' : ''} /> Tự quay về Bút viết sau khi vẽ hình mẫu</label>
        <label class="check-row"><input type="checkbox" id="st-snap" ${settings.holdToSnap ? 'checked' : ''} /> Hold-to-Snap (vẽ giữ 0.4s tự nắn thẳng / tròn / chữ nhật)</label>

        <div class="menu-divider" style="margin:12px 0;"></div>
        <div class="pop-title" style="padding-left:0;">Bảng vẽ điện tử &amp; Bút cảm ứng</div>
        <label class="check-row"><input type="checkbox" id="st-penonly" ${settings.penOnly ? 'checked' : ''} /> Chế độ Pen Only (chỉ nhận bút cảm ứng, chống tì tay)</label>
        <label class="check-row"><input type="checkbox" id="st-erasetip" ${settings.eraserTip ? 'checked' : ''} /> Lật đuôi bút cảm ứng để tẩy (Eraser Tip)</label>
        <div class="field" style="margin-top:8px;">
          <label>Độ nhạy lực nhấn bút</label>
          <select class="select" id="st-pressure">
            <option value="light" ${settings.pressureSensitivity === 'light' ? 'selected' : ''}>Nhẹ tay</option>
            <option value="balanced" ${settings.pressureSensitivity === 'balanced' ? 'selected' : ''}>Cân bằng (Khuyên dùng)</option>
            <option value="heavy" ${settings.pressureSensitivity === 'heavy' ? 'selected' : ''}>Nặng tay</option>
          </select>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-primary" id="st-done">Lưu cài đặt</button>
      </div>
    </div>
  `;

  const applyAndClose = () => {
    settings.autoSave = modalRoot.querySelector('#st-autosave').checked;
    settings.showMarginTitle = modalRoot.querySelector('#st-margin').checked;
    settings.autoReturnPen = modalRoot.querySelector('#st-autoreturn').checked;
    settings.holdToSnap = modalRoot.querySelector('#st-snap').checked;
    settings.penOnly = modalRoot.querySelector('#st-penonly').checked;
    settings.eraserTip = modalRoot.querySelector('#st-erasetip').checked;
    settings.pressureSensitivity = modalRoot.querySelector('#st-pressure').value;
    saveSettings(settings);
    applySettings();
    closeModal();
    showToast('Đã cập nhật cài đặt');
  };
  modalRoot.querySelector('#st-close').addEventListener('click', closeModal);
  modalRoot.querySelector('#st-done').addEventListener('click', applyAndClose);
}

function updateAccountChip() {
  const u = getCurrentUser();
  const chip = $('btn-account');
  const label = $('account-label');
  if (u) {
    chip.classList.add('signed-in');
    label.textContent = u.fullName;
  } else {
    chip.classList.remove('signed-in');
    label.textContent = 'Đăng nhập';
  }
}

function openAccountModal() {
  const user = getCurrentUser();
  modalRoot.classList.remove('hidden');

  if (user) {
    modalRoot.innerHTML = `
      <div class="modal-card">
        <div class="modal-header">
          <h2>Tài khoản MathInk miễn phí</h2>
          <button class="mini-btn" id="ac-close">✕</button>
        </div>
        <div class="modal-body">
          <div style="padding:14px;border-radius:12px;background:var(--bg-subtle);margin-bottom:14px;">
            <div style="font-size:16px;font-weight:700;">${user.fullName}</div>
            <div style="color:var(--text-muted);font-size:13px;margin-top:2px;">${user.email}</div>
            <div style="margin-top:8px;display:inline-block;padding:3px 10px;border-radius:999px;background:var(--accent-soft);color:var(--accent);font-size:12px;font-weight:700;">
              ${user.role === 'teacher' ? 'Giáo viên' : 'Học sinh'} · Miễn phí trọn đời
            </div>
          </div>
          <p style="font-size:13px;color:var(--text-muted);line-height:1.5;margin:0 0 12px;">
            Bài giảng của bạn được lưu tách biệt theo tài khoản trên trình duyệt này và luôn xuất được ra <strong>.pdf</strong>, <strong>.png</strong>, <strong>.mathink</strong> không giới hạn.
          </p>
        </div>
        <div class="modal-footer">
          <button class="btn" id="ac-lib">Mở Thư viện của tôi</button>
          <button class="btn btn-danger" id="ac-logout">Đăng xuất</button>
        </div>
      </div>
    `;
    modalRoot.querySelector('#ac-close').addEventListener('click', closeModal);
    modalRoot.querySelector('#ac-lib').addEventListener('click', () => { closeModal(); openLibraryModal(); });
    modalRoot.querySelector('#ac-logout').addEventListener('click', () => {
      logoutUser();
      updateAccountChip();
      closeModal();
      showToast('Đã đăng xuất — chuyển sang chế độ viết tự do');
    });
    return;
  }

  let tab = 'login';
  const renderAuth = (errMsg = '') => {
    modalRoot.innerHTML = `
      <div class="modal-card">
        <div class="modal-header">
          <h2>Đăng nhập / Đăng ký miễn phí</h2>
          <button class="mini-btn" id="ac-close">✕</button>
        </div>
        <div class="modal-body">
          <p style="font-size:12.5px;color:var(--text-muted);margin:0 0 12px;">
            MathInk hoàn toàn miễn phí cho giáo viên &amp; học sinh — không cần mã kích hoạt. Đăng nhập giúp quản lý Thư viện bài giảng riêng.
          </p>
          <div class="tab-strip">
            <button class="tab-btn ${tab === 'login' ? 'active' : ''}" data-atab="login">Đăng nhập</button>
            <button class="tab-btn ${tab === 'register' ? 'active' : ''}" data-atab="register">Tạo tài khoản mới</button>
          </div>
          ${errMsg ? `<div style="padding:8px 10px;border-radius:8px;background:var(--danger-soft);color:var(--danger);font-size:12.5px;font-weight:600;margin-bottom:10px;">${errMsg}</div>` : ''}
          ${
            tab === 'register'
              ? `<div class="field"><label>Họ và tên</label><input class="input" id="ac-name" placeholder="vd: Cô Nguyễn Lan / Minh Khanh" /></div>
                 <div class="field"><label>Vai trò</label>
                   <select class="select" id="ac-role">
                     <option value="teacher">Giáo viên</option>
                     <option value="student">Học sinh / Sinh viên</option>
                   </select>
                 </div>`
              : ''
          }
          <div class="field"><label>Email</label><input class="input" type="email" id="ac-email" placeholder="name@example.com" /></div>
          <div class="field"><label>Mật khẩu (tối thiểu 6 ký tự)</label><input class="input" type="password" id="ac-pass" placeholder="••••••" /></div>
        </div>
        <div class="modal-footer">
          <button class="btn" id="ac-skip">Tiếp tục viết không cần đăng nhập</button>
          <button class="btn btn-primary" id="ac-submit">${tab === 'login' ? 'Đăng nhập' : 'Đăng ký miễn phí'}</button>
        </div>
      </div>
    `;
    modalRoot.querySelector('#ac-close').addEventListener('click', closeModal);
    modalRoot.querySelector('#ac-skip').addEventListener('click', closeModal);
    modalRoot.querySelectorAll('[data-atab]').forEach((b) => {
      b.addEventListener('click', () => { tab = b.dataset.atab; renderAuth(); });
    });
    modalRoot.querySelector('#ac-submit').addEventListener('click', async () => {
      const email = modalRoot.querySelector('#ac-email').value;
      const password = modalRoot.querySelector('#ac-pass').value;
      try {
        if (tab === 'login') {
          await loginUser({ email, password });
        } else {
          const fullName = modalRoot.querySelector('#ac-name').value;
          const role = modalRoot.querySelector('#ac-role').value;
          await registerUser({ fullName, email, password, role });
        }
        updateAccountChip();
        closeModal();
        showToast('Đăng nhập thành công!');
      } catch (err) {
        renderAuth(err.message);
      }
    });
  };
  renderAuth();
}

// ==================== WIRE REMAINING CONTROLS ====================

$('btn-save').addEventListener('click', () => { closePopover(); openSaveExportModal(); });
$('btn-doc-title').addEventListener('click', () => { closePopover(); openSaveExportModal(); });
$('page-counter').addEventListener('click', (e) => {
  e.stopPropagation();
  closePopover();
  $('btn-toggle-sidebar').click();
});
$('btn-account').addEventListener('click', () => { closePopover(); openAccountModal(); });

$('btn-toggle-sidebar').addEventListener('click', (e) => {
  const collapsed = $('sidebar').classList.toggle('collapsed');
  e.currentTarget.classList.toggle('active-soft', !collapsed);
  if (!collapsed) renderSidebarPages();
});

function addNewPageAndScroll() {
  engine.addPage(true);
  $('stage-scroller').scrollTop = 0;
  showToast(`Đã thêm trang ${engine.doc.pages.length}`);
}

$('btn-undo').addEventListener('click', () => engine.undo());
$('btn-redo').addEventListener('click', () => engine.redo());
$('btn-prev-page').addEventListener('click', () => {
  if (engine.pageIndex > 0) {
    engine.goToPage(engine.pageIndex - 1);
    $('stage-scroller').scrollTop = 0;
  }
});
$('btn-next-page').addEventListener('click', () => {
  if (engine.pageIndex >= engine.doc.pages.length - 1) {
    addNewPageAndScroll();
  } else {
    engine.goToPage(engine.pageIndex + 1);
    $('stage-scroller').scrollTop = 0;
  }
});
$('btn-add-page').addEventListener('click', addNewPageAndScroll);
$('btn-add-page-top').addEventListener('click', addNewPageAndScroll);
$('btn-add-page-bottom').addEventListener('click', addNewPageAndScroll);

function createNewDocument() {
  if (!confirm('Tạo bài giảng trắng mới? (Bài hiện tại vẫn giữ trong Thư viện nếu bạn đã lưu)')) return;
  engine.loadDocument({ title: 'Bài giảng mới', subject: 'Toán học', paperType: engine.doc.paperType, pages: [] });
}

$('btn-zoom-in').addEventListener('click', () => engine.applyZoom(engine.zoom + 0.1));
$('btn-zoom-out').addEventListener('click', () => engine.applyZoom(engine.zoom - 0.1));
$('btn-zoom-reset').addEventListener('click', () => engine.applyZoom(1));
$('btn-pen-only-quick').addEventListener('click', () => {
  settings.penOnly = !settings.penOnly;
  saveSettings(settings);
  applySettings();
  showToast(settings.penOnly ? 'Đã bật Pen Only (chống tì tay)' : 'Đã tắt Pen Only');
});
$('btn-fullscreen').addEventListener('click', () => {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
  else document.exitFullscreen?.();
});

// Selection contextual bar
$('sel-clear').addEventListener('click', () => engine.clearSelection());
$('sel-cut').addEventListener('click', () => engine.cutSelection());
$('sel-copy').addEventListener('click', () => { engine.copySelection(); showToast('Đã sao chép vùng chọn'); });
$('sel-paste').addEventListener('click', () => engine.pasteSelection());
$('sel-clone').addEventListener('click', () => engine.cloneSelection());
$('sel-delete').addEventListener('click', () => engine.deleteSelection());

// Clipboard image paste (button & Ctrl+V)
async function pasteFromClipboard() {
  try {
    const items = await navigator.clipboard.read();
    for (const item of items) {
      const imgType = item.types.find((t) => t.startsWith('image/'));
      if (imgType) {
        const blob = await item.getType(imgType);
        await importDocumentToBoard(new File([blob], 'clipboard.png', { type: imgType }), engine, { onToast: showToast });
        return;
      }
    }
    engine.pasteSelection();
  } catch {
    engine.pasteSelection();
    showToast('Dùng Ctrl+V để dán ảnh từ Clipboard');
  }
}

window.addEventListener('paste', async (e) => {
  if (e.target.closest('input, textarea')) return;
  const imgItem = Array.from(e.clipboardData?.items || []).find((i) => i.type.startsWith('image/'));
  if (imgItem) {
    const file = imgItem.getAsFile();
    if (file) await importDocumentToBoard(file, engine, { onToast: showToast });
  }
});

// Hidden file inputs
$('input-import-doc').addEventListener('change', async (e) => {
  const f = e.target.files?.[0];
  e.target.value = '';
  if (!f) return;
  try {
    await importDocumentToBoard(f, engine, { splitQuestions: false, onToast: showToast });
  } catch (err) {
    showToast(`Không nhập được tệp: ${err?.message || err}`);
  }
});
$('input-split-doc').addEventListener('change', async (e) => {
  const f = e.target.files?.[0];
  e.target.value = '';
  if (!f) return;
  try {
    await importDocumentToBoard(f, engine, { splitQuestions: true, onToast: showToast });
  } catch (err) {
    showToast(`Không tách được tệp: ${err?.message || err}`);
  }
});
$('input-pdf-bg').addEventListener('change', async (e) => {
  const f = e.target.files?.[0];
  e.target.value = '';
  if (!f) return;
  try {
    await importPdfAsBackground(f, engine, { onToast: showToast });
  } catch (err) {
    showToast(`Không mở được PDF: ${err?.message || err}`);
  }
});
$('input-open-mathink').addEventListener('change', async (e) => {
  const f = e.target.files?.[0];
  e.target.value = '';
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    engine.loadDocument(data);
  } catch {
    showToast('Tệp .mathink không hợp lệ');
  }
});

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (e.target.closest('input, textarea, select')) return;
  const ctrl = e.ctrlKey || e.metaKey;
  const k = e.key.toLowerCase();

  if (ctrl && k === 's') { e.preventDefault(); openSaveExportModal(); return; }
  if (ctrl && k === 'z') { e.preventDefault(); engine.undo(); return; }
  if (ctrl && k === 'y') { e.preventDefault(); engine.redo(); return; }
  if (ctrl && k === 'c' && engine.selectedIds.size) { e.preventDefault(); engine.copySelection(); return; }
  if (ctrl && k === 'x' && engine.selectedIds.size) { e.preventDefault(); engine.cutSelection(); return; }
  if (ctrl && k === 'n') { e.preventDefault(); createNewDocument(); return; }
  if (e.key === 'Delete' || e.key === 'Backspace') {
    if (engine.selectedIds.size) { e.preventDefault(); engine.deleteSelection(); }
    return;
  }
  if (e.key === 'Escape') { closePopover(); closeModal(); engine.clearSelection(); return; }
  if (e.key === 'PageUp') { e.preventDefault(); engine.goToPage(engine.pageIndex - 1); return; }
  if (e.key === 'PageDown') { e.preventDefault(); engine.goToPage(engine.pageIndex + 1); return; }

  if (!ctrl && !e.altKey) {
    if (k === 'b') { engine.activeSlot = PEN_SLOT_IDX; engine.setTool('pen'); syncToolButtons('pen'); }
    else if (k === 'm') { engine.activeSlot = HIGHLIGHTER_SLOT_IDX; engine.penSlots[HIGHLIGHTER_SLOT_IDX].type = 'highlighter'; engine.setTool('pen'); syncToolButtons('pen'); }
    else if (k === 'h') { engine.setTool('hand'); syncToolButtons('hand'); }
    else if (k === 'l') { engine.setTool('select'); syncToolButtons('select'); }
    else if (k === 'e') { engine.setTool('eraser'); syncToolButtons('eraser'); }
    else if (k === 't') { engine.setTool('tape'); syncToolButtons('tape'); }
    else if (k === 'r') $('btn-ruler').click();
    else if (k === 's') $('btn-shapes').click();
    else if (k === 'g') $('btn-graph').click();
    else if (k === 'c') $('btn-calc').click();
    else if (e.key === '+' || e.key === '=') engine.applyZoom(engine.zoom + 0.1);
    else if (e.key === '-') engine.applyZoom(engine.zoom - 0.1);
  }
});

// ==================== UPDATE NOTIFIER ====================

const APP_VERSION = '2.3.1';
const REMOTE_ORIGIN = 'https://mathink.pages.dev';
const SEEN_VERSION_KEY = 'mathink_seen_version';
let lastUpdateCheck = 0;
let updateModalShownFor = null;
let nativeUpdateReadyVersion = null;

function escHtml(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function showUpdateModal(info, needsReload, isNativeInstall = false) {
  if (!modalRoot.classList.contains('hidden')) return;
  updateModalShownFor = info.version;
  const items = Array.isArray(info.changes) ? info.changes : [];
  modalRoot.classList.remove('hidden');
  modalRoot.innerHTML = `
    <div class="modal-card" id="update-modal-card">
      <div class="modal-header">
        <div style="display:flex;align-items:center;gap:8px;">
          <h2 style="margin:0;">${escHtml(info.title || `Cập nhật MathInk v${info.version}`)}</h2>
          <span style="font-family:var(--font-mono);font-size:11.5px;font-weight:700;padding:2px 7px;border-radius:4px;background:var(--accent-soft);color:var(--accent);">v${escHtml(info.version)}</span>
        </div>
        <button class="mini-btn" id="upd-close">✕</button>
      </div>
      <div class="modal-body">
        ${info.date ? `<div style="font-size:12px;color:var(--text-faint);margin-bottom:10px;">Phát hành ngày ${escHtml(info.date)}${isNativeInstall ? ' · Bản cài đặt mới đã tải sẵn' : needsReload ? ' · Có bản mới sẵn sàng cập nhật' : ' · Đã tự động cập nhật'}</div>` : ''}
        <div style="font-size:13px;font-weight:600;margin-bottom:6px;">Những điểm mới &amp; đã chỉnh sửa:</div>
        <ul style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:6px;font-size:13px;line-height:1.45;color:var(--text-main);">
          ${items.map((c) => `<li>${escHtml(c)}</li>`).join('')}
        </ul>
      </div>
      <div class="modal-footer">
        ${
          isNativeInstall
            ? `<button class="btn" id="upd-later">Để sau</button>
               <button class="btn btn-primary" id="upd-install-native">Khởi động lại &amp; Cài ngay</button>`
            : needsReload
              ? `<button class="btn" id="upd-later">Để sau</button>
                 <button class="btn btn-primary" id="upd-now">Cập nhật ngay</button>`
              : `<button class="btn btn-primary" id="upd-ok">Đã hiểu</button>`
        }
      </div>
    </div>
  `;

  const dismiss = (markSeen = true) => {
    if (markSeen) localStorage.setItem(SEEN_VERSION_KEY, info.version);
    closeModal();
  };
  modalRoot.querySelector('#upd-close')?.addEventListener('click', () => dismiss(!needsReload && !isNativeInstall));
  modalRoot.querySelector('#upd-later')?.addEventListener('click', () => dismiss(false));
  modalRoot.querySelector('#upd-ok')?.addEventListener('click', () => dismiss(true));
  modalRoot.querySelector('#upd-now')?.addEventListener('click', async () => {
    await saveDraft(engine.serializeDocument());
    localStorage.setItem(SEEN_VERSION_KEY, info.version);
    if (window.mathinkDesktop?.reloadFresh) {
      await window.mathinkDesktop.reloadFresh();
    } else if (window.location.hostname === '127.0.0.1' && window.location.port === '41789') {
      window.location.href = `${REMOTE_ORIGIN}/?v=${Date.now()}`;
    } else {
      window.location.reload();
    }
  });
  modalRoot.querySelector('#upd-install-native')?.addEventListener('click', async () => {
    await saveDraft(engine.serializeDocument());
    localStorage.setItem(SEEN_VERSION_KEY, info.version);
    window.mathinkDesktop?.installAppUpdate?.();
  });
}

async function fetchLatestVersionInfo(now) {
  const isLocalFallback = window.location.hostname === '127.0.0.1' && window.location.port === '41789';
  const urls = isLocalFallback
    ? [`${REMOTE_ORIGIN}/version.json?t=${now}`, `/version.json?t=${now}`]
    : [`/version.json?t=${now}`, `${REMOTE_ORIGIN}/version.json?t=${now}`];
  for (const url of urls) {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (res.ok) return await res.json();
    } catch { /* try next */ }
  }
  return null;
}

async function checkForUpdates(force = false, manual = false) {
  const now = Date.now();
  if (!force && now - lastUpdateCheck < 60_000) return;
  lastUpdateCheck = now;
  if (manual) {
    showToast('Đang kiểm tra bản cập nhật...');
    window.mathinkDesktop?.checkAppUpdate?.();
  }
  const info = await fetchLatestVersionInfo(now);
  if (!info?.version) {
    if (manual) showToast('Không kết nối được máy chủ cập nhật (kiểm tra mạng)');
    return;
  }
  const isNativeInstall = Boolean(nativeUpdateReadyVersion && nativeUpdateReadyVersion === info.version);
  const needsReload = info.version !== APP_VERSION || (window.location.hostname === '127.0.0.1' && window.location.port === '41789');
  if (manual) {
    if (needsReload || isNativeInstall) {
      updateModalShownFor = null;
      showUpdateModal(info, needsReload, isNativeInstall);
    } else {
      showToast(`Bạn đang dùng bản mới nhất (v${APP_VERSION})`);
    }
    return;
  }
  if (updateModalShownFor === info.version && !isNativeInstall) return;
  const seen = localStorage.getItem(SEEN_VERSION_KEY);
  if (isNativeInstall || needsReload || seen !== info.version) {
    showUpdateModal(info, needsReload, isNativeInstall);
  }
}

window.mathinkDesktop?.onAppUpdateStatus?.(async (payload) => {
  if (payload?.status === 'downloading') {
    showToast(`Đang tải bản cập nhật ứng dụng v${payload.version || ''}...`);
  } else if (payload?.status === 'downloaded') {
    nativeUpdateReadyVersion = payload.version || 'mới';
    const info = (await fetchLatestVersionInfo(Date.now())) || {
      version: nativeUpdateReadyVersion,
      title: `Đã tải xong MathInk v${nativeUpdateReadyVersion}`,
      changes: ['Khởi động lại ứng dụng để cài đặt tự động bản mới nhất.']
    };
    updateModalShownFor = null;
    showUpdateModal(info, true, true);
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') checkForUpdates(false);
});
setInterval(() => checkForUpdates(false), 300_000);

// ==================== BOOTSTRAP ====================

async function init() {
  if (Array.isArray(settings.penSlots) && settings.penSlots.length) {
    engine.penSlots = engine.hydratePenSlots(settings.penSlots);
  }
  applySettings();
  updateAccountChip();
  renderPenSlots();
  syncToolButtons('pen');

  const draft = await loadDraft();
  if (draft && Array.isArray(draft.pages) && draft.pages.length) {
    engine.loadDocument(draft);
  } else {
    updateHeaderAndSidebar();
  }
  engine.fitWidth();
  refreshIcons();
  setTimeout(() => checkForUpdates(true), 1200);
}

init();
