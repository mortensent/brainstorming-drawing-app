"""BOM reader from the Design Suite Releases rel_pack.py."""
import io, re, zipfile
import xml.etree.ElementTree as ET
def _tag(el):
    return el.tag.split("}")[-1]

def read_xlsx(data):
    """The first sheet of an .xlsx as rows of strings (no dependency)."""
    z = zipfile.ZipFile(io.BytesIO(data))
    names = set(z.namelist())
    shared = []
    if "xl/sharedStrings.xml" in names:
        for si in ET.fromstring(z.read("xl/sharedStrings.xml")):
            shared.append("".join(t.text or "" for t in si.iter() if _tag(t) == "t"))
    sheet = "xl/worksheets/sheet1.xml"
    try:
        wb = ET.fromstring(z.read("xl/workbook.xml"))
        rels = ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))
        first = next(s for s in wb.iter() if _tag(s) == "sheet")
        rid = next(v for k, v in first.attrib.items() if k.endswith("}id"))
        target = next(r.attrib["Target"] for r in rels if r.attrib.get("Id") == rid)
        sheet = target.lstrip("/") if target.startswith("/") else "xl/" + target
    except (KeyError, StopIteration, ET.ParseError):
        pass
    rows = []
    for row in ET.fromstring(z.read(sheet)).iter():
        if _tag(row) != "row":
            continue
        cells = {}
        for c in row:
            if _tag(c) != "c":
                continue
            col = 0
            for ch in re.match(r"[A-Z]+", c.attrib.get("r", "A")).group(0):
                col = col * 26 + ord(ch) - 64
            v = next((x for x in c if _tag(x) == "v"), None)
            t = c.attrib.get("t")
            if t == "s" and v is not None:
                text = shared[int(v.text)]
            elif t == "inlineStr":
                text = "".join(x.text or "" for x in c.iter() if _tag(x) == "t")
            else:
                text = v.text if v is not None and v.text is not None else ""
            cells[col - 1] = str(text).strip()
        if cells:
            rows.append([cells.get(i, "") for i in range(max(cells) + 1)])
    return rows


def expand_designators(text):
    """'C1, C2, R3-R5' -> ['C1', 'C2', 'R3', 'R4', 'R5']."""
    out = []
    for part in re.split(r"[,;\s]+", text or ""):
        if not part:
            continue
        m = re.fullmatch(r"([A-Za-z]+)(\d+)-(?:[A-Za-z]+)?(\d+)", part)
        if m and int(m.group(3)) >= int(m.group(2)) and int(m.group(3)) - int(m.group(2)) < 500:
            out += [f"{m.group(1)}{i}" for i in range(int(m.group(2)), int(m.group(3)) + 1)]
        else:
            out.append(part)
    return out


def read_bom(data):
    """An Altium BOM spreadsheet: its variant and date, and each part by
    designator (description, manufacturer, part number, supplier, fitted)."""
    rows = read_xlsx(data)
    info = {"variant": "", "date": "", "column_errors": [], "zero_prices": 0}
    for r in rows[:12]:
        for i, c in enumerate(r):
            lab = c.strip().lower().rstrip(":")
            nxt = next((x for x in r[i + 1:] if x), "")
            if lab == "variant":
                info["variant"] = nxt
            elif lab == "report date":
                info["date"] = nxt
    heads = [i for i, r in enumerate(rows) if any(c.strip().lower() == "designator" for c in r)]
    parts = {}
    if not heads:
        return dict(info, parts=parts, lines=0)
    hi = heads[-1]
    head = [c.strip().lower() for c in rows[hi]]
    info["column_errors"] = sorted({c for r in (rows[h] for h in heads) for c in r if "column name error" in c.lower()})

    def col(*names):
        for n in names:
            for i, h in enumerate(head):
                if h == n or re.sub(r"\s*\d+$", "", h) == n:
                    return i
        return None
    c_des, c_desc = col("designator"), col("description")
    c_mfr, c_mpn = col("manufacturer"), col("manufacturer part number")
    c_sup, c_spn, c_fit = col("supplier"), col("supplier part number"), col("fitted")
    c_price = col("supplier unit price")
    lines = 0
    for r in rows[hi + 1:]:
        get = lambda i: r[i].strip() if i is not None and i < len(r) else ""   # noqa: E731
        refs = expand_designators(get(c_des))
        if not refs:
            continue
        lines += 1
        fitted = get(c_fit).lower()
        if c_price is not None and get(c_price) in ("0", "0.0"):
            info["zero_prices"] += 1
        for ref in refs:
            parts[ref] = {"description": get(c_desc), "manufacturer": get(c_mfr), "mpn": get(c_mpn),
                          "supplier": get(c_sup), "supplier_pn": get(c_spn),
                          "fitted": not fitted.startswith(("not", "no", "dnp", "dnf"))}
    return dict(info, parts=parts, lines=lines)


def apply_bom(model, board, fallback=None):
    """A parsed board with the BOM spreadsheet's part numbers in place of
    library IDs, and the parts the variant leaves off marked not fitted. A
    part not in the board's BOM takes the part number from 'fallback' (the
    pack's other BOMs), else from a SamacSys library ID, which ends in it."""
    parts = dict(fallback or {}, **(board.get("bom_parts") or {}))
    off = set(board.get("not_fitted") or [])
    comps = []
    for c in model.get("components", []):
        c = dict(c)
        p = parts.get(c["ref"])
        if p and p.get("mpn"):
            if c.get("mpn") != p["mpn"]:
                c["lib_id"] = c.get("mpn", "")
            c["mpn"] = p["mpn"]
            c["manufacturer"] = p.get("manufacturer", "")
            c["desc"] = c.get("desc") or p.get("description", "")
        elif re.match(r"SamacSys[^:]*:", c.get("mpn", "")):
            c["lib_id"], c["mpn"] = c["mpn"], c["mpn"].split(":", 1)[1]
        c["fitted"] = c["ref"] not in off and (p is None or p.get("fitted", True) or c["ref"] not in (board.get("bom_parts") or {}))
        comps.append(c)
    th = (board.get("ipc") or {}).get("thickness_mm")
    return dict(model, components=comps, board=dict(model.get("board", {}), **({"thickness_mm": th} if th else {})),
                variant=board.get("variant_name", ""))
