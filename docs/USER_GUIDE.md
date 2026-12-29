# User Guide

This is a plain-language walkthrough of how to actually *use* the app — not the
database or code. If you're setting the project up for the first time, see
[SETUP_GUIDE.md](./SETUP_GUIDE.md) and [DATABASE_SETUP.md](./DATABASE_SETUP.md)
first; this guide assumes it's already running and you have (or are about to create)
a login.

## Roles at a glance

| Role | What they do | Where they land after login |
|---|---|---|
| **Admin** | Everything — the first account, created during signup. Owns the restaurant (billing, tables, menu, staff, reports, inventory, expenses, settings, hotel rooms/bookings, error log). | `/admin/dashboard` |
| **Service** | Seats guests, takes orders, serves items, applies discounts, requests bills, holds/merges/clears tables, approves customer self-order requests. Cannot set up tables or create discount codes, or force-close a bill. | `/service/dashboard` |
| **RestroDesk** | The same floor/ordering actions as Service, plus billing, inventory, and expenses access (cashier/front-desk duties) — generate invoices, record payments/refunds, record purchases. Still can't set up tables, create discount codes, or force-close a bill. | `/restrodesk/dashboard` |
| **Chef** | Works the kitchen queue: accepts, prepares, and marks items ready. | `/chef/dashboard` |
| **HotelDesk** | Manages rooms and bookings for the hotel module — confirms/cancels bookings, checks guests in/out, records payments. | `/hoteldesk/dashboard` |
| *(no login)* **Customer** | Scans a table's QR code to browse the menu and send an order request from their own phone. | `/order/...` (the link on the table) |
| *(no login)* **Hotel guest** | Visits the public booking site to check room availability and book a room, no account needed. | `/`, `/rooms`, `/book`, `/restaurant` |

> The `Owner` role from earlier versions of this app was merged into `Admin` — there's
> now a single restaurant-manager role. `Waiter` and `FrontDesk` were renamed to
> `Service` and `RestroDesk` — the old `/waiter/*`/`/frontdesk/*` links still work and
> redirect to the new ones.

Every screen shows your role and name in the top-right corner; click your avatar to
**Sign out**.

## Getting a login

- **First time setting up a restaurant**: go to `/signup`, fill in the restaurant
  name, a **registration code**, and your name/email/password, then confirm your
  email. The registration code is a shared phrase an operator of this app gives
  out to anyone it's okay to let create a new restaurant — signup fails with
  "Invalid registration code" without it. You'll land on `/complete-setup`, which
  finishes automatically and makes you the **Admin**.
- **Everyone else** (Service, RestroDesk, Chef, HotelDesk): an Admin creates your
  login from **Staff** (see below) and shares a temporary password with you. Sign in
  at `/login` with that email/password.
- Forgot your password? Use **Forgot password?** on the login page.

---

## Admin guide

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
from Service/RestroDesk ordering and the customer self-order menu immediately.

### Billing
Three tabs (RestroDesk has this same screen at `/restrodesk/billing`):
- **To invoice** — orders with a bill requested; apply a discount and generate the
  invoice. If the **Table hourly charge** is enabled in Settings, a dine-in order
  on an occupied table also shows a rate picker here to add that table's time-based
  charge before invoicing (or **Remove** it once applied) — see
  [Applying the table hourly charge](#applying-the-table-hourly-charge) below.
- **Invoices** — every invoice, with payment recording (supports partial/split
  payments) and refunds.
- **Discounts** — create/edit discount codes. Both Admin and RestroDesk can define
  one here; Service can only *apply* a discount someone else defined, never create
  its own.

### Staff
**Add staff** creates a login for `ADMIN`, `SERVICE`, `RESTRODESK`, `CHEF`, or
`HOTELDESK` and shows a one-time temporary password — share it with that person;
they should change it after their first login. **Edit** on any existing staff row
lets you change their name/phone/role or deactivate them (deactivating blocks login
without deleting their history). If a module is turned off in Settings, its
role(s) don't show up as an option when adding staff — see
[Turning a module off](#turning-a-module-off) above.

### Reports, Inventory, Expenses, Settings
- **Reports** — sales and inventory summaries over a date range, exportable.
- **Inventory** — ingredients, suppliers, purchases, and stock levels; low-stock
  notifications can be toggled in Settings. RestroDesk has this same screen at
  `/restrodesk/inventory`.
- **Expenses** — log operating costs by category (rent, electricity, salary, etc.).
  RestroDesk has this same screen at `/restrodesk/expenses`.
- **Settings** — currency, tax %, service charge %, invoice numbering prefix,
  low-stock notification toggle, the **Table hourly charge** toggle (off by
  default) with its **Table hourly rates** list — the preset per-hour rates staff
  can pick from when charging a table for time occupied; at least one rate must be
  added here before anyone can apply the charge — and the **Modules** toggles (see
  [Turning a module off](#turning-a-module-off) below). Admin only.

### Turning a module off
Settings → **Modules** has two toggles, both **on** by default: **Hotel features**
and **Restaurant features**. Use these if this instance only runs one side of the
business. Turning one off takes effect immediately:
- **Nav and direct links** — the matching Admin nav items disappear (Hotel Rooms/
  Hotel Bookings for hotel; Orders/Billing/Tables/Menu/Categories/Inventory/
  Expenses for restaurant), and going to one of those URLs directly shows a
  "feature isn't available" notice instead of the page.
- **Whole-role dashboards** — HotelDesk's entire dashboard is blocked (with the
  same notice and a **Sign out** button) while hotel is off; Service, RestroDesk,
  and Chef are all blocked the same way while restaurant is off, since every
  screen they have belongs to the restaurant side.
- **Staff** — the disabled module's role(s) (HotelDesk for hotel; Service,
  RestroDesk, Chef for restaurant) drop out of the role picker in **Add staff**, so
  no new login can be created into them; this is enforced server-side too, not
  just hidden in the dialog. An existing staff member already in one of those
  roles keeps it and can still be edited.
- **Reports** — the **Hotel** tab disappears when hotel is off; **Sales**,
  **Orders**, **Products**, **Staff**, and **Payments** disappear when restaurant
  is off. **Customers** always stays, since customer history spans both.
- **Public booking site** — **Rooms**/**Book** drop out of the public nav and show
  a "we don't offer rooms" page when hotel is off; **Restaurant**/**Menu** drop out
  and show a "we don't run a restaurant" page when restaurant is off. Booking a
  room while hotel is off is also rejected on the server, not just hidden from the
  nav.

Both toggles default to on, so nothing changes for an existing restaurant until an
Admin deliberately turns one off here.

### Hotel Rooms & Hotel Bookings
Admin can also manage the hotel module directly, at `/admin/hotel/rooms` and
`/admin/hotel/bookings` — the exact same screens HotelDesk uses day to day (see the
[HotelDesk guide](#hoteldesk-guide) below for what they do). This is itself a
hotel-module feature — it disappears along with everything else if hotel is
turned off.

### Error Log
A read-only feed of client-side errors reported from the frontend's `ErrorBoundary`
and RPC catch blocks (including from the anonymous customer and hotel-guest pages) —
useful for spotting a recurring failure without needing server log access.

---

## Service & RestroDesk guide

Service sees four screens: **Dashboard**, **Tables**, **Orders** ("My orders" —
only orders you personally created), **Menu**, and **Notifications**. RestroDesk
sees those same screens (seating/ordering works identically — see below) plus
**Billing**, **Inventory**, and **Expenses**, reusing the exact same screens Admin
uses (see the [Admin guide](#admin-guide) above) — RestroDesk handles cashier/
front-desk duties day to day, on top of the floor work. Neither role can set up
tables, create a table's QR code, or force-close an unpaid bill — those stay
Admin-only. If an Admin turns off **Restaurant features** in Settings, Service
and RestroDesk can't sign in to a dashboard at all until it's back on — see
[Turning a module off](#turning-a-module-off) in the Admin guide.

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

### Applying the table hourly charge
If an Admin has turned on **Table hourly charge** in Settings and set up at least
one preset rate, an occupied dine-in table's order (from its card popup, or from
**Orders** → "My orders") shows how long it's been occupied and a rate picker next
to **Apply hourly charge** — pick one of the admin's preset rates and apply it
before the bill is requested or invoiced. Once applied, the charge shows on the
order with a **Remove** option in its place. Service and RestroDesk can both apply
it; only a configured preset rate can be chosen, not an arbitrary amount.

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
alerts. If an Admin turns off **Restaurant features** in Settings, Chef can't sign
in to a dashboard at all until it's back on — see
[Turning a module off](#turning-a-module-off) in the Admin guide.

---

## HotelDesk guide

HotelDesk manages the hotel module's day-to-day: **Dashboard**, **Rooms**,
**Bookings**, and **Notifications**. Admin can reach the same two screens at
`/admin/hotel/rooms` and `/admin/hotel/bookings`. If an Admin turns off **Hotel
features** in Settings, HotelDesk can't sign in to a dashboard at all until it's
back on — see [Turning a module off](#turning-a-module-off) in the Admin guide.

### Dashboard
Today's check-ins and check-outs, and how many bookings are awaiting confirmation,
with a quick list of those pending bookings and a **Confirm** button right there.

### Rooms
Set up the rooms available to book: name, type (attached kitchen with a shared
toilet, or room-only with a shared toilet), description, an optional photo, max
guests, and nightly rate. **Deactivate** hides a room from the public booking site
and the Admin/HotelDesk booking form without deleting its booking history.

### Bookings
Every booking, staff-entered or from the public site, shown with its guest, dates,
guest count, total, and status. The action available depends on where a booking is
in its lifecycle:
- **Pending** → **Confirm** or **Cancel**.
- **Confirmed** → **Check in** or **Cancel**.
- **Checked in** → **Check out**.
- **Record payment** is available any time before the booking is fully paid —
  supports partial payments, same as restaurant billing.

A cancellation asks for an optional reason, which is stored on the booking (there's
no guest-facing notification for it today — tell the guest directly if they
booked by phone/online).

### Notifications
New-booking alerts (from the public booking site) show up here.

---

## Public hotel booking (no login)

No login needed — this is the public-facing site at `/`, where a guest can book a
room directly.

1. **Home** (`/`) — a landing page with a short pitch, a teaser of the available
   rooms, and links to **Book your stay** and **View menu / restaurant**.
2. **Rooms** (`/rooms`) — browse all active rooms with photos, type, and nightly
   rate.
3. **Book your stay** (`/book`) — pick a room and dates (availability is checked
   live), enter guest name/email/phone/party size and any special requests, and
   submit. The booking starts out **Pending** until HotelDesk confirms it. The same
   page has an **"Already booked? Look up your booking"** form — enter the booking
   reference code (shown after booking) and the phone number used at booking time to
   see its current status and payment status. Neither the reference nor the phone
   number alone is enough — both are required, so no one else can look up your
   booking.
4. **Restaurant** (`/restaurant`) — the public-facing restaurant info/menu page for
   guests (and walk-ins) who'd rather eat than book a room.

If the restaurant's Admin has turned a module off in Settings (see
[Turning a module off](#turning-a-module-off) in the Admin guide), the matching
links disappear from this site's nav: **Rooms**/**Book** when hotel is off, or
**Restaurant**/**Menu** when restaurant is off. Landing on one of those pages
directly shows a short "we don't offer rooms"/"we don't run a restaurant" message
instead, and attempting to submit a room booking while hotel is off is rejected
even if someone reaches the form.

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
3. **Send order to service staff.** The page switches to a status screen:
   - **"Sent to your service staff"** — pending review. The page updates on its own,
     no need to refresh.
   - **"Order approved!"** — a staff member accepted it; it's now in the kitchen
     like any other order, and the page shows its live status.
   - **"Order not accepted"** — rejected, with the reason the staff member gave.
     You can **Start a new order** from here.

Each request is tied to a private code only your browser holds, so no one else can
see or interfere with your order's status.

---

## Troubleshooting / FAQ

- **I can't log in.** Confirm your email was verified (check for a confirmation
  email after signup) and that your account hasn't been deactivated by an Admin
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
- **RestroDesk can't do something I expected.** RestroDesk has every operational
  permission Service has, plus billing/inventory/expenses — but table setup, QR
  code regeneration, and force-closing an unpaid order stay Admin-only for every
  non-Admin role.
- **Service can't create a discount code.** That's by design — Service can only
  *apply* a discount code that Admin or RestroDesk already created; only
  Admin/RestroDesk can author one (Billing → Discounts).
