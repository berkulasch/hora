"""Render the Hora "Couronne" mark (case + crown, hands at 09:05) into every app asset.
Geometry mirrors src/components/Logo.tsx (viewBox 0 0 110 100)."""
import math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageChops

OUT = sys.argv[1]

def hexrgb(h): h = h.lstrip('#'); return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))

def metal(stops, size, angle):
    y, x = np.mgrid[0:size, 0:size].astype(np.float32) / size
    t = math.radians(angle)
    p = np.clip((x - .5) * math.sin(t) + (y - .5) * math.cos(t) + .5, 0, 1)
    cols = np.array([hexrgb(c) for c in stops], np.float32); pos = np.linspace(0, 1, len(stops))
    out = np.stack([np.interp(p, pos, cols[:, ch]) for ch in range(3)], -1)
    return Image.fromarray(out.astype(np.uint8))

def radial_bg(size, inner='#151517', outer='#060607', cy=0.42, reach=0.85):
    y, x = np.mgrid[0:size, 0:size].astype(np.float32) / size
    d = np.clip(np.sqrt((x - .5) ** 2 + (y - cy) ** 2) / reach, 0, 1) ** 1.4
    a, b = np.array(hexrgb(inner), np.float32), np.array(hexrgb(outer), np.float32)
    return Image.fromarray((a * (1 - d[..., None]) + b * d[..., None]).astype(np.uint8))

GOLD = ['#FBF0D2', '#E6CF96', '#C8A96A', '#9C7D46', '#7A6034']
STEEL = ['#FFFFFF', '#F2EEE6', '#D6CFC2', '#B9B1A3']

def masks(S, width_frac, knurl=True):
    """Return (case_mask, hands_mask, knurl_mask, pin_mask) with the dial centred.
    The crown hangs off to the right; centring the whole bbox instead pushed the
    dial visibly left of the icon's centre."""
    u = S * width_frac / 105.0
    ox, oy = S / 2 - 50 * u, S / 2 - 50 * u
    P = lambda x, y: (ox + x * u, oy + y * u)
    case, hands, kn, pin = (Image.new('L', (S, S), 0) for _ in range(4))
    d = ImageDraw.Draw(case)
    cx, cy = P(50, 50)
    ro, ri = 46.5 * u, 37.5 * u
    d.ellipse([cx - ro, cy - ro, cx + ro, cy + ro], fill=255)
    d.ellipse([cx - ri, cy - ri, cx + ri, cy + ri], fill=0)
    d.rectangle([*P(95, 46.5), *P(100.5, 53.5)], fill=255)
    d.rounded_rectangle([*P(100, 41.5), *P(108.5, 58.5)], radius=2.2 * u, fill=255)
    hd = ImageDraw.Draw(hands)
    for (x2, y2), w in (((30, 49.1), 5.0), ((64, 25.8), 4.4)):
        a, b = P(50, 50), P(x2, y2); r = w * u / 2
        hd.line([a, b], fill=255, width=int(round(w * u)))
        for (px, py) in (a, b): hd.ellipse([px - r, py - r, px + r, py + r], fill=255)
    pd = ImageDraw.Draw(pin); pc = P(50, 50); pr = 3.6 * u
    pd.ellipse([pc[0] - pr, pc[1] - pr, pc[0] + pr, pc[1] + pr], fill=255)
    if knurl:
        kd = ImageDraw.Draw(kn)
        for i in range(1, 7):
            y = 41.5 + 17 * i / 7
            kd.line([P(101.8, y), P(106.7, y)], fill=140, width=max(1, int(0.55 * u)))
    return case, hands, kn, pin

def paint(base, mask, fill, S, alpha=110):
    if base.mode == 'RGB':
        sh = mask.filter(ImageFilter.GaussianBlur(S * 0.006))
        sh = ImageChops.offset(sh, 0, int(S * 0.005)).point(lambda v: v * alpha // 255)
        base.paste((0, 0, 0), (0, 0, S, S), sh)
    base.paste(fill, (0, 0), mask)

def render(size, width_frac, bg=True, knurl=True, ss=4):
    S = size * ss
    case, hands, kn, pin = masks(S, width_frac, knurl)
    img = radial_bg(S) if bg else Image.new('RGBA', (S, S), (0, 0, 0, 0))
    gold, steel = metal(GOLD, S, -25), metal(STEEL, S, -25)
    if img.mode == 'RGBA':
        for m, f in ((case, gold), (hands, steel), (pin, gold)):
            layer = f.convert('RGBA'); layer.putalpha(m)
            img = Image.alpha_composite(img, layer)
        dark = Image.new('RGBA', (S, S), hexrgb('#6E552C') + (0,)); dark.putalpha(kn)
        img = Image.alpha_composite(img, dark)
    else:
        paint(img, case, gold, S); paint(img, hands, steel, S, 140); paint(img, pin, gold, S, 0)
        img.paste(hexrgb('#6E552C'), (0, 0, S, S), kn)
    return img.resize((size, size), Image.LANCZOS)

def silhouette(size, width_frac, ss=4):
    S = size * ss
    case, hands, _, pin = masks(S, width_frac, knurl=False)
    a = ImageChops.lighter(ImageChops.lighter(case, hands), pin)
    img = Image.new('RGBA', (S, S), (255, 255, 255, 0)); img.putalpha(a)
    return img.resize((size, size), Image.LANCZOS)

render(1024, 0.60).save(os.path.join(OUT, 'icon.png'))
render(1024, 0.50, bg=False).save(os.path.join(OUT, 'adaptive-icon.png'))
render(64, 0.78, knurl=False, ss=16).save(os.path.join(OUT, 'favicon.png'))
render(1200, 0.86, bg=False).save(os.path.join(OUT, 'splash.png'))
silhouette(96, 0.86, ss=16).save(os.path.join(OUT, 'notification-icon.png'))
print('done')
