"""Compose the Coulée reel: 1080x1920 at 30 fps.

One unbroken scroll (tools/reel/capture.mjs), seen from four positions. Each
new position starts on the exact frame where the last one stopped, so the page
never jumps. Screen content stays inside the screens. The first position shows
the laptop alone; the other three show a laptop and a phone.

Usage: python -I tools/reel/compose.py raw/reel [first_frame end_frame]
"""
import sys, os
import numpy as np
import cv2

BASE = sys.argv[1]
SCROLL = os.path.join(BASE, "scroll")
OUT = os.path.join(SCROLL, "out")
os.makedirs(OUT, exist_ok=True)
OW, OH = 1080, 1920
END_FADE, END_HOLD = 14, 75


def ease(t):
    t = min(1.0, max(0.0, t))
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t


class Room:
    def __init__(self, file, screens):
        img = cv2.imread(os.path.join(BASE, file)).astype(np.float32)
        self.h, self.w = img.shape[:2]
        b, g, r = img[..., 0], img[..., 1], img[..., 2]
        gr = g - np.maximum(r, b)
        self.screens = {}
        any_screen = np.zeros(gr.shape, np.uint8)
        for name, quad in screens.items():
            poly = np.zeros(gr.shape, np.uint8)
            cv2.fillPoly(poly, [np.array(quad, np.int32)], 1)
            poly = cv2.dilate(poly, np.ones((9, 9), np.uint8))
            a = np.clip((gr - 18) / 45.0, 0, 1) * poly
            # well inside the screen, a warm light reflection (yellow-green) is screen too
            inside = np.zeros(gr.shape, np.uint8)
            cv2.fillPoly(inside, [np.array(quad, np.int32)], 1)
            inside = cv2.erode(inside, np.ones((5, 5), np.uint8))
            a[(inside > 0) & (g - b > 45) & (g > r - 18)] = 1
            a = cv2.dilate(a, np.ones((3, 3), np.uint8), iterations=2)
            a = cv2.GaussianBlur(a, (0, 0), 0.8)
            self.screens[name] = (quad, a.astype(np.float32))
            any_screen |= poly
        # green spill outside the screens becomes a reflection map, then is neutralised
        refl = np.clip((gr - 4) / 40.0, 0, 1) * (1 - any_screen)
        self.refl = cv2.GaussianBlur(refl, (0, 0), 3).astype(np.float32)
        top_screen_bottom = min(max(p[1] for p in q) for q in screens.values())
        below = (np.arange(self.h)[:, None] > top_screen_bottom - 40).astype(np.float32)
        avg_gr = g - (r + b) / 2
        m = np.maximum(np.clip((gr + 2) / 12.0, 0, 1), np.clip((avg_gr - 2) / 10.0, 0, 1) * below) * (1 - any_screen)
        m = cv2.GaussianBlur(m.astype(np.float32), (0, 0), 2)
        img[..., 1] = g * (1 - m) + np.minimum(g, (r + b) / 2) * m
        self.img = cv2.GaussianBlur(img, (0, 0), 0.5)


# screen corners are in each photo's own pixels: top left, top right, bottom right, bottom left
PHOTOS = {
    "alone": ("room-2-laptop.png", {"laptop": [(195, 1202), (904, 1167), (966, 1640), (255, 1734)]}),
    "front": ("angle-1-front.png", {"laptop": [(253, 1283), (1038, 1283), (1042, 1731), (248, 1731)],
                                    "phone": [(1220, 1505), (1384, 1508), (1384, 1849), (1220, 1846)]}),
    "high": ("angle-2-high.png", {"laptop": [(353, 868), (1201, 657), (1310, 1198), (497, 1454)],
                                  "phone": [(139, 1712), (394, 1612), (852, 1896), (583, 2018)]}),
    "side": ("angle-3-side.png", {"laptop": [(677, 1037), (1392, 1093), (1291, 1680), (588, 1547)],
                                  "phone": [(440, 1239), (608, 1260), (477, 1745), (312, 1708)]}),
}
# (photo, first scroll frame, camera keys as (frames into the shot, centre x, centre y, zoom))
SHOTS = [
    ("alone", 0,   [(0, 581, 1436, 1.86), (24, 581, 1436, 1.83), (184, 622, 1505, 1.44)]),
    ("front", 185, [(0, 816, 1590, 1.215), (264, 822, 1600, 1.272)]),
    ("high",  450, [(0, 732, 1350, 1.262), (249, 728, 1335, 1.218)]),
    ("side",  700, [(0, 848, 1420, 1.262), (420, 852, 1440, 1.328)]),
]
S0 = max(OW / 1536, OH / 2720)
_rooms = {}


def room(name):
    if name not in _rooms:
        _rooms[name] = Room(*PHOTOS[name])
    return _rooms[name]


def cam_matrix(r, cx, cy, z):
    s = S0 * z
    cx = min(max(cx, OW / 2 / s), r.w - OW / 2 / s)
    cy = min(max(cy, OH / 2 / s), r.h - OH / 2 / s)
    return np.float32([[s, 0, OW / 2 - s * cx], [0, s, OH / 2 - s * cy]])


def warp_to(content, quad):
    h, w = content.shape[:2]
    src = np.float32([(0, 0), (w, 0), (w, h), (0, h)])
    M = cv2.getPerspectiveTransform(src, np.float32(quad))
    return cv2.warpPerspective(content, M, (OW, OH), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT)


def on_screen(quad, M, k=0.012):
    """The quad in output pixels, a touch larger so no green rim shows."""
    cx = sum(p[0] for p in quad) / 4
    cy = sum(p[1] for p in quad) / 4
    return [(M[0, 0] * (x + (x - cx) * k) + M[0, 2], M[1, 1] * (y + (y - cy) * k * 1.4) + M[1, 2]) for x, y in quad]


def render(r, cam, contents):
    M = cam_matrix(r, *cam)
    frame = cv2.warpAffine(r.img, M, (OW, OH), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    lit = np.zeros((OH, OW, 3), np.float32)
    covered = np.zeros((OH, OW, 1), np.float32)
    for name, content in contents.items():
        if name not in r.screens:
            continue
        quad, alpha_full = r.screens[name]
        a = cv2.warpAffine(alpha_full, M, (OW, OH), flags=cv2.INTER_LINEAR)[..., None]
        c = content.astype(np.float32) * 0.94 + 3
        # shrink first so fine lines do not shimmer when the screen is small
        side = max(np.hypot(quad[1][0] - quad[0][0], quad[1][1] - quad[0][1]), np.hypot(quad[2][0] - quad[1][0], quad[2][1] - quad[1][1]) * 0.6)
        want = side * M[0, 0] * 1.5
        if want < c.shape[1]:
            c = cv2.resize(c, (int(want), int(c.shape[0] * want / c.shape[1])), interpolation=cv2.INTER_AREA)
        warped = warp_to(c, on_screen(quad, M))
        frame = frame * (1 - a) + warped * a
        lit += warped * a
        covered = np.maximum(covered, a)
    # the screens light the room: reflections where the green spill was, and a soft glow
    mean = contents["laptop"].reshape(-1, 3).mean(0)
    refl = cv2.warpAffine(r.refl, M, (OW, OH), flags=cv2.INTER_LINEAR)[..., None]
    frame = frame + refl * mean * 0.7
    small = cv2.resize(lit, (OW // 8, OH // 8), interpolation=cv2.INTER_AREA)
    glow = cv2.resize(cv2.GaussianBlur(small, (0, 0), 7), (OW, OH), interpolation=cv2.INTER_LINEAR)
    return frame + glow * 0.3 * (1 - covered)


def files(device):
    d = os.path.join(SCROLL, device)
    return [os.path.join(d, f) for f in sorted(os.listdir(d)) if f.endswith(".jpg")]


LAP, PHONE = files("lap"), files("phone")
N = len(LAP)          # the phone recording matches it frame for frame


def camera(keys, f):
    i = 0
    while i < len(keys) - 2 and f > keys[i + 1][0]:
        i += 1
    a, b = keys[i], keys[i + 1]
    t = ease((f - a[0]) / (b[0] - a[0]))
    return lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3], b[3], t)


def frame_at(f):
    name, start, keys = [shot for shot in SHOTS if shot[1] <= f][-1]
    contents = {"laptop": cv2.imread(LAP[min(f, N - 1)]), "phone": cv2.imread(PHONE[min(f, len(PHONE) - 1)])}
    return render(room(name), camera(keys, f - start), contents)


def save(i, img):
    cv2.imwrite(os.path.join(OUT, f"{i:04d}.jpg"), np.clip(img, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 94])


def work(f):
    """Frame f of the finished reel: the scroll, its fade out, then the end card."""
    cv2.setNumThreads(1)
    if f < N:
        img = frame_at(f)
        if f >= N - END_FADE:
            img = img * (1 - ease((f - (N - END_FADE)) / (END_FADE - 1)))
    else:
        end = cv2.imread(os.path.join(SCROLL, "endcard", "0000.png")).astype(np.float32)
        img = end * ease((f - N) / 12)
    save(f, img)


if __name__ == "__main__":
    from multiprocessing import Pool
    first, last = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (0, N + END_HOLD)
    if last > len(PHONE) and len(PHONE) < N:
        sys.exit(f"the phone recording has {len(PHONE)} of {N} frames")
    with Pool(8) as pool:
        pool.map(work, range(first, last), chunksize=4)
    print("frames", first, "to", last, "of", N + END_HOLD)
