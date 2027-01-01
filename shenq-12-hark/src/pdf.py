import ezdxf, sys
from ezdxf.addons.drawing import RenderContext, Frontend, layout, config
from ezdxf.addons.drawing.pymupdf import PyMuPdfBackend
doc = ezdxf.readfile(sys.argv[1]); i = int(sys.argv[2])
n = [x for x in doc.layouts.names_in_taborder() if x != "Model"][i - 1]; b = PyMuPdfBackend()
Frontend(RenderContext(doc), b, config=config.Configuration(background_policy=config.BackgroundPolicy.WHITE, color_policy=config.ColorPolicy.COLOR, lineweight_scaling=1.0, min_lineweight=0.1)).draw_layout(doc.layouts.get(n))
open(f"{sys.argv[3]}/s{i}.pdf", "wb").write(b.get_pdf_bytes(layout.Page(594, 420, layout.Units.mm, layout.Margins.all(0)), settings=layout.Settings(fit_page=False, scale=1)))
