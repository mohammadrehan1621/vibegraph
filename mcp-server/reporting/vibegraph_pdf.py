import hashlib
import json
import os
import sys
from datetime import datetime, timezone
from html import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (
    BaseDocTemplate,
    Frame,
    PageBreak,
    PageTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)

OBSIDIAN = colors.HexColor("#09090B")
IVORY = colors.HexColor("#E6E2DA")
GOLD = colors.HexColor("#A6824A")
AMBER = colors.HexColor("#F59E0B")
CREAM = colors.HexColor("#FAF7F0")
BORDER = colors.HexColor("#D4CFC4")
PASS_GREEN = colors.HexColor("#15803D")
FAIL_RED = colors.HexColor("#B91C1C")
MUTED = colors.HexColor("#52525B")


def draw_chrome(canvas, doc, title_text, subtitle_text):
    w, h = letter
    canvas.saveState()
    # Top Obsidian Banner
    canvas.setFillColor(OBSIDIAN)
    canvas.rect(0, h - 1.05 * inch, w, 1.05 * inch, fill=1, stroke=0)
    canvas.setStrokeColor(GOLD)
    canvas.setLineWidth(1.5)
    canvas.line(0, h - 1.05 * inch, w, h - 1.05 * inch)

    canvas.setFillColor(GOLD)
    canvas.setFont("Helvetica-Bold", 8)
    canvas.drawString(0.65 * inch, h - 0.34 * inch, "REHAN QUANT LAB")
    canvas.setFillColor(IVORY)
    canvas.setFont("Helvetica-Bold", 18)
    canvas.drawString(0.65 * inch, h - 0.62 * inch, "VibeGraph")
    canvas.setFillColor(GOLD)
    canvas.setFont("Helvetica", 8.5)
    canvas.drawString(0.65 * inch, h - 0.85 * inch, f"{title_text}  ·  {subtitle_text}")

    # Bottom Footer
    canvas.setStrokeColor(GOLD)
    canvas.setLineWidth(0.75)
    canvas.line(0.65 * inch, 0.55 * inch, w - 0.65 * inch, 0.55 * inch)
    canvas.setFillColor(MUTED)
    canvas.setFont("Helvetica", 7.5)
    canvas.drawString(0.65 * inch, 0.38 * inch, "RQL · VIBEGRAPH · EVIDENCE RECORD")
    canvas.drawRightString(w - 0.65 * inch, 0.38 * inch, f"Page {doc.page}")
    canvas.restoreState()


def kpi_cards(pass_n, fail_n, nt_n):
    data = [[
        Paragraph(f"<font size=8 color='#52525B'>PASS</font><br/><font size=18 color='#15803D'><b>{pass_n}</b></font>", getSampleStyleSheet()["Normal"]),
        Paragraph(f"<font size=8 color='#52525B'>FAIL</font><br/><font size=18 color='#B91C1C'><b>{fail_n}</b></font>", getSampleStyleSheet()["Normal"]),
        Paragraph(f"<font size=8 color='#52525B'>N/T</font><br/><font size=18 color='#52525B'><b>{nt_n}</b></font>", getSampleStyleSheet()["Normal"]),
    ]]
    t = Table(data, colWidths=[2.25 * inch, 2.25 * inch, 2.25 * inch])
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), CREAM),
        ("BOX", (0, 0), (0, 0), 0.75, BORDER),
        ("BOX", (1, 0), (1, 0), 0.75, BORDER),
        ("BOX", (2, 0), (2, 0), 0.75, BORDER),
        ("ALIGN", (0, 0), (-1, -1), "CENTER"),
        ("TOPPADDING", (0, 0), (-1, -1), 10),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 10),
    ]))
    return t


def build_styled_doc(out_pdf, title_text, subtitle_text, story):
    doc = BaseDocTemplate(
        out_pdf,
        pagesize=letter,
        leftMargin=0.65 * inch,
        rightMargin=0.65 * inch,
        topMargin=1.25 * inch,
        bottomMargin=0.75 * inch,
    )
    frame = Frame(doc.leftMargin, doc.bottomMargin, doc.width, doc.height, id="main")
    doc.addPageTemplates([PageTemplate(id="main", frames=[frame], onPage=lambda c, d: draw_chrome(c, d, title_text, subtitle_text))])
    doc.build(story)


def render_execution_pdf(hist_path, out_pdf, proj):
    with open(hist_path, "r", encoding="utf-8") as f:
        data = json.load(f)
    styles = getSampleStyleSheet()
    pass_n = sum(1 for r in data if r.get("passed") is True)
    fail_n = sum(1 for r in data if r.get("passed") is False)
    nt_n = len(data) - pass_n - fail_n

    story = [
        Paragraph(f"<b>Project:</b> {escape(proj)}", styles["Normal"]),
        Paragraph(f"<b>Generated (UTC):</b> {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%SZ')}", styles["Normal"]),
        Spacer(1, 12),
        kpi_cards(pass_n, fail_n, nt_n),
        Spacer(1, 14),
    ]

    rows = [["#", "Step / Preset", "Command", "Duration", "Git", "Status"]]
    for i, r in enumerate(data, 1):
        st = "PASS" if r.get("passed") else "FAIL"
        rows.append([
            str(i),
            f"{r.get('stepNumber', '-')} / {r.get('preset', '-')}",
            Paragraph(escape(str(r.get("command", ""))), ParagraphStyle("Cell", fontSize=7.5, leading=9.5)),
            f"{r.get('durationMs', 0)} ms",
            str(r.get("gitCommit") or "N/A"),
            st,
        ])

    tbl = Table(rows, colWidths=[0.35 * inch, 1.05 * inch, 2.85 * inch, 0.85 * inch, 0.85 * inch, 0.75 * inch], repeatRows=1)
    tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), OBSIDIAN),
        ("TEXTCOLOR", (0, 0), (-1, 0), IVORY),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 8),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, CREAM]),
        ("GRID", (0, 0), (-1, -1), 0.4, BORDER),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]))
    story.append(tbl)
    story.append(Spacer(1, 14))
    with open(hist_path, "rb") as hf:
        hist_sha = hashlib.sha256(hf.read()).hexdigest()
    story.append(Paragraph(f"<b>SOURCE REVISION / SHA-256 (run-history.json):</b><br/><font size=7.5>{hist_sha}</font>", styles["Normal"]))
    build_styled_doc(out_pdf, "ENGINEERING EVIDENCE", "Execution & Gate Verification", story)


def render_runtime_pdf(rt_path, out_pdf):
    with open(rt_path, "r", encoding="utf-8") as f:
        rt = json.load(f)
    styles = getSampleStyleSheet()
    tests = rt.get("tests", [])
    pass_n = sum(1 for t in tests if t.get("status") == "PASS")
    fail_n = sum(1 for t in tests if t.get("status") == "FAIL")
    nt_n = sum(1 for t in tests if t.get("status") == "NOT TESTED")

    story = [
        Paragraph(f"<b>Live MCP Server:</b> {escape(rt.get('serverEntry', ''))}", styles["Normal"]),
        Paragraph(f"<b>Tools Discovered via tools/list:</b> {rt.get('discoveredToolCount', 0)}", styles["Normal"]),
        Spacer(1, 12),
        kpi_cards(pass_n, fail_n, nt_n),
        Spacer(1, 14),
    ]
    cell_style = ParagraphStyle("CellRT", fontSize=7.5, leading=9.5, wordWrap="CJK")
    rows = [["Test Case", "Tool", "Expected", "Actual", "Status"]]
    for t in tests:
        rows.append([
            Paragraph(escape(t.get("name", "")), cell_style),
            Paragraph(escape(t.get("tool", "")), cell_style),
            Paragraph(escape(t.get("expected", "")), cell_style),
            Paragraph(escape(str(t.get("actual", ""))), cell_style),
            Paragraph(f"<b>{escape(t.get('status', 'N/T'))}</b>", cell_style),
        ])
    tbl = Table(rows, colWidths=[1.45 * inch, 1.45 * inch, 1.05 * inch, 2.55 * inch, 0.7 * inch], repeatRows=1)
    tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), OBSIDIAN),
        ("TEXTCOLOR", (0, 0), (-1, 0), IVORY),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 8),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, CREAM]),
        ("GRID", (0, 0), (-1, -1), 0.4, BORDER),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]))
    story.append(tbl)
    build_styled_doc(out_pdf, "RUNTIME VERIFICATION", "Live MCP JSON-RPC Test Matrix", story)


def render_architecture_pdf(p0_dir, out_pdf):
    styles = getSampleStyleSheet()
    h1 = ParagraphStyle("H1", parent=styles["Heading1"], textColor=OBSIDIAN, fontSize=13, spaceBefore=10, spaceAfter=6)
    h2 = ParagraphStyle("H2", parent=styles["Heading2"], textColor=GOLD, fontSize=10.5, spaceBefore=8, spaceAfter=4)
    body = ParagraphStyle("Body", parent=styles["Normal"], fontSize=9, leading=13, spaceAfter=4)

    story = []
    md_files = sorted(f for f in os.listdir(p0_dir) if f.endswith(".md"))
    for idx, fname in enumerate(md_files):
        with open(os.path.join(p0_dir, fname), "r", encoding="utf-8") as f:
            for line in f.read().splitlines():
                s = line.strip()
                if not s:
                    story.append(Spacer(1, 3))
                elif s.startswith("# "):
                    story.append(Paragraph(escape(s[2:]), h1))
                elif s.startswith("## "):
                    story.append(Paragraph(escape(s[3:]), h2))
                else:
                    story.append(Paragraph(escape(s), body))
        if idx < len(md_files) - 1:
            story.append(Spacer(1, 10))
    build_styled_doc(out_pdf, "ARCHITECTURE REPORT", "Phase Zero Complete Discovery", story)


if __name__ == "__main__":
    mode = sys.argv[1]
    if mode == "execution":
        render_execution_pdf(sys.argv[2], sys.argv[3], sys.argv[4])
    elif mode == "runtime":
        render_runtime_pdf(sys.argv[2], sys.argv[3])
    elif mode == "architecture":
        render_architecture_pdf(sys.argv[2], sys.argv[3])
