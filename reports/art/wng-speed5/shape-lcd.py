"""WNG Speed5 shape harness — LCD reference (v6).

The user's reference is an Angel LCD photographed at a 3/4 high angle. A flat
side render cannot IoU against the raw photo, so the photo is first rectified:
threshold the dark gun off the white cloth, keep the largest blob, level the
silhouette on its own barrel axis (min-bbox fails on an L-shaped silhouette —
the grip+ASA mass below the body keeps the box tall at any roll), crop. The
barrel axis makes length ratios yaw-invariant, and the residual pitch is small
(~12 degrees: vertical features compress ~3%). Our true side render is then
scored against that rectified elevation with the same metrics as v5.

Usage: python shape-lcd.py <ours-side.png> <repo-root> [--save-baseline]
"""
import json, math, os, sys
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.abspath(__file__))
REF = os.path.join(ROOT, 'ref-lcd.png')
W = 1000

def flood(px, w, h, seeds, ok):
    seen = bytearray(w * h); stack = []
    for (x, y) in seeds:
        if 0 <= x < w and 0 <= y < h and not seen[y * w + x] and ok(px[x, y]):
            seen[y * w + x] = 1; stack.append(y * w + x)
    while stack:
        i = stack.pop(); x, y = i % w, i // w
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                j = ny * w + nx
                if not seen[j] and ok(px[nx, ny]):
                    seen[j] = 1; stack.append(j)
    return seen

def largest(px, w, h, ok):
    seen = bytearray(w * h)
    best = bytearray(w * h); best_area = 0
    for sy in range(0, h, 2):
        for sx in range(0, w, 2):
            i = sy * w + sx
            if seen[i] or not ok(px[sx, sy]): continue
            blob = flood(px, w, h, [(sx, sy)], ok)
            area = sum(blob)
            seen = bytes(a | b for a, b in zip(seen, blob))
            if area > best_area: best_area, best = area, blob
    return np.frombuffer(bytes(best), dtype=np.uint8).reshape(h, w) * 255

def barrel_level(mask):
    """Rotate so the barrel (the longest run of thin columns) is horizontal.
    In image coordinates a centreline of slope s levels with rotate(+atan(s))."""
    mask = np.asarray(mask, dtype=np.uint8)
    h, w = mask.shape
    col_h = mask.sum(0) / 255
    thin = (col_h > 0) & (col_h < .12 * col_h.max())
    runs, start = [], None
    for c in range(w):
        if thin[c] and start is None: start = c
        if start is not None and (not thin[c] or c == w - 1):
            runs.append((start, c if thin[c] else c - 1)); start = None
    if not runs: return mask
    c0, c1 = max(runs, key=lambda r: r[1] - r[0])
    mid = []
    for c in range(c0, c1 + 1):
        rows = np.where(mask[:, c])[0]
        if rows.size: mid.append((c, (rows.min() + rows.max()) / 2))
    cx = np.array([p[0] for p in mid], float); cy = np.array([p[1] for p in mid], float)
    slope, _ = np.polyfit(cx, cy, 1)
    img = Image.fromarray(mask).rotate(math.degrees(math.atan(slope)), expand=True,
                                       fillcolor=0, resample=Image.BILINEAR)
    a = np.asarray(img) > 127
    ys, xs = np.where(a)
    out = a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    return (out * 255).astype(np.uint8)

def ref_mask():
    im = Image.open(REF).convert('RGB')
    px = im.load(); w, h = im.size
    m = largest(px, w, h, lambda p: (p[0] + p[1] + p[2]) / 3 < 140)
    return barrel_level(m)

def our_mask(path):
    im = Image.open(path).convert('L')
    px = im.load(); w, h = im.size
    m = largest(px, w, h, lambda v: v > 120)
    return barrel_level(m)

def scaled(mask):
    h = max(1, round(mask.height * W / mask.width))
    return mask.resize((W, h), Image.LANCZOS)

def block(mask, dx, dy, H):
    a = np.zeros((H, W), dtype=bool)
    arr = np.asarray(mask) > 127
    h, w = arr.shape
    x0, y0 = max(0, dx), max(0, dy)
    x1, y1 = min(W, dx + w), min(H, dy + h)
    if x1 > x0 and y1 > y0:
        a[y0:y1, x0:x1] = arr[y0 - dy:y1 - dy, x0 - dx:x1 - dx]
    return a

def score(r, o):
    inter = np.logical_and(r, o).sum(); union = np.logical_or(r, o).sum()
    iou = float(inter / union) if union else 0.0
    rh = np.where(r.any(0), r.shape[0] - r[::-1].argmax(0) - r.argmax(0), 0)
    oh = np.where(o.any(0), o.shape[0] - o[::-1].argmax(0) - o.argmax(0), 0)
    rf = r.sum(0); of = o.sum(0)
    cols = (rh > 0) | (oh > 0)
    mae = float(np.abs(rh[cols] - oh[cols]).mean())
    mean = float(rh[cols].mean())
    profile = max(0.0, 1.0 - mae / mean) if mean else 0.0
    mass = float(np.corrcoef(rf[cols], of[cols])[0, 1]) if cols.any() else 0.0
    if not np.isfinite(mass): mass = 0.0
    return iou, profile, max(0.0, mass)

def main():
    ours_path, root = sys.argv[1], sys.argv[2]
    ref = scaled(Image.fromarray(ref_mask()))
    our_raw = our_mask(ours_path)
    # The photo's muzzle points right; keep whichever orientation agrees.
    best = None
    for flip in (False, True):
        our = scaled(Image.fromarray(np.fliplr(our_raw) if flip else our_raw))
        H = max(ref.height, our.height) + 24
        R = block(ref, 0, 0, H)
        base = (H - our.height) // 2 - (H - ref.height) // 2
        for dy in range(base - 12, base + 13, 2):
            for dx in range(-24, 25, 2):
                iou, _, _ = score(R, block(our, dx, dy, H))
                if best is None or iou > best[0]:
                    best = (iou, flip, dx, dy, our, H, R)
    iou0, flip, dx, dy, our, H, R = best
    O = block(our, dx, dy, H)
    iou, profile, mass = score(R, O)
    aspect_ref = ref.height / ref.width
    aspect_our = our.height / our.width
    aspect = max(0.0, 1.0 - abs(aspect_our - aspect_ref) / aspect_ref)
    composite = .40 * iou + .30 * profile + .15 * mass + .15 * aspect

    rgb = np.zeros((H, W, 3), dtype=np.uint8); rgb[..., 0] = 8; rgb[..., 1] = 10; rgb[..., 2] = 14
    rgb[R] = (214, 48, 74)
    rgb[O] = (40, 190, 220)
    rgb[R & O] = (255, 255, 255)
    os.makedirs(os.path.join(root, 'out/shape'), exist_ok=True)
    Image.fromarray(rgb).save(os.path.join(root, 'out/shape/overlay-lcd.png'))
    our.save(os.path.join(root, 'out/shape/ours-lcd-rect.png'))

    result = {
        'iou': round(iou, 4), 'outline': round(profile, 4), 'mass': round(mass, 4),
        'aspect': round(aspect, 4),
        'aspect_values': {'ref': round(aspect_ref, 3), 'ours': round(aspect_our, 3)},
        'composite': round(composite, 4),
        'flipped': bool(flip),
        'alignment': {'dx': dx, 'dy': dy},
    }
    print(json.dumps(result, indent=1))
    if '--save-baseline' in sys.argv:
        out = os.path.join(root, 'reports/art/wng-speed5/shape-baseline-lcd.json')
        json.dump(result, open(out, 'w'), indent=1)
        print('saved', out)

if __name__ == '__main__':
    main()
