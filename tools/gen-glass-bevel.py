"""Bake Liquid Glass bevel lighting into 9-slice PNGs (used by liquid-glass.css .lgx-e, js/liquid-glass.js §11).
A rounded-rect slab whose edge is a circular bevel; lit by a key light from the top-left
and a weaker fill from the bottom-right (Apple's glass shows both), plus a fresnel rim.
Output: white/cool highlights and dark refraction shade in one RGBA image, at 3x."""
import numpy as np, sys
from PIL import Image

def bevel(w, h, r, bw, scale=3, out=None, key=1.0, fill=0.55, rim=0.55, shade=0.32):
    W, H, R, B = int(w*scale), int(h*scale), r*scale, bw*scale
    y, x = np.mgrid[0:H, 0:W].astype(np.float32) + 0.5
    # signed distance to a rounded rect (negative inside)
    cx, cy = W/2, H/2
    qx = np.abs(x-cx) - (W/2 - R); qy = np.abs(y-cy) - (H/2 - R)
    ox, oy = np.maximum(qx, 0), np.maximum(qy, 0)
    sd = np.sqrt(ox**2 + oy**2) + np.minimum(np.maximum(qx, qy), 0) - R
    d = -sd                                   # distance inside from the edge
    inside = np.clip(d + 0.5, 0, 1)           # 1px anti-alias
    # gradient direction of the distance field (points outward)
    gy, gx = np.gradient(sd)
    gl = np.sqrt(gx**2 + gy**2) + 1e-6; gx, gy = gx/gl, gy/gl
    # circular bevel: slope = dz/dd ; normal tilts outward near the edge
    t = np.clip(d / B, 0, 1)
    u = 1 - t                                  # 1 at the edge, 0 where flat
    slope = u / np.sqrt(np.maximum(1 - u**2, 0.02))
    slope = np.minimum(slope, 6.0)
    nx, ny, nz = gx*slope, gy*slope, np.ones_like(slope)
    nl = np.sqrt(nx**2 + ny**2 + nz**2); nx, ny, nz = nx/nl, ny/nl, nz/nl
    def L(vx, vy, vz):
        n = np.sqrt(vx*vx+vy*vy+vz*vz); return vx/n, vy/n, vz/n
    # key light top-left, fill bottom-right (screen y grows down)
    kx, ky, kz = L(-0.55, -0.75, 0.55); fx, fy, fz = L(0.6, 0.7, 0.5)
    def spec(lx, ly, lz, p):
        hx, hy, hz = L(lx, ly, lz+1)
        return np.clip(nx*hx + ny*hy + nz*hz, 0, 1) ** p
    s1 = spec(kx, ky, kz, 60) * key
    s2 = spec(fx, fy, fz, 45) * fill
    fres = (1 - nz) ** 2.2 * rim               # bright edge all round (glass thickness)
    lam = nx*kx + ny*ky + nz*kz
    sh = np.clip(-(lam - 0.55), 0, 1) * (u > 0) * shade   # inner bevel turned away from the key light
    hl1 = np.clip(s1 + fres*0.6, 0, 1); hl2 = np.clip(s2 + fres*0.4, 0, 1)
    hl = np.clip(hl1 + hl2, 0, 1)
    # colours: cool key, warm fill (a hint of prism)
    c1 = np.array([228, 242, 255], np.float32); c2 = np.array([255, 236, 222], np.float32)
    wsum = hl1 + hl2 + 1e-6
    col = (c1[None, None, :]*hl1[..., None] + c2[None, None, :]*hl2[..., None]) / wsum[..., None]
    a = np.clip(hl + sh, 0, 1)
    k = hl / (hl + sh + 1e-6)                  # how much of the pixel is light vs shade
    rgb = col * k[..., None]
    alpha = a * inside
    img = np.dstack([rgb, alpha*255]).clip(0, 255).astype(np.uint8)
    Image.fromarray(img, 'RGBA').save(out)

if __name__ == '__main__':
    # python3 tools/gen-glass-bevel.py  → img/lg/bevel-pill.png (capsules + circles) and bevel-rect.png (radius-24 tiles)
    import os
    o = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'img', 'lg')
    bevel(140, 62, 31, 11, out=os.path.join(o, 'bevel-pill.png'))
    bevel(150, 74, 24, 10, out=os.path.join(o, 'bevel-rect.png'))
    print('ok')
