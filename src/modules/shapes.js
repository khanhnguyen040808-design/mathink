// MathInk 2D/3D Math & Physics Shape Library (43+ Templates)

export const SHAPE_TABS = [
  { id: 'math', label: 'Toán 2D/3D' },
  { id: 'physics', label: 'Vật Lý' },
  { id: 'vectors', label: 'Vectơ lực' }
];

export const SHAPE_CATALOG = {
  math2d: [
    { id: 'line', label: 'Đoạn thẳng' },
    { id: 'arrow', label: 'Mũi tên' },
    { id: 'rect', label: 'Hình chữ nhật' },
    { id: 'circle', label: 'Đường tròn' },
    { id: 'triangle', label: 'Tam giác' },
    { id: 'right_triangle', label: 'Tam giác vuông' },
    { id: 'oxy', label: 'Hệ trục Oxy' }
  ],
  math3d: [
    { id: 'box3d', label: 'Hình hộp 3D' },
    { id: 'prism_right', label: 'Lăng trụ đứng' },
    { id: 'prism_oblique', label: 'Lăng trụ xiên' },
    { id: 'pyramid_quad', label: 'Chóp tứ giác' },
    { id: 'pyramid_sa_quad', label: 'S.ABCD (SA⊥đáy)' },
    { id: 'pyramid_reg_quad', label: 'Chóp đều S.ABCD' },
    { id: 'pyramid_tri', label: 'Chóp tam giác' },
    { id: 'pyramid_sa_tri', label: 'S.ABC (SA⊥đáy)' },
    { id: 'pyramid_reg_tri', label: 'Chóp đều S.ABC' },
    { id: 'plane_sab_abcd', label: '(SAB)⊥(ABCD)' },
    { id: 'plane_sab_abc', label: '(SAB)⊥(ABC)' },
    { id: 'tetra_right', label: 'Tứ diện vuông' },
    { id: 'frustum_quad', label: 'Chóp cụt tứ giác' },
    { id: 'cylinder', label: 'Hình trụ' },
    { id: 'cone', label: 'Hình nón' },
    { id: 'frustum_cone', label: 'Hình nón cụt' },
    { id: 'sphere', label: 'Mặt cầu' },
    { id: 'oxyz', label: 'Hệ trục Oxyz' }
  ],
  physics: [
    { id: 'phy_source', label: 'Nguồn điện' },
    { id: 'phy_resistor', label: 'Điện trở R' },
    { id: 'phy_capacitor', label: 'Tụ điện C' },
    { id: 'phy_inductor', label: 'Cuộn cảm L' },
    { id: 'phy_bulb', label: 'Bóng đèn' },
    { id: 'phy_switch', label: 'Khóa K' },
    { id: 'phy_lens_conv', label: 'TK hội tụ' },
    { id: 'phy_lens_div', label: 'TK phân kỳ' },
    { id: 'phy_spring', label: 'Lò xo' },
    { id: 'phy_incline', label: 'MP nghiêng' }
  ],
  vectors: [
    { id: 'vec_F', label: 'Lực F', text: 'F' },
    { id: 'vec_P', label: 'Trọng lực P', text: 'P' },
    { id: 'vec_N', label: 'Phản lực N', text: 'N' },
    { id: 'vec_Fms', label: 'Ma sát Fms', text: 'Fms' },
    { id: 'vec_v', label: 'Vận tốc v', text: 'v' },
    { id: 'vec_a', label: 'Gia tốc a', text: 'a' },
    { id: 'vec_E', label: 'Điện trường E', text: 'E' },
    { id: 'vec_B', label: 'Cảm ứng từ B', text: 'B' }
  ]
};

function drawArrowHead(ctx, x1, y1, x2, y2, size = 10) {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - size * Math.cos(angle - Math.PI / 6), y2 - size * Math.sin(angle - Math.PI / 6));
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - size * Math.cos(angle + Math.PI / 6), y2 - size * Math.sin(angle + Math.PI / 6));
  ctx.stroke();
}

function seg(ctx, x1, y1, x2, y2, dashed = false) {
  ctx.save();
  if (dashed) ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

function labelPt(ctx, text, x, y, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.font = 'italic 600 14px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(text, x, y);
  ctx.restore();
}

function drawRightAngleMark(ctx, vx, vy, ux, uy, wx, wy, s = 10) {
  const len1 = Math.hypot(ux - vx, uy - vy) || 1;
  const len2 = Math.hypot(wx - vx, wy - vy) || 1;
  const ax = vx + ((ux - vx) / len1) * s;
  const ay = vy + ((uy - vy) / len1) * s;
  const bx = vx + ((wx - vx) / len2) * s;
  const by = vy + ((wy - vy) / len2) * s;
  const cx = ax + (bx - vx);
  const cy = ay + (by - vy);
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(cx, cy);
  ctx.lineTo(bx, by);
  ctx.stroke();
}

export function drawShapeObject(ctx, shape) {
  const { shapeId, x, y, w, h, color = '#0f4c81', lineWidth = 2.4 } = shape;
  const x0 = Math.min(x, x + w);
  const y0 = Math.min(y, y + h);
  const aw = Math.max(24, Math.abs(w));
  const ah = Math.max(24, Math.abs(h));

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Vector templates
  if (shapeId.startsWith('vec_')) {
    const sym = shapeId.replace('vec_', '');
    const x1 = x;
    const y1 = y;
    const x2 = x + w;
    const y2 = y + h;
    seg(ctx, x1, y1, x2, y2, false);
    drawArrowHead(ctx, x1, y1, x2, y2, Math.max(10, lineWidth * 4));
    const mx = (x1 + x2) / 2 + 8;
    const my = (y1 + y2) / 2 - 10;
    ctx.font = 'italic 700 16px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(sym, mx, my);
    // Vector arrow above symbol
    const tw = ctx.measureText(sym).width;
    ctx.lineWidth = 1.5;
    seg(ctx, mx, my - 15, mx + tw + 2, my - 15, false);
    drawArrowHead(ctx, mx, my - 15, mx + tw + 2, my - 15, 5);
    ctx.restore();
    return;
  }

  switch (shapeId) {
    // ===== 2D MATH =====
    case 'line':
      seg(ctx, x, y, x + w, y + h, false);
      break;
    case 'arrow':
      seg(ctx, x, y, x + w, y + h, false);
      drawArrowHead(ctx, x, y, x + w, y + h, Math.max(10, lineWidth * 3.8));
      break;
    case 'rect':
      ctx.strokeRect(x0, y0, aw, ah);
      break;
    case 'circle':
      ctx.beginPath();
      ctx.ellipse(x0 + aw / 2, y0 + ah / 2, aw / 2, ah / 2, 0, 0, Math.PI * 2);
      ctx.stroke();
      break;
    case 'triangle':
      ctx.beginPath();
      ctx.moveTo(x0 + aw * 0.5, y0);
      ctx.lineTo(x0, y0 + ah);
      ctx.lineTo(x0 + aw, y0 + ah);
      ctx.closePath();
      ctx.stroke();
      break;
    case 'right_triangle':
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0, y0 + ah);
      ctx.lineTo(x0 + aw, y0 + ah);
      ctx.closePath();
      ctx.stroke();
      drawRightAngleMark(ctx, x0, y0 + ah, x0, y0, x0 + aw, y0 + ah, Math.min(14, aw * 0.14));
      break;
    case 'oxy': {
      const cx = x0 + aw * 0.5;
      const cy = y0 + ah * 0.5;
      seg(ctx, x0, cy, x0 + aw, cy);
      drawArrowHead(ctx, x0, cy, x0 + aw, cy, 10);
      seg(ctx, cx, y0 + ah, cx, y0);
      drawArrowHead(ctx, cx, y0 + ah, cx, y0, 10);
      labelPt(ctx, 'x', x0 + aw - 12, cy + 16, color);
      labelPt(ctx, 'y', cx + 10, y0 + 14, color);
      labelPt(ctx, 'O', cx - 16, cy + 16, color);
      break;
    }

    // ===== 3D MATH =====
    case 'box3d': {
      const dx = aw * 0.26;
      const dy = ah * 0.22;
      const bw = aw - dx;
      const bh = ah - dy;
      // Front face
      ctx.strokeRect(x0, y0 + dy, bw, bh);
      // Back top & right visible
      seg(ctx, x0, y0 + dy, x0 + dx, y0);
      seg(ctx, x0 + bw, y0 + dy, x0 + aw, y0);
      seg(ctx, x0 + bw, y0 + ah, x0 + aw, y0 + bh);
      seg(ctx, x0 + dx, y0, x0 + aw, y0);
      seg(ctx, x0 + aw, y0, x0 + aw, y0 + bh);
      // Hidden edges
      seg(ctx, x0 + dx, y0, x0 + dx, y0 + bh, true);
      seg(ctx, x0, y0 + ah, x0 + dx, y0 + bh, true);
      seg(ctx, x0 + dx, y0 + bh, x0 + aw, y0 + bh, true);
      break;
    }
    case 'prism_right':
    case 'prism_oblique': {
      const slant = shapeId === 'prism_oblique' ? aw * 0.2 : 0;
      const hTop = ah * 0.26;
      const A = [x0 + slant, y0 + hTop * 0.45];
      const B = [x0 + slant + aw * 0.36, y0 + hTop];
      const C = [x0 + aw, y0 + hTop * 0.3];
      const A1 = [x0, y0 + ah - hTop * 0.55];
      const B1 = [x0 + aw * 0.36, y0 + ah];
      const C1 = [x0 + aw - slant, y0 + ah - hTop * 0.7];
      // Top triangle
      seg(ctx, A[0], A[1], B[0], B[1]);
      seg(ctx, B[0], B[1], C[0], C[1]);
      seg(ctx, C[0], C[1], A[0], A[1]);
      // Side edges
      seg(ctx, A[0], A[1], A1[0], A1[1]);
      seg(ctx, B[0], B[1], B1[0], B1[1]);
      seg(ctx, C[0], C[1], C1[0], C1[1]);
      // Bottom triangle
      seg(ctx, A1[0], A1[1], B1[0], B1[1]);
      seg(ctx, B1[0], B1[1], C1[0], C1[1]);
      seg(ctx, C1[0], C1[1], A1[0], A1[1], true);
      break;
    }
    case 'pyramid_quad':
    case 'pyramid_sa_quad':
    case 'pyramid_reg_quad':
    case 'plane_sab_abcd': {
      const A = [x0 + aw * 0.22, y0 + ah * 0.72];
      const B = [x0, y0 + ah];
      const C = [x0 + aw * 0.76, y0 + ah];
      const D = [x0 + aw, y0 + ah * 0.72];
      const O = [(A[0] + C[0]) / 2, (A[1] + C[1]) / 2];
      let S = [x0 + aw * 0.44, y0];
      if (shapeId === 'pyramid_sa_quad') S = [A[0], y0];
      if (shapeId === 'pyramid_reg_quad') S = [O[0], y0];
      if (shapeId === 'plane_sab_abcd') S = [(A[0] + B[0]) / 2, y0];

      // Base
      seg(ctx, B[0], B[1], C[0], C[1]);
      seg(ctx, C[0], C[1], D[0], D[1]);
      seg(ctx, A[0], A[1], B[0], B[1], true);
      seg(ctx, A[0], A[1], D[0], D[1], true);

      // Lateral edges
      seg(ctx, S[0], S[1], B[0], B[1]);
      seg(ctx, S[0], S[1], C[0], C[1]);
      seg(ctx, S[0], S[1], D[0], D[1]);
      seg(ctx, S[0], S[1], A[0], A[1], true);

      if (shapeId === 'pyramid_reg_quad') {
        seg(ctx, A[0], A[1], C[0], C[1], true);
        seg(ctx, B[0], B[1], D[0], D[1], true);
        seg(ctx, S[0], S[1], O[0], O[1], true);
        labelPt(ctx, 'O', O[0] + 5, O[1] + 12, color);
      } else if (shapeId === 'pyramid_sa_quad') {
        drawRightAngleMark(ctx, A[0], A[1], S[0], S[1], D[0], D[1], 10);
      } else if (shapeId === 'plane_sab_abcd') {
        const H = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
        seg(ctx, S[0], S[1], H[0], H[1], true);
        labelPt(ctx, 'H', H[0] - 14, H[1] + 10, color);
      }
      labelPt(ctx, 'S', S[0] - 4, S[1] - 6, color);
      labelPt(ctx, 'A', A[0] - 14, A[1] - 2, color);
      labelPt(ctx, 'B', B[0] - 14, B[1] + 12, color);
      labelPt(ctx, 'C', C[0] + 6, C[1] + 12, color);
      labelPt(ctx, 'D', D[0] + 6, D[1] + 4, color);
      break;
    }
    case 'pyramid_tri':
    case 'pyramid_sa_tri':
    case 'pyramid_reg_tri':
    case 'plane_sab_abc': {
      const A = [x0, y0 + ah * 0.78];
      const B = [x0 + aw * 0.42, y0 + ah];
      const C = [x0 + aw, y0 + ah * 0.74];
      const G = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3];
      let S = [x0 + aw * 0.46, y0];
      if (shapeId === 'pyramid_sa_tri') S = [A[0], y0];
      if (shapeId === 'pyramid_reg_tri') S = [G[0], y0];
      if (shapeId === 'plane_sab_abc') S = [(A[0] + B[0]) / 2, y0];

      seg(ctx, A[0], A[1], B[0], B[1]);
      seg(ctx, B[0], B[1], C[0], C[1]);
      seg(ctx, A[0], A[1], C[0], C[1], true);
      seg(ctx, S[0], S[1], A[0], A[1]);
      seg(ctx, S[0], S[1], B[0], B[1]);
      seg(ctx, S[0], S[1], C[0], C[1]);

      if (shapeId === 'pyramid_reg_tri') {
        seg(ctx, S[0], S[1], G[0], G[1], true);
        labelPt(ctx, 'G', G[0] + 5, G[1] + 10, color);
      } else if (shapeId === 'pyramid_sa_tri') {
        drawRightAngleMark(ctx, A[0], A[1], S[0], S[1], B[0], B[1], 10);
      } else if (shapeId === 'plane_sab_abc') {
        const H = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
        seg(ctx, S[0], S[1], H[0], H[1], true);
        labelPt(ctx, 'H', H[0] - 12, H[1] + 12, color);
      }
      labelPt(ctx, 'S', S[0] - 4, S[1] - 6, color);
      labelPt(ctx, 'A', A[0] - 14, A[1] + 4, color);
      labelPt(ctx, 'B', B[0] - 4, B[1] + 15, color);
      labelPt(ctx, 'C', C[0] + 6, C[1] + 4, color);
      break;
    }
    case 'tetra_right': {
      const O = [x0 + aw * 0.28, y0 + ah * 0.72];
      const A = [O[0], y0];
      const B = [x0, y0 + ah];
      const C = [x0 + aw, O[1]];
      seg(ctx, O[0], O[1], A[0], A[1], true);
      seg(ctx, O[0], O[1], B[0], B[1], true);
      seg(ctx, O[0], O[1], C[0], C[1], true);
      seg(ctx, A[0], A[1], B[0], B[1]);
      seg(ctx, A[0], A[1], C[0], C[1]);
      seg(ctx, B[0], B[1], C[0], C[1]);
      drawRightAngleMark(ctx, O[0], O[1], A[0], A[1], C[0], C[1], 10);
      labelPt(ctx, 'O', O[0] - 14, O[1] - 4, color);
      labelPt(ctx, 'A', A[0] + 6, A[1] + 4, color);
      labelPt(ctx, 'B', B[0] - 12, B[1] + 12, color);
      labelPt(ctx, 'C', C[0] + 6, C[1] + 4, color);
      break;
    }
    case 'frustum_quad': {
      const A = [x0 + aw * 0.2, y0 + ah * 0.74];
      const B = [x0, y0 + ah];
      const C = [x0 + aw * 0.78, y0 + ah];
      const D = [x0 + aw, y0 + ah * 0.74];
      const A1 = [x0 + aw * 0.34, y0];
      const B1 = [x0 + aw * 0.22, y0 + ah * 0.18];
      const C1 = [x0 + aw * 0.68, y0 + ah * 0.18];
      const D1 = [x0 + aw * 0.8, y0];
      seg(ctx, A1[0], A1[1], B1[0], B1[1]);
      seg(ctx, B1[0], B1[1], C1[0], C1[1]);
      seg(ctx, C1[0], C1[1], D1[0], D1[1]);
      seg(ctx, D1[0], D1[1], A1[0], A1[1]);
      seg(ctx, B[0], B[1], C[0], C[1]);
      seg(ctx, C[0], C[1], D[0], D[1]);
      seg(ctx, A[0], A[1], B[0], B[1], true);
      seg(ctx, A[0], A[1], D[0], D[1], true);
      seg(ctx, B1[0], B1[1], B[0], B[1]);
      seg(ctx, C1[0], C1[1], C[0], C[1]);
      seg(ctx, D1[0], D1[1], D[0], D[1]);
      seg(ctx, A1[0], A1[1], A[0], A[1], true);
      break;
    }
    case 'cylinder': {
      const rx = aw / 2;
      const ry = Math.min(ah * 0.16, rx * 0.42);
      const cx = x0 + rx;
      // Top ellipse
      ctx.beginPath();
      ctx.ellipse(cx, y0 + ry, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Sides
      seg(ctx, x0, y0 + ry, x0, y0 + ah - ry);
      seg(ctx, x0 + aw, y0 + ry, x0 + aw, y0 + ah - ry);
      // Bottom front arc
      ctx.beginPath();
      ctx.ellipse(cx, y0 + ah - ry, rx, ry, 0, 0, Math.PI);
      ctx.stroke();
      // Bottom hidden arc
      ctx.save();
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.ellipse(cx, y0 + ah - ry, rx, ry, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      break;
    }
    case 'cone': {
      const rx = aw / 2;
      const ry = Math.min(ah * 0.16, rx * 0.42);
      const cx = x0 + rx;
      const baseY = y0 + ah - ry;
      seg(ctx, cx, y0, x0, baseY);
      seg(ctx, cx, y0, x0 + aw, baseY);
      seg(ctx, cx, y0, cx, baseY, true);
      ctx.beginPath();
      ctx.ellipse(cx, baseY, rx, ry, 0, 0, Math.PI);
      ctx.stroke();
      ctx.save();
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.ellipse(cx, baseY, rx, ry, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      break;
    }
    case 'frustum_cone': {
      const rx2 = aw / 2;
      const rx1 = aw * 0.28;
      const ry2 = Math.min(ah * 0.15, rx2 * 0.38);
      const ry1 = ry2 * 0.65;
      const cx = x0 + rx2;
      ctx.beginPath();
      ctx.ellipse(cx, y0 + ry1, rx1, ry1, 0, 0, Math.PI * 2);
      ctx.stroke();
      seg(ctx, cx - rx1, y0 + ry1, cx - rx2, y0 + ah - ry2);
      seg(ctx, cx + rx1, y0 + ry1, cx + rx2, y0 + ah - ry2);
      ctx.beginPath();
      ctx.ellipse(cx, y0 + ah - ry2, rx2, ry2, 0, 0, Math.PI);
      ctx.stroke();
      ctx.save();
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.ellipse(cx, y0 + ah - ry2, rx2, ry2, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      break;
    }
    case 'sphere': {
      const r = Math.min(aw, ah) / 2;
      const cx = x0 + aw / 2;
      const cy = y0 + ah / 2;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx, cy, r, r * 0.32, 0, 0, Math.PI);
      ctx.stroke();
      ctx.save();
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.ellipse(cx, cy, r, r * 0.32, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      break;
    }
    case 'oxyz': {
      const ox = x0 + aw * 0.36;
      const oy = y0 + ah * 0.64;
      seg(ctx, ox, oy, ox, y0);
      drawArrowHead(ctx, ox, oy, ox, y0, 10);
      seg(ctx, ox, oy, x0 + aw, oy);
      drawArrowHead(ctx, ox, oy, x0 + aw, oy, 10);
      seg(ctx, ox, oy, x0, y0 + ah);
      drawArrowHead(ctx, ox, oy, x0, y0 + ah, 10);
      labelPt(ctx, 'z', ox + 8, y0 + 12, color);
      labelPt(ctx, 'y', x0 + aw - 10, oy + 16, color);
      labelPt(ctx, 'x', x0 + 10, y0 + ah + 2, color);
      labelPt(ctx, 'O', ox - 16, oy - 6, color);
      break;
    }

    // ===== PHYSICS =====
    case 'phy_source': {
      const cy = y0 + ah / 2;
      const mx = x0 + aw / 2;
      seg(ctx, x0, cy, mx - 8, cy);
      seg(ctx, mx + 8, cy, x0 + aw, cy);
      seg(ctx, mx - 8, y0 + ah * 0.15, mx - 8, y0 + ah * 0.85);
      ctx.save();
      ctx.lineWidth = lineWidth * 2;
      seg(ctx, mx + 8, y0 + ah * 0.32, mx + 8, y0 + ah * 0.68);
      ctx.restore();
      labelPt(ctx, '+', mx - 22, y0 + ah * 0.35, color);
      labelPt(ctx, '−', mx + 14, y0 + ah * 0.35, color);
      break;
    }
    case 'phy_resistor': {
      const cy = y0 + ah / 2;
      const rw = aw * 0.56;
      const rh = Math.min(ah * 0.45, 28);
      const rx = x0 + (aw - rw) / 2;
      seg(ctx, x0, cy, rx, cy);
      ctx.strokeRect(rx, cy - rh / 2, rw, rh);
      seg(ctx, rx + rw, cy, x0 + aw, cy);
      labelPt(ctx, 'R', x0 + aw / 2 - 5, cy - rh / 2 - 6, color);
      break;
    }
    case 'phy_capacitor': {
      const cy = y0 + ah / 2;
      const mx = x0 + aw / 2;
      seg(ctx, x0, cy, mx - 7, cy);
      seg(ctx, mx + 7, cy, x0 + aw, cy);
      seg(ctx, mx - 7, y0 + ah * 0.18, mx - 7, y0 + ah * 0.82);
      seg(ctx, mx + 7, y0 + ah * 0.18, mx + 7, y0 + ah * 0.82);
      labelPt(ctx, 'C', mx - 5, y0 + ah * 0.12, color);
      break;
    }
    case 'phy_inductor': {
      const cy = y0 + ah / 2;
      const loops = 4;
      const lead = aw * 0.15;
      const lw = (aw - lead * 2) / loops;
      seg(ctx, x0, cy, x0 + lead, cy);
      ctx.beginPath();
      for (let i = 0; i < loops; i++) {
        ctx.arc(x0 + lead + lw * (i + 0.5), cy, lw / 2, Math.PI, 0, false);
      }
      ctx.stroke();
      seg(ctx, x0 + aw - lead, cy, x0 + aw, cy);
      labelPt(ctx, 'L', x0 + aw / 2 - 4, cy - lw / 2 - 6, color);
      break;
    }
    case 'phy_bulb': {
      const cy = y0 + ah / 2;
      const cx = x0 + aw / 2;
      const r = Math.min(aw * 0.25, ah * 0.42);
      seg(ctx, x0, cy, cx - r, cy);
      seg(ctx, cx + r, cy, x0 + aw, cy);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      const d = r * 0.7;
      seg(ctx, cx - d, cy - d, cx + d, cy + d);
      seg(ctx, cx - d, cy + d, cx + d, cy - d);
      break;
    }
    case 'phy_switch': {
      const cy = y0 + ah * 0.65;
      const a = x0 + aw * 0.3;
      const b = x0 + aw * 0.7;
      seg(ctx, x0, cy, a, cy);
      seg(ctx, b, cy, x0 + aw, cy);
      seg(ctx, a, cy, b - 4, cy - ah * 0.45);
      ctx.beginPath();
      ctx.arc(a, cy, 3.5, 0, Math.PI * 2);
      ctx.arc(b, cy, 3.5, 0, Math.PI * 2);
      ctx.fill();
      labelPt(ctx, 'K', (a + b) / 2 - 4, cy - ah * 0.48, color);
      break;
    }
    case 'phy_lens_conv':
    case 'phy_lens_div': {
      const cx = x0 + aw / 2;
      const cy = y0 + ah / 2;
      seg(ctx, x0, cy, x0 + aw, cy, true);
      seg(ctx, cx, y0, cx, y0 + ah);
      if (shapeId === 'phy_lens_conv') {
        drawArrowHead(ctx, cx, y0 + 20, cx, y0, 10);
        drawArrowHead(ctx, cx, y0 + ah - 20, cx, y0 + ah, 10);
      } else {
        drawArrowHead(ctx, cx, y0 - 20, cx, y0 + 2, 10);
        drawArrowHead(ctx, cx, y0 + ah + 20, cx, y0 + ah - 2, 10);
      }
      labelPt(ctx, 'O', cx + 6, cy + 16, color);
      break;
    }
    case 'phy_spring': {
      const cy = y0 + ah / 2;
      const lead = aw * 0.14;
      const zigs = 7;
      const step = (aw - lead * 2) / zigs;
      const amp = Math.min(ah * 0.35, 18);
      ctx.beginPath();
      ctx.moveTo(x0, cy);
      ctx.lineTo(x0 + lead, cy);
      for (let i = 0; i < zigs; i++) {
        const px = x0 + lead + step * (i + 0.5);
        const py = i % 2 === 0 ? cy - amp : cy + amp;
        ctx.lineTo(px, py);
      }
      ctx.lineTo(x0 + aw - lead, cy);
      ctx.lineTo(x0 + aw, cy);
      ctx.stroke();
      break;
    }
    case 'phy_incline': {
      ctx.beginPath();
      ctx.moveTo(x0, y0 + ah);
      ctx.lineTo(x0 + aw, y0 + ah);
      ctx.lineTo(x0 + aw, y0 + ah * 0.25);
      ctx.closePath();
      ctx.stroke();
      // Small block on incline
      const angle = Math.atan2(-(ah * 0.75), aw);
      const bx = x0 + aw * 0.52;
      const by = y0 + ah - ah * 0.75 * 0.52;
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(angle);
      ctx.strokeRect(-18, -24, 36, 24);
      ctx.restore();
      labelPt(ctx, 'α', x0 + aw * 0.16, y0 + ah - 8, color);
      break;
    }
    default:
      ctx.strokeRect(x0, y0, aw, ah);
  }
  ctx.restore();
}

export function getShapeIconSvg(shapeId) {
  const s = 'stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"';
  if (shapeId.startsWith('vec_')) {
    return `<svg viewBox="0 0 32 24"><line x1="5" y1="18" x2="26" y2="6" ${s}/><polyline points="20,6 26,6 24,12" ${s}/></svg>`;
  }
  const map = {
    line: `<svg viewBox="0 0 32 24"><line x1="5" y1="19" x2="27" y2="5" ${s}/></svg>`,
    arrow: `<svg viewBox="0 0 32 24"><line x1="5" y1="18" x2="26" y2="6" ${s}/><polyline points="20,6 26,6 24,12" ${s}/></svg>`,
    rect: `<svg viewBox="0 0 32 24"><rect x="5" y="4" width="22" height="16" ${s}/></svg>`,
    circle: `<svg viewBox="0 0 32 24"><circle cx="16" cy="12" r="9" ${s}/></svg>`,
    triangle: `<svg viewBox="0 0 32 24"><polygon points="16,3 5,20 27,20" ${s}/></svg>`,
    right_triangle: `<svg viewBox="0 0 32 24"><polygon points="6,4 6,20 26,20" ${s}/><polyline points="6,15 11,15 11,20" ${s}/></svg>`,
    oxy: `<svg viewBox="0 0 32 24"><line x1="4" y1="12" x2="28" y2="12" ${s}/><line x1="16" y1="22" x2="16" y2="2" ${s}/></svg>`,
    box3d: `<svg viewBox="0 0 32 24"><rect x="5" y="8" width="15" height="12" ${s}/><polyline points="5,8 11,3 26,3 26,15 20,20" ${s}/><line x1="20" y1="8" x2="26" y2="3" ${s}/></svg>`,
    cylinder: `<svg viewBox="0 0 32 24"><ellipse cx="16" cy="6" rx="9" ry="3" ${s}/><line x1="7" y1="6" x2="7" y2="18" ${s}/><line x1="25" y1="6" x2="25" y2="18" ${s}/><path d="M7 18a9 3 0 0 0 18 0" ${s}/></svg>`,
    cone: `<svg viewBox="0 0 32 24"><line x1="16" y1="3" x2="7" y2="18" ${s}/><line x1="16" y1="3" x2="25" y2="18" ${s}/><path d="M7 18a9 3 0 0 0 18 0" ${s}/></svg>`,
    sphere: `<svg viewBox="0 0 32 24"><circle cx="16" cy="12" r="9" ${s}/><ellipse cx="16" cy="12" rx="9" ry="3" ${s}/></svg>`,
    oxyz: `<svg viewBox="0 0 32 24"><line x1="14" y1="14" x2="14" y2="3" ${s}/><line x1="14" y1="14" x2="28" y2="14" ${s}/><line x1="14" y1="14" x2="5" y2="21" ${s}/></svg>`
  };
  return map[shapeId] || `<svg viewBox="0 0 32 24"><polygon points="16,3 6,19 26,19" ${s}/><line x1="16" y1="3" x2="16" y2="19" stroke-dasharray="2 2" ${s}/></svg>`;
}
