/* MC² by B34N5 — cropped hand ROI for HandLandmarker. © B34N5 2026 */

function pt(imageLm, i, min = 0.2) {
  const p = imageLm?.[i];
  if (!p) return null;
  const v = p.visibility ?? p.presence ?? 1;
  if (v < min) return null;
  return p;
}

const HAND_IDX = {
  left: { wrist: 15, index: 19, pinky: 17, thumb: 21 },
  right: { wrist: 16, index: 20, pinky: 18, thumb: 22 },
};

/**
 * Axis-aligned padded crop around a pose hand, in video pixel space.
 * Landmarks are normalised 0–1 in the full frame.
 */
export function handRoiFromPose(imageLm, side, videoW, videoH, { pad = 1.8, minFrac = 0.16 } = {}) {
  const ids = HAND_IDX[side] || HAND_IDX.right;
  const pts = [ids.wrist, ids.index, ids.pinky, ids.thumb].map((i) => pt(imageLm, i, 0.15)).filter(Boolean);
  if (!pts.length) return null;
  let minX = 1, minY = 1, maxX = 0, maxY = 0;
  for (const p of pts) {
    minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
  }
  const bw = Math.max(maxX - minX, minFrac);
  const bh = Math.max(maxY - minY, minFrac);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const sw = Math.min(1, bw * pad);
  const sh = Math.min(1, bh * pad);
  let x0 = cx - sw / 2;
  let y0 = cy - sh / 2;
  x0 = Math.max(0, Math.min(1 - sw, x0));
  y0 = Math.max(0, Math.min(1 - sh, y0));
  return {
    side,
    // normalised
    x: x0, y: y0, w: sw, h: sh,
    // pixels
    sx: Math.floor(x0 * videoW),
    sy: Math.floor(y0 * videoH),
    sw: Math.max(16, Math.floor(sw * videoW)),
    sh: Math.max(16, Math.round(sh * videoH)),
  };
}

export function unionRois(rois, videoW, videoH) {
  const list = (rois || []).filter(Boolean);
  if (!list.length) return null;
  if (list.length === 1) return list[0];
  let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
  for (const r of list) {
    x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y);
    x1 = Math.max(x1, r.x + r.w); y1 = Math.max(y1, r.y + r.h);
  }
  const w = Math.min(1, Math.max(0.05, x1 - x0));
  const h = Math.min(1, Math.max(0.05, y1 - y0));
  return {
    side: "both",
    x: x0, y: y0, w, h,
    sx: Math.floor(x0 * videoW),
    sy: Math.floor(y0 * videoH),
    sw: Math.max(16, Math.floor(w * videoW)),
    sh: Math.max(16, Math.floor(h * videoH)),
  };
}

/** Map HandLandmarker landmarks (0–1 in the crop canvas) back to full-frame 0–1. */
export function remapHandLandmarks(landmarks, roi, videoW, videoH) {
  if (!landmarks || !roi || !videoW || !videoH) return landmarks;
  return landmarks.map((p) => {
    if (!p) return p;
    return {
      ...p,
      x: (roi.sx + (p.x || 0) * roi.sw) / videoW,
      y: (roi.sy + (p.y || 0) * roi.sh) / videoH,
      z: p.z,
    };
  });
}

/** Draw a crop onto an OFFSCREEN canvas only. Never mutates the displayed <video>. */
export function drawVideoRoi(video, roi, canvas) {
  if (!video || !roi || !canvas) return null;
  if (canvas === video) throw new Error("hand ROI must not draw onto the displayed video");
  const w = roi.sw, h = roi.sh;
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(video, roi.sx, roi.sy, roi.sw, roi.sh, 0, 0, w, h);
  return canvas;
}


/** Snapshot of the visible video element's layout — crop code must not change this. */
export function displayMediaSnapshot(el) {
  if (!el) return null;
  return {
    transform: el.style?.transform || "",
    width: el.style?.width || "",
    height: el.style?.height || "",
    objectFit: el.style?.objectFit || "",
    zoom: el.style?.zoom || "",
    className: el.className || "",
    hidden: !!el.hidden,
    srcObject: el.srcObject ?? null,
  };
}
