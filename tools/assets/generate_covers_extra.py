#!/usr/bin/env python3
"""
MUSICVERSE – supplementary artwork generator (original, procedurally drawn).

Creates the two remaining album covers (paper-planes, silver-linings) and the
artist avatar set. Run once; outputs go to server/public/covers and
server/public/avatars.

Requirements: pillow, numpy.
"""
from __future__ import annotations

import math
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
COVERS = os.path.join(ROOT, "server", "public", "covers")
AVATARS = os.path.join(ROOT, "server", "public", "avatars")
os.makedirs(COVERS, exist_ok=True)
os.makedirs(AVATARS, exist_ok=True)

FONT_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"


def radial_gradient(size, center, radius, color_in, color_out, power=1.6):
    w, h = size
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    d = np.sqrt((xx - center[0]) ** 2 + (yy - center[1]) ** 2) / radius
    m = np.clip(d, 0, 1) ** power
    a = np.array(color_in, np.float32)[None, None, :] * (1 - m[..., None]) + np.array(color_out, np.float32)[None, None, :] * m[..., None]
    return a


def linear_gradient(size, top, bottom, angle=90.0):
    w, h = size
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    ang = math.radians(angle)
    t = (xx / max(1, w - 1)) * math.cos(ang) + (yy / max(1, h - 1)) * math.sin(ang)
    t = (t - t.min()) / (t.max() - t.min() + 1e-9)
    a = np.array(top, np.float32)[None, None, :] * (1 - t[..., None]) + np.array(bottom, np.float32)[None, None, :] * t[..., None]
    return a


def add_noise(arr, amount=4.0, seed=0):
    rng = np.random.default_rng(seed)
    n = rng.normal(0, amount, arr.shape[:2] + (1,))
    return np.clip(arr + n, 0, 255)


def save(arr, path, blur=0.0):
    im = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB")
    if blur > 0:
        im = im.filter(ImageFilter.GaussianBlur(blur))
    im.save(path, quality=92)
    print("wrote", path, im.size)


# ---------------------------------------------------------------------------
# Cover: paper-planes  (twilight pastel sky, paper planes, wind trails)
# ---------------------------------------------------------------------------
def make_paper_planes(size=1024):
    rng = np.random.default_rng(42)
    sky = linear_gradient((size, size), (58, 46, 110), (247, 190, 170), angle=105)
    # warm sun glow
    glow = radial_gradient((size, size), (size * 0.68, size * 0.78), size * 0.62, (255, 214, 180), (0, 0, 0), power=1.8)
    arr = sky + glow * np.array([0.85, 0.75, 0.7])
    # clouds: soft blobs
    cloud = Image.new("L", (size, size), 0)
    cd = ImageDraw.Draw(cloud)
    for _ in range(26):
        cx, cy = rng.uniform(0, size), rng.uniform(size * 0.25, size * 0.9)
        rx, ry = rng.uniform(90, 260), rng.uniform(30, 80)
        cd.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=int(rng.uniform(40, 130)))
    cloud = cloud.filter(ImageFilter.GaussianBlur(28))
    ca = np.asarray(cloud, np.float32)[..., None] / 255.0
    arr = arr * (1 - ca * 0.55) + np.array([255, 236, 232], np.float32) * ca * 0.55
    im = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB")

    # wind trails
    layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ld = ImageDraw.Draw(layer)
    for k in range(5):
        pts = []
        x0, y0 = size * (0.05 + 0.03 * k), size * (0.92 - 0.13 * k)
        for i in range(90):
            t = i / 89
            x = x0 + t * size * 0.92
            y = y0 - t * size * 0.42 + math.sin(t * math.pi * 2.2 + k) * 26
            pts.append((x, y))
        ld.line(pts, fill=(255, 255, 255, 70 - k * 8), width=3)
    layer = layer.filter(ImageFilter.GaussianBlur(0.8))
    im = Image.alpha_composite(im.convert("RGBA"), layer)

    def plane(cx, cy, s, tilt, alpha=255, shade=(255, 255, 255)):
        pts_local = [(-1.0, 0.12), (1.0, 0.0), (-0.15, 0.34), (-0.28, 0.12), (-0.52, 0.62)]  # nose, wing, body, tail
        ct, st = math.cos(tilt), math.sin(tilt)
        def tr(p):
            return (cx + (p[0] * ct - p[1] * st) * s, cy + (p[0] * st + p[1] * ct) * s)
        shade = tuple(int(v) for v in shade)
        wing_dark = (int(shade[0] * 0.78), int(shade[1] * 0.78), int(shade[2] * 0.8))
        body = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        bd = ImageDraw.Draw(body)
        bd.polygon([tr(pts_local[0]), tr(pts_local[1]), tr(pts_local[2])], fill=shade + (alpha,))
        bd.polygon([tr(pts_local[0]), tr(pts_local[2]), tr(pts_local[3]), tr(pts_local[4])], fill=wing_dark + (alpha,))
        bd.line([tr((-0.15, 0.34)), tr((-0.28, 0.12))], fill=(190, 170, 200, alpha), width=max(1, int(s * 0.012)))
        return body

    planes = [(size * 0.62, size * 0.30, 150, -0.18, 255, (255, 255, 255)),
              (size * 0.30, size * 0.44, 92, -0.42, 235, (255, 244, 236)),
              (size * 0.80, size * 0.52, 66, 0.10, 210, (236, 228, 255)),
              (size * 0.46, size * 0.16, 48, -0.28, 190, (255, 255, 255)),
              (size * 0.16, size * 0.66, 54, -0.55, 170, (255, 240, 230))]
    for (cx, cy, s, tilt, alpha, shade) in planes:
        sh = plane(cx + s * 0.12, cy + s * 0.22, s, tilt, 50, (40, 30, 70))
        sh = sh.filter(ImageFilter.GaussianBlur(s * 0.08))
        im = Image.alpha_composite(im, sh)
        im = Image.alpha_composite(im, plane(cx, cy, s, tilt, alpha, shade))
    final = np.asarray(im.convert("RGB"), np.float32)
    final = add_noise(final, 2.5, 3)
    save(final, os.path.join(COVERS, "paper-planes.jpg"))


# ---------------------------------------------------------------------------
# Cover: silver-linings (storm clouds parting, silver-violet moonbeam, mirror lake)
# ---------------------------------------------------------------------------
def make_silver_linings(size=1024):
    rng = np.random.default_rng(7)
    arr = linear_gradient((size, size), (10, 12, 30), (28, 24, 58), angle=90)
    # stars in top 45%
    stars = np.zeros((size, size, 3), np.float32)
    yy, xx = np.mgrid[0:size, 0:size]
    for _ in range(240):
        sx, sy = rng.integers(0, size), rng.integers(0, int(size * 0.5))
        b = rng.uniform(90, 255)
        stars[sy, sx] = (b, b, min(255, b * 1.05))
    star_im = Image.fromarray(np.clip(stars, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6))
    arr = np.clip(arr + np.asarray(star_im, np.float32), 0, 255)

    # moon glow behind clouds
    mglow = radial_gradient((size, size), (size * 0.5, size * 0.30), size * 0.42, (196, 186, 255), (0, 0, 0), power=2.1)
    arr = np.clip(arr + mglow * np.array([0.95, 0.9, 1.0]), 0, 255)

    # beam of light from moon to lake
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    cx = size * 0.5
    width = size * (0.035 + 0.085 * (yy / size))
    beam = np.exp(-((xx - cx) / width) ** 2) * np.clip((yy / size - 0.22) / 0.3, 0, 1) * np.clip((0.80 - yy / size) / 0.18, 0, 1)
    arr = np.clip(arr + beam[..., None] * np.array([168, 150, 255], np.float32) * 0.75, 0, 255)

    # clouds (dark, layered)
    def cloud_layer(seed, n, y0, y1, blur, shade, alpha):
        r = np.random.default_rng(seed)
        cl = Image.new("L", (size, size), 0)
        d = ImageDraw.Draw(cl)
        for _ in range(n):
            ccx, ccy = r.uniform(-0.1, 1.1) * size, r.uniform(y0, y1) * size
            rx, ry = r.uniform(100, 300), r.uniform(40, 110)
            d.ellipse([ccx - rx, ccy - ry, ccx + rx, ccy + ry], fill=int(r.uniform(120, 255)))
        cl = cl.filter(ImageFilter.GaussianBlur(blur))
        a = np.asarray(cl, np.float32)[..., None] / 255.0 * alpha
        # make the beam punch a soft hole in the clouds
        hole = np.exp(-((xx - cx) / (size * 0.11)) ** 2) * np.clip((yy / size - 0.15) / 0.2, 0, 1) * np.clip((0.55 - yy / size) / 0.2, 0, 1)
        a = a * (1 - 0.82 * hole[..., None])
        return a, np.array(shade, np.float32)

    for (seed, n, y0, y1, blur, shade, alpha) in [
        (11, 22, 0.02, 0.34, 46, (20, 20, 46), 0.92),
        (12, 18, 0.70, 0.98, 40, (12, 12, 34), 0.95),
        (13, 16, 0.20, 0.46, 34, (34, 32, 74), 0.80),
    ]:
        a, col = cloud_layer(seed, n, y0, y1, blur, shade, alpha)
        # bright silver rim where cloud meets the moon glow
        arr = arr * (1 - a) + col * a

    # rim-light pass: add glow around the hole
    rim = radial_gradient((size, size), (size * 0.5, size * 0.33), size * 0.20, (210, 200, 255), (0, 0, 0), power=2.4)
    arr = np.clip(arr + rim * 0.55, 0, 255)

    # lake: horizon at 0.78
    horizon = int(size * 0.78)
    lake = arr[:horizon][::-1]  # mirror
    lake = np.asarray(Image.fromarray(np.clip(lake, 0, 255).astype(np.uint8)).resize((size, size - horizon)).filter(ImageFilter.GaussianBlur(2.2)), np.float32)
    lake = lake * 0.72 + np.array([8, 10, 24], np.float32) * 0.28
    arr[horizon:] = lake
    # horizon glow line
    arr[horizon - 2:horizon + 2] += np.array([60, 52, 110], np.float32)
    # shimmering ripple highlights on the beam path
    rngr = np.random.default_rng(5)
    for k in range(70):
        y = int(horizon + (size - horizon) * (k / 70) ** 1.25) + int(rngr.integers(-3, 4))
        if y >= size - 2:
            continue
        half = int(size * (0.02 + 0.09 * (k / 70)) * rngr.uniform(0.5, 1.2))
        x = int(size * 0.5 + rngr.normal(0, half * 0.8))
        arr[y, max(0, x - half):min(size, x + half)] += np.array([90, 82, 170], np.float32) * rngr.uniform(0.4, 1.0)
    arr = add_noise(arr, 2.2, 9)
    save(arr, os.path.join(COVERS, "silver-linings.jpg"))


# ---------------------------------------------------------------------------
# Artist avatars: gradient portrait discs with soft light + initials glyph ring
# ---------------------------------------------------------------------------
AVATAR_SPECS = [
    ("luna-veil", (139, 92, 246), (56, 189, 248), "LV"),
    ("kairo-nova", (236, 72, 153), (139, 92, 246), "KN"),
    ("minh-anh", (56, 189, 248), (52, 211, 153), "MA"),
    ("paper-sky", (251, 191, 36), (236, 72, 153), "PS"),
    ("moc-mien", (249, 115, 22), (239, 68, 68), "MM"),
    ("nocturne-club", (99, 102, 241), (236, 72, 153), "NC"),
]


def make_avatar(slug, c1, c2, initials, size=512):
    rng = np.random.default_rng(abs(hash(slug)) % 2 ** 31)
    arr = radial_gradient((size, size), (size * 0.32, size * 0.28), size * 0.95, c1, c2, power=1.25)
    # bokeh lights
    im = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).convert("RGBA")
    lights = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ld = ImageDraw.Draw(lights)
    for _ in range(14):
        x, y = rng.uniform(0, size), rng.uniform(0, size)
        r = rng.uniform(20, 95)
        a = int(rng.uniform(16, 52))
        ld.ellipse([x - r, y - r, x + r, y + r], fill=(255, 255, 255, a))
    lights = lights.filter(ImageFilter.GaussianBlur(10))
    im = Image.alpha_composite(im, lights)
    # silhouette bust (abstract)
    sil = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sil)
    sd.ellipse([size * 0.34, size * 0.20, size * 0.66, size * 0.56], fill=(16, 14, 34, 168))
    sd.ellipse([size * 0.14, size * 0.55, size * 0.86, size * 1.25], fill=(16, 14, 34, 168))
    sil = sil.filter(ImageFilter.GaussianBlur(2))
    im = Image.alpha_composite(im, sil)
    # initials
    d = ImageDraw.Draw(im)
    try:
        font = ImageFont.truetype(FONT_BOLD, int(size * 0.13))
    except Exception:
        font = ImageFont.load_default()
    txt = initials
    tb = d.textbbox((0, 0), txt, font=font)
    tw, th = tb[2] - tb[0], tb[3] - tb[1]
    d.text(((size - tw) / 2 - tb[0], size * 0.78 - th / 2 - tb[1]), txt, font=font, fill=(255, 255, 255, 225))
    out = im.convert("RGB")
    out.save(os.path.join(AVATARS, f"{slug}.jpg"), quality=90)
    print("wrote avatar", slug, out.size)


if __name__ == "__main__":
    make_paper_planes()
    make_silver_linings()
    for slug, c1, c2, ini in AVATAR_SPECS:
        make_avatar(slug, c1, c2, ini)
