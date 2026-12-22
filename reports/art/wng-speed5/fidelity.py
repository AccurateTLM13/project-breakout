"""WNG Speed5 fidelity harness v4: geometry vs documented real-dimension targets.

Composite = .35*landmarks + .40*ratios + .15*features + .10*iou_diag.
Photo IoU is diagnostic only (perspective-biased). Update LM / OUR_RATIOS /
SCAN needles whenever geometry changes, and record the change in the commit.
Usage: python fidelity.py <ours-side.png> <repo-root> [--save-baseline]
"""
import json, math, os, sys
from PIL import Image

W = 700
# --- Geometry landmarks for the CURRENT build (update per iteration). ---
LM = {
    'barrelFraction': {'ours': (545 - 212) / 777, 'target': 0.44},
    'gripRakeDeg': {'ours': round(math.degrees(math.atan2(85.5 - 53.5, 95.5)), 1), 'target': 19.0},
    'foregripTiltDeg': {'ours': 4.0, 'target': 4.0},
    'tankFrac': {'ours': 248 / 777, 'target': 0.33},
    'feedneckBehindFront': {'ours': (212 - 150) / 777, 'target': 0.085},
}
# Ratio landmarks from geometry (bodyRun = body top to frame bottom = 51).
OUR_RATIOS = {'tank_/body': 76 / 51, 'barrel/body': 23 / 51, 'guardOpen/grip': 64.4 / 56.2}
TARGET_RATIOS = {'tank_/body': 1.25, 'barrel/body': 0.45, 'guardOpen/grip': 1.1}

def flood(px, w, h, seeds, ok):
    seen = bytearray(w * h); stack = []
    for (x, y) in seeds:
        if 0 <= x < w and 0 <= y < h and not seen[y * w + x] and ok(px[x, y]):
            seen[y * w + x] = 1; stack.append(y * w + x)
    while stack:
        i = stack.pop(); x, y = i % w, i // w
        for nx, ny in ((x-1,y),(x+1,y),(x,y-1),(x,y+1)):
            if 0 <= nx < w and 0 <= ny < h:
                j = ny * w + nx
                if not seen[j] and ok(px[nx, ny]):
                    seen[j] = 1; stack.append(j)
    return seen

def ref_mask(path):
    im = Image.open(path).convert('RGB')
    th = max(1, round(im.height * W / im.width))
    im = im.resize((W, th))
    px = im.load()
    def dark(p):
        r, g, b = p
        return (r + g + b) / 3 < 115 and max(r, g, b) - min(r, g, b) < 55
    seed = (round(0.66 * (W - 1)), round(0.43 * (th - 1)))
    grow = flood(px, W, th, [seed], dark)
    border = [(x, 0) for x in range(W)] + [(x, th - 1) for x in range(W)] + \
             [(0, y) for y in range(th)] + [(W - 1, y) for y in range(th)]
    bg = bytearray(W * th); stack = []
    def bseed(x, y):
        i = y * W + x
        if not bg[i] and not grow[i]:
            bg[i] = 1; stack.append(i)
    for (x, y) in border: bseed(x, y)
    while stack:
        i = stack.pop(); x, y = i % W, i // W
        for nx, ny in ((x-1,y),(x+1,y),(x,y-1),(x,y+1)):
            if 0 <= nx < W and 0 <= ny < th:
                j = ny * W + nx
                if not bg[j] and not grow[j]:
                    bg[j] = 1; stack.append(j)
    m = Image.new('L', (W, th), 0); mp = m.load()
    for y in range(th):
        for x in range(W):
            i = y * W + x
            mp[x, y] = 1 if (grow[i] or not bg[i]) else 0
    return m.crop(m.getbbox())

def our_mask(path):
    im = Image.open(path).convert('L').transpose(Image.FLIP_LEFT_RIGHT)
    th = max(1, round(im.height * W / im.width))
    im = im.resize((W, th))
    px = im.load()
    m = Image.new('L', (W, th), 0); mp = m.load()
    for y in range(th):
        for x in range(W):
            mp[x, y] = 1 if px[x, y] > 120 else 0
    border = [(x, 0) for x in range(W)] + [(x, th - 1) for x in range(W)] + \
             [(0, y) for y in range(th)] + [(W - 1, y) for y in range(th)]
    bg = flood(mp, W, th, border, lambda v: not v)
    out = Image.new('L', (W, th), 0); op = out.load()
    for y in range(th):
        for x in range(W):
            if mp[x, y] and not bg[y * W + x]:
                op[x, y] = 1
    return out.crop(out.getbbox())

def norm(mask):
    h = max(1, round(mask.height * W / mask.width))
    return mask.resize((W, h))

def main():
    ours_path, root = sys.argv[1], sys.argv[2]
    ref = norm(ref_mask(r'C:\Users\JP\AppData\Local\Temp\opencode\ref-reddit.jpg'))
    our = norm(our_mask(ours_path))
    H = max(ref.height, our.height)
    def canvas(m):
        c = Image.new('L', (W, H), 0); c.paste(m, (0, 0)); return c.load()
    rp, op = canvas(ref), canvas(our)
    inter = union = 0
    ref_h = [0] * W; our_h = [0] * W
    for x in range(W):
        rc = [y for y in range(H) if rp[x, y]]; oc = [y for y in range(H) if op[x, y]]
        if rc: ref_h[x] = max(rc) - min(rc) + 1
        if oc: our_h[x] = max(oc) - min(oc) + 1
        for y in range(H):
            a, b = rp[x, y], op[x, y]
            if a and b: inter += 1
            if a or b: union += 1
    iou = inter / union if union else 0.0
    cols = [x for x in range(W) if ref_h[x] or our_h[x]]
    mae = sum(abs(ref_h[x] - our_h[x]) for x in cols) / len(cols)
    mean_ref = sum(ref_h[x] for x in cols) / len(cols)
    profile = max(0.0, 1.0 - mae / mean_ref) if mean_ref else 0.0
    bins = []
    for b in range(20):
        xs = [x for x in cols if b * W // 20 <= x < (b + 1) * W // 20]
        if xs:
            bins.append({'bin': b, 'err': round(sum(abs(ref_h[x]-our_h[x]) for x in xs)/len(xs), 1),
                         'refH': round(sum(ref_h[x] for x in xs)/len(xs), 1),
                         'ourH': round(sum(our_h[x] for x in xs)/len(xs), 1)})
    bins.sort(key=lambda d: -d['err'])
    def rscore(a, b): return max(0.0, 1.0 - abs(a - b) / b) if b else 0.0
    rdetail = {k: round(rscore(OUR_RATIOS[k], TARGET_RATIOS[k]), 3) for k in OUR_RATIOS}
    ratio_score = sum(rdetail.values()) / len(rdetail)
    def lscore(v, t): return max(0.0, 1.0 - abs(v - t) / max(t, 0.05 if t < 3 else t))
    lm = {k: round(lscore(v['ours'], v['target']), 3) for k, v in LM.items()}
    landmarks = sum(lm.values()) / len(lm)
    src = ''
    for rel in ('src/arena/WngSpeed5.ts', 'src/arena/wngHardware.ts'):
        src += open(os.path.join(root, rel), encoding='utf-8').read()
    feats = {
        'eyeBand': 'Eye-cover band', 'torx screws': 'torx(b', 'knurled clamp': 'knurledRing(b',
        'clamp lever': "b.box('#0d0f14', 164", 'tube seam': "'#2a050c'",
        'milling slots': "'#3d060f'", 'rail inset': "'#5f0819'",
        'rear bolt nub': "c8102e', 0, -4", 'grip badge patch': '58 + 36 * u',
        'finger grooves': 'fx + 1', 'guard ribbon': 'plate(b, black, 5.6',
        'trigger blade': "plate(b, red, 4", 'foregrip capsule': 'b.oval',
        'foregrip screw': "185.5, -80", 'macro fitting': 'downFitting(b',
        'hose loop': "'#a30d29'", 'asa knob': "knurledRing(b, '#11141b'",
        'asa gauge': 'CircleGeometry(3.1', 'barrel hex': 'hexFlat(b',
        'barrel steps': '252, 11.6', 'barrel porting': '490 + i * 6.8',
        'hopper window': 'reservoirWidth(hopperProfile, x, y) + 1.1',
        'hopper lid lip': 'TorusGeometry(33', 'pad dial': '32.2, 88',
        'pad led': "'#63e6a8'", 'tank band': "tube(accent, 0, -169",
    }
    found = {k: (v in src) for k, v in feats.items()}
    features = sum(found.values()) / len(found)
    composite = .35 * landmarks + .40 * ratio_score + .15 * features + .10 * iou
    result = {
        'iou_diag': round(iou, 4), 'profile_diag': round(profile, 4),
        'landmarks': round(landmarks, 4), 'lm_detail': lm,
        'ratios': round(ratio_score, 4), 'ratio_detail': rdetail,
        'ratio_values': {'our': OUR_RATIOS, 'target': TARGET_RATIOS},
        'features': round(features, 4),
        'missing_features': [k for k, v in found.items() if not v],
        'composite': round(composite, 4),
        'worst_bins': bins[:5],
        'aspect': {'ref': round(ref.height / W, 3), 'our': round(our.height / W, 3)},
    }
    print(json.dumps(result, indent=1))
    if '--save-baseline' in sys.argv:
        out = os.path.join(root, 'reports/art/wng-speed5/fidelity-baseline.json')
        json.dump(result, open(out, 'w'), indent=1)
        print('saved', out)

if __name__ == '__main__':
    main()
