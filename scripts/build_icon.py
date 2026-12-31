from pathlib import Path

from PIL import Image, ImageDraw

S = 20  # 36 SVG units -> 720 px working canvas, downsampled to 180 px
W = 36 * S
img = Image.new("RGBA", (W, W), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
d.rounded_rectangle([0, 0, W - 1, W - 1], radius=9 * S, fill="#1f2a44")

FERN = "#f4e7c3"


def P(x, y):
    return (x * S, y * S)


def polyline(points, width, color, closed=False):
    pts = [P(*p) for p in points]
    if closed:
        pts = pts + [pts[0]]
    d.line(pts, fill=color, width=width, joint="curve")
    r = width / 2
    for px, py in pts:
        d.ellipse([px - r, py - r, px + r, py + r], fill=color)


stroke_w = int(round(1.7 * S))

cx, cy, r = 18.0, 13.5, 8.6
d.ellipse(
    [(cx - r) * S, (cy - r) * S, (cx + r) * S, (cy + r) * S],
    outline=FERN,
    width=stroke_w,
)

diamond = [(18, 4.9), (22.3, 13.5), (18, 22.1), (13.7, 13.5)]
polyline(diamond, stroke_w, FERN, closed=True)
polyline([(13.7, 13.5), (22.3, 13.5)], stroke_w, FERN)
polyline([(18, 22.1), (18, 25.7)], stroke_w, FERN)


def bezier(p0, p1, p2, p3, n=48):
    pts = []
    for i in range(n + 1):
        t = i / n
        mt = 1 - t
        x = mt**3 * p0[0] + 3 * mt * mt * t * p1[0] + 3 * mt * t * t * p2[0] + t**3 * p3[0]
        y = mt**3 * p0[1] + 3 * mt * mt * t * p1[1] + 3 * mt * t * t * p2[1] + t**3 * p3[1]
        pts.append((x, y))
    return pts


def leaf(parts, color=FERN):
    pts = []
    for part in parts:
        pts.extend(bezier(*part)[:-1])
    d.polygon([P(*p) for p in pts], fill=color)


leaf([
    ((18, 26.6), (16.3, 27.2), (15.6, 28.5), (15.8, 30.4)),
    ((15.8, 30.4), (17.5, 30.0), (18.1, 28.5), (18, 26.6)),
])
leaf([
    ((18, 26.6), (19.7, 27.2), (20.4, 28.5), (20.2, 30.4)),
    ((20.2, 30.4), (18.5, 30.0), (17.9, 28.5), (18, 26.6)),
])

out = img.resize((180, 180), Image.LANCZOS)
out_path = Path(__file__).resolve().parent.parent / "assets" / "icon-180.png"
out_path.parent.mkdir(parents=True, exist_ok=True)
out.save(out_path, optimize=True)
print("wrote", out_path, out.size, out_path.stat().st_size, "bytes")
