#!/bin/bash
# Վերակառուցում է PDF-ը և DXF-ը geo.py-ի չափերից։ Պետք է՝ pip install ezdxf pymupdf shapely, FreeSans տառատեսակ։
set -e
cd "$(dirname "$0")"; W=$(mktemp -d); N=../12-harkani-shenq
python3 geo.py > /dev/null
python3 draw.py "$W/r.dxf" FreeSans.ttf FreeSansBold.ttf & A=$!      # PDF-ի համար
python3 draw.py "$N.dxf" arial.ttf arialbd.ttf & B=$!                # AutoCAD-ի համար
wait $A; wait $B
P=(); for i in 1 2 3 4; do python3 pdf.py "$W/r.dxf" $i "$W" & P+=($!); done; for q in "${P[@]}"; do wait $q; done
python3 - "$W" "$N" <<'P'
import sys, pymupdf, ezdxf
w, n = sys.argv[1:]; o = pymupdf.open()
for i in range(1, 5): o.insert_pdf(pymupdf.open(f"{w}/s{i}.pdf"))
o.set_metadata({"title": "12-հարկանի բնակելի շենք. էսքիզային նախագիծ"}); o.save(n + ".pdf", deflate=True, garbage=3)
a = ezdxf.readfile(n + ".dxf").audit(); print("թերթեր", len(o), "| DXF սխալներ", len(a.errors))
P
rm -rf "$W"
