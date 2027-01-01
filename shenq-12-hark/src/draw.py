import sys, math, ezdxf
from ezdxf import colors
from ezdxf.enums import TextEntityAlignment as TA
from geo import *
OUT, FONT, FONTB = sys.argv[1], sys.argv[2], sys.argv[3]
r = compute(); A, GA = r["A"], r["GA"]
doc = ezdxf.new("R2010", setup=["linetypes"]); doc.units = 4
doc.header["$LTSCALE"] = 1; doc.header["$LWDISPLAY"] = 1
doc.styles.add("ARM", font=FONT); doc.styles.add("ARMB", font=FONTB)
LAY = {"WALL": (50, 0x000000), "WALL-FILL": (0, 0xC9C9C9), "RC": (50, 0x000000), "RC-FILL": (0, 0x555555),
       "INS": (13, 0x8A7A50), "INS-FILL": (0, 0xEFE6C8), "DOOR": (25, 0x1F1F1F), "WIND": (25, 0x1F4E79),
       "GLASS": (0, 0xD6E6F2), "STAIR": (18, 0x333333), "FURN": (13, 0x808080), "DIM": (13, 0x222222),
       "AXIS": (13, 0xB03030), "TEXT": (18, 0x000000), "AREA": (18, 0x0B3D91), "THIN": (13, 0x444444),
       "MAIN": (50, 0x000000), "HEAVY": (70, 0x000000), "WHITE": (0, 0xFFFFFF), "TINT": (0, 0xF1EEE8),
       "SHEET": (70, 0x000000), "SHEET-THIN": (18, 0x000000), "VIEWPORT": (0, 0x999999)}
for n, (lw, c) in LAY.items():
    l = doc.layers.add(n); l.dxf.lineweight = lw if lw else 0; l.rgb = colors.int2rgb(c)
doc.layers.get("VIEWPORT").dxf.plot = 0
for s in (1, 100, 200):
    d = doc.dimstyles.new(f"D{s}")
    for k, v in dict(dimtxt=2.5, dimscale=s, dimtsz=1.2, dimexe=1.5, dimexo=2, dimdle=1.5, dimtad=1, dimgap=0.6,
                     dimdec=0, dimtxsty="ARM", dimclrd=256, dimclre=256, dimclrt=256, dimtih=0, dimtoh=0, dimzin=8,
                     dimtix=1, dimlwd=13, dimlwe=13).items(): d.set_dxf_attrib(k, v)
msp = doc.modelspace()

class D:
    def __init__(s, lay, ox=0, oy=0, k=1): s.l, s.ox, s.oy, s.k, s.m = lay, ox, oy, k, False
    def p(s, x, y): return (s.ox + ((L - x) if s.m else x), s.oy + y)
    def pl(s, pts, layer="THIN", close=False, lt=None, lw=None):
        a = {"layer": layer}
        if lt: a["linetype"] = lt; a["ltscale"] = s.k * (0.35 if lt == "CENTER" else .3)
        if lw: a["lineweight"] = lw
        s.l.add_lwpolyline([s.p(*q) for q in pts], close=close, dxfattribs=a)
    def ln(s, x1, y1, x2, y2, layer="THIN", **k): s.pl([(x1, y1), (x2, y2)], layer, **k)
    def rc(s, x1, y1, x2, y2, layer="THIN", fill=None, **k):
        q = [(x1, y1), (x2, y1), (x2, y2), (x1, y2)]
        if fill: s.fill([q], fill)
        if layer: s.pl(q, layer, close=True, **k)
    def fill(s, rings, layer):
        h = s.l.add_hatch(dxfattribs={"layer": layer, "color": 256}); h.set_solid_fill(color=256)
        for i, q in enumerate(rings): h.paths.add_polyline_path([s.p(*t) for t in q], is_closed=True, flags=1 if i == 0 else 16)
    def geom(s, g, line, fill):
        for g1 in (getattr(g, "geoms", [g])):
            if g1.is_empty: continue
            rs = [list(g1.exterior.coords)[:-1]] + [list(i.coords)[:-1] for i in g1.interiors]
            s.fill(rs, fill)
            for q in rs: s.pl(q, line, close=True)
    def circ(s, x, y, rad, layer="THIN", fill=None):
        q = [(x + rad * math.cos(i * math.pi / 24), y + rad * math.sin(i * math.pi / 24)) for i in range(48)]
        if fill: s.fill([q], fill)
        s.pl(q, layer, close=True)
    def arc(s, x, y, rad, a0, a1, layer="DOOR"):
        s.pl([(x + rad * math.cos(math.radians(a0 + (a1 - a0) * i / 16)), y + rad * math.sin(math.radians(a0 + (a1 - a0) * i / 16))) for i in range(17)], layer, lw=13)
    def t(s, x, y, txt, h=2.5, al="MC", layer="TEXT", b=False, rot=0):
        al = {"MC": TA.MIDDLE_CENTER, "ML": TA.MIDDLE_LEFT, "MR": TA.MIDDLE_RIGHT, "BL": TA.BOTTOM_LEFT, "BC": TA.BOTTOM_CENTER}[al]
        s.l.add_text(txt, height=h * s.k, rotation=rot, dxfattribs={"style": "ARMB" if b else "ARM", "layer": layer}).set_placement(s.p(x, y), align=al)
    def dim(s, a, b, base, ang, text="<>", shift=0):
        o = s.l.add_linear_dim(base=s.p(*base), p1=s.p(*a), p2=s.p(*b), angle=ang, dimstyle=f"D{s.k}", text=text,
                           dxfattribs={"layer": "DIM"})
        if shift: o.shift_text(shift, 0)
        o.render()
    def chain(s, pts, at, off, ang):
        pts = sorted(pts)
        for i, (a, b) in enumerate(zip(pts, pts[1:])):
            sh = 0
            if (b - a) / s.k < 5: sh = (-1 if i == 0 else 1) * ((b - a) / 2 + 2.9 * s.k)
            if ang == 0: s.dim((a, off), (b, off), (a, at), 0, shift=sh)
            else: s.dim((off, a), (off, b), (at, a), 90, shift=sh)
    def axis(s, x1, y1, x2, y2, name, rad=4):
        """(x1,y1) կողմում՝ մակնիշը"""
        s.ln(x1, y1, x2, y2, "AXIS", lt="CENTER")
        k = rad * s.k; dx, dy = x1 - x2, y1 - y2; n = math.hypot(dx, dy)
        cx, cy = x1 + dx / n * k, y1 + dy / n * k
        s.circ(cx, cy, k, "AXIS", "WHITE"); s.t(cx, cy, name, 3.5)
    def level(s, x, y, txt, d=1, ext=0):
        """Նիշի պայմանանշան՝ ԳՕՍՏ 21.101"""
        k = s.k
        s.ln(x - d * ext, y, x + d * 7 * k, y, "DIM")
        cx = x + d * 3 * k
        s.pl([(cx - 1.4 * k, y + 1.4 * k), (cx, y), (cx + 1.4 * k, y + 1.4 * k)], "TEXT")
        s.ln(cx, y, cx, y + 3.2 * k, "TEXT"); s.ln(cx, y + 3.2 * k, cx + d * 11 * k, y + 3.2 * k, "TEXT")
        s.t(cx + d * .6 * k, y + 4.8 * k, txt, 2.5, "ML" if d > 0 else "MR")
def lv(z): return ("±" if z == 0 else "+" if z > 0 else "−") + f"{abs(z) / 1000:.3f}"
f2 = lambda v: f"{v:,.2f}".replace(",", " ")

# =================== ՊԼԱՆՆԵՐ ===================
def doors(d, lst):
    for o, p, q, a, b, h, s in lst:
        w = b - a; hx = a if h == "a" else b; sg = 1 if h == "a" else -1
        if o == "h":
            y = q if s > 0 else p
            d.ln(a, p, a, q, "DOOR"); d.ln(b, p, b, q, "DOOR")
            d.pl([(hx, y), (hx, y + s * w)], "DOOR", lw=35)
            a0, a1 = (0, 90 * s) if h == "a" else (180, 180 - 90 * s); d.arc(hx, y, w, a0, a1)
        else:
            x = q if s > 0 else p
            d.ln(p, a, q, a, "DOOR"); d.ln(p, b, q, b, "DOOR")
            d.pl([(x, hx), (x + s * w, hx)], "DOOR", lw=35)
            base = 90 if h == "a" else -90
            d.arc(x, hx, w, base, 0 if s > 0 else (180 if h == "a" else -180))
def windows(d, lst, side):
    for a, b, sl, h, k in lst:
        for off in (-T, -260, -200, 0):
            if side == "S": d.ln(a, off, b, off, "WIND")
            if side == "N": d.ln(a, B - off, b, B - off, "WIND")
            if side == "W": d.ln(off, a, off, b, "WIND")
            if side == "E": d.ln(L - off, a, L - off, b, "WIND")
        m = mark(a, b, k)
        mxs = (a + b) / 2 + ({6900: -1550, L - 11100: 1550}.get(a, 0) if k == SHOP else 0)
        if side == "S": d.t(mxs, (380 if k == SHOP and a in (6900, L - 11100) else -720) if k != BAL else -620, m, 2.5)
        if side == "N": d.t((a + b) / 2, B + 720 if k != BAL else B + 620, m, 2.5)
        if side == "W": d.t(-720, (a + b) / 2, m, 2.5, rot=90)
        if side == "E": d.t(L + 720, (a + b) / 2, m, 2.5, rot=90)
def mark(a, b, k): return {WIN: "Պ-1", STW: "Պ-2", BAL: "ՊԴ-1", SHOP: "Վ-1" if b - a == 4200 else "Վ-2"}[k]
def stair(d, n):
    y0 = 10700 if n == 9 else 10400; y1 = y0 + n * 300
    for i in range(n + 1):
        d.ln(12100, y0 + i * 300, 13300, y0 + i * 300, "STAIR"); d.ln(13500, y0 + i * 300, 14700, y0 + i * 300, "STAIR")
    d.rc(13300, y0 - 60, 13500, y1 + 60, "STAIR")
    d.pl([(12700, y1 + 250), (12700, y0 - 650), (14100, y0 - 650), (14100, y1 + 150)], "STAIR", lw=25)
    d.pl([(13980, y1 - 250), (14100, y1 + 150), (14220, y1 - 250)], "STAIR", lw=25); d.circ(12700, y1 + 250, 60, "STAIR")
def lifts(d):
    for x0, x1, w, c in ((12100, 14000, 950, 13050), (14200, 16900, 2100, 15550)):
        y0, y1 = 4700, 5800
        d.rc(c - w / 2, y0, c + w / 2, y1, "STAIR"); d.ln(c - w / 2, y0, c + w / 2, y1, "STAIR"); d.ln(c - w / 2, y1, c + w / 2, y0, "STAIR")
    for a, b in lift_doors:
        d.ln(a, 5900, a, 6100, "DOOR"); d.ln(b, 5900, b, 6100, "DOOR"); d.ln(a, 5930, b, 5930, "DOOR"); d.ln(a, 5970, b, 5970, "DOOR")
def toilet(d, x, y, s):
    d.rc(x - 190, y, x + 190, y + s * 180, "FURN")
    d.pl([(x + 180 * math.cos(i * math.pi / 12), y + s * (420 + 250 * math.sin(i * math.pi / 12))) for i in range(24)], "FURN", close=True)
def tub(d, x0, y0, x1, y1):
    d.rc(x0, y0, x1, y1, "FURN"); d.rc(x0 + 70, y0 + 70, x1 - 70, y1 - 70, "FURN")
def basin(d, x0, y0, x1, y1):
    d.rc(x0, y0, x1, y1, "FURN"); d.circ((x0 + x1) / 2, (y0 + y1) / 2, min(x1 - x0, y1 - y0) * .36, "FURN")
def counter(d, x0, y0, x1, y1):
    d.rc(x0, y0, x1, y1, "FURN"); c = (x0 + x1) / 2
    for dx in (-130, 130):
        for dy in (300, 560): d.circ(c + dx, y1 - dy, 95, "FURN")
    d.ln(x0, y1 - 720, x1, y1 - 720, "FURN"); d.ln(x0, y1 - 130, x1, y1 - 130, "FURN"); d.rc(c - 200, y0 + 600, c + 200, y0 + 1050, "FURN")
def sanitary(d):
    toilet(d, 3850, 6100, 1); tub(d, 4400, 6100, 5900, 6800); basin(d, 4400, 7050, 4850, 7600)
    toilet(d, 8450, 8900, -1); tub(d, 6150, 8200, 7850, 8900); basin(d, 7450, 7150, 7900, 7700)
    counter(d, 5350, 11100, 5950, 14600); counter(d, 14300, 300, 14900, 3800)
def dims_txt(rects): return " + ".join(f"{(c - a) / 1000:.2f}×{(e - b) / 1000:.2f}" for a, b, c, e in rects)
def label(d, x, y, no, name, dm, ar, w=None):
    k = d.k
    if name: d.t(x, y + 4.6 * k, name, 2.5)
    if dm: d.t(x, y + 1.0 * k, dm, 2.5)
    d.t(x, y - 3.4 * k, f"{ar:.2f} մ²", 3.2, layer="AREA", b=True)
    tag(d, x, y + 9.8 * k, no)
def tag(d, x, y, no): d.circ(x, y, 2.6 * d.k, "TEXT", "WHITE"); d.t(x, y, str(no), 2.5)
def vlabel(d, x, y, no, ar):       # նեղ սենքեր
    tag(d, x, y + 750, no); d.t(x, y - 150, f"{ar:.2f} մ²", 2.5, layer="AREA", b=True, rot=90)

def base_plan(d, pl, S_, N_, E_):
    d.geom(pl["ins"], "INS", "INS-FILL"); d.geom(pl["walls"], "WALL", "WALL-FILL"); d.geom(pl["rc"], "RC", "RC-FILL")
    windows(d, S_, "S"); windows(d, N_, "N"); windows(d, E_, "W"); windows(d, E_, "E")
    doors(d, pl["doors"]); lifts(d)
def axes(d, bot, left, top, right):
    for i, x in enumerate(AX): d.axis(x, bot, x, top, str(i + 1))
    for n, y in zip(AYN, AY): d.axis(left, y, right, y, n)
def outer_dims(d, S_, N_, E_, yb, yt, xl, xr, eo=300):
    ed = lambda l: [v for a, b, *_ in l for v in (a, b)]
    d.chain({-T, L + T, *AX, *ed(S_)}, yb, -T - eo, 0); d.chain(AX, yb - 800, yb - 400, 0); d.chain([-T, L + T], yb - 1600, yb - 1200, 0)
    n = {-T, L + T, *AX, *ed(N_), 14900, 17800} - {18000}
    d.chain(n, yt, B + T + eo, 0); d.chain([-T, L + T], yt + 800, yt + 400, 0)
    d.chain({-T, B + T, *AY, *ed(E_)}, xl, -T - 900, 90); d.chain(AY, xl - 800, xl - 400, 90); d.chain([-T, B + T], xl - 1600, xl - 1200, 90)
    d.chain({-T, B + T, *AY, *ed(E_)}, xr, L + T + 900, 90)

TYP = D(msp, 0, 0, 100)
pt = r["t"]; base_plan(TYP, pt, S_typ, N_typ, E_typ); stair(TYP, 9)
for m in (False, True):
    TYP.m = m; sanitary(TYP)
    for y0, y1, w in ((-1800, -T, 1), (B + T, B + T + BD, -1)):
        TYP.rc(6800, y0, 11600, y1, "WALL", lw=35)
        TYP.rc(6860, y0 + (60 if w > 0 else 0), 11540, y1 - (0 if w > 0 else 60), "THIN")
    rr = {**ROOMS_I, **ROOMS_II}
    for k, (x, y) in {2: (9700, 13150), 3: (4250, 13000), 4: (1500, 13150), 5: (1700, 7500), 10: (9300, 2050), 11: (13200, 2050),
                      12: (1500, 2900), 13: (4450, 1950)}.items():
        label(TYP, x, y, k, rr[k][0], dims_txt(rr[k][1]) if len(rr[k][1]) == 1 else None, A[k])
    for k, (x, y) in {1: (6950, 10330), 9: (6400, 4700)}.items():
        tag(TYP, x - (3000 if not m else -3000) * (1 if not m else -1), y, k); TYP.t(x - 1400, y, rr[k][0], 2.5); TYP.t(x + 600, y, f"{A[k]:.2f} մ²", 3.2, layer="AREA", b=True)
    for k, (x, y) in {8: (9200, 16000), 16: (9200, -1180)}.items():
        tag(TYP, x - 1900, y, k); TYP.t(x - 500, y, "Պատշգամբ", 2.5); TYP.t(x + 1200, y, f"{A[k]:.2f} մ²", 2.8, layer="AREA", b=True)
    vlabel(TYP, 3830, 7500, 6, A[6]); vlabel(TYP, 5400, 7500, 7, A[7]); vlabel(TYP, 6800, 7250, 14, A[14]); vlabel(TYP, 8450, 7150, 15, A[15])
for m in (False, True):
    TYP.m = m; TYP.t(9150, 10330, "Տիպ I", 2.8, b=True); TYP.t(9000, 4700, "Տիպ II", 2.8, b=True)
TYP.m = False
def core_lab(d, q, T_):
    """q: համարներ"""
    c = q
    tag(d, 11600, 7500, c[0]); d.t(13700, 7500, "Վերելակասրահ", 2.5); d.t(13700, 7130, "", 2.5); d.t(16600, 7500, f"11.80×2.80", 2.5); d.t(18900, 7500, f"{T_[c[0]]:.2f} մ²", 3.2, layer="AREA", b=True)
    tag(d, 12500, 9430, c[1]); d.t(13750, 9430, f"{T_[c[1]]:.2f} մ²", 2.8, layer="AREA", b=True)
    vlabel(d, 15600, 11200, c[2], T_[c[2]])
    vlabel(d, 17150, 11200, c[3], T_[c[3]])
    tag(d, 16130, 14950, c[4]); d.t(17080, 14950, f"{T_[c[4]]:.2f} մ²", 2.5, layer="AREA", b=True); d.t(16950, 14420, "2.90×2.30", 2.5)
    for x, k in ((13050, c[5]), (15550, c[6])):
        d.circ(x, 5250, 260, "TEXT", "WHITE"); d.t(x, 5250, str(k), 2.5)
    d.circ(17500, 5050, 260, "TEXT", "WHITE"); d.t(17500, 5050, str(c[7]), 2.5)
core_lab(TYP, [17, 18, 19, 20, 21, 22, 23, 24], A)
TYP.rc(14900, 15280, 17800, 15400, "THIN")
TYP.dim((6800, -1800), (11600, -1800), (6800, -2150), 0); 
TYP.dim((6800, -1800), (6800, -400), (6450, -400), 90)
TYP.dim((6800, 15400), (6800, 16800), (6450, 15400), 90)
outer_dims(TYP, S_typ, N_typ, E_typ, -3000, 17700, -1900, L + 1900, 1650)
axes(TYP, -5200, -4100, 16950, L + 1200)
# կտրվածքի հետք 1-1
def cutmark(d, yb, yt):
    for y, s in ((yb, 1), (yt, -1)):
        d.pl([(13900, y), (13900, y + s * 700)], "HEAVY"); d.ln(13900, y + 100 * s, 13200, y + 100 * s, "TEXT")
        d.pl([(13450, y + 100 * s + 90), (13200, y + 100 * s), (13450, y + 100 * s - 90)], "TEXT"); d.t(13550, y + 100 * s + 330, "1", 3.5, b=True)
cutmark(TYP, -2350, 17100)

GY = -40000
GRD = D(msp, 0, GY, 100); pg = r["g"]
base_plan(GRD, pg, S_gr, N_gr, E_gr); stair(GRD, 11)
for m in (False, True):
    GRD.m = m; label(GRD, 3500, 7300, 1, "Հասարակական տարածք", None, GA[1])
    toilet(GRD, 8450, 8900, -1); basin(GRD, 7100, 8350, 7550, 8900); label(GRD, 8050, 7150, 2, None, None, GA[2])
    # ցուցափեղկի դուռ և մուտքի հարթակ
    GRD.ln(8400, -T, 8400, 0, "DOOR"); GRD.ln(9600, -T, 9600, 0, "DOOR")
    for hx, a0, a1 in ((8400, 0, -90), (9600, 180, 270)): GRD.pl([(hx, -T), (hx, -T - 600)], "DOOR", lw=35); GRD.arc(hx, -T, 600, a0, a1)
    GRD.rc(7800, -1900, 10200, -T, "THIN"); GRD.rc(7500, -2200, 10500, -T, "THIN"); GRD.rc(7200, -2500, 10800, -T, "THIN")
GRD.m = False
core_lab(GRD, [3, 4, 5, 6, 7, 8, 9, 10], GA)
GRD.rc(14900, 15400, 17800, 17000, "THIN"); GRD.ln(14900, 17300, 17800, 17300, "THIN"); GRD.ln(14900, 17600, 17800, 17600, "THIN")
GRD.ln(14900, 17000, 14900, 17600, "THIN"); GRD.ln(17800, 17000, 17800, 17600, "THIN")
GRD.rc(17800, 15600, 23400, 17000, "THIN"); GRD.pl([(23200, 16300), (18000, 16300)], "STAIR", lw=25); GRD.pl([(18300, 16420), (18000, 16300), (18300, 16180)], "STAIR", lw=25)
GRD.t(20700, 16620, "Թեքահարթակ i = 8 %", 2.5); GRD.t(16350, 16350, "Մուտք", 3.5, b=True)
outer_dims(GRD, S_gr, N_gr, E_gr, -3500, 18400, -1900, L + 1900); axes(GRD, -5700, -4100, 17900, L + 1200); cutmark(GRD, -2700, 17700)
# =================== ՃԱԿԱՏՆԵՐ 1:200 ===================
def elev(d, W, S_, G_, axn, bal=(), logx=None, sup=()):
    d.rc(-T, GR, W + T, PAR, "MAIN", "TINT"); d.rc(-T, GR, W + T, 0, "THIN", "WALL-FILL")
    for a, b, z in sup: d.rc(a, PAR, b, z, "MAIN", "TINT")
    d.ln(-T, PAR - 200, W + T, PAR - 200)
    for i in range(1, N): d.ln(-T, LEV[i], W + T, LEV[i], "THIN", lw=9)
    def win(a, b, z, h, k):
        d.rc(a, z, b, z + h, "WIND", "GLASS")
        n = {WIN: 2, STW: 2, BAL: 3, SHOP: round((b - a) / 1050)}[k]
        for i in range(1, n): d.ln(a + (b - a) * i / n, z, a + (b - a) * i / n, z + h, "WIND", lw=13)
        if k == SHOP: d.ln(a, z + 2100, b, z + 2100, "WIND", lw=13)
    for a, b, s, h, k in G_: win(a, b, s, h, k)
    for z in LEV[1:]:
        for a, b, s, h, k in S_: win(a, b, z + s, h, k)
        for a, b in bal:
            d.rc(a, z - 200, b, z, "MAIN", "WALL-FILL", lw=25); d.rc(a, z, b, z + 1200, "THIN", "WHITE", lw=18)
            for i in range(1, 12): d.ln(a + (b - a) * i / 12, z, a + (b - a) * i / 12, z + 1200, "THIN", lw=9)
    if logx:
        a, b = logx
        for z, h in [(0, 3400)] + [(z, 2800) for z in LEV[1:]]:
            d.rc(a, z, b, z + h, "MAIN", "WALL-FILL", lw=25)
            d1 = (L - 17650, L - 16650); d.rc(d1[0], z, d1[1], z + 2100, "DOOR", "WHITE", lw=13)
            if z: 
                d.rc(a, z, b, z + 1200, "THIN", "WHITE", lw=18)
                for i in range(1, 8): d.ln(a + (b - a) * i / 8, z, a + (b - a) * i / 8, z + 1200, "THIN", lw=9)
    d.pl([(-3500, GR), (W + 3500, GR)], "HEAVY")
    for x, n in axn: d.axis(x, GR - 2600, x, GR, n)
    d.dim((axn[0][0], GR), (axn[1][0], GR), (0, GR - 1100), 0); d.dim((-T, GR), (W + T, GR), (0, GR - 2200), 0)
def marks(d, x, dd=1, full=True):
    d.level(x, GR, lv(GR), dd)
    for i, z in enumerate(LEV): d.level(x + (2900 if z == 0 else 0), z, lv(z), dd)
    d.level(x, PAR, lv(PAR), dd); d.level(x, 39900, lv(39900), dd)
def vdims(d, x, off):
    d.chain([GR] + LEV + [ROOF, PAR], x, off, 90); d.chain([GR, PAR], x - 1600, x - 800, 90)
FY = 60000
FS = D(msp, 0, FY, 200); FE = D(msp, 50000, FY, 200); FN = D(msp, 90000, FY, 200)
elev(FS, L, S_typ, S_gr, [(0, "1"), (L, "6")], BALC, None, [(11900, 18100, 38400)])
FS.rc(11900, 38400, 14900, 39900, "MAIN", "TINT"); vdims(FS, -2600, -T - 400); marks(FS, L + T + 400)
for c in (9000, L - 9000):
    for i in range(3): FS.rc(c - 1800 + 300 * i, GR + 150 * i, c + 1800 - 300 * i, GR + 150 * (i + 1), "THIN", "WHITE")
elev(FE, B, E_typ, E_gr, [(0, "Ա"), (B, "Դ")], (), None, [(4000, 6100, 38400), (8900, 15400, 39900)]); marks(FE, B + T + 2000)
for z in LEV[1:]:
    for a, b in ((-1800, -T), (B + T, B + T + BD)):
        FE.rc(a, z - 200, b, z, "MAIN", "WALL-FILL", lw=25); FE.rc(a, z, b, z + 1200, "THIN", "WHITE", lw=18)
elev(FN, L, [(L - b, L - a, *q) for a, b, *q in N_typ], [(L - b, L - a, *q) for a, b, *q in N_gr], [(0, "6"), (L, "1")], BALC,
     (L - 17800, L - 14900), [(L - 18100, L - 11900, 38400)]); marks(FN, L + T + 400)
FN.rc(L - 14900, PAR, L - 11900, 39900, "MAIN", "TINT")
for i in range(3): FN.rc(L - 17800, GR + 150 * i, L - 14900, GR + 150 * (i + 1), "THIN", "WHITE")
FN.pl([(L - 23400, GR), (L - 17800, 0), (L - 17800, GR)], "THIN", close=True)

# =================== ԿՏՐՎԱԾՔ 1-1 (1:200) ===================
SC = D(msp, 140000, FY, 200)
def sol(x0, y0, x1, y1, rc=True): SC.rc(x0, y0, x1, y1, "RC" if rc else "WALL", "RC-FILL" if rc else "WALL-FILL", lw=25)
def rng(z, h):   # դիտվող բացվածք
    SC.rc(0, z, B, z + h, None, "WHITE")
BF = -3000
# նկուղ
sol(-900, BF - 1000, B + 900, BF); sol(-300, BF, 0, 0); sol(B, BF, B + 300, 0)
tops = LEV + [ROOF]
def ext(y0, y1, holes_s, holes_n):
    for side, hs in ((0, holes_s), (1, holes_n)):
        z = y0
        for a, b in hs + [(y1, y1)]:
            if a > z:
                for (p, q), l, f in (((-300, 0), "WALL", "WALL-FILL"), ((-400, -300), "INS", "INS-FILL")):
                    if side: p, q = B - q, B - p
                    SC.rc(p, z, q, a, l, f, lw=18)
            if b > a:
                for off in (-T, -260, -200, 0):
                    x = off if not side else B - off; SC.ln(x, a, x, b, "WIND", lw=13)
            z = b
for i, z in enumerate(LEV):
    zt = tops[i + 1]
    ext(z, zt - 200, [(z + .01, z + 2700)] if i == 0 else [(z + 900, z + 2400)], [(z + 900, z + 2400)])
ext(ROOF, PAR, [], [])
for z in [0] + LEV[1:] + [ROOF]:
    y1 = z
    sol(-300 if z else -300, z - 200, 4000, z); sol(6100, z - 200, 8900, z)
sol(-300, ROOF - 200, 8900, ROOF)
sol(4000, BF, 4200, 38200); sol(5900, BF, 6100, 38200); sol(4000, 38200, 6100, 38400)
sol(8900, BF, 9100, 39700); sol(B, ROOF, B + 300, 39700); sol(8900, 39700, B + T, 39900); sol(B, ROOF - 200, B + 300, ROOF)
sol(9100, -200, B, 0)
# աստիճաններ
def flight(y0, z0, n, rise, up, cut):
    st = [(y0, z0)]; y, z = y0, z0
    for i in range(n): 
        z += rise; st.append((y, z))
        if i < n - 1: y += up * 300; st.append((y, z))
    th = 180
    poly = st + [(y, z - 200), (y0 + up * 0, z0 - 0)] if not cut else st + [(y, z - 200 - 30), (y0 + up * 260, z0)]
    SC.fill([poly], "RC-FILL" if cut else "WHITE"); SC.pl(poly, "RC" if cut else "THIN", close=True, lw=18 if cut else 13)
for i, z in enumerate(LEV):
    zt = tops[i + 1]; n = 12 if i == 0 else 10; rise = (zt - z) / 2 / n
    t_ = (n - 1) * 300; yl, yh = (10400, 13700) if i == 0 else (10700, 13400)
    zm = z + (zt - z) / 2
    flight(yh, z, n, rise, -1, False)
    sol(9100, zm - 200, yl, zm); nh = 13400
    flight(yl, zm, n, rise, 1, True)
    sol(yh, zt - 200, B, zt)
# վերելակի խցիկ
SC.rc(4650, LEV[4], 5750, LEV[4] + 2200, "STAIR"); SC.ln(4650, LEV[4], 5750, LEV[4] + 2200, "STAIR"); SC.ln(4650, LEV[4] + 2200, 5750, LEV[4], "STAIR"); SC.ln(5200, LEV[4] + 2200, 5200, 38200, "STAIR")
for a, b, s, h in ((-3500, -400, 0, 0), (B + 400, B + 3500, 0, 0)): SC.pl([(a, GR), (b, GR)], "HEAVY")
SC.axis(0, GR - 6600, 0, BF - 1000, "Ա"); SC.axis(6000, GR - 6600, 6000, BF - 1000, "Բ"); SC.axis(9000, GR - 6600, 9000, BF - 1000, "Գ"); SC.axis(B, GR - 6600, B, BF - 1000, "Դ")
SC.chain(AY, GR - 5000, BF - 1000, 0); SC.chain([-T, B + T], GR - 6100, GR - 5500, 0)
SC.chain([BF, 0] + LEV[1:] + [ROOF, PAR], -2700, -T - 300, 90); SC.chain([GR, PAR], -4300, -3500, 90)
SC.level(B + T + 600, BF, lv(BF)); SC.level(B + T + 600, GR - 700 + 700, lv(GR))
for z in LEV: SC.level(B + T + 600 + (2600 if z == 0 else 0), z, lv(z))
SC.level(B + T + 600, ROOF, lv(ROOF)); SC.level(B + T + 600, 39900, lv(39900)); SC.level(B + T + 3200, PAR, lv(PAR))
for i, z in enumerate(LEV): SC.t(7500, z + 1400, f"{i + 1}", 3.5, layer="AREA", b=True)
SC.t(7500, BF + 1400, "Նկուղ", 2.5)
for i in (1,): SC.dim((2300, LEV[1]), (2300, LEV[2] - 200), (2300, LEV[1]), 90)
SC.dim((2300, 0), (2300, 3400), (2300, 0), 90)

# =================== ԵԶՐԱԳԾԻ ՍԽԵՄԱ (1:200) ===================
SK = D(msp, 180000, FY, 200)
SK.geom(box(-T, -T, L + T, B + T) - LOGIN, "MAIN", "TINT"); SK.geom(box(0, 0, L, B) - box(14700, 12900, 18100, 15000), "THIN", "WHITE")
for a, b in BALC: SK.rc(a, -1800, b, -T, "THIN", "GLASS"); SK.rc(a, B + T, b, B + T + BD, "THIN", "GLASS"); SK.t((a + b) / 2, -1100, "4.80×1.40", 2.5); SK.t((a + b) / 2, B + 1100, "4.80×1.40", 2.5)
SK.rc(14900, 13100, 17800, 15400, "THIN", "GLASS"); SK.t(16350, 14250, "2.9×2.3", 2.5)
SK.t(15000, 9000, "Արտաքին եզրագիծ  30.80 × 15.80 = 486.64 մ²", 3.5, layer="AREA", b=True)
SK.t(15000, 7200, "Ներքին եզրագիծ  30.00 × 15.00 − 3.40 × 2.10 = 442.86 մ²", 3, layer="AREA")
SK.t(15000, 5600, "Պարագիծ  2 × (30.80 + 15.80) = 93.20 մ", 3, layer="AREA")
SK.chain([-T, L + T], -3600, -T - 1800, 0); SK.chain([-T, B + T], -2000, -T - 300, 90); SK.chain([0, L], 1300, 300, 0); SK.chain([0, B], 1300, 300, 90)

# =================== ԹԵՐԹԵՐ ===================
TOTAL = 4
def sheet(no, tab, title, scale):
    ps = doc.layouts.new(tab); ps.page_setup(size=(594, 420), margins=(0, 0, 0, 0), units="mm")
    for v in list(ps.query("VIEWPORT")):
        if v.dxf.get("id", 0) != 1: ps.delete_entity(v)
    p = D(ps); p.rc(0, 0, 594, 420, "VIEWPORT"); p.rc(20, 5, 589, 415, "SHEET")
    x, y = 404, 5
    def g(a, b, c, e, l="SHEET-THIN"): p.ln(x + a, y + b, x + c, y + e, l)
    p.rc(x, y, x + 185, y + 55, "SHEET", lw=50)
    for i in range(1, 11): g(0, i * 5, 65, i * 5)
    for c in (10, 20, 30, 40, 55, 65): g(c, 30 if c in (10, 30) else 0, c, 55, "SHEET")
    g(0, 30, 65, 30, "SHEET"); g(65, 45, 185, 45, "SHEET"); g(65, 30, 185, 30, "SHEET"); g(65, 15, 185, 15, "SHEET")
    g(135, 0, 135, 30, "SHEET"); g(135, 25, 185, 25, "SHEET"); g(150, 15, 150, 30, "SHEET"); g(165, 15, 165, 30, "SHEET")
    for c, t in zip((5, 15, 25, 35, 47.5, 60), ("Փոփ.", "Քան.", "Թերթ", "№", "Ստոր.", "Ամս.")): p.t(x + c, y + 32.5, t, 2.2)
    for i, t in enumerate(("Մշակեց", "Ստուգեց", "ՆԳՃ", "ՆԳԻ", "Նորմ. հսկ.")): p.t(x + 1, y + 27.5 - 5 * i, t, 2.2, "ML")
    p.t(x + 125, y + 50, "ԷՆ-12-ՃՇ", 5, b=True); p.t(x + 125, y + 39.8, "12-հարկանի բազմաբնակարան բնակելի շենք", 3.5); p.t(x + 125, y + 34, "(4 բնակարան հարկում, 1 մուտք)", 2.5)
    p.t(x + 100, y + 22.5, "Ճարտարապետական մաս", 3)
    p.t(x + 142.5, y + 27.5, "Փուլ", 2.5); p.t(x + 157.5, y + 27.5, "Թերթ", 2.5); p.t(x + 175, y + 27.5, "Թերթեր", 2.5)
    p.t(x + 142.5, y + 20, "ԷՆ", 3.5); p.t(x + 157.5, y + 20, str(no), 3.5); p.t(x + 175, y + 20, str(TOTAL), 3.5)
    for i, t in enumerate(title): p.t(x + 100, y + 7.5 + (len(title) - 1) * 2.4 - i * 4.8, t, 3)
    p.t(x + 160, y + 7.5, "Ձևաչափ Ա2", 2.5)
    return ps, p
def vp(ps, x, y, w, h, k, mx_, my_):
    v = ps.add_viewport(center=(x + w / 2, y + h / 2), size=(w, h), view_center_point=(mx_ + w * k / 2, my_ + h * k / 2), view_height=h * k)
    v.dxf.layer = "VIEWPORT"
def table(p, x, y, cols, rows, head=True, rh=6.5, th=2.5, al=None, bold=()):
    """y - վերին եզր"""
    W_ = sum(cols); n = len(rows)
    for i, row in enumerate(rows):
        yy = y - (i + .5) * rh; cx = x; hd = head and i == 0
        if i in bold: p.fill([[(x, yy - rh / 2), (x + W_, yy - rh / 2), (x + W_, yy + rh / 2), (x, yy + rh / 2)]], "TINT")
        for j, (c, tx) in enumerate(zip(cols, row)):
            a = "MC" if hd else (al[j] if al else "ML")
            px = cx + (c / 2 if a == "MC" else 1.5 if a == "ML" else c - 1.5)
            if tx: p.t(px, yy, tx, th, a, b=hd or i in bold)
            cx += c
        p.ln(x, y - (i + 1) * rh, x + W_, y - (i + 1) * rh, "SHEET-THIN")
    cx = x
    for j, c in enumerate(cols[:-1]):
        cx += c
        for i, row in enumerate(rows):
            if not (i in bold and j == 1 and len(row) == 4 and row[2] == ""): p.ln(cx, y - i * rh, cx, y - (i + 1) * rh, "SHEET-THIN")
    if head: p.ln(x, y - rh, x + W_, y - rh, "SHEET", lw=50)
    p.rc(x, y - n * rh, x + W_, y, "SHEET", lw=50)
    return y - n * rh
EX = [9, 52, 92, 32]; AL = ["MC", "ML", "ML", "MR"]
H0 = ["№", "Սենքի անվանում", "Չափեր, մ", "Մակերես, մ²"]
def notes(p, x, y, lst, w=2.5, dy=4.6, head="Ծանոթություններ"):
    p.t(x, y, head, 3.2, "ML", b=True)
    for i, t in enumerate(lst): p.t(x, y - (i + 1.2) * dy, t, w, "ML")

# 1. Առաջին հարկ
ps, p = sheet(1, "1-Հարկ 1", ["1-ին հարկի հատակագիծ", "նիշ ±0.000, Մ 1:100"], 100)
vp(ps, 22, 96, 378, 270, 100, -5600, GY - 7000); p.t(200, 394, "1-ին հարկի հատակագիծ  (նիշ ±0.000)", 5, b=True); p.t(200, 385, "Մ 1:100", 3.5)
p.t(496.5, 408, "Սենքերի բացատրագիր (1-ին հարկ)", 3.5, b=True)
def dshort(k): return dims_txt(GROUND[k][1])
rows = [H0] + [[str(k), GROUND[k][0] + (" (×2)" if k < 3 else ""), dshort(k), f2(GA[k])] for k in GROUND]
sg = 2 * (GA[1] + GA[2]) + sum(GA[k] for k in (3, 4, 5, 6, 8, 9, 10))
rows += [["", "Ընդամենը (1 և 2՝ կրկնակի, առանց 7-ի)", "", f2(sg)]]
y = table(p, 404, 403, EX, rows, al=AL, bold=(len(rows) - 1,))
y = table(p, 404, y - 8, [153, 32], [["Հարկի մակերեսները", "մ²"], ["Կառուցապատման մակերես (արտաքին եզրագիծ)  30.80 × 15.80", f2(r["foot"])],
          ["Հարկի մակերես՝ արտաքին եզրագծով  486.64 − 2.90 × 2.30", f2(r["gross"])], ["Հարկի մակերես՝ արտաքին պատերի ներքին երեսով", f2(r["inner"])]], al=["ML", "MR"])
notes(p, 404, y - 10, ["1. Էսքիզային նախագիծ է (ԷՆ), ոչ թե շինարարական աշխատանքային գծագիր։",
    "2. Չափերը՝ միլիմետրով, նիշերը և մակերեսները՝ մետրով։", "3. ±0.000 նիշը 1-ին հարկի մաքուր հատակն է, գետնի նիշը՝ −0.450։",
    "4. Սյուների զբաղեցրած մակերեսը հանված է սենքերի մակերեսից։", "5. Արտաքին պատ՝ 300 մմ բլոկ + 100 մմ ջերմամեկուսիչ։",
    "6. Ձևավորումը՝ ԳՕՍՏ 21.501-2018, 21.101-97, 2.301-68, 2.302-68։", "7. Նախագծման նորմեր, որոնցով պետք է ստուգվի նախագիծը.",
    "    ՀՀՇՆ 31-01-2014 Բազմաբնակարան բնակելի շենքեր", "    ՀՀՇՆ 20.04-2020 Երկրաշարժադիմացկուն շինարարություն", "    ՀՀՇՆ 21-01-2014 Շենքերի հրդեհային անվտանգություն",
    "    ՀՀՇՆ 30-01-2023 Քաղաքաշինություն"])
def legend(p, x, y):
    p.t(x, y, "Պայմանական նշաններ", 3.2, "ML", b=True)
    for i, (f, l, t) in enumerate((("RC-FILL", "RC", "Երկաթբետոն (սյուն, պատ)"), ("WALL-FILL", "WALL", "Բլոկե պատ, միջնորմ"), ("INS-FILL", "INS", "Ջերմամեկուսիչ"))):
        xx = x + i * 62; p.rc(xx, y - 11, xx + 10, y - 6, l, f, lw=25); p.t(xx + 12, y - 8.5, t, 2.5, "ML")
    for i, (a, t) in enumerate((("Պ-1", "պատուհան 1500×1500"), ("Պ-2", "պատուհան 1200×1500"), ("ՊԴ-1", "պատշգամբի բլոկ 2400×2400"), ("Վ-1", "ցուցափեղկ 4200×2700"), ("Վ-2", "ցուցափեղկ 1600×2700"))):
        p.t(x + (i % 3) * 62, y - 17 - 6 * (i // 3), f"{a} – {t}", 2.5, "ML")
legend(p, 30, 62)

# 2. Տիպային հարկ
ps, p = sheet(2, "2-Տիպային հարկ", ["Տիպային հարկի հատակագիծ", "2–12 հարկեր, Մ 1:100"], 100)
vp(ps, 22, 110, 378, 255, 100, -5600, -6400); p.t(200, 394, "Տիպային հարկի հատակագիծ  (2–12 հարկեր, նիշ +3.600 … +33.600)", 5, b=True); p.t(200, 385, "Մ 1:100", 3.5)
p.t(496.5, 408, "Սենքերի բացատրագիր (2–12 հարկեր)", 3.5, b=True)
rows = [H0]; bold = []
def grp(t): bold.append(len(rows)); rows.append(["", t, "", ""])
def tot(t, v): bold.append(len(rows)); rows.append(["", t, "", f2(v)])
bold.append(len(rows)); rows.append(["", "Բնակարան տիպ I, 3 սենյակ (×2)", "", f2(r["aptI"])])
for k, v in ROOMS_I.items(): rows.append([str(k), v[0], dims_txt(v[1]), f2(A[k])])
bold.append(len(rows)); rows.append(["", "Բնակարան տիպ II, 3 սենյակ (×2)", "", f2(r["aptII"])])
for k, v in ROOMS_II.items(): rows.append([str(k), v[0], dims_txt(v[1]), f2(A[k])])
com = sum(A[k] for k in (17, 18, 19, 20, 22, 23, 24))
bold.append(len(rows)); rows.append(["", "Ընդհանուր օգտագործման (առանց 21-ի)", "", f2(com)])
for k, v in CORE.items(): rows.append([str(k), v[0], dims_txt(v[1]), f2(A[k])])
apt = 2 * (r["aptI"] + r["aptII"])
y = table(p, 404, 403, EX, rows, al=AL, bold=bold)
y = table(p, 404, y - 6, [153, 32], [["Մեկ հարկի ամփոփում", "մ²"], ["Բնակարաններ՝ 2 × " + f2(r["aptI"]) + " + 2 × " + f2(r["aptII"]), f2(apt)],
      ["Պատշգամբներ՝ 4 × 6.72 (գործակից չի կիրառված)", f2(4 * A[8])], ["Հարկի մակերես՝ արտաքին եզրագծով", f2(r["gross"])], ["Հարկի մակերես՝ արտաքին պատերի ներքին երեսով", f2(r["inner"])]], al=["ML", "MR"])
notes(p, 404, y - 8, ["1. Բնակարանի մակերեսը տրված է առանց պատշգամբի։", "2. Սյուների զբաղեցրած մակերեսը հանված է, այդ պատճառով մակերեսը", "    կարող է մի փոքր պակաս լինել երկարություն × լայնությունից։", "3. Աջ բնակարանները ձախերի հայելային պատկերն են։"])
legend(p, 30, 74)

# 3. Ճակատներ
ps, p = sheet(3, "3-Ճակատներ", ["Ճակատներ 1–6, Ա–Դ, 6–1", "Մ 1:200"], 200)
YB = 128; mz = FY - 18 * 200
vp(ps, 22, YB, 209, 236, 200, -5200, FY - 5000); vp(ps, 232, YB, 136, 236, 200, 50000 - 3800, FY - 5000); vp(ps, 370, YB, 204, 236, 200, 90000 - 3800, FY - 5000)
p.t(125, 367, "Ճակատ 1–6 (հարավային)", 4, b=True); p.t(290, 367, "Ճակատ Ա–Դ (արևելյան)", 4, b=True); p.t(467, 367, "Ճակատ 6–1 (հյուսիսային)", 4, b=True)
for x in (125, 290, 467): p.t(x, 360.5, "Մ 1:200", 3)
p.t(304, 390, "Ճակատներ", 5, b=True)
cnt = {}
def add(lst, mult):
    for a, b, s, h, k in lst: key = (mark(a, b, k), b - a, h); cnt[key] = cnt.get(key, 0) + mult
add(S_typ + N_typ + E_typ + E_typ, 11); add(S_gr + N_gr + E_gr + E_gr, 1)
order = ["Պ-1", "Պ-2", "ՊԴ-1", "Վ-1", "Վ-2"]; rows = [["Մակնիշ", "Անվանում", "Չափս, մմ", "1 հատ, մ²", "Քանակ", "Ընդ., մ²"]]; tot_o = 0
nm = {"Պ-1": "Պատուհան", "Պ-2": "Աստիճանավանդակի պատուհան", "ՊԴ-1": "Պատշգամբի բլոկ (դուռ + պատուհան)", "Վ-1": "Ցուցափեղկ, 1-ին հարկ", "Վ-2": "Ցուցափեղկ, 1-ին հարկ"}
for (m, w, h), c in sorted(cnt.items(), key=lambda t: order.index(t[0][0])):
    a = w * h / 1e6; tot_o += a * c; rows.append([m, nm[m], f"{w}×{h}", f2(a), str(c), f2(a * c)])
rows.append(["", "Ապակեպատում, ընդամենը", "", "", str(sum(cnt.values())), f2(tot_o)])
rows += [["Լ", "Լոջիայի բացվածք, 2–12 հարկեր", "2900×2800", "8.12", "11", f2(8.12 * 11)], ["Լ", "Մուտքի բացվածք, 1-ին հարկ", "2900×3400", "9.86", "1", "9.86"]]
p.t(118, 121, "Բացվածքների ցանկ", 3.5, b=True); table(p, 24, 116, [16, 68, 28, 24, 20, 28], rows, al=["MC", "ML", "MC", "MR", "MR", "MR"], bold=(len(rows) - 3,), rh=6.5)
F = r["F"]; G = sum(v[0] for v in F.values()); O = sum(v[1] for v in F.values())
assert abs(O - tot_o - r["log"]) < .01, (O, tot_o, r["log"])
def frow(n, e, g, o): return [n, e, f2(g), f2(o), f2(g - o)]
rows = [["Ճակատ", "Հաշվարկ", "Ընդհանուր", "Բացվածք", "Մաքուր պատ"], frow("1–6 (հարավ)", "30.80 × 38.25", *F["S"]), frow("6–1 (հյուսիս)", "30.80 × 38.25", *F["N"]),
        frow("Ա–Դ (արևելք)", "15.80 × 38.25", *F["E"]), frow("Դ–Ա (արևմուտք)", "15.80 × 38.25", *F["W"]), frow("Ընդամենը, մ²", "93.20 × 38.25", G, O)]
p.t(303, 121, "Ճակատների մակերես, մ²", 3.5, b=True); yy = table(p, 214, 116, [38, 38, 34, 32, 36], rows, al=["ML", "MC", "MR", "MR", "MR"], bold=(5,))
for i, t in enumerate(("Բարձրությունը՝ −0.450-ից մինչև +37.800 (պարապետի վերև) = 38.25 մ։", "Ճակատ Դ–Ա-ն Ա–Դ-ի հայելային պատկերն է։ Հաշվարկը՝ հարթ պրոյեկցիայով.",
      "տանիքի վերնաշենքը, պատշգամբների և լոջիայի ներքին երեսները,", "պատուհանների շեպերը ներառված չեն։")): p.t(214, yy - 6 - i * 4.8, t, 2.5, "ML")

# 4. Կտրվածք + հաշվարկ
ps, p = sheet(4, "4-Կտրվածք և մակերեսներ", ["Կտրվածք 1–1, Մ 1:200։", "Մակերեսների հաշվարկ"], 200)
vp(ps, 24, 80, 142, 262, 200, 140000 - 5600, FY - 10500); p.t(92, 362, "Կտրվածք 1–1", 5, b=True); p.t(92, 354, "Մ 1:200", 3.5)
p.ln(178, 5, 178, 415, "SHEET-THIN")
p.t(383, 404, "Շենքի մակերեսների հաշվարկ", 5, b=True)
vp(ps, 180, 276, 184, 118, 200, 180000 - 3200, FY - 4200)
p.t(478, 389, "1. Մեկ հարկի մակերես", 3.5, b=True)
C = [122, 42, 42]  # շրջանակը՝ 206 մմ
I4 = ["ML", "MR", "MR"]
rows = [["Ցուցանիշ", "1 հարկ, մ²", "12 հարկ, մ²"],
        ["Արտաքին եզրագծով (լոջիայի խորշը հանված)", f2(r["gross"]), f2(r["gross"] * 12)],
        ["Արտաքին պատերի ներքին երեսով", f2(r["inner"]), f2(r["inner"] * 12)]]
y = table(p, 375, 384, C, rows, al=I4, bold=(1, 2), rh=8.5, th=3)
p.t(478, y - 10, "2. Ինչից է կազմված (1-ին + 11 տիպային հարկ)", 3.5, b=True)
pub = 2 * (GA[1] + GA[2]); gcom = sum(GA[k] for k in (3, 4, 5, 6, 8, 9, 10)); wallg, wallt = r["inner"] - sg, r["inner"] - apt - com
rows = [["Ցուցանիշ", "Հաշվարկ", "Ընդամենը, մ²"],
        ["Բնակարաններ՝ 44 հատ (առանց պատշգամբի)", f"{f2(apt)} × 11", f2(apt * 11)],
        ["    տիպ I՝ 22 բնակարան", f"{f2(r['aptI'])} × 22", f2(r["aptI"] * 22)], ["    տիպ II՝ 22 բնակարան", f"{f2(r['aptII'])} × 22", f2(r["aptII"] * 22)],
        ["Հասարակական տարածք, 1-ին հարկ", f"{f2(pub / 2)} × 2", f2(pub)],
        ["Ընդհանուր օգտագործման սենքեր և հորեր", f"{f2(gcom)} + {f2(com)}×11", f2(gcom + com * 11)],
        ["Ներքին պատեր, սյուներ, միջնորմներ", f"{f2(wallg)} + {f2(wallt)}×11", f2(wallg + wallt * 11)],
        ["Ընդամենը (= ներքին երեսով մակերեսը)", "", f2(apt * 11 + pub + gcom + com * 11 + wallg + wallt * 11)]]
assert abs(apt * 11 + pub + gcom + com * 11 + wallg + wallt * 11 - r["inner"] * 12) < .01
y = table(p, 375, y - 16, [106, 56, 44], rows, al=I4, bold=(1, 7), rh=8.5, th=3)
p.t(478, y - 10, "3. Առանձին հաշվվող մակերեսներ", 3.5, b=True)
rows = [["Ցուցանիշ", "Հաշվարկ", "Ընդամենը, մ²"],
        ["Կառուցապատման մակերես", "30.80 × 15.80", f2(r["foot"])],
        ["Պատշգամբներ՝ 44 հատ (գործակից 1.0)", "6.72 × 44", f2(6.72 * 44)], ["Անցումային լոջիաներ՝ 11 հատ", "6.67 × 11", f2(6.67 * 11)],
        ["Տեխնիկական նկուղ (արտաքին, 30.60 × 15.60)", "30.60 × 15.60", f2(30.6 * 15.6)],
        ["Տանիք՝ պարապետի ներսում", "30.00 × 15.00", f2(450)], ["Ճակատներ՝ ընդհանուր / մաքուր պատ", f2(G), f2(G - O)]]
y = table(p, 375, y - 16, [106, 56, 44], rows, al=I4, rh=8.5, th=3)
p.t(272, 268, "Հարկի եզրագծի սխեմա, Մ 1:200", 3.5, b=True)
notes(p, 186, 252, ["1. «Արտաքին եզրագծով» մակերեսը ներառում է արտաքին պատերը.", "    օգտագործվում է շինարարության ծավալի և արժեքի հաշվարկում։",
    "2. «Ներքին երեսով» մակերեսը շենքի ընդհանուր մակերեսն է՝", "    աստիճանավանդակներով և վերելակի հորերով, առանց արտաքին պատերի։",
    "3. Տեխնիկական նկուղը հարկերի գումարի մեջ չի մտնում։", "4. Պատշգամբների և լոջիաների նվազեցնող գործակիցները ճշտել",
    "    ՀՀՇՆ 31-01-2014-ի գործող խմբագրությամբ. այստեղ տրված է", "    լրիվ (չնվազեցված) մակերեսը։",
    "5. 1-ին հարկի բարձրությունը 3.60 մ է, 2–12 հարկերինը՝ 3.00 մ.", "    հատակից առաստաղ՝ 3.40 մ և 2.80 մ։",
    "6. Բոլոր մակերեսները հաշվված են գծագրի երկրաչափությունից,", "    կլորացված մինչև 0.01 մ²։"], dy=5.2, head="Հաշվարկի կանոններ")
p.t(186, 160, "Բանաձևեր. կարելի է տեղադրել ձեր չափերը", 3.5, "ML", b=True)
p.rc(184, 22, 364, 154, "SHEET", lw=35)
for i, (q, e1, e2) in enumerate((
        ("Կառուցապատման մակերես", "S₁ = A × B", f"30.80 × 15.80 = {f2(r['foot'])} մ²"),
        ("Մեկ հարկի մակերես (a × b՝ լոջիայի խորշ)", "S₂ = A × B − a × b", f"486.64 − 2.90 × 2.30 = {f2(r['gross'])} մ²"),
        ("Ամբողջ շենքը, n = 12 հարկ", "S₃ = S₂ × n", f"479.97 × 12 = {f2(r['gross'] * 12)} մ²"),
        ("Ճակատների ընդհանուր մակերես", "S₄ = 2 × (A + B) × H", f"93.20 × 38.25 = {f2(G)} մ²"),
        ("Ճակատի մաքուր պատ", "S₅ = S₄ − S բացվածք", f"{f2(G)} − {f2(O)} = {f2(G - O)} մ²"))):
    yy = 147 - i * 25.6
    p.t(189, yy, f"{i + 1}. {q}", 3, "ML"); p.t(194, yy - 7, e1, 3.5, "ML", b=True); p.t(194, yy - 14, e2, 3.5, "ML", layer="AREA", b=True)
    if i: p.ln(184, yy + 5.5, 364, yy + 5.5, "SHEET-THIN")
doc.layouts.delete("Layout1")
doc.saveas(OUT)
