"""
Generates docs/BUSINESS_PROPOSAL.docx — a business pitch document for the RMS
(Restaurant + Hotel Management System) project.

Run: python3 scripts/generate_business_proposal.py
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

doc = Document()

# ---- base style ----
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


def h1(text):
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


def bullet(text, bold_lead=None):
    p = doc.add_paragraph(style="List Bullet")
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


def make_table(headers, rows, col_widths=None):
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
        shade_cell(hdr_cells[i], "1A2B4C")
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
for _ in range(4):
    doc.add_paragraph()

title = doc.add_paragraph()
title.alignment = WD_ALIGN_PARAGRAPH.CENTER
r = title.add_run("RMS")
r.font.size = Pt(48)
r.font.bold = True
r.font.color.rgb = NAVY

sub = doc.add_paragraph()
sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
r = sub.add_run("Unified Restaurant & Hotel Management Platform")
r.font.size = Pt(20)
r.font.color.rgb = ACCENT
r.italic = True

doc.add_paragraph()

pitch_line = doc.add_paragraph()
pitch_line.alignment = WD_ALIGN_PARAGRAPH.CENTER
r = pitch_line.add_run(
    "One system to run the floor, the kitchen, the front desk, and the books — "
    "built database-first, tested end-to-end, and ready to operate as a multi-tenant SaaS."
)
r.font.size = Pt(13)
r.font.color.rgb = GREY

for _ in range(6):
    doc.add_paragraph()

meta = doc.add_paragraph()
meta.alignment = WD_ALIGN_PARAGRAPH.CENTER
r = meta.add_run("Business Proposal\nPrepared December 2026")
r.font.size = Pt(11)
r.font.color.rgb = GREY

doc.add_page_break()

# =========================================================================
# TABLE OF CONTENTS (manual, static — small doc, no TOC field needed)
# =========================================================================
h1("Contents")
toc_items = [
    "1. Executive Summary",
    "2. The Problem",
    "3. The Solution",
    "4. Who It's For",
    "5. Product Walkthrough — Features by Role",
    "6. Multi-Tenant, Multi-Business-Line Architecture",
    "7. Technology & Engineering Quality",
    "8. Security & Data Protection",
    "9. Current Status & Roadmap",
    "10. Business Model & Proposed Pricing",
    "11. Competitive Positioning",
    "12. Deployment & Onboarding",
    "13. Next Steps",
]
for item in toc_items:
    body(item, space_after=4)

doc.add_page_break()

# =========================================================================
# 1. EXECUTIVE SUMMARY
# =========================================================================
h1("1. Executive Summary")
body(
    "RMS is a single, web-based platform that replaces the patchwork of spreadsheets, "
    "paper tickets, walkie-talkies, and disconnected point-of-sale terminals that most "
    "independent restaurants and small hotel properties still run on. It gives every "
    "role — the manager, the service staff, the kitchen, the front desk, and the "
    "guest — one connected, real-time view of the same operation."
)
body(
    "The product already covers the full restaurant order lifecycle (table → order "
    "→ kitchen → billing → payment), a parallel hotel room-booking business line, "
    "a public guest-facing booking site, QR-code self-ordering with no app download, "
    "and the back-office functions — inventory, staff, expenses, and reporting — that a "
    "manager actually needs to run the business day to day."
)
body(
    "It is built as a true multi-tenant SaaS from the database up: every table is "
    "scoped to a restaurant_id, access is enforced at the Postgres row level (not just "
    "in application code), and a restaurant can turn its Restaurant and Hotel modules "
    "on or off independently. That means the same codebase and the same deployment can "
    "serve many independent properties — a single restaurant, a hotel with an "
    "in-house restaurant, or both — without per-customer forks."
)
body(
    "This document lays out the problem RMS solves, what's built today, how it's "
    "architected, and a proposed path to bringing it to paying customers.",
    italic=True,
    color=GREY,
)

divider()

# =========================================================================
# 2. THE PROBLEM
# =========================================================================
h1("2. The Problem")
body(
    "Independent restaurants and small-to-mid-size hotels are underserved by "
    "enterprise software (priced and scoped for chains) and overserved by "
    "disconnected point tools that don't talk to each other:"
)
bullet(" Orders are shouted or written on paper tickets between the floor and the kitchen, with no record of timing, errors, or who did what.", "Fragmented operations.")
bullet(" A separate POS, a separate booking calendar or OTA extranet, a spreadsheet for inventory, and a notebook for staff shifts — none of them share data.", "Disconnected tools.")
bullet(" Owners find out about stockouts, slow tables, or late check-ins after the fact, from a complaint or a missed order, not from a dashboard.", "No real-time visibility.")
bullet(" A property running both a restaurant and rooms (a common small-hotel pattern) has to run two completely separate systems and reconcile them manually.", "No cross-business-line view.")
bullet(" Guests want to order or book without downloading an app or waiting for a staff member to be free.", "Friction for guests.")
body(
    "The net effect is lost revenue (stockouts, slow table turns, no-shows), avoidable "
    "errors (wrong orders, missed charges), and an owner who is managing the business "
    "from memory instead of from data."
)

divider()

# =========================================================================
# 3. THE SOLUTION
# =========================================================================
h1("3. The Solution")
body(
    "RMS replaces that patchwork with one system, organized around five connected "
    "dashboards and two public-facing, no-login surfaces:"
)
bullet(" orders, billing, tables (with QR codes), menu, staff, inventory, expenses, reports, and settings — the full operational and financial control center.", "Admin dashboard —")
bullet(" seat guests, build and submit orders, hold/merge tables, apply discounts, review and approve customer self-order requests.", "Service / RestroDesk dashboard —")
bullet(" a live order queue with real-time status (Pending → Preparing → Ready), completed-order history.", "Chef / Kitchen dashboard —")
bullet(" rooms, bookings, check-in/check-out, and booking payments — a parallel business line alongside the restaurant.", "HotelDesk dashboard —")
bullet(" a guest scans a table's QR code, browses the live menu, and submits an order from their own phone — no app, no login — which lands as a request a staff member approves into the normal kitchen pipeline.", "QR customer self-ordering —")
bullet(" an unauthenticated public site where a guest checks room availability, books a stay, and looks up their booking status with a reference code and phone number.", "Public hotel booking site —")
body(
    "Every one of these surfaces reads and writes the same underlying data in real "
    "time, so an order placed by a guest's phone, a completed kitchen ticket, and a "
    "closed invoice are all visible to the manager the moment they happen — not at "
    "end of shift."
)

divider()

# =========================================================================
# 4. WHO IT'S FOR
# =========================================================================
h1("4. Who It's For")
make_table(
    ["Segment", "Why RMS fits"],
    [
        ["Independent & small-chain restaurants", "Full table-to-bill workflow, kitchen display, and QR self-ordering without buying a traditional POS."],
        ["Boutique hotels & guesthouses", "Room booking, check-in/out, and payments, with the public booking site removing dependence on a third-party OTA for direct bookings."],
        ["Combined restaurant + lodging properties", "The one segment legacy tools force onto two separate systems — RMS runs both from one login, one database, one set of reports."],
        ["Multi-location restaurant groups", "Multi-tenant model (restaurant_id on every row, enforced by RLS) supports many properties on one deployment without custom forks per customer."],
    ],
    col_widths=[2.0, 4.3],
)

doc.add_page_break()

# =========================================================================
# 5. PRODUCT WALKTHROUGH
# =========================================================================
h1("5. Product Walkthrough — Features by Role")

h2("Admin (Manager / Owner)")
for t in [
    "Live orders dashboard and billing/invoicing, including split payments and refunds",
    "Table management with per-table QR codes (view, print, regenerate) and hourly occupancy charges",
    "Menu and category management",
    "Staff accounts and role assignment, with secure password reset",
    "Inventory: ingredients, suppliers, purchases, and recipes (menu item → ingredient quantities), with stock auto-deducted as orders complete and a full audit ledger of every stock movement",
    "Expense tracking",
    "Reports: sales, inventory, and operational reporting with date-range filters and Excel/CSV export",
    "System settings, registration-code-gated signup, and a client-side error log for support/debugging",
]:
    bullet(t, "")

h2("Service / RestroDesk")
for t in [
    "Seat guests, browse the menu, build and submit orders from a cart",
    "Hold, merge, and clear tables; apply discounts and discount codes",
    "Mark items served; review and approve/reject incoming customer self-order requests",
    "RestroDesk is the same permission set as Service, minus table setup and discount-code authoring — intentionally reuses the Service and Admin pages rather than duplicating them",
]:
    bullet(t, "")

h2("Chef / Kitchen")
for t in [
    "Real-time incoming order queue, grouped and prioritized as orders are submitted",
    "Accept, prepare, and mark orders ready — status changes reach the Service dashboard instantly",
    "Completed-order history for the shift",
]:
    bullet(t, "")

h2("HotelDesk")
for t in [
    "Room inventory and availability management",
    "Bookings: confirm, cancel, check-in, check-out — each a single atomic, idempotent database operation",
    "Record booking payments and track payment status per stay",
]:
    bullet(t, "")

h2("Guests (no account required)")
for t in [
    "Scan a table's QR code → browse the live menu → submit an order → watch live status (Pending → Approved/Rejected) on their own phone",
    "Public booking site: check room availability, book a room, browse restaurant info, and look up an existing booking by reference code + phone number",
]:
    bullet(t, "")

divider()

# =========================================================================
# 6. MULTI-TENANT ARCHITECTURE
# =========================================================================
h1("6. Multi-Tenant, Multi-Business-Line Architecture")
body(
    "RMS was designed from the first migration to run many independent businesses on "
    "one deployment, not retrofitted for it later:"
)
bullet(" every operational table carries a restaurant_id, and Postgres Row-Level Security — not application code — is the enforcement boundary, so one tenant's data cannot leak into another's even if a query is written wrong.", "Row-level tenancy.")
bullet(" a property can enable its Restaurant module, its Hotel module, or both independently — a pure restaurant, a pure hotel, or a combined property all run on the same schema and the same codebase.", "Per-restaurant module toggles.")
bullet(" the restaurant operations (orders/kitchen/billing) and the hotel operations (rooms/bookings/payments) are parallel business lines sharing one staff directory, one settings surface, and one reporting layer — a combined property gets one system, not two reconciled separately.", "One account, two business lines.")
bullet(" self-registration is gated behind a database-stored registration code, giving the business a controlled, auditable path to onboarding new tenants rather than an open public signup.", "Controlled onboarding.")
body(
    "This is the architectural foundation a real SaaS pricing model (Section 10) is "
    "built on — onboarding a new customer is a data-creation operation, not a "
    "deployment."
)

divider()

# =========================================================================
# 7. TECHNOLOGY
# =========================================================================
h1("7. Technology & Engineering Quality")
make_table(
    ["Layer", "Choice", "Why it matters"],
    [
        ["Frontend", "React 19, TypeScript (strict), Vite", "Fast, modern, strictly typed — fewer runtime surprises."],
        ["Styling/UI", "Tailwind CSS v4, shadcn/ui, Lucide icons", "Consistent, accessible, maintainable UI without a bespoke design system to maintain."],
        ["Data & forms", "TanStack Query, React Hook Form, Zod", "Reliable caching/realtime sync and validated forms end to end."],
        ["Backend", "Supabase (Postgres, Auth, Realtime, Storage, Edge Functions)", "A real relational database with ACID transactions and realtime subscriptions — not a NoSQL approximation of a restaurant's actual data model."],
        ["Hosting", "Vercel", "Zero-ops deploys, preview environments per change, CI-gated production pushes."],
    ],
    col_widths=[1.3, 2.6, 2.4],
)
body(
    "Critically, the business logic that touches money or inventory — confirming a "
    "booking, recording a payment, deducting stock for a completed order — runs as "
    "atomic, idempotent database functions (RPCs), not as a sequence of client-side "
    "API calls that can partially fail. Orders, kitchen status, and table state update "
    "live across every dashboard via Supabase Realtime, so there is no polling delay "
    "between a kitchen marking food ready and a server seeing it."
)
body(
    "The codebase follows one explicit, documented structural convention (pages by "
    "role, data access by business domain, UI by type) rather than several competing "
    "styles accumulated over time, and is covered by unit tests (Vitest), a live-backend "
    "end-to-end suite (Playwright) covering the order, booking, and billing flows, and "
    "a CI pipeline that runs lint, typecheck, tests, and a production build on every "
    "change."
)

doc.add_page_break()

# =========================================================================
# 8. SECURITY
# =========================================================================
h1("8. Security & Data Protection")
bullet(" every table enforces who can read/write which rows at the database layer, independent of and in addition to application-level checks — a compromised or buggy frontend cannot read another tenant's orders, bookings, or payments.", "Row-Level Security (RLS) everywhere.")
bullet(" the browser client never holds service-role credentials; privileged operations (creating staff accounts, password resets) run through dedicated Supabase Edge Functions.", "No client-side privilege escalation.")
bullet(" a Content-Security-Policy is enforced (not merely report-only) in production, reducing exposure to injected-script and data-exfiltration attacks.", "Enforced CSP.")
bullet(" every DELETE or sensitive mutation path is logged, giving a manager a record of who changed what.", "Audit trail.")
bullet(" a documented backup/disaster-recovery posture for the production database.", "Backup & DR plan.")
body(
    "This security posture is reviewed with a dedicated internal process on every "
    "database or access-policy change, before it ships — security review is a "
    "standing step in the development workflow, not an afterthought bolted on before "
    "launch."
)

divider()

# =========================================================================
# 9. STATUS & ROADMAP
# =========================================================================
h1("9. Current Status & Roadmap")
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
    bullet(t, "")

h2("Natural next steps")
for t in [
    "Inventory/supplier-facing self-service ordering surface, if a customer segment needs it",
    "Native mobile companion app for kitchen/service staff",
    "Deeper analytics (forecasting, demand-based staffing/stock recommendations)",
    "Payment-gateway integrations for online prepayment on hotel bookings",
    "Multi-language support for guest-facing surfaces",
]:
    bullet(t, "")
body(
    "None of these require restructuring the existing system — the multi-tenant, "
    "modular architecture (Section 6) is designed to absorb new business-line modules "
    "the same way Hotel was added alongside Restaurant.",
    italic=True,
    color=GREY,
)

divider()

# =========================================================================
# 10. BUSINESS MODEL
# =========================================================================
h1("10. Business Model & Proposed Pricing")
body(
    "RMS's multi-tenant architecture supports a standard SaaS subscription model, "
    "billed per property, with the Restaurant and Hotel modules as independent "
    "add-ons so a customer only pays for the business line they run. The tiers below "
    "are an illustrative starting point for commercial discussion, not a finalized "
    "price list."
)
make_table(
    ["Tier", "Target customer", "Includes", "Illustrative price"],
    [
        ["Starter", "Single restaurant, no lodging", "Restaurant module, up to 3 staff accounts, QR self-ordering", "$49 / month"],
        ["Growth", "Restaurant or boutique hotel, growing team", "Either module, up to 10 staff accounts, full reporting & exports", "$99 / month"],
        ["Combined", "Restaurant + hotel in one property", "Both modules, unlimited staff, priority support", "$179 / month"],
        ["Multi-Property", "Small groups / multiple locations", "Multiple properties, centralized billing, volume pricing", "Custom"],
    ],
    col_widths=[1.1, 1.8, 2.5, 1.2],
)
body(
    "Because onboarding a new tenant is a data operation (create a restaurant row, "
    "issue a registration code) rather than a deployment, the marginal cost of adding "
    "a customer is low — the pricing model above is built around that economics, not "
    "around per-customer engineering cost."
)

divider()

# =========================================================================
# 11. COMPETITIVE POSITIONING
# =========================================================================
h1("11. Competitive Positioning")
make_table(
    ["", "Legacy restaurant POS", "Hotel booking/PMS tools", "RMS"],
    [
        ["Restaurant + hotel in one system", "No", "No", "Yes"],
        ["Guest self-ordering, no app/login", "Rarely", "N/A", "Yes"],
        ["Public direct-booking site included", "N/A", "Often a paid add-on", "Yes, included"],
        ["Database-enforced multi-tenant security", "Varies", "Varies", "Yes (Postgres RLS)"],
        ["Modern, modifiable codebase (not legacy/closed)", "No", "No", "Yes"],
        ["Pricing fit for independent/small operators", "Often enterprise-priced", "Often enterprise-priced", "Yes"],
    ],
    col_widths=[2.3, 1.3, 1.3, 1.1],
)
body(
    "The differentiator is not any single feature — order management and room "
    "booking both exist elsewhere — it is that RMS is the one system that does both, "
    "for the segment of the market (independent and small-chain operators, "
    "particularly combined restaurant-and-lodging properties) that is currently asked "
    "to buy, learn, and reconcile two separate systems."
)

doc.add_page_break()

# =========================================================================
# 12. DEPLOYMENT & ONBOARDING
# =========================================================================
h1("12. Deployment & Onboarding")
bullet(" the application runs today on Vercel with CI-gated production deploys; a new customer's data lives in the same Supabase Postgres project, isolated by RLS.", "Infrastructure —")
bullet(" create a restaurant record, issue a registration code, and the owner signs up and starts configuring menu/rooms/staff immediately — no custom installation per customer.", "Onboarding a new property —")
bullet(" step-by-step guides exist today for setup (DATABASE_SETUP.md, SETUP_GUIDE.md) and day-to-day use by role (USER_GUIDE.md), which double as the basis for customer-facing onboarding documentation.", "Documentation —")
bullet(" a documented backup/disaster-recovery plan is already in place for the production database.", "Operational readiness —")

divider()

# =========================================================================
# 13. NEXT STEPS
# =========================================================================
h1("13. Next Steps")
body(
    "This proposal is a starting point for a commercial conversation. Suggested next "
    "steps:"
)
bullet(" to a live instance for Admin, Service, Chef, and HotelDesk, including the QR self-ordering and public booking flows.", "1. A guided product demo —")
bullet(" validate the pricing tiers above against the segment's budget (independent restaurants, boutique hotels, combined properties) and refine.", "2. Pilot customer identification —")
bullet(" run one real property on RMS for a billing cycle under the proposed Combined tier, with direct feedback into the roadmap in Section 9.", "3. A scoped pilot —")

doc.add_page_break()
p = doc.add_paragraph()
p.alignment = WD_ALIGN_PARAGRAPH.CENTER
r = p.add_run("End of document")
r.italic = True
r.font.color.rgb = GREY

doc.save("docs/BUSINESS_PROPOSAL.docx")
print("Wrote docs/BUSINESS_PROPOSAL.docx")
