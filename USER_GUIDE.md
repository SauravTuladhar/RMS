# User Guide

This is a plain-language walkthrough of how to actually *use* the app — not the
database or code. If you're setting the project up for the first time, see
[SETUP_GUIDE.md](./SETUP_GUIDE.md) and [DATABASE_SETUP.md](./DATABASE_SETUP.md)
first; this guide assumes it's already running and you have (or are about to create)
a login.

## Roles at a glance

| Role | What they do | Where they land after login |
|---|---|---|
| **Owner** | Everything — the first account, created during signup. Owns the restaurant. | `/admin/dashboard` |
| **Admin** | Same screens as Owner (billing, tables, menu, staff, reports, inventory, expenses, settings). | `/admin/dashboard` |
| **Waiter** | Seats guests, takes orders, serves items, applies discounts, requests bills, holds/merges/clears tables, approves customer self-order requests. Cannot set up tables or create discount codes, or force-close a bill. | `/waiter/dashboard` |
| **FrontDesk** | Exactly the same day-to-day actions as Waiter (same screens, same buttons). The difference from Waiter is only in how a restaurant chooses to staff the role — the app treats them identically. | `/frontdesk/dashboard` |
| **Chef** | Works the kitchen queue: accepts, prepares, and marks items ready. | `/chef/dashboard` |
| *(no login)* **Customer** | Scans a table's QR code to browse the menu and send an order request from their own phone. | `/order/...` (the link on the table) |

Every screen shows your role and name in the top-right corner; click your avatar to
**Sign out**.

## Getting a login

- **First time setting up a restaurant**: go to `/signup`, fill in the restaurant
  name and your name/email/password, and confirm your email. You'll land on
  `/complete-setup`, which finishes automatically and makes you the **Owner**.
- **Everyone else** (Admin, Waiter, FrontDesk, Chef): an Owner or Admin creates your
  login from **Staff** (see below) and shares a temporary password with you. Sign in
  at `/login` with that email/password.
- Forgot your password? Use **Forgot password?** on the login page.

---

## Owner / Admin guide

### Dashboard
A quick snapshot of the restaurant — today's orders, revenue, and anything that
needs attention.

### Orders
Every order across the restaurant, with filters (status, order type, date range,
search by order number).

### Tables
Set up and manage the floor:
- **New table**: table number, capacity, location (optional), starting status.
- **Edit** a table's details or status at any time.
- **QR code**: opens a dialog with that table's scannable self-order code, the raw
  link (copy it), and a **Regenerate** button. Regenerating immediately invalidates
  the old printed code — use it if a code is lost, damaged, or you want a fresh one;
  you'll need to print and swap the new one.
- **Merge**: fold one table's order into another's (shows up once both tables have
  active orders).
- **Clear**: resets a table that has no unsettled order back to Available (e.g. after
  a walk-out or a manual correction). Only appears when there's nothing left to settle.
- **Archive**: hides a table from every dashboard without deleting its history.

Print each table's QR code and leave it on the table so customers can self-order —
see the [Customer self-ordering](#customer-self-ordering-qr-code) section below.

### Menu & Categories
Build the menu: categories (with display order), items (price, description, photo,
vegetarian flag, availability), variants (e.g. Regular/Fried/Jhol at different
prices), and add-ons (e.g. extra cheese). Toggling **Available** off hides an item
from Waiter/FrontDesk ordering and the customer self-order menu immediately.

### Billing
Three tabs:
- **To invoice** — orders with a bill requested; apply a discount and generate the
  invoice.
- **Invoices** — every invoice, with payment recording (supports partial/split
  payments) and refunds.
- **Discounts** — create/edit the discount codes Waiter and FrontDesk can apply to an
  order (they can only *apply* one you've defined here, never create their own).

### Staff
**Add staff** creates a login for `ADMIN`, `WAITER`, `FRONTDESK`, or `CHEF` and shows
a one-time temporary password — share it with that person; they should change it
after their first login. **Edit** on any existing staff row lets you change their
name/phone/role or deactivate them (deactivating blocks login without deleting their
history).

### Reports, Inventory, Expenses, Settings
- **Reports** — sales and inventory summaries over a date range, exportable.
- **Inventory** — ingredients, suppliers, purchases, and stock levels; low-stock
  notifications can be toggled in Settings.
- **Expenses** — log operating costs by category (rent, electricity, salary, etc.).
- **Settings** — currency, tax %, service charge %, invoice numbering prefix, and
  low-stock notification toggle.

---

## Waiter & FrontDesk guide

Waiter and FrontDesk see the exact same four screens: **Dashboard**, **Tables**,
**Orders** ("My orders" — only orders you personally created), **Menu**, and
**Notifications**.

### Seating and ordering
- Click an **Available** or **Reserved** table to seat a guest and start an order —
  reserved works exactly the same as available, so when a reservation's guest walks
  in, just click their table and go straight into ordering. Enter the guest's name
  and count (optional), browse the menu, add items to the cart, and **Send order to
  kitchen**.
- Click an **Occupied**/**Bill requested**/**Cleaning** table to open its order:
  **Mark served** on any ready item, **Add items** (sends a new kitchen ticket
  without resending earlier items), apply/remove a discount, **Request bill**,
  **Hold table** (guest steps out — the table frees up immediately, the bill waits
  for them to come back), or **Merge into…** another occupied table.
- **Clear** appears directly on a table's card once it has no unsettled order — use
  it to reset the table to Available (e.g. after the admin or billing flow has
  settled it, or to manually free up a stuck Cleaning table).

### Reviewing customer self-order requests
When a customer scans a table's QR code and sends an order from their phone, that
table's card shows a **Review order (n)** button. Opening it lists each pending
request — guest name/count, items, special instructions, add-on counts — with:
- **Approve** — sends it into the kitchen exactly like an order you typed in
  yourself (adds to that table's existing order if there is one, otherwise starts a
  new one).
- **Reject** — requires a short reason, which the customer sees on their phone.

### Notifications
Order-ready alerts, bill requests, and new self-order requests all show up here and
on the relevant table's card.

---

## Chef guide

**Dashboard** shows active orders and how many are brand new. **Kitchen orders** is
the live queue — each item shows a button for its next step:

| Item status | Button |
|---|---|
| New | **Accept** |
| Accepted | **Preparing** |
| Preparing | **Ready** |

**Cancel** is available on any not-yet-ready item. Filter the queue by status, and
mute/unmute the new-order sound alert from the top bar. **Completed today** lists
everything served or completed so far today. **Notifications** shows new-order
alerts.

---

## Customer self-ordering (QR code)

No login needed — this is what a diner sees after scanning the code printed on their
table.

1. **Scan the table's QR code.** It opens a page showing the restaurant name and
   table number. If the code is damaged, outdated, or the restaurant has
   regenerated it, the page says the code isn't valid — ask a staff member for a
   fresh one.
2. **Browse the menu and add items to the cart** — optionally enter your name and
   party size first.
3. **Send order to waiter.** The page switches to a status screen:
   - **"Sent to your waiter"** — pending review. The page updates on its own, no
     need to refresh.
   - **"Order approved!"** — a staff member accepted it; it's now in the kitchen
     like any other order, and the page shows its live status.
   - **"Order not accepted"** — rejected, with the reason the staff member gave.
     You can **Start a new order** from here.

Each request is tied to a private code only your browser holds, so no one else can
see or interfere with your order's status.

---

## Troubleshooting / FAQ

- **I can't log in.** Confirm your email was verified (check for a confirmation
  email after signup) and that your account hasn't been deactivated by an Owner/Admin
  (ask them to check Staff). Use **Forgot password?** if needed.
- **A table I need to order on shows "not available."** Only `Available` and
  `Reserved` tables can start a new order directly; an `Occupied`/`Bill
  requested`/`Cleaning` table needs its current order resolved (served, billed, held,
  merged, or cleared) first.
- **The "Clear" button isn't showing on a table.** It only appears once that table
  has no unsettled order — settle, hold, or merge the order first.
- **A customer says the QR code doesn't work.** Someone likely hit **Regenerate** on
  that table's QR code (Admin → Tables), which immediately invalidates the old
  printed code — print and replace it.
- **I approved/rejected a customer request by mistake.** There's no "undo" — an
  approved request is now a normal order (correct it the way you'd correct any
  order); a rejected one simply tells the customer to try again or ask staff.
- **FrontDesk can't do something I expected.** FrontDesk has the identical
  permissions to Waiter, by design — if an action is missing, it's missing for
  Waiter too, and is likely an Owner/Admin-only action (table setup, discount-code
  creation, force-closing an unpaid order, billing).
