"""
Generates docs/RMS_Client_Presentation.pptx — a client-facing slide deck for
pitching RMS (Restaurant + Hotel Management System), summarizing the content
in docs/BUSINESS_PROPOSAL.docx and docs/BUSINESS_PLAN.docx in presentation form.

Run: python3 scripts/generate_client_presentation.py
"""

from pptx import Presentation
from pptx.util import Inches, Pt, Emu
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE
from pptx.oxml.ns import qn

NAVY = RGBColor(0x1A, 0x2B, 0x4C)
NAVY_DARK = RGBColor(0x11, 0x1D, 0x33)
ACCENT = RGBColor(0xB4, 0x5F, 0x06)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)
GREY = RGBColor(0x55, 0x55, 0x55)
LIGHT_GREY = RGBColor(0xEF, 0xF1, 0xF5)
GREEN = RGBColor(0x2E, 0x7D, 0x32)
RED = RGBColor(0xB0, 0x2A, 0x2A)
DARK_TEXT = RGBColor(0x22, 0x22, 0x22)

SLIDE_W = Inches(13.333)
SLIDE_H = Inches(7.5)

prs = Presentation()
prs.slide_width = SLIDE_W
prs.slide_height = SLIDE_H
BLANK = prs.slide_layouts[6]


def add_slide():
    return prs.slides.add_slide(BLANK)


def set_bg(slide, color):
    bg = slide.background
    bg.fill.solid()
    bg.fill.fore_color.rgb = color


def no_line(shape):
    shape.line.fill.background()


def rect(slide, x, y, w, h, color, shadow=False):
    sh = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, x, y, w, h)
    sh.fill.solid()
    sh.fill.fore_color.rgb = color
    no_line(sh)
    sh.shadow.inherit = False
    return sh


def textbox(slide, x, y, w, h, text, size=18, color=DARK_TEXT, bold=False,
            italic=False, align=PP_ALIGN.LEFT, font="Calibri", anchor=None,
            line_spacing=None):
    tb = slide.shapes.add_textbox(x, y, w, h)
    tf = tb.text_frame
    tf.word_wrap = True
    if anchor:
        tf.vertical_anchor = anchor
    p = tf.paragraphs[0]
    p.alignment = align
    if line_spacing:
        p.line_spacing = line_spacing
    run = p.add_run()
    run.text = text
    run.font.size = Pt(size)
    run.font.color.rgb = color
    run.font.bold = bold
    run.font.italic = italic
    run.font.name = font
    return tb


def bullets(slide, x, y, w, h, items, size=15, color=DARK_TEXT, bold_lead=True,
            space_after=10, bullet_char="•", font="Calibri"):
    tb = slide.shapes.add_textbox(x, y, w, h)
    tf = tb.text_frame
    tf.word_wrap = True
    for i, item in enumerate(items):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.space_after = Pt(space_after)
        lead, _, rest = item.partition("||")
        r1 = p.add_run()
        r1.text = f"{bullet_char}  {lead}"
        r1.font.size = Pt(size)
        r1.font.color.rgb = color
        r1.font.bold = bold_lead and bool(rest)
        r1.font.name = font
        if rest:
            r2 = p.add_run()
            r2.text = rest
            r2.font.size = Pt(size)
            r2.font.color.rgb = color
            r2.font.name = font
    return tb


def kicker_header(slide, kicker, title, dark=False):
    """Standard content-slide header: small accent kicker + big navy title + rule."""
    set_bg(slide, WHITE if not dark else NAVY)
    rect(slide, 0, 0, Inches(0.18), SLIDE_H, ACCENT)
    textbox(slide, Inches(0.6), Inches(0.35), Inches(8), Inches(0.4), kicker.upper(),
            size=13, color=ACCENT, bold=True)
    textbox(slide, Inches(0.55), Inches(0.68), Inches(11.5), Inches(0.8), title,
            size=30, color=WHITE if dark else NAVY, bold=True)
    rect(slide, Inches(0.6), Inches(1.42), Inches(2.0), Pt(3), ACCENT)
    # footer
    textbox(slide, Inches(0.6), Inches(7.08), Inches(6), Inches(0.3),
            "RMS — Restaurant + Hotel Management System", size=10,
            color=RGBColor(0xAA, 0xAA, 0xAA) if dark else GREY)


def page_number(slide, n):
    textbox(slide, Inches(12.6), Inches(7.08), Inches(0.6), Inches(0.3), str(n),
            size=10, color=GREY, align=PP_ALIGN.RIGHT)


def add_table(slide, x, y, w, h, headers, rows, col_widths=None, font_size=12,
              header_size=12.5):
    n_rows = len(rows) + 1
    n_cols = len(headers)
    gshape = slide.shapes.add_table(n_rows, n_cols, x, y, w, h)
    table = gshape.table
    if col_widths:
        total = sum(col_widths)
        for i, cw in enumerate(col_widths):
            table.columns[i].width = Emu(int(w * (cw / total)))
    for c, htext in enumerate(headers):
        cell = table.cell(0, c)
        cell.text = htext
        cell.fill.solid()
        cell.fill.fore_color.rgb = NAVY
        cell.vertical_anchor = MSO_ANCHOR.MIDDLE
        for p in cell.text_frame.paragraphs:
            p.alignment = PP_ALIGN.LEFT
            for r in p.runs:
                r.font.bold = True
                r.font.size = Pt(header_size)
                r.font.color.rgb = WHITE
    for ri, row in enumerate(rows, start=1):
        for ci, val in enumerate(row):
            cell = table.cell(ri, ci)
            cell.text = str(val)
            cell.vertical_anchor = MSO_ANCHOR.MIDDLE
            cell.fill.solid()
            cell.fill.fore_color.rgb = LIGHT_GREY if ri % 2 == 0 else WHITE
            for p in cell.text_frame.paragraphs:
                for r in p.runs:
                    r.font.size = Pt(font_size)
                    r.font.color.rgb = DARK_TEXT
    return table


def stat_card(slide, x, y, w, h, number, label, color=ACCENT):
    rect(slide, x, y, w, h, LIGHT_GREY)
    rect(slide, x, y, w, Pt(4), color)
    textbox(slide, x, y + Inches(0.18), w, Inches(0.7), number, size=30, bold=True,
            color=NAVY, align=PP_ALIGN.CENTER)
    textbox(slide, x, y + Inches(0.85), w, Inches(0.6), label, size=12.5,
            color=GREY, align=PP_ALIGN.CENTER)


# =============================================================================
# SLIDE 1 — TITLE
# =============================================================================
s = add_slide()
set_bg(s, NAVY)
rect(s, 0, Inches(6.3), SLIDE_W, Pt(4), ACCENT)
textbox(s, Inches(0.9), Inches(2.3), Inches(10), Inches(0.5), "RMS", size=20,
        color=ACCENT, bold=True)
textbox(s, Inches(0.85), Inches(2.75), Inches(11.5), Inches(1.3),
        "Restaurant + Hotel Management System", size=44, color=WHITE, bold=True)
textbox(s, Inches(0.9), Inches(3.95), Inches(10.5), Inches(0.8),
        "One connected platform for order management, kitchen operations, room "
        "booking, billing, and inventory — for properties that run a restaurant, "
        "a hotel, or both.", size=16, color=RGBColor(0xD8, 0xDE, 0xE8))
textbox(s, Inches(0.9), Inches(6.5), Inches(8), Inches(0.4),
        "Client Presentation  |  2026", size=13, color=RGBColor(0xAA, 0xB4, 0xC6))

# =============================================================================
# SLIDE 2 — THE PROBLEM
# =============================================================================
s = add_slide()
kicker_header(s, "The Problem", "Independent operators run on disconnected tools")
bullets(s, Inches(0.7), Inches(1.75), Inches(11.8), Inches(4.8), [
    "Order accuracy and speed||  — paper tickets or shouted orders between floor and kitchen, with no timestamped record.",
    "Inventory blindness||  — owners learn about a stockout when a dish can't be made, not from a dashboard.",
    "Disconnected booking||  — a booking calendar or spreadsheet that doesn't talk to the restaurant's own systems, and vice versa.",
    "No unified reporting||  — sales, labor, and inventory numbers live in separate tools and must be reconciled by hand.",
    "Guest friction||  — guests who want to order or check room availability without flagging down staff have no self-service option.",
], size=18, space_after=18)
page_number(s, 2)

# =============================================================================
# SLIDE 3 — THE SOLUTION
# =============================================================================
s = add_slide()
kicker_header(s, "The Solution", "One platform, every role, real-time")
textbox(s, Inches(0.7), Inches(1.65), Inches(11.8), Inches(0.9),
        "RMS unifies order management, kitchen ops, table/floor management, room "
        "booking, guest check-in/out, billing, inventory, staff administration, and "
        "reporting — with real-time data shared across every role.",
        size=16, color=DARK_TEXT)
roles = [
    ("Admin", "Owner/manager control: billing, inventory, staff, reports, settings"),
    ("Service / RestroDesk", "Seat guests, build orders, manage tables & discounts"),
    ("Chef / Kitchen", "Live order queue with real-time status transitions"),
    ("HotelDesk", "Rooms, bookings, check-in/out, payments"),
    ("Guest (no login)", "QR self-ordering + public room booking site"),
]
x = Inches(0.7)
w = Inches(2.3)
gap = Inches(0.1)
for i, (title, desc) in enumerate(roles):
    cx = x + i * (w + gap)
    rect(s, cx, Inches(2.75), w, Inches(3.6), LIGHT_GREY)
    rect(s, cx, Inches(2.75), w, Pt(5), ACCENT)
    textbox(s, cx + Inches(0.15), Inches(2.95), w - Inches(0.3), Inches(0.7), title,
            size=15.5, bold=True, color=NAVY)
    textbox(s, cx + Inches(0.15), Inches(3.6), w - Inches(0.3), Inches(2.6), desc,
            size=12.5, color=DARK_TEXT)
page_number(s, 3)

# =============================================================================
# SLIDE 4 — WHY ARCHITECTURE MATTERS
# =============================================================================
s = add_slide()
kicker_header(s, "Why It's Different", "Architected for multi-tenant SaaS, not assembled")
bullets(s, Inches(0.7), Inches(1.75), Inches(11.8), Inches(4.6), [
    "Database-enforced tenant isolation||  — every table is isolated per property at the Postgres row-security level, holding even if application code has a bug.",
    "Atomic financial & inventory operations||  — payments, bookings, and stock deductions run as single atomic database functions, so a network hiccup can't double-charge or double-deduct.",
    "Independently toggleable modules||  — the same system serves a pure restaurant, a pure hotel, or a combined property.",
    "Real-time everywhere||  — every dashboard subscribed to a changed table updates immediately, no polling delay.",
    "Modern, tested, CI-gated codebase||  — lint, typecheck, unit tests, and build run on every change before it reaches customers.",
], size=17, space_after=16)
page_number(s, 4)

# =============================================================================
# SLIDE 5 — MARKET OPPORTUNITY
# =============================================================================
s = add_slide()
kicker_header(s, "Market Opportunity", "A large, structurally underserved segment")
textbox(s, Inches(0.7), Inches(1.6), Inches(11.8), Inches(0.9),
        "Food service and hospitality are among the largest, most fragmented "
        "small-business sectors — and legacy POS/PMS vendors are priced and scoped "
        "for multi-hundred-location chains, not independents.",
        size=15.5, color=DARK_TEXT)
stat_card(s, Inches(0.7), Inches(2.75), Inches(2.8), Inches(1.6),
          "Most", "restaurants & hotels are independent or small-chain operators")
stat_card(s, Inches(3.65), Inches(2.75), Inches(2.8), Inches(1.6),
          "Zero", "dedicated incumbent product for combined restaurant+hotel properties")
stat_card(s, Inches(6.6), Inches(2.75), Inches(2.8), Inches(1.6),
          "Rising", "SaaS adoption among independent operators since 2020")
stat_card(s, Inches(9.55), Inches(2.75), Inches(2.8), Inches(1.6),
          "Low", "marginal cost per new tenant — no per-customer deployment")
textbox(s, Inches(0.7), Inches(4.75), Inches(11.8), Inches(0.4),
        "Target segments", size=16, bold=True, color=NAVY)
add_table(s, Inches(0.7), Inches(5.2), Inches(11.9), Inches(1.9),
          ["Segment", "Profile", "RMS fit"],
          [
              ["Independent restaurants", "1–3 locations, 5–40 staff", "Admin + Service + Chef, QR ordering"],
              ["Boutique hotels / guesthouses", "5–60 rooms, no in-house IT", "HotelDesk + public booking site"],
              ["Combined restaurant + lodging", "Any size, both lines of business", "One account, two modules, shared reporting"],
              ["Hospitality groups", "Multiple branded properties", "Multi-Property tier"],
          ],
          col_widths=[2.2, 2.6, 3.2], font_size=12.5)
page_number(s, 5)

# =============================================================================
# SLIDE 6 — COMPETITIVE POSITIONING
# =============================================================================
s = add_slide()
kicker_header(s, "Competitive Landscape", "A gap incumbents are not built to close")
add_table(s, Inches(0.7), Inches(1.75), Inches(11.9), Inches(3.9),
          ["Capability", "Legacy restaurant POS", "Hotel PMS / booking tools", "RMS"],
          [
              ["Restaurant + hotel in one system", "No", "No", "Yes"],
              ["Guest self-ordering, no app/login", "Rarely", "N/A", "Yes"],
              ["Public direct-booking site included", "N/A", "Often a paid add-on", "Yes, included"],
              ["Database-enforced multi-tenant security", "Varies by vendor", "Varies by vendor", "Yes (Postgres RLS)"],
              ["Pricing fit for independent operators", "Often enterprise-tiered", "Often enterprise-tiered", "Yes"],
              ["Inventory tied to recipes, auto-deduction", "Rarely built-in", "N/A", "Yes"],
          ],
          col_widths=[2.6, 1.7, 1.9, 1.3], font_size=13)
textbox(s, Inches(0.7), Inches(5.9), Inches(11.8), Inches(1.0),
        "RMS's advantage is architectural and segment-focused: the combined data "
        "model, database-enforced multi-tenancy, and independent-operator pricing "
        "are a strategic choice for incumbents not to match — not a feature gap "
        "they could close quickly.", size=14, italic=True, color=GREY)
page_number(s, 6)

# =============================================================================
# SLIDE 7 — PRICING
# =============================================================================
s = add_slide()
kicker_header(s, "Pricing", "Tiers built for the independent operator")
tiers = [
    ("Starter", "$49/mo", "Single restaurant, no lodging", ["Restaurant module", "Up to 3 staff accounts", "QR self-ordering"]),
    ("Growth", "$99/mo", "Restaurant or boutique hotel", ["Either module", "Up to 10 staff accounts", "Full reporting & exports"]),
    ("Combined", "$179/mo", "Restaurant + hotel, one property", ["Both modules", "Unlimited staff", "Priority support"]),
    ("Multi-Property", "Custom", "Small groups / multiple locations", ["Multiple properties", "Centralized billing", "Volume pricing"]),
]
x0 = Inches(0.7)
w = Inches(2.85)
gap = Inches(0.15)
for i, (name, price, sub, feats) in enumerate(tiers):
    cx = x0 + i * (w + gap)
    highlight = (name == "Combined")
    rect(s, cx, Inches(1.8), w, Inches(4.9), NAVY if highlight else LIGHT_GREY)
    rect(s, cx, Inches(1.8), w, Pt(5), ACCENT)
    textbox(s, cx + Inches(0.2), Inches(2.0), w - Inches(0.4), Inches(0.5), name,
            size=18, bold=True, color=WHITE if highlight else NAVY)
    textbox(s, cx + Inches(0.2), Inches(2.5), w - Inches(0.4), Inches(0.6), price,
            size=24, bold=True, color=ACCENT)
    textbox(s, cx + Inches(0.2), Inches(3.15), w - Inches(0.4), Inches(0.6), sub,
            size=11.5, italic=True, color=RGBColor(0xCF, 0xD6, 0xE2) if highlight else GREY)
    feat_items = [f"{f}" for f in feats]
    bullets(s, cx + Inches(0.2), Inches(3.8), w - Inches(0.4), Inches(2.6), feat_items,
            size=12.5, color=WHITE if highlight else DARK_TEXT, space_after=10, bold_lead=False)
page_number(s, 7)

# =============================================================================
# SLIDE 8 — FINANCIAL PROJECTIONS
# =============================================================================
s = add_slide()
kicker_header(s, "Illustrative Projections", "How adoption translates into recurring revenue")
textbox(s, Inches(0.7), Inches(1.6), Inches(11.8), Inches(0.6),
        "Planning scenarios, not a forecast — assumes no churn and flat blended "
        "pricing. Key inputs (CAC, churn, sales cycle) will be measured during the pilot.",
        size=13, italic=True, color=GREY)
add_table(s, Inches(0.7), Inches(2.3), Inches(11.9), Inches(2.1),
          ["Scenario", "Customers", "Avg. monthly price", "MRR", "Annualized"],
          [
              ["Pilot", "3", "$120", "$360", "$4,320"],
              ["Early traction", "25", "$120", "$3,000", "$36,000"],
              ["Established", "100", "$130", "$13,000", "$156,000"],
              ["Scale", "500", "$140", "$70,000", "$840,000"],
          ],
          col_widths=[1.6, 1.3, 2.1, 1.6, 1.6], font_size=14, header_size=14)
textbox(s, Inches(0.7), Inches(4.7), Inches(11.8), Inches(1.6),
        "Marginal cost per additional tenant is low — onboarding is a data-creation "
        "operation (a new property row and a registration code), not a new "
        "deployment — a structurally favorable SaaS cost pattern that holds once "
        "real support-load data confirms it.", size=15, color=DARK_TEXT)
page_number(s, 8)

# =============================================================================
# SLIDE 9 — GO-TO-MARKET
# =============================================================================
s = add_slide()
kicker_header(s, "Go-To-Market", "Prove before spending")
phases = [
    ("Phase 1 — Pilot", "0–3 months", [
        "2–4 independent properties at the Combined tier, one full billing cycle",
        "Structured feedback on pricing, feature gaps, onboarding, support load",
    ]),
    ("Phase 2 — Early traction", "3–12 months", [
        "Case studies built from pilot before/after metrics",
        "Community & content marketing, channel partnerships with resellers/consultants",
    ]),
    ("Phase 3 — Scale", "12+ months", [
        "Paid acquisition once CAC/LTV are measured, not assumed",
        "Formalize the Multi-Property tier once single-property retention is proven",
    ]),
]
x0 = Inches(0.7)
w = Inches(3.9)
gap = Inches(0.1)
for i, (title, horizon, items) in enumerate(phases):
    cx = x0 + i * (w + gap)
    rect(s, cx, Inches(1.85), w, Inches(4.6), LIGHT_GREY)
    rect(s, cx, Inches(1.85), w, Pt(5), ACCENT)
    textbox(s, cx + Inches(0.2), Inches(2.05), w - Inches(0.4), Inches(0.5), title,
            size=16, bold=True, color=NAVY)
    textbox(s, cx + Inches(0.2), Inches(2.5), w - Inches(0.4), Inches(0.4), horizon,
            size=12.5, color=ACCENT, bold=True)
    bullets(s, cx + Inches(0.2), Inches(3.0), w - Inches(0.4), Inches(3.3), items,
            size=12.5, color=DARK_TEXT, space_after=10, bold_lead=False)
page_number(s, 9)

# =============================================================================
# SLIDE 10 — ROADMAP / CURRENT STATUS
# =============================================================================
s = add_slide()
kicker_header(s, "Status Today", "Built and working now — not a promise")
bullets(s, Inches(0.7), Inches(1.75), Inches(5.9), Inches(4.8), [
    "Full restaurant order lifecycle: table to order to kitchen to billing to payment/refund",
    "QR-code customer self-ordering with staff approval",
    "Hotel module: rooms, bookings, check-in/out, payments, public booking site",
    "Inventory with suppliers, purchases, recipes, automatic stock deduction",
    "Staff management, expenses, and sales/inventory reporting with exports",
    "Per-property module toggles and registration-code-gated signup",
    "Automated test coverage and CI on every change",
], size=14.5, space_after=12, bold_lead=False)
rect(s, Inches(6.9), Inches(1.75), Pt(2), Inches(4.8), RGBColor(0xDD, 0xDD, 0xDD))
textbox(s, Inches(7.2), Inches(1.6), Inches(5), Inches(0.5), "Near-term roadmap",
        size=16, bold=True, color=NAVY)
bullets(s, Inches(7.2), Inches(2.2), Inches(5.3), Inches(4.3), [
    "Payment-gateway integration for online prepayment",
    "Native mobile companion app for kitchen/service staff",
    "Deeper, prescriptive analytics (staffing/stock recommendations)",
    "Multi-language guest-facing surfaces",
    "Third-party security audit / compliance certification",
], size=14.5, space_after=14, bold_lead=False)
page_number(s, 10)

# =============================================================================
# SLIDE 11 — WHY RMS, WHY NOW (SWOT snapshot)
# =============================================================================
s = add_slide()
kicker_header(s, "Honest Assessment", "Where RMS stands today")
quads = [
    ("Strengths", GREEN, [
        "Only product unifying restaurant + hotel in one tenant-isolated system",
        "Database-enforced multi-tenant security",
        "Modern, tested, CI-gated codebase",
    ]),
    ("Weaknesses", RED, [
        "Pre-revenue — no paying customers yet",
        "No third-party security audit yet",
        "No native mobile app yet",
    ]),
    ("Opportunities", GREEN, [
        "Rising SaaS adoption among independents",
        "Combined restaurant+lodging is an unaddressed niche",
        "Low marginal cost to add tenants",
    ]),
    ("Threats", RED, [
        "Incumbents could bundle a competing offer",
        "Small-business sales cycles/churn risk",
        "Third-party infra dependence (Supabase/Vercel)",
    ]),
]
positions = [(Inches(0.7), Inches(1.75)), (Inches(6.75), Inches(1.75)),
             (Inches(0.7), Inches(4.3)), (Inches(6.75), Inches(4.3))]
qw, qh = Inches(5.9), Inches(2.4)
for (title, color, items), (qx, qy) in zip(quads, positions):
    rect(s, qx, qy, qw, qh, LIGHT_GREY)
    rect(s, qx, qy, Pt(5), qh, color)
    textbox(s, qx + Inches(0.25), qy + Inches(0.12), qw - Inches(0.5), Inches(0.4),
            title, size=15, bold=True, color=color)
    bullets(s, qx + Inches(0.25), qy + Inches(0.6), qw - Inches(0.5), qh - Inches(0.7),
            items, size=12, color=DARK_TEXT, space_after=6, bold_lead=False)
page_number(s, 11)

# =============================================================================
# SLIDE 12 — CLOSING / CALL TO ACTION
# =============================================================================
s = add_slide()
set_bg(s, NAVY)
rect(s, 0, Inches(6.3), SLIDE_W, Pt(4), ACCENT)
textbox(s, Inches(0.9), Inches(2.0), Inches(11), Inches(0.5), "NEXT STEP", size=16,
        color=ACCENT, bold=True)
textbox(s, Inches(0.85), Inches(2.5), Inches(11.5), Inches(1.3),
        "Let's run a pilot on your property.", size=38, color=WHITE, bold=True)
textbox(s, Inches(0.9), Inches(3.7), Inches(10.8), Inches(1.4),
        "One billing cycle, at the Combined tier, with direct feedback feeding "
        "pricing and roadmap decisions. No deployment required to get started — "
        "onboarding is same-day.", size=16, color=RGBColor(0xD8, 0xDE, 0xE8))
textbox(s, Inches(0.9), Inches(6.5), Inches(10), Inches(0.4),
        "Full detail: BUSINESS_PROPOSAL.docx  |  BUSINESS_PLAN.docx", size=13,
        color=RGBColor(0xAA, 0xB4, 0xC6))

prs.save("docs/RMS_Client_Presentation.pptx")
print("Wrote docs/RMS_Client_Presentation.pptx")
