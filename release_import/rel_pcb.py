"""IPC-2581 (Rev B/C) PCB parser for the release register (stdlib only).

Parses a single IPC-2581 XML (or a .zip containing one) into a compact JSON
model for the in-browser PCB viewer (web/js/viewers/pcb.js):
  - board outline & exact dimensions (width_mm, height_mm, area_cm2)
  - copper/silk/drill layers with traces, pads and vias tagged by net name
  - drill & mounting holes (X, Y, diameter, plated/NPTH, auto-detected pitches)
  - logical nets -> connected component pins
  - components (RefDes, MPN, description, X, Y, rotation, layer, pin -> net)
"""
import io
import math
import xml.etree.ElementTree as ET
import zipfile

# Raise when the parsed model changes, so cached boards are parsed again
# (2: Altium pad-stack nets and arcs; 3: Altium copper, pads, vias, part
# outlines and board cut-outs; 4: board thickness from the stack-up, 6 December 2026).
PARSER_VERSION = 4


def _tag(el):
    t = el.tag
    return t.rsplit("}", 1)[-1] if "}" in t else t


def _f(v, default=0.0):
    try:
        return float(v)
    except (TypeError, ValueError):
        return default


def is_ipc2581_file(path):
    """Quick sniff: True if path is an IPC-2581 XML or a zip holding one."""
    try:
        with open(path, "rb") as fh:
            head = fh.read(4096)
        if b"<IPC-2581" in head or b"IPC-2581" in head[:1024]:
            return True
        if head[:2] == b"PK" and zipfile.is_zipfile(path):
            with zipfile.ZipFile(path, "r") as z:
                for name in z.namelist():
                    if name.lower().endswith((".xml", ".cvg", ".ipc", ".ipc2581")):
                        with z.open(name) as zf:
                            if b"IPC-2581" in zf.read(2048):
                                return True
    except OSError:
        pass
    return False


def _open_xml_bytes(path_or_bytes):
    if isinstance(path_or_bytes, (bytes, bytearray)):
        data = bytes(path_or_bytes)
        if data[:2] == b"PK":
            with zipfile.ZipFile(io.BytesIO(data), "r") as z:
                for name in z.namelist():
                    if name.lower().endswith((".xml", ".cvg", ".ipc", ".ipc2581")):
                        return z.read(name)
        return data
    with open(path_or_bytes, "rb") as fh:
        head = fh.read(4)
    if head[:2] == b"PK" and zipfile.is_zipfile(path_or_bytes):
        with zipfile.ZipFile(path_or_bytes, "r") as z:
            for name in z.namelist():
                if name.lower().endswith((".xml", ".cvg", ".ipc", ".ipc2581")):
                    return z.read(name)
    with open(path_or_bytes, "rb") as fh:
        return fh.read()


def _unit_scale(root):
    """Return multiplier to convert file units to millimetres."""
    for el in root.iter():
        if _tag(el) == "CadHeader":
            u = (el.attrib.get("units") or "MILLIMETER").upper()
            if u == "INCH":
                return 25.4
            if u == "MICRON":
                return 0.001
            return 1.0
    return 1.0


def _poly_points(el, scale):
    """Points of a polygon or polyline; each arc (PolyStepCurve) is split into
    short chords, so a round board stays round (Altium, EL00147)."""
    pts = []
    for c in el:
        t = _tag(c)
        if t not in ("PolyBegin", "PolyStepSegment", "PolyStepCurve"):
            continue
        x, y = _f(c.attrib.get("x")) * scale, _f(c.attrib.get("y")) * scale
        if t == "PolyStepCurve" and pts and "centerX" in c.attrib:
            pts += _arc(pts[-1][0], pts[-1][1], x, y, _f(c.attrib.get("centerX")) * scale, _f(c.attrib.get("centerY")) * scale,
                        (c.attrib.get("clockwise") or "").lower() == "true")
        else:
            pts.append([round(x, 4), round(y, 4)])
    return pts


def _poly_area(pts):
    if len(pts) < 3:
        return 0.0
    a = 0.0
    for i in range(len(pts)):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % len(pts)]
        a += x1 * y2 - x2 * y1
    return abs(a) * 0.5


def _arc(x0, y0, x, y, cx, cy, clockwise):
    """Points along an arc from (x0, y0) to (x, y) about (cx, cy), without the
    start point. The same start and end is a full circle."""
    r = math.hypot(x0 - cx, y0 - cy)
    a0, a1 = math.atan2(y0 - cy, x0 - cx), math.atan2(y - cy, x - cx)
    sweep = a1 - a0
    if abs(x - x0) < 1e-9 and abs(y - y0) < 1e-9:
        sweep = -2 * math.pi if clockwise else 2 * math.pi
    elif clockwise and sweep >= 0:
        sweep -= 2 * math.pi
    elif not clockwise and sweep <= 0:
        sweep += 2 * math.pi
    n = max(2, min(64, int(abs(sweep) / (math.pi / 24)) + 1))
    pts = [[round(cx + r * math.cos(a0 + sweep * i / n), 4), round(cy + r * math.sin(a0 + sweep * i / n), 4)] for i in range(1, n)]
    return pts + [[round(x, 4), round(y, 4)]]


def _xform(el):
    """(rotation in degrees, mirrored) of an element's Xform."""
    xf = next((c for c in el if _tag(c) == "Xform"), None)
    if xf is None:
        return 0.0, False
    return _f(xf.attrib.get("rotation")), (xf.attrib.get("mirror") or "").lower() == "true"


def _place(pts, x, y, rot, mirror):
    """Package points placed on the board: turned, then mirrored (bottom
    side), then moved to the component's location. Checked against the pad
    positions of EL00147 rev C (R6 at 270 degrees, mirrored)."""
    a = math.radians(rot)
    ca, sa = math.cos(a), math.sin(a)
    out = []
    for px, py in pts:
        qx, qy = px * ca - py * sa, px * sa + py * ca
        out.append([round(x + (-qx if mirror else qx), 4), round(y + qy, 4)])
    return out


def _prim(c, scale):
    """A pad shape: circle, rectangle (with corner radius) or polygon."""
    ct = _tag(c)
    if ct == "Circle":
        return {"shape": "circle", "d": round(_f(c.attrib.get("diameter"), 1.0) * scale, 4)}
    if ct in ("RectCenter", "RectRound", "RectCham", "Oval"):
        w, h = round(_f(c.attrib.get("width"), 1.0) * scale, 4), round(_f(c.attrib.get("height"), 1.0) * scale, 4)
        r = min(w, h) / 2 if ct == "Oval" else _f(c.attrib.get("radius")) * scale if ct == "RectRound" else 0
        return {"shape": "rect", "w": w, "h": h, "r": round(r, 4)}
    if ct == "Contour":
        poly = next((g for g in c if _tag(g) == "Polygon"), None)
        if poly is not None:
            return {"shape": "poly", "pts": _poly_points(poly, scale)}
    return None


def _pad_prim(el, std_prims, scale):
    for c in el:
        if _tag(c) == "StandardPrimitiveRef" and c.attrib.get("id") in std_prims:
            return std_prims[c.attrib["id"]]
        pr = _prim(c, scale)
        if pr:
            return pr
    return {"shape": "circle", "d": 1.0}


def _width(g, line_widths, scale, default=0.25):
    for c in g:
        if _tag(c) == "LineDescRef" and c.attrib.get("id") in line_widths:
            return line_widths[c.attrib["id"]]
        if _tag(c) == "LineDesc":
            return round(_f(c.attrib.get("lineWidth"), default) * scale, 4)
    return default


def _features(node, scale, line_widths, net, ld):
    """Tracks, arcs and filled shapes of one layer, at any depth (Altium nests
    them in UserSpecial; a copper pour is a Contour with Cutouts)."""
    for g in node:
        gt = _tag(g)
        if gt in ("Features", "UserSpecial"):
            _features(g, scale, line_widths, net, ld)
        elif gt == "Line":
            ld["traces"].append({"pts": [[round(_f(g.attrib.get("startX")) * scale, 4), round(_f(g.attrib.get("startY")) * scale, 4)],
                                         [round(_f(g.attrib.get("endX")) * scale, 4), round(_f(g.attrib.get("endY")) * scale, 4)]],
                                 "w": _width(g, line_widths, scale), "net": net})
        elif gt == "Arc":
            x0, y0 = _f(g.attrib.get("startX")) * scale, _f(g.attrib.get("startY")) * scale
            pts = [[round(x0, 4), round(y0, 4)]] + _arc(x0, y0, _f(g.attrib.get("endX")) * scale, _f(g.attrib.get("endY")) * scale,
                                                         _f(g.attrib.get("centerX")) * scale, _f(g.attrib.get("centerY")) * scale,
                                                         (g.attrib.get("clockwise") or "").lower() == "true")
            ld["traces"].append({"pts": pts, "w": _width(g, line_widths, scale), "net": net})
        elif gt == "Polyline":
            pts = _poly_points(g, scale)
            if len(pts) >= 2:
                ld["traces"].append({"pts": pts, "w": _width(g, line_widths, scale), "net": net})
        elif gt == "Polygon":
            pts = _poly_points(g, scale)
            if len(pts) >= 3:
                ld["polys"].append({"pts": pts, "net": net})
        elif gt == "Contour":
            poly = next((c for c in g if _tag(c) == "Polygon"), None)
            if poly is None:
                continue
            pts = _poly_points(poly, scale)
            cuts = [_poly_points(c, scale) for c in g if _tag(c) == "Cutout"]
            if len(pts) >= 3:
                ld["polys"].append(dict({"pts": pts, "net": net}, **({"holes": [c for c in cuts if len(c) >= 3]} if cuts else {})))


def parse_ipc2581(path_or_bytes):
    """Parse an IPC-2581 XML (or zip) into a JSON-serialisable dict."""
    raw = _open_xml_bytes(path_or_bytes)
    root = ET.fromstring(raw)
    scale = _unit_scale(root)

    # 1. Standard line widths & pad shapes from DictionaryLineDesc / DictionaryStandard
    line_widths = {}
    std_prims = {}
    for el in root.iter():
        t = _tag(el)
        if t == "EntryLineDesc":
            eid = el.attrib.get("id")
            ld = next((c for c in el if _tag(c) == "LineDesc"), None)
            if eid and ld is not None:
                line_widths[eid] = round(_f(ld.attrib.get("lineWidth"), 0.2) * scale, 4)
        elif t == "EntryStandard":
            eid = el.attrib.get("id")
            if not eid:
                continue
            for c in el:
                pr = _prim(c, scale)
                if pr:
                    std_prims[eid] = pr
                    break

    # 2. Layer stackup metadata
    layer_meta = {}
    for el in root.iter():
        if _tag(el) == "Layer":
            name = el.attrib.get("name")
            if name:
                layer_meta[name] = {
                    "name": name,
                    "function": (el.attrib.get("layerFunction") or "").upper(),
                    "side": (el.attrib.get("side") or "").upper(),
                }

    # 3. BoM metadata (MPN, description, value) keyed by RefDes
    bom_by_ref = {}
    for el in root.iter():
        if _tag(el) == "BomItem":
            mpn = el.attrib.get("OEMDesignNumberRef") or el.attrib.get("partNumber") or el.attrib.get("name") or ""
            desc = el.attrib.get("description") or ""
            val = ""
            for c in el:
                if _tag(c) == "Characteristics":
                    for ch in c:
                        if _tag(ch) == "Textual":
                            k = (ch.attrib.get("definitionSource") or ch.attrib.get("name") or "").lower()
                            v = ch.attrib.get("value") or ""
                            if "mpn" in k or "manufacturer part" in k:
                                mpn = v or mpn
                            elif "value" in k:
                                val = v
                            elif "desc" in k and not desc:
                                desc = v
                elif _tag(c) == "RefDes":
                    ref = c.attrib.get("name")
                    if ref:
                        bom_by_ref[ref] = {"mpn": mpn, "desc": desc, "value": val}

    # 4. Logical nets -> pin connections
    nets = {}
    comp_pins = {}
    for el in root.iter():
        if _tag(el) == "LogicalNet":
            nname = el.attrib.get("name")
            if not nname:
                continue
            pins = nets.setdefault(nname, [])
            for c in el:
                if _tag(c) == "PinRef":
                    comp = c.attrib.get("componentRef") or ""
                    pin = c.attrib.get("pin") or ""
                    if comp:
                        pins.append({"comp": comp, "pin": pin})
                        comp_pins.setdefault(comp, {})[pin] = nname
    # Altium writes no LogicalNet: each pad stack names its net and the pins
    # on its layer pads (PadStack net="CAN_H" > LayerPad > PinRef).
    if not nets:
        seen = set()
        for el in root.iter():
            if _tag(el) != "PadStack":
                continue
            nname = el.attrib.get("net") or ""
            if not nname or nname.lower() == "no net":
                continue
            for c in el.iter():
                if _tag(c) == "PinRef":
                    comp = c.attrib.get("componentRef") or ""
                    pin = c.attrib.get("pin") or ""
                    if comp and (comp, pin) not in seen:
                        seen.add((comp, pin))
                        nets.setdefault(nname, []).append({"comp": comp, "pin": pin})
                        comp_pins.setdefault(comp, {})[pin] = nname

    # Board thickness from the stack-up (Altium writes it; EL00147 is 0.836 mm).
    thickness = None
    for el in root.iter():
        if _tag(el) == "Stackup" and el.attrib.get("overallThickness"):
            thickness = round(_f(el.attrib["overallThickness"]) * scale, 3) or None
            break

    # 5. Board outline, components, and layer features
    outline = []
    cutouts = []
    components = []
    holes = []
    layers = {}
    all_x, all_y = [], []

    def add_pt(x, y):
        all_x.append(x)
        all_y.append(y)

    def layer(lname):
        meta = layer_meta.get(lname, {"name": lname, "function": "", "side": ""})
        return layers.setdefault(lname, {"name": lname, "function": meta["function"], "side": meta["side"],
                                         "traces": [], "pads": [], "polys": []})

    # Package outlines and pin positions, by package name.
    packages = {}
    for el in root.iter():
        if _tag(el) == "Package" and el.attrib.get("name"):
            ol = next((c for c in el if _tag(c) == "Outline"), None)
            poly = next((c for c in ol if _tag(c) == "Polygon"), None) if ol is not None else None
            packages[el.attrib["name"]] = {"outline": _poly_points(poly, scale) if poly is not None else [],
                                           "height": _f(el.attrib.get("height")) * scale}

    for el in root.iter():
        t = _tag(el)
        if t == "Profile" and not outline:
            for c in el:
                if _tag(c) == "Polygon" and not outline:
                    outline = _poly_points(c, scale)
                    for x, y in outline:
                        add_pt(x, y)
                elif _tag(c) == "Cutout":
                    cutouts.append(_poly_points(c, scale))
        elif t == "Component":
            ref = el.attrib.get("refDes")
            if not ref:
                continue
            loc = next((c for c in el if _tag(c) == "Location"), None)
            x = round(_f(loc.attrib.get("x")) * scale, 4) if loc is not None else 0.0
            y = round(_f(loc.attrib.get("y")) * scale, 4) if loc is not None else 0.0
            rot, mirror = _xform(el)
            add_pt(x, y)
            bm = bom_by_ref.get(ref, {})
            mpn = bm.get("mpn") or el.attrib.get("part") or ""
            layer_ref = el.attrib.get("layerRef") or ""
            side = (layer_meta.get(layer_ref, {}).get("side") or ("BOTTOM" if "bot" in layer_ref.lower() else "TOP")).upper()
            pk = packages.get(el.attrib.get("packageRef") or "", {})
            height = _f(el.attrib.get("height")) * scale or pk.get("height") or 0.0
            components.append({
                "ref": ref,
                "mpn": mpn,
                "desc": bm.get("desc") or "",
                "value": bm.get("value") or "",
                "package": el.attrib.get("packageRef") or "",
                "layer": layer_ref,
                "side": side,
                "x": x,
                "y": y,
                "rot": round(rot, 2),
                "height": round(height, 3),
                "outline": _place(pk.get("outline") or [], x, y, rot, mirror),
                "pins": comp_pins.get(ref, {}),
            })
        elif t == "PadStack":
            # Altium: pads and vias are pad stacks (net, drilled hole, a pad
            # on each layer, and the component pin it belongs to).
            net = el.attrib.get("net") or ""
            net = "" if net.lower() == "no net" else net
            via = False
            for c in el:
                ct = _tag(c)
                if ct == "LayerHole":
                    via = (c.attrib.get("platingStatus") or "").upper() == "VIA"
                    hx, hy = round(_f(c.attrib.get("x")) * scale, 4), round(_f(c.attrib.get("y")) * scale, 4)
                    plated = (c.attrib.get("platingStatus") or "PLATED").upper() != "NONPLATED"
                    hd = round(_f(c.attrib.get("diameter")) * scale, 4)
                    holes.append({"x": hx, "y": hy, "d": hd, "plated": plated, "via": via,
                                  "mounting": (not plated) or hd >= 2.0, "net": net, "name": c.attrib.get("name") or ""})
                elif ct == "LayerPad":
                    loc = next((g for g in c if _tag(g) == "Location"), None)
                    if loc is None:
                        continue
                    px, py = round(_f(loc.attrib.get("x")) * scale, 4), round(_f(loc.attrib.get("y")) * scale, 4)
                    prim = _pad_prim(c, std_prims, scale)
                    pr = next((g for g in c if _tag(g) == "PinRef"), None)
                    rot, _m = _xform(c)
                    layer(c.attrib.get("layerRef") or "UNKNOWN")["pads"].append(dict(
                        prim, x=px, y=py, rot=round(rot, 2), net=net, via=via,
                        comp=pr.attrib.get("componentRef", "") if pr is not None else "",
                        pin=pr.attrib.get("pin", "") if pr is not None else ""))
        elif t == "LayerFeature":
            ld = layer(el.attrib.get("layerRef") or "UNKNOWN")
            for st in el:
                if _tag(st) != "Set":
                    continue
                net = st.attrib.get("net") or ""
                net = "" if net.lower() == "no net" else net
                comp = st.attrib.get("componentRef") or ""
                for f in st:
                    ft = _tag(f)
                    if ft == "Hole":
                        hx = round(_f(f.attrib.get("x")) * scale, 4)
                        hy = round(_f(f.attrib.get("y")) * scale, 4)
                        hd = round(_f(f.attrib.get("diameter")) * scale, 4)
                        status = (f.attrib.get("platingStatus") or "PLATED").upper()
                        plated = status != "NONPLATED"
                        holes.append({"x": hx, "y": hy, "d": hd, "plated": plated, "via": status == "VIA",
                                      "mounting": (not plated) or hd >= 2.0, "net": net, "name": f.attrib.get("name") or ""})
                        add_pt(hx, hy)
                    elif ft == "Pad":
                        loc = next((c for c in f if _tag(c) == "Location"), None)
                        if loc is None:
                            continue
                        px = round(_f(loc.attrib.get("x")) * scale, 4)
                        py = round(_f(loc.attrib.get("y")) * scale, 4)
                        add_pt(px, py)
                        rot, _m = _xform(f)
                        ld["pads"].append(dict(_pad_prim(f, std_prims, scale), x=px, y=py, rot=round(rot, 2), net=net, comp=comp))
                    elif ft == "Features":
                        _features(f, scale, line_widths, net, ld)

    # A hole can be both in a pad stack and on the drill layer: keep one.
    seen, uniq = {}, []
    for h in holes:
        k = (round(h["x"], 2), round(h["y"], 2))
        if k in seen:
            o = seen[k]
            o["net"] = o["net"] or h["net"]
            o["via"] = o["via"] or h["via"]
            continue
        seen[k] = h
        uniq.append(h)
    holes = uniq
    # A round cut-out in the board profile is a mounting hole (Altium, EL00147).
    for pts in cutouts:
        if len(pts) < 3:
            continue
        xs, ys = [p[0] for p in pts], [p[1] for p in pts]
        w, h = max(xs) - min(xs), max(ys) - min(ys)
        if w > 0 and h > 0 and 0.8 < w / h < 1.25:
            holes.append({"x": round((max(xs) + min(xs)) / 2, 4), "y": round((max(ys) + min(ys)) / 2, 4),
                          "d": round((w + h) / 2, 3), "plated": False, "via": False, "mounting": True,
                          "net": "", "name": "", "cutout": True})

    # Bounding box & board dimensions
    ox = [p[0] for p in outline] if outline else all_x
    oy = [p[1] for p in outline] if outline else all_y
    if ox and oy:
        min_x, max_x = min(ox), max(ox)
        min_y, max_y = min(oy), max(oy)
    else:
        min_x = max_x = min_y = max_y = 0.0
    width_mm = round(max_x - min_x, 3)
    height_mm = round(max_y - min_y, 3)
    area_cm2 = round((_poly_area(outline) if len(outline) >= 3 else width_mm * height_mm) / 100.0, 2)

    # Label mounting holes MH1, MH2... and compute pitch
    m_holes = [h for h in holes if h["mounting"]]
    m_holes.sort(key=lambda h: (round(h["y"], 1), round(h["x"], 1)))
    for i, h in enumerate(m_holes, 1):
        if not h["name"]:
            h["name"] = f"MH{i}"
    mh_pitch = None
    if len(m_holes) >= 2:
        mxs = [h["x"] for h in m_holes]
        mys = [h["y"] for h in m_holes]
        mh_pitch = {"dx": round(max(mxs) - min(mxs), 2), "dy": round(max(mys) - min(mys), 2)}

    components.sort(key=lambda c: c["ref"])
    copper_count = sum(1 for l in layers.values() if l["function"] in ("SIGNAL", "PLANE", "MIXED", "CONDUCTOR"))

    return {
        "board": {
            "width_mm": width_mm,
            "height_mm": height_mm,
            "area_cm2": area_cm2,
            "bbox": [round(min_x, 3), round(min_y, 3), round(max_x, 3), round(max_y, 3)],
            "layer_count": copper_count or len(layers),
            "outline": outline,
            "cutouts": cutouts,
            "thickness_mm": thickness,
            "mh_pitch": mh_pitch,
        },
        "layers": [layers[n] for n in layer_meta if n in layers] + [l for n, l in layers.items() if n not in layer_meta],
        "holes": holes,
        "mounting_holes": m_holes,
        "nets": [{"name": k, "pins": v} for k, v in sorted(nets.items())],
        "components": components,
    }


def _pin_key(p):
    """Pins in number order: 2 before 10, letters after."""
    return (0, int(p), "") if str(p).isdigit() else (1, 0, str(p))


def diff_pcb(old_model, new_model):
    """Compare two parsed IPC-2581 models: components, nets and board size."""
    old_c = {c["ref"]: c for c in old_model.get("components", [])}
    new_c = {c["ref"]: c for c in new_model.get("components", [])}
    added_c = [new_c[r] for r in sorted(new_c.keys() - old_c.keys())]
    removed_c = [old_c[r] for r in sorted(old_c.keys() - new_c.keys())]
    changed_c = []
    for r in sorted(old_c.keys() & new_c.keys()):
        a, b = old_c[r], new_c[r]
        diffs = []
        if a.get("fitted", True) != b.get("fitted", True):
            diffs.append("now fitted" if b.get("fitted", True) else "now not fitted")
        # The same library part on both sides is the same part, even when one
        # side's BOM gave its part number and the other's did not (pack import).
        same_lib = (a.get("lib_id") or a.get("mpn")) == (b.get("lib_id") or b.get("mpn"))
        if a.get("mpn") != b.get("mpn") and not same_lib:
            diffs.append(f"MPN {a.get('mpn') or '—'} → {b.get('mpn') or '—'}")
        if math.hypot(a["x"] - b["x"], a["y"] - b["y"]) > 0.05:
            diffs.append(f"moved ({a['x']:.1f},{a['y']:.1f}) → ({b['x']:.1f},{b['y']:.1f})")
        if a.get("pins") != b.get("pins"):
            pa, pb = a.get("pins") or {}, b.get("pins") or {}
            each = [f"{p} {pa.get(p) or '—'} → {pb.get(p) or '—'}" for p in sorted(set(pa) | set(pb), key=_pin_key)
                    if pa.get(p) != pb.get(p)]
            diffs.append("pins " + "; ".join(each[:12]) + (f"; {len(each) - 12} more" if len(each) > 12 else ""))
        if diffs:
            moved = math.hypot(a["x"] - b["x"], a["y"] - b["y"]) > 0.05
            changed_c.append({"ref": r, "mpn": b.get("mpn") or "", "changes": diffs, "moved": moved,
                              "only_moved": moved and len(diffs) == 1, "from": [a["x"], a["y"]], "to": [b["x"], b["y"]]})

    old_n = {n["name"]: {(p["comp"], p["pin"]) for p in n["pins"]} for n in old_model.get("nets", [])}
    new_n = {n["name"]: {(p["comp"], p["pin"]) for p in n["pins"]} for n in new_model.get("nets", [])}
    added_n = sorted(new_n.keys() - old_n.keys())
    removed_n = sorted(old_n.keys() - new_n.keys())
    changed_n = sorted(k for k in (old_n.keys() & new_n.keys()) if old_n[k] != new_n[k])

    ob, nb = old_model.get("board", {}), new_model.get("board", {})
    size_changed = (ob.get("width_mm") != nb.get("width_mm") or ob.get("height_mm") != nb.get("height_mm"))
    return {
        "size_changed": size_changed,
        "old_size": [ob.get("width_mm"), ob.get("height_mm")],
        "new_size": [nb.get("width_mm"), nb.get("height_mm")],
        "components": {"added": added_c, "removed": removed_c, "changed": changed_c},
        "nets": {"added": added_n, "removed": removed_n, "changed": changed_n},
    }
