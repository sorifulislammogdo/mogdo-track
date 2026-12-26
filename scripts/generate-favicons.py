#!/usr/bin/env python3
"""Renders the Mogdo Track favicon PNG set from the same shapes as favicon.svg.

Pure standard library: no image package is needed. Supersampled 4x with signed
distance shapes so the small sizes stay crisp. Run from the repo root:

    python3 scripts/generate-favicons.py
"""
import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BG = (18, 21, 27)
OFF_WHITE = (241, 238, 231)
AMBER = (201, 162, 91)

# Shapes in the 64x64 design space (same geometry as favicon.svg).
ROUND_RECT = (0.0, 0.0, 64.0, 64.0, 14.0)
M_SEGMENTS = [((14, 47), (14, 19)), ((14, 19), (32, 36)), ((32, 36), (50, 19)), ((50, 19), (50, 47))]
M_HALF_WIDTH = 3.0
DASH_SEGMENTS = [((32, 47), (32, 53))]
DASH_HALF_WIDTH = 1.6


def segment_distance(px, py, a, b):
    ax, ay = a
    bx, by = b
    abx, aby = bx - ax, by - ay
    denom = abx * abx + aby * aby
    t = 0.0 if denom == 0 else max(0.0, min(1.0, ((px - ax) * abx + (py - ay) * aby) / denom))
    dx = px - (ax + abx * t)
    dy = py - (ay + aby * t)
    return (dx * dx + dy * dy) ** 0.5


def in_round_rect(px, py):
    x0, y0, x1, y1, r = ROUND_RECT
    cx = min(max(px, x0 + r), x1 - r)
    cy = min(max(py, y0 + r), y1 - r)
    if x0 <= px <= x1 and y0 <= py <= y1:
        if (px < x0 + r or px > x1 - r) and (py < y0 + r or py > y1 - r):
            return (px - cx) ** 2 + (py - cy) ** 2 <= r * r
        return True
    return False


def sample(px, py):
    """Returns an RGBA colour for a point in the 64x64 design space, or None."""
    if segment_distance(px, py, *DASH_SEGMENTS[0]) <= DASH_HALF_WIDTH:
        return AMBER
    for seg in M_SEGMENTS:
        if segment_distance(px, py, *seg) <= M_HALF_WIDTH:
            return OFF_WHITE
    if in_round_rect(px, py):
        return BG
    return None


def render(size, ss=4):
    rows = []
    for y in range(size):
        row = bytearray()
        for x in range(size):
            r = g = b = a = 0
            for sy in range(ss):
                for sx in range(ss):
                    px = (x + (sx + 0.5) / ss) * 64.0 / size
                    py = (y + (sy + 0.5) / ss) * 64.0 / size
                    colour = sample(px, py)
                    if colour is not None:
                        r += colour[0]
                        g += colour[1]
                        b += colour[2]
                        a += 255
            n = ss * ss
            if a == 0:
                row += bytes((0, 0, 0, 0))
            else:
                covered = a // 255
                row += bytes((round(r / covered), round(g / covered), round(b / covered), round(a / n)))
        rows.append(bytes(row))
    return rows


def write_png(path, size, rows):
    def chunk(tag, data):
        body = tag + data
        return struct.pack('>I', len(data)) + body + struct.pack('>I', zlib.crc32(body) & 0xFFFFFFFF)

    raw = b''.join(b'\x00' + row for row in rows)
    png = b'\x89PNG\r\n\x1a\n'
    png += chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0))
    png += chunk(b'IDAT', zlib.compress(raw, 9))
    png += chunk(b'IEND', b'')
    path.write_bytes(png)


def main():
    outputs = {
        'favicon-32x32.png': 32,
        'apple-touch-icon.png': 180,
        'icon-192.png': 192,
    }
    for name, size in outputs.items():
        write_png(ROOT / name, size, render(size))
        print(f'wrote {name} ({size}x{size})')


if __name__ == '__main__':
    main()
