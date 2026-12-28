#!/usr/bin/env python3
"""Draws the README map preview (assets/circuit-map.png) and hero preview
(assets/image.png) from the live track geometry exported by
scripts/export-map-data.mjs. Requires Pillow.

Run:
  node scripts/export-map-data.mjs /tmp/mogdo-map-data.json
  python3 scripts/generate-map-preview.py /tmp/mogdo-map-data.json assets

All colours are pre-blended opaque RGB (no alpha compositing on the main
canvas), so the output looks identical on every Pillow build.
"""
import json
import math
import sys
from PIL import Image, ImageDraw, ImageFont

DATA_PATH = sys.argv[1] if len(sys.argv) > 1 else '/tmp/mogdo-map-data.json'
OUT_DIR = sys.argv[2] if len(sys.argv) > 2 else 'assets'
data = json.load(open(DATA_PATH))
points = data['points']
zones = data['zones']
grid = data['grid']
TOTAL_KM = data['totalLength'] / 1000.0

BG = (10, 16, 30)
PANEL = (8, 14, 26)
FONT_CACHE = {}


def font(size):
    if size not in FONT_CACHE:
        try:
            FONT_CACHE[size] = ImageFont.load_default(size=size)
        except TypeError:
            FONT_CACHE[size] = ImageFont.load_default()
    return FONT_CACHE[size]


def mix(c1, c2, t):
    t = max(0.0, min(1.0, t))
    return tuple(int(round(c1[i] + (c2[i] - c1[i]) * t)) for i in range(3))


def hexrgb(c):
    return tuple(int(c[i:i + 2], 16) for i in (1, 3, 5))


ZONE_HEX = {
    'city': '#6dd4ff', 'mountain': '#8fd67a', 'beach': '#ffd48a',
    'desert': '#f2b45f', 'city-return': '#6dd4ff',
}


def zone_color(u):
    for z in zones:
        if z['start'] <= u < z['end']:
            return hexrgb(ZONE_HEX[z['name']])
    return hexrgb('#6dd4ff')


def terrain_color(h, zone):
    if h < -0.65:
        d = min(1.0, (-0.65 - h) / 11.5)
        return mix((34, 96, 134), (12, 46, 80), d)
    if zone == 3:
        if h < -0.15:
            return (176, 160, 122)   # wet sand
        if h < 7.5:
            return mix((226, 202, 150), (202, 176, 126), min(1.0, max(0.0, h / 7.5)))
        return mix((80, 114, 74), (64, 94, 64), min(1.0, (h - 7.5) / 20))
    if zone == 2:
        if h > 62:
            return mix((118, 126, 126), (176, 182, 184), min(1.0, (h - 62) / 55))
        if h > 30:
            return mix((78, 106, 70), (122, 130, 124), (h - 30) / 32)
        if h < 1.2:
            return (62, 82, 66)
        return mix((56, 86, 58), (78, 106, 70), max(0.0, h / 30))
    if zone == 4:
        v = 0.5 + 0.5 * math.sin(h * 1.7)
        return mix((190, 158, 104), (216, 186, 130), v)
    # zone 1: city band — slate blocks with a hint of green for parkland
    v = 0.5 + 0.5 * math.sin(h * 2.3)
    return mix((54, 66, 84), (48, 62, 72), v)


def draw_map(img, box, scale, center_world):
    """Top-down 4-zone map inside the pixel rect `box` = (x0,y0,x1,y1)."""
    draw = ImageDraw.Draw(img)
    x0, y0, x1, y1 = box
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    wcx, wcz = center_world

    def px(x, z):
        return (cx + (x - wcx) * scale, cy - (z - wcz) * scale)

    # ── Background grid (opaque, pre-blended)
    step_px = 72
    for gx in range(int(x0), int(x1) + 1, step_px):
        draw.line([(gx, y0), (gx, y1)], fill=(21, 30, 50), width=1)
    for gy in range(int(y0), int(y1) + 1, step_px):
        draw.line([(x0, gy), (x1, gy)], fill=(21, 30, 50), width=1)

    # ── Terrain field, clipped to the map box
    for r, row in enumerate(grid['cells']):
        z = grid['minZ'] + r * grid['step']
        for c, (h, zone) in enumerate(row):
            x = grid['minX'] + c * grid['step']
            ux, uy = px(x - grid['step'] * 0.5, z + grid['step'] * 0.5)
            vx, vy = px(x + grid['step'] * 0.5, z - grid['step'] * 0.5)
            if vx < x0 or ux > x1 or uy < y0 or vy > y1:
                continue
            draw.rectangle([ux, uy, vx + 1, vy + 1], fill=terrain_color(h, zone))

    # Darken the terrain a touch with a translucent overlay layer so the road pops.
    overlay = Image.new('RGBA', img.size, (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    od.rectangle([x0, y0, x1, y1], fill=(6, 11, 22, 64))
    img.alpha_composite(overlay)
    draw = ImageDraw.Draw(img)

    # Clip the map strictly to the map box by pasting the box region only:
    road = [px(p['x'], p['z']) for p in points]
    road_px = road

    # ── Road: outer shadow layer (alpha-composited), guardrail glow, tarmac, dashes
    shadow = Image.new('RGBA', img.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    road_w = 15 * scale
    sd.line(road_px + [road_px[0]], fill=(0, 0, 0, 130), width=int(road_w) + 16, joint='curve')
    img.alpha_composite(shadow)
    draw = ImageDraw.Draw(img)

    draw.line(road_px + [road_px[0]], fill=(228, 168, 84), width=int(road_w) + 9, joint='curve')      # guardrail glow
    draw.line(road_px + [road_px[0]], fill=(18, 23, 34), width=int(road_w) + 4, joint='curve')        # tarmac edge
    draw.line(road_px + [road_px[0]], fill=(38, 46, 62), width=max(2, int(road_w) - 2), joint='curve')  # lane surface

    # Dashed centre line
    dash, gap = 13, 10
    acc = 0.0
    on = True
    for i in range(len(road_px)):
        a = road_px[i]
        b = road_px[(i + 1) % len(road_px)]
        seg = math.hypot(b[0] - a[0], b[1] - a[1])
        if on:
            draw.line([a, b], fill=(242, 192, 76), width=2)
        acc += seg
        if on and acc > dash:
            on = False
            acc = 0.0
        elif not on and acc > gap:
            on = True
            acc = 0.0

    # Start / finish line across the road
    fin = min(points, key=lambda p: abs(p['u'] - 0.012))
    a = px(fin['x'] + fin['tz'] * 8.2, fin['z'] - fin['tx'] * 8.2)
    b = px(fin['x'] - fin['tz'] * 8.2, fin['z'] + fin['tx'] * 8.2)
    draw.line([a, b], fill=(245, 250, 255), width=5)

    # ── Zone label badges with leader dots
    for lab in data['labels']:
        anchor = min(points, key=lambda p: abs(p['u'] - lab['u']))
        ax, ay = px(anchor['x'], anchor['z'])
        lx, ly = px(lab['x'], lab['z'])
        lx = max(x0 + 100, min(x1 - 100, lx))
        ly = max(y0 + 30, min(y1 - 30, ly))
        col = hexrgb(lab['color'])
        f = font(21)
        tw = draw.textlength(lab['title'], font=f)
        pad_x, pad_y = 15, 8
        draw.line([(lx, ly), (ax, ay)], fill=mix((20, 30, 50), col, 0.55), width=2)
        draw.ellipse([ax - 5, ay - 5, ax + 5, ay + 5], fill=col, outline=(8, 14, 26), width=2)
        draw.rounded_rectangle(
            [lx - tw / 2 - pad_x, ly - 17 - pad_y, lx + tw / 2 + pad_x, ly + 17 + pad_y],
            radius=18, fill=(8, 14, 26), outline=col, width=2,
        )
        draw.text((lx - tw / 2, ly - 14), lab['title'], font=f, fill=col)

    # ── Sea / terrain feature tags on the map
    sf = font(16)
    for text, wx, wz, col in [
        ('SEA', -640, 900, (120, 196, 236)),
        ('BEACH', -140, 690, (232, 208, 156)),
        ('MOUNTAIN SLOPE', 1010, 610, (176, 190, 176)),
        ('DUNES', -1020, 120, (226, 196, 140)),
    ]:
        tx, ty = px(wx, wz)
        if x0 + 40 < tx < x1 - 40 and y0 + 20 < ty < y1 - 20:
            draw.text((tx, ty), text, font=sf, fill=mix((20, 30, 50), col, 0.75))

    # ── Legend chips along the bottom of the map box
    legend = [
        ((44, 122, 166), 'Sea'),
        ((224, 200, 148), 'Beach'),
        ((78, 106, 70), 'Mountain'),
        ((201, 169, 104), 'Desert'),
        ((58, 70, 90), 'City'),
        ((228, 168, 84), 'Guardrails'),
    ]
    lf = font(16)
    cursor = x0 + 12
    for color, text in legend:
        draw.rounded_rectangle([cursor, y1 - 40, cursor + 13, y1 - 27], radius=3, fill=color)
        draw.text((cursor + 19, y1 - 43), text, font=lf, fill=(196, 212, 232))
        cursor += 19 + draw.textlength(text, font=lf) + 18


def draw_base(width, height, grid_step=56):
    img = Image.new('RGBA', (width, height), BG + (255,))
    d = ImageDraw.Draw(img)
    for i in range(0, height, 4):
        t = i / height
        d.rectangle([0, i, width, i + 4], fill=mix((15, 24, 44), (7, 11, 21), t))
    for gx in range(0, width, grid_step):
        d.line([(gx, 0), (gx, height)], fill=(20, 29, 48), width=1)
    for gy in range(0, height, grid_step):
        d.line([(0, gy), (width, gy)], fill=(20, 29, 48), width=1)
    return img


def draw_header(img, x, y, width, subtitle):
    d = ImageDraw.Draw(img)
    d.text((x, y), 'MOGDO TRACK', font=font(20), fill=(109, 212, 255))
    d.text((x, y + 28), f'4-Zone Marathon Circuit - {TOTAL_KM:.2f} km loop', font=font(46), fill=(240, 247, 255))
    d.text((x, y + 86), subtitle, font=font(20), fill=(154, 176, 204))
    d.line([(x, y + 120), (x + width, y + 120)], fill=(34, 48, 72), width=1)


def make_map():
    W, H = 1500, 1080
    img = draw_base(W, H)
    draw_header(
        img, 64, 44, W - 128,
        'City > Mountain > Beach > Desert > City | 15 m road | sealed guardrails | 20 active vehicles | random rain',
    )
    draw_map(img, (40, 190, W - 40, H - 26), scale=0.5, center_world=(0, 100))
    d = ImageDraw.Draw(img)
    d.text((64, H - 32), 'MOGDO TRACK | MOGDO STUDIO', font=font(17), fill=(138, 156, 184))
    right = f'loop length {TOTAL_KM:.2f} km'
    f = font(17)
    d.text((W - 64 - d.textlength(right, font=f), H - 32), right, font=f, fill=(138, 156, 184))
    img.convert('RGB').save(f'{OUT_DIR}/circuit-map.png', optimize=True)
    print(f'wrote {OUT_DIR}/circuit-map.png')


def make_hero():
    W, H = 1600, 900
    img = draw_base(W, H)
    draw_header(
        img, 56, 40, W - 112,
        'City > Mountain > Beach > Desert > City | sealed guardrails | solid 20-car racing | motorcycle | random showers',
    )
    draw_map(img, (36, 186, 918, H - 34), scale=0.37, center_world=(-20, 30))
    d = ImageDraw.Draw(img)

    # ── Elevation profile panel
    px0, py0, px1, py1 = 950, 210, W - 56, 520
    d.rounded_rectangle([px0, py0, px1, py1], radius=18, fill=PANEL, outline=(34, 48, 72), width=1)
    d.text((px0 + 22, py0 + 16), 'ELEVATION PROFILE', font=font(19), fill=(109, 212, 255))
    d.text((px0 + 22, py0 + 44), '0 m city > 58 m mountain crest > sea-level beach > desert > 0 m city', font=font(15), fill=(154, 176, 204))
    gx0, gx1 = px0 + 46, px1 - 26
    gy0, gy1 = py0 + 92, py1 - 46
    max_y = 64.0

    for z in zones:
        bx0 = gx0 + (gx1 - gx0) * z['start']
        bx1 = gx0 + (gx1 - gx0) * z['end']
        c = zone_color((z['start'] + z['end']) / 2)
        d.rectangle([bx0, gy0, bx1, gy1], fill=mix(PANEL, c, 0.14))
        d.line([(bx0, gy0), (bx0, gy1)], fill=mix(PANEL, c, 0.5), width=1)
    for level in (0, 20, 40, 60):
        yy = gy1 - (level / max_y) * (gy1 - gy0)
        d.line([(gx0, yy), (gx1, yy)], fill=mix(PANEL, (132, 186, 255), 0.16), width=1)
        d.text((px0 + 8, yy - 17), f'{level} m', font=font(12), fill=(138, 156, 184))
    profile = []
    for p in points[::9]:
        profile.append((gx0 + (gx1 - gx0) * p['u'], gy1 - (p['y'] / max_y) * (gy1 - gy0)))
    profile.append(profile[0])
    d.polygon(profile + [(gx1, gy1), (gx0, gy1)], fill=mix(PANEL, (109, 212, 255), 0.18))
    d.line(profile, fill=(109, 212, 255), width=3, joint='curve')
    base_line = [(gx0, gy1), (gx1, gy1)]
    d.line(base_line, fill=mix(PANEL, (132, 186, 255), 0.35), width=1)

    # ── Feature cards
    fy = 548
    cards = [
        ('20 VEHICLES', '20 selectable cars + a procedural motorcycle; 12 / 16 / 20 active rivals', '#6dd4ff'),
        ('SOLID COLLISIONS', 'Cars and bikes bump, deflect and slow each other - no ghosting', '#ffb449'),
        ('RANDOM RAIN', 'Auto weather brings 14-32 s showers with wet-road sheen, never permanent', '#8fd67a'),
        ('HUD & CONTROLS', 'Compact liquid-glass HUD, safe-area touch controls, any aspect ratio', '#c9a0ff'),
    ]
    card_h = 68
    for title, body, col in cards:
        c = hexrgb(col)
        d.rounded_rectangle([px0, fy, px1, fy + card_h], radius=14, fill=PANEL, outline=(34, 48, 72), width=1)
        d.rectangle([px0, fy + 14, px0 + 5, fy + card_h - 14], fill=c)
        d.text((px0 + 22, fy + 10), title, font=font(18), fill=c)
        d.text((px0 + 22, fy + 38), body, font=font(14), fill=(196, 212, 232))
        fy += card_h + 12

    d.text((56, H - 30), 'MOGDO TRACK | MOGDO STUDIO | MIT LICENSE | THREE.JS', font=font(16), fill=(138, 156, 184))
    img.convert('RGB').save(f'{OUT_DIR}/image.png', optimize=True)
    print(f'wrote {OUT_DIR}/image.png')


make_map()
make_hero()
