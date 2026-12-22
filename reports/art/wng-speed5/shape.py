"""WNG Speed5 shape-first fidelity harness v5.

The marker is a sculpture before it is a surface. This scores the bare
silhouette (no loader, no air system) against the tankless reference photo:
IoU, upper/lower outline error, vertical mass distribution and aspect.
Details are not scored here; tools/art/sculptShot.ts renders the block.

Usage: python shape.py <ours-side.png> <repo-root> [--save-baseline]
"""
import json, os, sys
import numpy as np
from PIL import Image, ImageFilter

REF = r'C:\Users\JP\AppData\Local\Temp\opencode\ref-reddit.jpg'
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
    """Largest 4-connected blob of `ok` pixels; keeps interior holes as holes."""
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
    return Image.fromarray(np.frombuffer(bytes(best), dtype=np.uint8).reshape(h, w) * 255)

def ref_mask(path):
    im = Image.open(path).convert('RGB')
    th = max(1, round(im.height * W / im.width))
    im = im.resize((W, th))
    grey = np.asarray(im.convert('L')).astype(float)
    px = im.load()
    m = largest(px, W, th, lambda p: (p[0] + p[1] + p[2]) / 3 < 55)
    arr = np.asarray(m).copy()
    arr[:140, :] = 0                    # bed crease above the receiver
    # Cast shadow: the bed is lit from the left, so the marker throws a soft
    # shadow behind the grip that is nearly as dark as the gun itself, and a
    # plain threshold swallows it. The marker's solid black ends at a hard
    # edge, though: for every row, the rightmost really-black pixel (< 22)
    # bounds the gun. Cut everything more than a soft-edge margin beyond it;
    # rows with no solid black at all are pure shadow.
    solid = np.where(grey < 22, np.arange(grey.shape[1])[None, :], -1)
    edge = solid.max(axis=1)
    known = edge >= 0
    idx = np.arange(len(edge))
    edge = np.interp(idx, idx[known], edge[known])
    edge = np.maximum.reduce([np.roll(edge, k, axis=0) for k in range(-6, 7)]) if edge.size else edge
    margin = 12
    cut = edge + margin
    rows = np.arange(grey.shape[0])[:, None]
    arr[(np.arange(grey.shape[1])[None, :] > cut[:, None])] = 0
    arr[~known] = 0
    m = Image.fromarray(arr)
    return m.crop(m.getbbox())

def our_mask(path):
    im = Image.open(path).convert('L').transpose(Image.FLIP_LEFT_RIGHT)
    th = max(1, round(im.height * W / im.width))
    im = im.resize((W, th))
    px = im.load()
    m = largest(px, W, th, lambda v: v > 120)
    return m.crop(m.getbbox())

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
    ref = scaled(ref_mask(REF))
    our = scaled(our_mask(ours_path))
    H = max(ref.height, our.height) + 24
    R = block(ref, 0, 0, H)

    # Align the blocks on their bounding boxes, then refine translation.
    best = (-1.0, 0, 0)
    base = (H - our.height) // 2 - (H - ref.height) // 2
    for dy in range(base - 10, base + 11, 2):
        for dx in range(-20, 21, 2):
            iou, _, _ = score(R, block(our, dx, dy, H))
            if iou > best[0]: best = (iou, dx, dy)
    _, dx, dy = best
    O = block(our, dx, dy, H)
    iou, profile, mass = score(R, O)

    aspect_ref = ref.height / ref.width
    aspect_our = our.height / our.width
    aspect = max(0.0, 1.0 - abs(aspect_our - aspect_ref) / aspect_ref)
    composite = .40 * iou + .30 * profile + .15 * mass + .15 * aspect

    # Evidence: reference in red, ours in cyan, agreement in white.
    rgb = np.zeros((H, W, 3), dtype=np.uint8); rgb[..., 0] = 8; rgb[..., 1] = 10; rgb[..., 2] = 14
    rgb[R] = (214, 48, 74)
    rgb[O] = (40, 190, 220)
    rgb[R & O] = (255, 255, 255)
    os.makedirs(os.path.join(root, 'out/shape'), exist_ok=True)
    Image.fromarray(rgb).save(os.path.join(root, 'out/shape/overlay.png'))

    result = {
        'iou': round(iou, 4), 'outline': round(profile, 4), 'mass': round(mass, 4),
        'aspect': round(aspect, 4),
        'aspect_values': {'ref': round(aspect_ref, 3), 'ours': round(aspect_our, 3)},
        'composite': round(composite, 4),
        'alignment': {'dx': dx, 'dy': dy},
    }
    print(json.dumps(result, indent=1))
    if '--save-baseline' in sys.argv:
        out = os.path.join(root, 'reports/art/wng-speed5/shape-baseline.json')
        json.dump(result, open(out, 'w'), indent=1)
        print('saved', out)

if __name__ == '__main__':
    main()
