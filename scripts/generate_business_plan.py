"""
Generates docs/BUSINESS_PLAN.docx — a detailed business plan for the RMS
(Restaurant + Hotel Management System) project, meant to sit alongside the
shorter docs/BUSINESS_PROPOSAL.docx pitch document.

Run: python3 scripts/generate_business_plan.py
"""

from docx import Document
from docx.shared import Pt, Inches, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

NAVY = RGBColor(0x1A, 0x2B, 0x4C)
ACCENT = RGBColor(0xB4, 0x5F, 0x06)
GREY = RGBColor(0x55, 0x55, 0x55)
GREEN = RGBColor(0x2E, 0x7D, 0x32)
RED = RGBColor(0xB0, 0x2A, 0x2A)

doc = Document()

normal = doc.styles["Normal"]
normal.font.name = "Calibri"
normal.font.size = Pt(11)
normal.font.color.rgb = RGBColor(0x22, 0x22, 0x22)

for sec in doc.sections:
    sec.left_margin = Inches(1)
    sec.right_margin = Inches(1)
    sec.top_margin = Inches(0.9)
    sec.bottom_margin = Inches(0.9)


def shade_cell(cell, color_hex):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), color_hex)
    tcPr.append(shd)


def h1(text, number=None):
    p = doc.add_heading(level=1)
    run = p.add_run(text)
    run.font.color.rgb = NAVY
    run.font.size = Pt(18)
    return p


def h2(text):
    p = doc.add_heading(level=2)
    run = p.add_run(text)
    run.font.color.rgb = NAVY
    run.font.size = Pt(14)
    return p


def h3(text):
    p = doc.add_heading(level=3)
    run = p.add_run(text)
    run.font.color.rgb = ACCENT
    run.font.size = Pt(12)
    return p


def body(text, bold=False, italic=False, size=11, color=None, space_after=8):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(space_after)
    run = p.add_run(text)
    run.bold = bold
    run.italic = italic
    run.font.size = Pt(size)
    if color:
        run.font.color.rgb = color
    return p


def bullet(text, bold_lead=None, level=0):
    style = "List Bullet" if level == 0 else "List Bullet 2"
    p = doc.add_paragraph(style=style)
    p.paragraph_format.space_after = Pt(4)
    if bold_lead:
        r = p.add_run(bold_lead)
        r.bold = True
        p.add_run(text)
    else:
        p.add_run(text)
    return p


def numbered(text, bold_lead=None):
    p = doc.add_paragraph(style="List Number")
    p.paragraph_format.space_after = Pt(4)
    if bold_lead:
        r = p.add_run(bold_lead)
        r.bold = True
        p.add_run(text)
    else:
        p.add_run(text)
    return p


def divider():
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(2)
    pPr = p._p.get_or_add_pPr()
    pBdr = OxmlElement("w:pBdr")
    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), "6")
    bottom.set(qn("w:space"), "1")
    bottom.set(qn("w:color"), "B45F06")
    pBdr.append(bottom)
    pPr.append(pBdr)


def note(text):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(10)
    run = p.add_run(text)
    run.italic = True
    run.font.size = Pt(9.5)
    run.font.color.rgb = GREY


def make_table(headers, rows, col_widths=None, header_color="1A2B4C"):
    table = doc.add_table(rows=1, cols=len(headers))
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.style = "Light Grid Accent 1"
    hdr_cells = table.rows[0].cells
    for i, h in enumerate(headers):
        hdr_cells[i].text = ""
        p = hdr_cells[i].paragraphs[0]
        run = p.add_run(h)
        run.bold = True
        run.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
        shade_cell(hdr_cells[i], header_color)
    for row in rows:
        cells = table.add_row().cells
        for i, val in enumerate(row):
            cells[i].text = str(val)
    if col_widths:
        for row in table.rows:
            for i, w in enumerate(col_widths):
                row.cells[i].width = Inches(w)
    doc.add_paragraph().paragraph_format.space_after = Pt(4)
    return table


# =========================================================================
# COVER PAGE
# =========================================================================
for _ in range(3):
    doc.add_paragraph()

title = doc.add_paragraph()
title.alignment = WD_ALIGN_PARAGRAPH.CENTER
r = title.add_run("RMS")
r.font.size = Pt(44)
r.font.bold = True
r.font.color.rgb = NAVY

sub = doc.add_paragraph()
sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
r = sub.add_run("Detailed Business Plan")
r.font.size = Pt(22)
r.font.color.rgb = ACCENT
r.italic = True

sub2 = doc.add_paragraph()
sub2.alignment = WD_ALIGN_PARAGRAPH.CENTER
r = sub2.add_run("Unified Restaurant & Hotel Management Platform")
r.font.size = Pt(13)
r.font.color.rgb = GREY

for _ in range(6):
    doc.add_paragraph()

meta = doc.add_paragraph()
meta.alignment = WD_ALIGN_PARAGRAPH.CENTER
r = meta.add_run(
    "Prepared December 2026\n"
    "Companion document to BUSINESS_PROPOSAL.docx — this is the detailed version "
    "for diligence and internal planning."
)
r.font.size = Pt(10.5)
r.font.color.rgb = GREY

doc.add_page_break()

# =========================================================================
# CONTENTS
# =========================================================================
h1("Contents")
toc_items = [
    "1. Executive Summary",
    "2. Industry & Market Analysis",
    "3. Target Market & Customer Segments",
    "4. Problem Statement",
    "5. Product & Solution — Detailed Walkthrough",
    "6. System Architecture",
    "7. Security, Compliance & Data Governance",
    "8. Engineering Quality & Delivery Process",
    "9. Competitive Analysis",
    "10. SWOT Analysis",
    "11. Business Model & Revenue Streams",
    "12. Pricing Strategy",
    "13. Financial Projections (Illustrative)",
    "14. Go-to-Market Strategy",
    "15. Implementation & Rollout Plan",
    "16. Risk Analysis & Mitigation",
    "17. Current Status & Roadmap",
    "18. Appendix A — Full Feature Matrix",
    "19. Appendix B — Technology Stack Detail",
]
for item in toc_items:
    body(item, space_after=4)

doc.add_page_break()

# =========================================================================
# 1. EXECUTIVE SUMMARY
# =========================================================================
h1("1. Executive Summary")
body(
    "RMS is a web-based, multi-tenant operations platform for independent "
    "restaurants and small-to-mid-size hotels, including the common and "
    "underserved case of a single property running both. It unifies order "
    "management, kitchen operations, table/floor management, room booking, guest "
    "check-in/out, billing, inventory, staff administration, and reporting into one "
    "system, with real-time data shared across every role."
)
body(
    "The platform is architected, not assembled: every table is isolated per "
    "tenant at the Postgres row-security level, financial and inventory-affecting "
    "operations run as atomic database functions rather than client-side call "
    "sequences, and the Restaurant and Hotel business lines can be enabled "
    "independently per property. This document expands on the shorter "
    "BUSINESS_PROPOSAL.docx with market context, competitive and financial "
    "analysis, a go-to-market plan, and a risk assessment, to support internal "
    "planning and external due diligence."
)
body(
    "All market-size and financial figures in this document are stated explicitly "
    "as estimates or illustrative scenarios for planning purposes. They are "
    "reasoned from public industry patterns, not sourced from a licensed market "
    "research report or audited financials, and should be validated against "
    "primary data before being used in a funding or lending context.",
    italic=True,
    color=GREY,
    size=10,
)

divider()

# =========================================================================
# 2. INDUSTRY & MARKET ANALYSIS
# =========================================================================
h1("2. Industry & Market Analysis")
h2("2.1 Industry context")
body(
    "Food service and hospitality are two of the largest, most fragmented small-"
    "business sectors in any economy. The overwhelming majority of restaurants and "
    "a large share of hotels/guesthouses are independent or small-chain operators "
    "(typically defined as fewer than 10 locations), not enterprise chains. This "
    "segment is consistently the one legacy restaurant POS and hotel PMS vendors "
    "underserve: their products are priced, licensed, and scoped for multi-"
    "hundred-location chains, which pushes independents toward a mix of a basic "
    "POS terminal, a paper or spreadsheet-based booking calendar, and manual "
    "reconciliation."
)
h2("2.2 Structural trends favoring RMS")
bullet(" guests increasingly expect to order or check availability from their own phone without downloading a dedicated app — the pattern RMS's QR ordering and public booking site are built around.", "Contactless self-service has become baseline expectation, not a novelty.")
bullet(" owners who previously tolerated a pen-and-paper kitchen ticket system are increasingly willing to adopt affordable, cloud-based tools, accelerated by post-2020 digitization of small hospitality businesses.", "SaaS adoption among small operators has risen sharply.")
bullet(" properties that run both lodging and food service (a very common small-hotel pattern, not a niche) are structurally forced into two disconnected systems today — a gap with no dedicated incumbent product.", "Combined restaurant + lodging properties are common and poorly served.")
bullet(" owners want same-day visibility into stockouts, slow tables, and no-shows rather than discovering problems after the fact, which is the gap a connected, realtime system closes directly.", "Margin pressure increases the value of operational visibility.")
note(
    "Figures characterizing “most restaurants,” “a large share of hotels,” etc. "
    "reflect well-established, widely reported structural patterns in the food-"
    "service and hospitality industries, not a specific cited study. Replace with "
    "sourced statistics for the target geography before using this section "
    "externally for fundraising."
)

divider()

# =========================================================================
# 3. TARGET MARKET & CUSTOMER SEGMENTS
# =========================================================================
h1("3. Target Market & Customer Segments")
make_table(
    ["Segment", "Profile", "Primary pain today", "RMS fit"],
    [
        ["Independent restaurants", "1–3 locations, 5–40 staff", "Paper tickets, disconnected POS, no real-time kitchen visibility", "Admin + Service + Chef dashboards, QR self-ordering"],
        ["Small restaurant chains", "4–15 locations", "Per-location data silos, inconsistent reporting", "Multi-tenant model, centralized reporting per property"],
        ["Boutique hotels / guesthouses", "5–60 rooms, no in-house IT", "Manual booking calendars, OTA dependency for direct bookings", "HotelDesk + public booking site"],
        ["Combined restaurant + lodging", "Any size with both lines of business", "Two unrelated systems, manual reconciliation", "One account, two modules, shared staff/reporting"],
        ["Hospitality management groups", "Multiple independently branded properties", "No standardized tooling across properties", "Multi-Property tier (Section 12)"],
    ],
    col_widths=[1.5, 1.6, 1.9, 1.6],
)
h2("Ideal early customer profile")
body(
    "A single independent property — restaurant, small hotel, or combined — "
    "currently running on spreadsheets, a basic POS, or a booking notebook, with an "
    "owner-operator who makes the purchasing decision directly (no procurement "
    "committee) and a staff of roughly 5–30 people. This profile minimizes sales "
    "cycle length and maximizes the visible contrast between the “before” and "
    "“after.”"
)

doc.add_page_break()

# =========================================================================
# 4. PROBLEM STATEMENT
# =========================================================================
h1("4. Problem Statement")
h2("4.1 Operational symptoms")
bullet(" paper tickets or shouted orders between floor and kitchen, with no timestamped record.", "Order accuracy and speed —")
bullet(" owners learn about low stock when a menu item can't be made, not from a dashboard.", "Inventory blindness —")
bullet(" a booking calendar or spreadsheet that doesn't talk to the restaurant's systems, and vice versa, for combined properties.", "Disconnected booking —")
bullet(" sales, labor, and inventory numbers live in separate tools and have to be manually reconciled to understand true performance.", "No unified reporting —")
bullet(" guests who want to order or check availability without flagging down staff or calling in have no self-service option.", "Guest friction —")
h2("4.2 Business impact")
body(
    "Each symptom above has a direct revenue or cost consequence: slow table turns "
    "and order errors reduce throughput and repeat visits; stockouts lose sales on "
    "the item and erode trust; disconnected booking causes double-bookings or "
    "missed direct-booking revenue (paying an OTA commission instead); and the "
    "absence of unified reporting means decisions (staffing levels, menu pricing, "
    "purchasing) are made on intuition rather than data."
)

divider()

# =========================================================================
# 5. PRODUCT / SOLUTION
# =========================================================================
h1("5. Product & Solution — Detailed Walkthrough")

h2("5.1 Admin (Manager / Owner) dashboard")
for t in [
    "Live orders view and full billing/invoicing, including split payments and refunds",
    "Table management: seating, per-table QR codes (view/print/regenerate), hourly occupancy charges",
    "Menu and category management",
    "Staff accounts, role assignment, secure password reset",
    "Inventory: ingredients, suppliers, purchases, recipes (menu item → ingredient quantities), automatic stock deduction on order completion, full audit ledger",
    "Expense tracking",
    "Reports: sales and inventory, date-range filtered, Excel/CSV export",
    "Settings, registration-code-gated signup, client-side error log",
    "Hotel rooms/bookings pages are mounted under the Admin area as well, for a combined-property manager's single point of control",
]:
    bullet(t)

h2("5.2 Service / RestroDesk dashboard")
for t in [
    "Seat guests, browse menu, build and submit orders via cart",
    "Hold/merge/clear tables, apply discounts and discount codes",
    "Mark items served; review and approve/reject customer self-order requests",
    "RestroDesk reuses the Service and Admin pages under its own URL namespace rather than duplicating code — same operational permission set minus table setup and discount-code authoring",
]:
    bullet(t)

h2("5.3 Chef / Kitchen dashboard")
for t in [
    "Real-time incoming order queue with live status transitions (Pending → Preparing → Ready)",
    "Completed-order history for the shift",
]:
    bullet(t)

h2("5.4 HotelDesk dashboard")
for t in [
    "Room inventory and availability",
    "Bookings: confirm, cancel, check-in, check-out — each an atomic, idempotent database operation",
    "Booking payment recording and status tracking",
]:
    bullet(t)

h2("5.5 Guest-facing surfaces (no account required)")
for t in [
    "QR self-ordering: scan a table's code, browse the live menu, submit an order, track live status on the guest's own phone",
    "Public hotel booking site: check availability, book a room, view restaurant info, look up an existing booking by reference code + phone number",
]:
    bullet(t)

note(
    "This section is the detailed counterpart to Section 5 of BUSINESS_PROPOSAL.docx. "
    "Feature names and scope reflect the current codebase, not a future promise."
)

doc.add_page_break()

# =========================================================================
# 6. SYSTEM ARCHITECTURE
# =========================================================================
h1("6. System Architecture")
h2("6.1 Multi-tenancy model")
body(
    "Every operational table (orders, bookings, inventory, staff, etc.) carries a "
    "restaurant_id foreign key, and Postgres Row-Level Security policies gate every "
    "read and write to rows matching the caller's own tenant. This is enforced at "
    "the database layer, so it holds even if application code has a bug — the "
    "database itself refuses the cross-tenant query. Restaurant and Hotel modules "
    "are independently toggleable per tenant, so the same schema and deployment "
    "serve a pure restaurant, a pure hotel, or a combined property."
)
h2("6.2 Data flow")
numbered(" guest or staff action creates or updates a row (an order, a booking request).", "")
numbered(" state-changing operations that touch money or stock run as a single atomic, idempotent Postgres function (RPC) — e.g. confirming a booking, recording a payment, deducting inventory for a completed order — so a partial failure cannot leave the data in an inconsistent state.", "")
numbered(" every affected dashboard subscribed to that table receives the change via Supabase Realtime and updates immediately, with no polling delay.", "")
h2("6.3 Why this matters commercially")
body(
    "A buyer evaluating RMS against a competitor should weigh architecture, not "
    "just feature screenshots: a system where tenant isolation is a database "
    "guarantee rather than an application convention is materially lower risk to "
    "operate as a multi-customer SaaS, and atomic financial/inventory operations "
    "mean a network hiccup or a page refresh mid-transaction cannot silently "
    "double-charge or double-deduct stock."
)

divider()

# =========================================================================
# 7. SECURITY
# =========================================================================
h1("7. Security, Compliance & Data Governance")
make_table(
    ["Control", "Implementation"],
    [
        ["Tenant isolation", "Row-Level Security on every table, keyed on restaurant_id — enforced by Postgres, not application code"],
        ["Privilege separation", "Browser client never holds service-role credentials; privileged operations (staff creation, password resets) run through dedicated server-side Edge Functions"],
        ["Content Security Policy", "Enforced (not report-only) in production, reducing exposure to injected-script and data-exfiltration attacks"],
        ["Audit trail", "Sensitive mutations are logged for after-the-fact review"],
        ["Controlled onboarding", "Self-registration gated behind a database-stored registration code — auditable, revocable onboarding path"],
        ["Backup & disaster recovery", "A documented backup/DR posture exists for the production database"],
        ["Security review process", "Database/access-policy changes go through a dedicated internal review step before shipping, as a standing part of the development workflow"],
    ],
    col_widths=[2.0, 4.3],
)
body(
    "What this document does not claim: RMS has not undergone a third-party "
    "security audit, SOC 2 certification, or formal penetration test as of this "
    "writing. For customers in regulated contexts (e.g. requiring PCI DSS attestation "
    "for payment handling), that gap should be scoped and addressed before "
    "contracting — see Section 16 (Risk Analysis).",
    italic=True,
    color=GREY,
    size=10,
)

doc.add_page_break()

# =========================================================================
# 8. ENGINEERING QUALITY
# =========================================================================
h1("8. Engineering Quality & Delivery Process")
bullet(" one explicit, documented structural convention (pages by role, data access by domain, UI by type) rather than several inconsistent patterns accumulated ad hoc.", "Consistent codebase —")
bullet(" Vitest unit tests for services/components, and a live-backend Playwright end-to-end suite covering the order, booking, and billing flows.", "Automated test coverage —")
bullet(" lint, typecheck, unit tests, and a production build run automatically on every push/PR to the main branch before it can merge.", "CI gating —")
bullet(" React 19 + TypeScript in strict mode, Tailwind CSS v4 + shadcn/ui for consistent accessible UI, TanStack Query for data/cache management, Zod-validated forms.", "Modern, strictly-typed stack —")
bullet(" hosted on Vercel with preview deployments per change and CI-gated production pushes — changes are reviewable before they reach customers.", "Deployment discipline —")
body(
    "This matters commercially because it is a leading indicator of total cost of "
    "ownership: a codebase with tests, CI, and one consistent convention is "
    "materially cheaper to extend and safer to change than one without, which "
    "translates directly into how fast new customer-requested features can ship "
    "without regressions."
)

divider()

# =========================================================================
# 9. COMPETITIVE ANALYSIS
# =========================================================================
h1("9. Competitive Analysis")
h2("9.1 Competitive landscape categories")
bullet(" (e.g. Toast, Square for Restaurants, Lightspeed) — strong at order/payment flow, generally hardware-tied, usually enterprise-tiered pricing, no hotel/booking capability.", "Legacy/incumbent restaurant POS")
bullet(" (e.g. Cloudbeds, property-management-system vendors) — strong at room inventory and channel management, no restaurant/kitchen operations, often priced per room with add-on fees for direct-booking tooling.", "Hotel PMS / booking engines")
bullet(" (table-only reservation apps, generic inventory spreadsheets, standalone QR-menu tools) — solve one slice well but don't share data with anything else.", "Point tools")
h2("9.2 Head-to-head positioning")
make_table(
    ["Capability", "Legacy restaurant POS", "Hotel PMS / booking tools", "RMS"],
    [
        ["Restaurant + hotel in one system", "No", "No", "Yes"],
        ["Guest self-ordering, no app/login", "Rarely", "N/A", "Yes"],
        ["Public direct-booking site included", "N/A", "Often a paid add-on", "Yes, included"],
        ["Database-enforced multi-tenant security", "Varies by vendor", "Varies by vendor", "Yes (Postgres RLS)"],
        ["Modifiable, modern, non-legacy codebase", "No (closed, often legacy)", "No (closed, often legacy)", "Yes"],
        ["Pricing fit for independent/small operators", "Often enterprise-tiered", "Often enterprise-tiered", "Yes"],
        ["Inventory tied to recipes with auto-deduction", "Rarely built-in", "N/A", "Yes"],
    ],
    col_widths=[2.3, 1.5, 1.5, 1.2],
)
h2("9.3 Defensibility")
body(
    "RMS's durable advantage is architectural and segment-focused, not a single "
    "hard-to-copy feature: the combined restaurant+hotel data model, database-"
    "enforced multi-tenancy, and a pricing tier built for independent operators are "
    "all things an incumbent enterprise vendor would have to substantially "
    "restructure its product and pricing to match — it is a strategic choice for "
    "them to not serve this segment, not a capability gap they could close quickly."
)

doc.add_page_break()

# =========================================================================
# 10. SWOT
# =========================================================================
h1("10. SWOT Analysis")

def swot_block(title, color, items):
    h2(title)
    for it in items:
        bullet(it)

swot_block("Strengths", GREEN, [
    "Only product in the comparison set unifying restaurant and hotel operations in one tenant-isolated system",
    "Database-enforced (not just app-level) multi-tenant security",
    "Modern, strictly-typed, tested, CI-gated codebase — low technical debt at this stage",
    "Guest self-service (QR ordering, public booking) reduces staffing dependency at peak times",
    "Pricing and scope fit the independent-operator segment incumbents structurally underserve",
])
swot_block("Weaknesses", RED, [
    "Pre-revenue — no paying customers or production usage data yet",
    "No third-party security audit or compliance certification (e.g. SOC 2, PCI DSS) yet",
    "Small (single-team) engineering capacity relative to incumbent vendors' support organizations",
    "No native mobile app yet — mobile web only",
    "Brand and market awareness are at zero; no existing customer base to reference",
])
swot_block("Opportunities", GREEN, [
    "Growing SaaS adoption among independent restaurants and small hotels post-2020",
    "Combined restaurant+lodging properties are a common, essentially unaddressed niche",
    "Multi-tenant architecture supports low-marginal-cost expansion to many customers without re-engineering",
    "Natural adjacent expansion: payment-gateway integration, analytics, native mobile, multi-language guest surfaces",
])
swot_block("Threats", RED, [
    "Incumbent POS/PMS vendors could bundle a competing combined offering if the segment proves attractive",
    "Small-business sales cycles and churn risk are inherently higher than enterprise contracts",
    "Dependence on third-party infrastructure (Supabase, Vercel) for core platform capability",
    "Regulatory/compliance requirements (payment handling, data residency) could gate entry into some markets",
])

divider()

# =========================================================================
# 11. BUSINESS MODEL
# =========================================================================
h1("11. Business Model & Revenue Streams")
h2("11.1 Primary revenue stream")
body(
    "Per-property SaaS subscription, billed monthly or annually, with the "
    "Restaurant and Hotel modules priced as independent components so a customer "
    "pays only for the business line(s) they operate. This aligns revenue directly "
    "with the module-toggle architecture described in Section 6."
)
h2("11.2 Potential secondary revenue streams (not yet built)")
bullet(" a small percentage fee on guest payments processed through an integrated payment gateway, if/when that integration ships (see Section 17 roadmap).", "Payment processing margin —")
bullet(" one-time fee for white-glove data migration from a prior POS/PMS, or custom report building for larger customers.", "Setup/migration services —")
bullet(" multi-property customers pay a flat platform fee plus a reduced per-property rate, versus full per-property pricing for single-site customers.", "Volume/multi-property tier —")
h2("11.3 Unit economics shape")
body(
    "Because onboarding a new tenant is a data-creation operation (a new "
    "restaurant row plus a registration code) rather than a new deployment, "
    "marginal cost per additional customer is low and dominated by support and "
    "infrastructure (database/hosting) cost rather than engineering or ops labor "
    "per customer — a structurally favorable SaaS economics pattern, though actual "
    "unit economics require real customer-acquisition-cost and support-load data "
    "to confirm."
)

doc.add_page_break()

# =========================================================================
# 12. PRICING STRATEGY
# =========================================================================
h1("12. Pricing Strategy")
body(
    "The tiers below mirror BUSINESS_PROPOSAL.docx and are offered here with the "
    "reasoning behind each tier. They are a starting point for commercial "
    "discussion and pilot validation (Section 15), not a finalized price list."
)
make_table(
    ["Tier", "Target customer", "Includes", "Illustrative price", "Rationale"],
    [
        ["Starter", "Single restaurant, no lodging", "Restaurant module, up to 3 staff accounts, QR self-ordering", "$49/mo", "Low-friction entry price for the smallest independent operators"],
        ["Growth", "Restaurant or boutique hotel, growing team", "Either module, up to 10 staff accounts, full reporting & exports", "$99/mo", "Reflects added staff-seat and reporting value as the team grows"],
        ["Combined", "Restaurant + hotel in one property", "Both modules, unlimited staff, priority support", "$179/mo", "Priced below buying two separate single-purpose systems, which is the real alternative this tier competes against"],
        ["Multi-Property", "Small groups / multiple locations", "Multiple properties, centralized billing, volume pricing", "Custom", "Negotiated; marginal cost per property is low (Section 11.3), so volume discounting is viable"],
    ],
    col_widths=[1.0, 1.5, 2.1, 0.9, 1.9],
)
body(
    "Recommended validation step before locking these numbers: run the pilot in "
    "Section 15 at the Combined tier price point and measure willingness to pay "
    "directly, rather than finalizing pricing from this analysis alone."
)

divider()

# =========================================================================
# 13. FINANCIAL PROJECTIONS (ILLUSTRATIVE)
# =========================================================================
h1("13. Financial Projections (Illustrative)")
body(
    "The scenario below is a simplified, illustrative model to show how the "
    "pricing tiers in Section 12 could translate into recurring revenue at "
    "different adoption levels. It is a planning tool, not a forecast — it "
    "assumes no churn, no discounting, and a flat average revenue per customer, "
    "none of which will hold exactly in practice.",
    italic=True,
    color=GREY,
)
make_table(
    ["Scenario", "Customers", "Avg. monthly price (blended)", "Monthly recurring revenue", "Annualized"],
    [
        ["Pilot", "3", "$120", "$360", "$4,320"],
        ["Early traction", "25", "$120", "$3,000", "$36,000"],
        ["Established", "100", "$130", "$13,000", "$156,000"],
        ["Scale", "500", "$140", "$70,000", "$840,000"],
    ],
    col_widths=[1.3, 1.1, 1.9, 1.7, 1.2],
)
body(
    "Blended average price rises slightly across scenarios on the assumption that "
    "the customer mix shifts toward Combined and Multi-Property tiers as the "
    "product matures and sales motion improves. The key unvalidated inputs are "
    "customer acquisition cost, sales cycle length, and churn rate — none of which "
    "can be reasoned from the product alone and should be measured during the "
    "pilot phase (Section 15)."
)

doc.add_page_break()

# =========================================================================
# 14. GO-TO-MARKET
# =========================================================================
h1("14. Go-to-Market Strategy")
h2("14.1 Phase 1 — Pilot (0–3 months)")
bullet(" 2–4 independent properties matching the ideal customer profile in Section 3, run at or near the Combined tier for one full billing cycle.", "Direct outreach to a small set of pilot customers —")
bullet(" pricing willingness-to-pay, feature gaps, onboarding friction, and support load — feeding directly back into Sections 12 and 17.", "Structured feedback capture —")
h2("14.2 Phase 2 — Early traction (3–12 months)")
bullet(" built from the pilot (before/after metrics on order speed, stockouts, direct-booking revenue).", "Case studies —")
bullet(" (restaurant/hospitality owner communities, local business associations, targeted content around the restaurant+hotel combined-property gap).", "Targeted community and content marketing —")
bullet(" through existing point-of-sale resellers, hospitality consultants, or accounting/bookkeeping firms serving small hospitality businesses.", "Channel partnerships —")
h2("14.3 Phase 3 — Scale (12+ months)")
bullet(" paid acquisition once CAC and LTV are measured from Phase 2, not assumed.", "Performance marketing —")
bullet(" formalize the Multi-Property tier for small restaurant/hotel groups once single-property retention is proven.", "Multi-property / group sales motion —")
body(
    "This plan deliberately sequences proof (Phase 1) before spend (Phase 3) — no "
    "paid acquisition channel should be scaled before the pilot validates pricing "
    "and retention assumptions."
)

divider()

# =========================================================================
# 15. IMPLEMENTATION & ROLLOUT PLAN
# =========================================================================
h1("15. Implementation & Rollout Plan")
make_table(
    ["Step", "Owner action", "Customer action", "Typical duration"],
    [
        ["1. Agreement", "Issue registration code for the new tenant", "Sign up with the code, set owner credentials", "Same day"],
        ["2. Configuration", "Available for setup support if needed", "Configure menu/rooms, staff accounts, table layout", "1–3 days"],
        ["3. Data migration (optional)", "Assist with bulk import if migrating from a prior system", "Provide existing menu/room/inventory data", "2–5 days"],
        ["4. Staff training", "Provide USER_GUIDE.md-based walkthroughs by role", "Staff complete role-specific walkthrough", "1 day"],
        ["5. Go-live", "Monitor via error logs and direct check-in", "Run live operations on RMS", "Ongoing"],
    ],
    col_widths=[1.4, 2.0, 2.0, 1.1],
)
body(
    "Because onboarding does not require a deployment (Section 6.1, 11.3), this "
    "timeline is dominated by the customer's own configuration and training time, "
    "not engineering lead time — a structural advantage over systems that require "
    "a custom install per customer."
)

doc.add_page_break()

# =========================================================================
# 16. RISK ANALYSIS
# =========================================================================
h1("16. Risk Analysis & Mitigation")
make_table(
    ["Risk", "Likelihood", "Impact", "Mitigation"],
    [
        ["No third-party security audit yet", "Certain today", "High for regulated/enterprise prospects", "Scope and budget a third-party audit before pursuing customers with compliance requirements"],
        ["Small-business customer churn", "Medium-High", "Medium", "Pilot phase measures real retention before scaling acquisition spend"],
        ["Dependence on Supabase/Vercel infrastructure", "Low", "Medium-High if an outage occurs", "Documented backup/DR plan; monitor vendor SLAs"],
        ["Incumbent vendor launches a competing combined product", "Low-Medium (12+ months out)", "Medium", "Move quickly in the pilot/early-traction phases; architecture (Section 6) is not trivial for a legacy vendor to retrofit"],
        ["Pricing mismatch with actual willingness to pay", "Medium", "Medium", "Validate at the pilot stage (Section 15) before finalizing tiers"],
        ["Single-team engineering bandwidth constrains support at scale", "Medium (beyond ~50–100 customers)", "Medium", "Plan hiring/process investment ahead of the Scale scenario in Section 13"],
    ],
    col_widths=[1.9, 1.1, 1.3, 2.1],
)

divider()

# =========================================================================
# 17. CURRENT STATUS & ROADMAP
# =========================================================================
h1("17. Current Status & Roadmap")
h2("Built and working today")
for t in [
    "Full restaurant order lifecycle: table → order → kitchen → billing → payment/refund",
    "QR-code customer self-ordering with staff approval",
    "Hotel module: rooms, bookings, check-in/out, payments, and a public booking site",
    "Inventory with suppliers, purchases, recipes, and automatic stock deduction",
    "Staff management, expenses, and operational/sales reporting with Excel/CSV export",
    "Per-restaurant Restaurant/Hotel module toggles and registration-code-gated signup",
    "Automated test coverage (unit + live-backend E2E) and CI on every change",
]:
    bullet(t)
h2("Roadmap")
make_table(
    ["Initiative", "Rationale", "Rough horizon"],
    [
        ["Payment-gateway integration for online prepayment", "Removes a manual step in hotel bookings; opens a secondary revenue stream (Section 11.2)", "Near-term"],
        ["Native mobile companion app for kitchen/service staff", "Improves speed for staff who are rarely at a desk/terminal", "Near–mid-term"],
        ["Deeper analytics (demand-based staffing/stock recommendations)", "Moves reporting from descriptive to prescriptive", "Mid-term"],
        ["Multi-language guest-facing surfaces", "Expands addressable market to non-English-first guest bases", "Mid-term"],
        ["Third-party security audit / compliance certification", "Required to credibly pursue regulated or enterprise-adjacent customers", "Mid-term, gated by sales pipeline need"],
    ],
    col_widths=[2.2, 2.7, 1.5],
)

doc.add_page_break()

# =========================================================================
# 18. APPENDIX A — FEATURE MATRIX
# =========================================================================
h1("18. Appendix A — Full Feature Matrix")
make_table(
    ["Area", "Admin", "Service/RestroDesk", "Chef", "HotelDesk", "Guest (no login)"],
    [
        ["Orders", "View/manage all", "Create/manage", "View/update status", "—", "Submit via QR"],
        ["Tables", "Full setup + QR", "Seat/hold/merge/clear", "—", "—", "—"],
        ["Menu", "Full CRUD", "Browse", "—", "—", "Browse (QR)"],
        ["Billing/Invoicing", "Full, incl. refunds", "— (discounts only)", "—", "—", "—"],
        ["Inventory", "Full CRUD + audit ledger", "—", "—", "—", "—"],
        ["Staff", "Full CRUD", "—", "—", "—", "—"],
        ["Reports/exports", "Full", "—", "—", "—", "—"],
        ["Rooms/Bookings", "View (combined properties)", "—", "—", "Full CRUD + check-in/out + payments", "Book + status lookup (public site)"],
        ["Settings", "Full", "—", "—", "—", "—"],
    ],
    col_widths=[1.3, 1.4, 1.4, 0.9, 1.4, 1.2],
)

doc.add_page_break()

# =========================================================================
# 19. APPENDIX B — TECH STACK
# =========================================================================
h1("19. Appendix B — Technology Stack Detail")
make_table(
    ["Layer", "Choice"],
    [
        ["Frontend", "React 19, TypeScript (strict mode), Vite"],
        ["Styling/UI", "Tailwind CSS v4, shadcn/ui, Lucide icons"],
        ["Forms & validation", "React Hook Form + Zod"],
        ["Data fetching/caching", "TanStack Query"],
        ["Routing", "React Router"],
        ["Charts", "Recharts"],
        ["Notifications (in-app)", "Sonner"],
        ["Exports", "xlsx (Excel), CSV"],
        ["Backend", "Supabase (Postgres, Auth, Realtime, Storage, Edge Functions)"],
        ["Hosting", "Vercel (CI-gated production deploys, preview environments)"],
        ["Testing", "Vitest (unit), Playwright (live-backend end-to-end)"],
        ["CI", "GitHub Actions — lint, typecheck, unit tests, build on every push/PR to main"],
    ],
    col_widths=[2.2, 4.1],
)

doc.add_page_break()
p = doc.add_paragraph()
p.alignment = WD_ALIGN_PARAGRAPH.CENTER
r = p.add_run("End of document")
r.italic = True
r.font.color.rgb = GREY

doc.save("docs/BUSINESS_PLAN.docx")
print("Wrote docs/BUSINESS_PLAN.docx")
