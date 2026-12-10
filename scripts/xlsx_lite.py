"""Minimal read-only XLSX reader built on the Python standard library.

We only need plain cell values from small workbooks, so this avoids a dependency
on openpyxl. Supports shared strings, inline strings and numeric cells.
"""

import re
import zipfile
import xml.etree.ElementTree as ET

MAIN = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
REL = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
PKG = "{http://schemas.openxmlformats.org/package/2006/relationships}"

_CELL_REF = re.compile(r"^([A-Z]+)(\d+)$")


def _col_index(ref):
    letters = "".join(ch for ch in ref if ch.isalpha())
    n = 0
    for ch in letters:
        n = n * 26 + (ord(ch.upper()) - 64)
    return n - 1


def _text_of(node):
    return "".join(t.text or "" for t in node.iter(MAIN + "t"))


def _shared_strings(zf):
    try:
        raw = zf.read("xl/sharedStrings.xml")
    except KeyError:
        return []
    root = ET.fromstring(raw)
    return [_text_of(si) for si in root.findall(MAIN + "si")]


def _sheet_targets(zf):
    """Return [(sheet name, zip path)] in workbook order."""
    wb = ET.fromstring(zf.read("xl/workbook.xml"))
    rels = {}
    rel_root = ET.fromstring(zf.read("xl/_rels/workbook.xml.rels"))
    for rel in rel_root.findall(PKG + "Relationship"):
        target = rel.get("Target") or ""
        target = target.lstrip("/")
        if not target.startswith("xl/"):
            target = "xl/" + target
        rels[rel.get("Id")] = target
    out = []
    for sheet in wb.iter(MAIN + "sheet"):
        rid = sheet.get(REL + "id")
        out.append((sheet.get("name"), rels[rid]))
    return out


class Workbook:
    """A tiny workbook: sheet names in file order, each sheet a dense grid."""

    def __init__(self, path):
        with zipfile.ZipFile(path) as zf:
            self.shared = _shared_strings(zf)
            self._sheets = {}
            for name, target in _sheet_targets(zf):
                self._sheets[name] = self._read_sheet(zf.read(target))
        self.sheet_names = list(self._sheets.keys())

    def _read_sheet(self, raw):
        root = ET.fromstring(raw)
        rows = []
        for row in root.iter(MAIN + "row"):
            cells = []
            for c in row.findall(MAIN + "c"):
                ref = c.get("r") or ""
                m = _CELL_REF.match(ref)
                idx = _col_index(ref) if m else len(cells)
                while len(cells) <= idx:
                    cells.append(None)
                cells[idx] = self._value(c)
            rows.append(cells)
        return rows

    def _value(self, c):
        kind = c.get("t")
        if kind == "inlineStr":
            node = c.find(MAIN + "is")
            return _text_of(node) if node is not None else None
        v = c.find(MAIN + "v")
        if v is None or v.text is None:
            return None
        raw = v.text
        if kind == "s":
            try:
                return self.shared[int(raw)]
            except (ValueError, IndexError):
                return None
        if kind == "str" or kind == "e":
            return raw
        if kind == "b":
            return raw == "1"
        try:
            num = float(raw)
        except ValueError:
            return raw
        return int(num) if num.is_integer() else num

    def sheet(self, name):
        return self._sheets[name]

    def find_sheet(self, needle):
        """First sheet whose lowercased name contains `needle`."""
        needle = needle.lower()
        for name in self.sheet_names:
            if needle in name.lower():
                return name
        return None
