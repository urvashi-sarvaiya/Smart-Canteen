# Smart Canteen project guide

A customer can choose food during a break, follow a numbered order and pay at pickup. The kitchen needs a reliable answer to three questions. What did the customer agree to buy? Which order comes next? Has the cashier received payment? This guide follows those decisions through the code.

[Setup and diagrams](README.md) · [API contract](API.md) · [Test and integration notes](PROJECT_PROGRESS.md)

## Trace a request from the browser to MongoDB

1. Open the menu. Vite builds the React application, and React Router chooses the screen. In development Vite proxies requests beginning with `/api`. In production Express serves both the compiled files and the API on the same origin.
2. The shop in [Store.jsx](client/src/Store.jsx) uses the helpers in [shared.jsx](client/src/shared.jsx) to request `GET /api/menu`. Open the Network tab and look at the categories, items and canteen decision. Never share a network recording containing cookies or account data.
3. [app.js](server/src/app.js) applies security headers, parses requests and mounts routers. [public.js](server/src/routes/public.js) asks Mongoose for active categories, dishes, announcements, ratings, completed quantities and settings. Mongoose maps JavaScript values to MongoDB documents. Atlas hosts the persistent database.
4. Express returns JSON. [Menu.jsx](client/src/Menu.jsx) displays cards and filters the loaded list. Changing the diet or maximum price requires no database write. Adding a portion sends a protected request and returns an updated cart.
5. The cashier uses the same API through separate Admin routes. An order update signals the customer's open browser. The browser asks the protected API for fresh data. This lets the server check the session again.

## Follow the two journeys

**Customer.** Visit the site or scan the common QR. Search by food or ingredient, filter by category, diet, price and availability, and inspect preparation time and allergens. Sign in to save a favourite or change quantities. Confirm pickup details, any notes and the intended counter payment. Review the final amount. After ordering, keep the pickup code private. Follow the bell, My orders or guest tracking. Cancel only while eligible. Pay at the counter, collect the dish, then review it after completion. Use Support for a complaint, optionally identifying your own token. Return to see Open or Resolved. Edit your name and phone in Profile and log out on shared devices.

**Admin.** Use a privately provisioned account. Check dashboard totals and the queue. Configure contact details, weekly hours, holidays and announcements. Download the common QR in Settings. Create categories before dishes, maintain prices and stock, and archive retired items. Move eligible tokens through preparation, confirm actual payment at pickup, collect and complete. Look up customer details, moderate reviews and confirm complaint resolution after addressing the issue. Choose a report range and download CSV. The customer directory supports lookup and filtering. Student, Teacher and Staff never grant management powers.

## Sign-in and trust boundaries

- [Registration and passwords](server/src/auth/accounts.js) validate registration through strict input schemas. The server assigns Customer, stores a bcrypt hash with cost 12 and requires a separate login. New passwords require at least 12 characters and at most 72 UTF-8 bytes. There is no email verification workflow or forgotten-password link. An authenticated password change needs the current password.
- [Sessions](server/src/auth/session.js) use a signed JSON Web Token (JWT). Signing detects tampering. The payload can be decoded, so it contains an account ID and version instead of private profile details. The server checks signature, issuer, purpose, expiry and the version against the current user. Production session cookies use the __Host- prefix, Secure, HttpOnly and SameSite=Lax. Sessions last eight hours. Logout and password changes invalidate existing sessions by changing the account version.
- [Google sign-in](server/src/auth/google.js) redirects to Google with random state, a nonce and a PKCE challenge. State ties the callback to the initiating browser. The verifier binds the code exchange to this flow. The server verifies the ID token, audience, nonce and provider email claim. The stable Google subject identifies the account. A matching email cannot silently link a password account. A new customer gets ten minutes to supply missing profile fields before a full session starts. College IDs and customer types remain self-reported.
- [Request guards](server/src/routes/auth.js) reject mismatched browser origins for writes. Production uses same-origin requests. Development restricts credentialed CORS to the configured origin. Zod schemas constrain inputs, including the fields a customer can send. Login rate limiting slows repeated attempts. React renders text as text and Helmet restricts resource sources. Role and ownership checks happen on the server even if someone changes the page.

## Database map

| Model | What it owns and why |
| --- | --- |
| User | Login identity, profile, role and session version. One customer can place many orders. |
| Category | Active status and a name shared by its dishes. |
| FoodItem | A category reference, paise price, ingredients, allergens, nutrition, preparation, image, stock, availability and soft deletion. |
| Cart | One customer's food references and quantities. Prices are read again before checkout. |
| Wishlist | One customer's saved food references, independent of the cart. |
| Order | Customer reference, numeric token, checkout key, pickup code, item and contact snapshots, status, payment and embedded notifications. |
| Counter | A single persistent orderToken sequence shared by all dates and channels. |
| Review | Links a customer, completed order and purchased dish to stars and text. |
| Complaint | Customer, subject, description, optional owned token and optional resolution time. Older complaints without a resolution time remain open. |
| Announcement | Draft or published content with optional start and end instants. |
| CanteenSettings | One schedule, holiday list, pickup location and support details. |

Read [the model exports](server/src/models/index.js) first. References connect changing records. Snapshots preserve the receipt. Indexes on customers, order states, dates and tokens support common queries. Unique indexes enforce identity and order constraints in the database.

## Trace an order through the code

**Price and retries.** Suppose two portions cost ₹35.50 each. [orders.js](server/src/services/orders.js) reads the current price and calculates 2 × 3550 = 7100 paise. A SHA-256 digest includes the customer, cart ID, version, items, quantities and prices. It identifies the cart that was reviewed. It grants no permissions. A changed price gives a different key and a conflict, so the customer can review again.

**Transaction.** The server looks for an existing order with that customer's checkout key. If found, it returns the receipt. Otherwise it checks hours, the current cart and availability. [Order.js](server/src/models/Order.js) captures dish and customer details. [Counter.js](server/src/models/Counter.js) increments one sequence with MongoDB's atomic $inc. The new order, first notification and cleared cart commit together. Unique indexes protect tokens and checkout keys. Never reset the counter or restore orders without it. Increasing tokens need not be gap-free.

**Queue.** Pending → Accepted → Preparing → Ready → Collected → Completed. A customer can cancel Pending or Accepted. An Admin can reject Pending. These exits end the order. Before each kitchen advance through Ready, the server checks for a lower token at the same or an earlier stage. For example, token 42 can be accepted after 41 is accepted, but cannot start preparing while 41 is still Accepted. Ready pickups can finish independently.

**Wait estimate.** [canteen.js](server/src/services/canteen.js) assumes dishes in one order can cook together. Take the slowest line after adding one minute for each started pair of extra portions. Three portions of a six-minute dish take an estimated seven minutes. Subtract whole elapsed preparation minutes, with a minimum of one minute for an active order. Sum remaining work in token order. A queue estimate cannot account for unexpected staffing changes.

**Payment.** The selected method is a preference. At Ready, the Admin verifies Cash or UPI at the counter and records the actual method and time once. Optimistic concurrency detects an overlapping save. Unpaid orders cannot advance to Collected. [reports.js](server/src/services/reports.js) counts paid non-void orders placed in the selected period and groups sold quantities by food ID. The dashboard counts money received today by payment time, falling back to creation time for older records. An order placed before midnight and paid afterward can appear on different days in these two views. Test payments stay in disposable databases.

**Clock.** The database keeps UTC instants. Luxon evaluates the business date in Asia/Kolkata. Thursday 07:28 UTC is 12:58 IST. A Thursday interval of 08:00–18:00 includes 08:00 and excludes 18:00. A holiday overrides it. Reports start at local midnight and stop just before the next midnight after the final date. The server sends its check time and next boundary. The cart and menu share the newest decision, and checkout checks again inside the transaction.

## API and file map for a code demonstration

Each path below follows `/api`. The [API reference](API.md) includes body formats and error codes.

| Operation | Method and path | Where to look |
| --- | --- | --- |
| Register, login, logout | POST /auth/register, /auth/login, /auth/logout | [Account.jsx](client/src/Account.jsx), [auth router](server/src/routes/auth.js) |
| Start Google and receive callback | GET /auth/google, /auth/google/callback | [Google flow](server/src/auth/google.js) |
| Complete Google profile | POST /auth/google/profile | [Account.jsx](client/src/Account.jsx) |
| Browse and scan | GET /menu, /menu-qr.png | [Public router](server/src/routes/public.js) |
| Change portions | PUT /customer/cart/:foodId | [Customer router](server/src/routes/customer.js) |
| Order and cancel | POST /customer/orders, /customer/orders/:id/cancel | [Orders.jsx](client/src/Orders.jsx), [order service](server/src/services/orders.js) |
| Private order and updates | GET /customer/orders/:id, /customer/events | [Notifications.jsx](client/src/Notifications.jsx), [live events](server/src/services/live.js) |
| Limited guest lookup | POST /track | [Public router](server/src/routes/public.js) |
| Manage dishes and schedule | POST /admin/food, PUT /admin/settings | [Manage.jsx](client/src/Manage.jsx), [management router](server/src/routes/management.js) |
| Advance and confirm payment | PATCH /admin/orders/:id/status, /admin/orders/:id/payment | [Management router](server/src/routes/management.js) |
| Resolve support requests | PATCH /admin/complaints/:id/resolve | [Admin.jsx](client/src/Admin.jsx) |
| Review sales | GET /admin/reports, /admin/reports.csv | [Reports](server/src/services/reports.js) |

## Running and maintaining the application

**Practice safely.** Install dependencies with `npm ci` and run `npm run demo` from the root. The demo starts an isolated local replica set with sample activity on a separate port. Use disposable details. A restart resets demo data. For a two-role demonstration, use the Playwright workflow below or a dedicated practice environment with its own replica set and privately seeded Admin. Never run a demonstration against a live canteen's records.

**Atlas.** Follow the [connection instructions](README.md#connect-mongodb-atlas). Use a database user scoped to the application database, allow only necessary network addresses and store the connection string in the ignored server environment. The URI must select smart_canteen. [database.js](server/src/config/database.js) initializes indexes. Transactions require a replica set. Back up the database, including the counter, before migrations.

**Food photos.** [images.js](server/src/services/images.js) handles multipart input. Only an Admin may upload a JPEG, PNG or WebP up to 5 MiB and 25 megapixels. Sharp decodes it and generates WebP. [cloudinary.js](server/src/services/cloudinary.js) places new uploads in the smart-canteen folder with unique IDs. MongoDB stores the HTTPS URL, public ID and immutable asset ID. Cleanup checks ownership and references before deleting replaced assets. A missing image displays an accessible fallback. Original sample illustrations remain where no matching photo is available.

**Render.** [render.yaml](render.yaml) describes one free service. Follow [deployment settings](README.md#render-deployment). Build with `npm ci --include=dev && npm run build`. Start with `node server/src/server.js`. [server.js](server/src/server.js) connects before listening on the assigned port. Configure production values privately. Register the public HTTPS Google callback. When auto-deploy is off, deploy the latest main revision from the existing service. Verify its commit, /api/health, /menu and the signed-in workflows. A healthy database alone cannot confirm which revision is live.

### Troubleshooting

| Symptom | First check |
| --- | --- |
| Health reports unavailable | Check Atlas access, URI encoding and database network permissions. Inspect sanitized startup errors. |
| Order is blocked | Compare the server's menu date, time, holiday, hours and open flag. Check stock and category status. Never alter the client to bypass a closure. |
| Checkout returns 409 | Reload the cart and review the new price. If a request timed out, check My orders before trying again. |
| Sign-in disappears | Check HTTPS and origin, the persistent signing key, expiry and whether another device logged out. |
| Google rejects the callback | Match scheme, hostname, port and path exactly. Check the test audience and original sign-in method. |
| Cloudinary reports secret mismatch | Check the runtime key and secret belong to the same product environment. Run the read-only check before investigating folder permissions. |
| Photos work locally only | Production requires configured storage. Verify folder access and the returned HTTPS image URL without logging credentials. |
| Queue refuses to advance | Check the preceding stage, lower tokens, payment status and whether another Admin changed the order. |
| Report differs from dashboard | Compare order date with payment date in IST, then exclude unpaid and void orders. |

## How to demonstrate this in a viva

1. Show the architecture diagram. Point out the trust boundary between the browser and Express.
2. In the disposable demo, filter the menu, save a favourite and edit a cart. Explain which actions persist in MongoDB.
3. For a reproducible two-role walkthrough, run `npm run build`, then `npx playwright test e2e/canteen.spec.mjs --headed -g "customer and manager complete"`. Explain that the suite creates test identities and transactions. Keep credentials, cookies and private dashboards off the projector.
4. Pause on the token, Paid and Completed states. Explain why Ready alone does not increase revenue. Show the checkout transaction and FIFO guard.
5. Finish with a failing case such as a stale price rejected by the server. Show [time conversion tests](server/test/timezone.test.js). Distinguish offline Google simulation and local image tests from external provider checks.

## Viva and interview questions

### Architecture and identity

1. **What problem does the project solve?** It moves selection and order entry off the physical counter while keeping payment and collection there.
2. **What does MERN mean here?** MongoDB stores records, Express defines endpoints, React renders the screens and Node runs the server.
3. **What does Vite do?** It runs the development frontend and produces static production assets served by Express.
4. **Where is shared browser state?** Store.jsx provides React context for the current user, cart, wishlist and menu.
5. **Why use Mongoose?** Schemas, references, validation and indexes express database rules close to the data.
6. **Can a Teacher administer the canteen?** Only a user whose separate role is Admin can use management routes.
7. **What prevents public Admin creation?** Registration accepts only the customer fields and the server assigns the role. A separate private script provisions Admins.
8. **Why hash passwords?** A salted bcrypt hash lets the server compare a submitted password without storing its plaintext.
9. **Why use HttpOnly cookies?** Browser scripts cannot directly read the session cookie. The server still checks the origin of changes.
10. **Why read a user after verifying a JWT?** The current role and session version can change before the signed token expires.
11. **Why require OAuth state?** It matches the callback with the sign-in started by this browser.
12. **Why avoid automatic linking by email?** A local account can claim an unverified address. Google returns a stable subject that can identify a returning Google account.

### Orders and money

13. **Why use paise?** Whole-number arithmetic keeps common rupee amounts exact.
14. **Why can a cart change in price?** It references the live catalogue. A changed checkout key prompts another review.
15. **What happens on a double click?** The UI blocks overlapping actions and the server reuses an existing receipt for the same customer and checkout key.
16. **Why use a transaction?** A failed checkout must not leave a cleared cart without an order.
17. **Why avoid counting orders for the next token?** Concurrent requests can see the same count. An atomic increment gives separate allocations.
18. **Does the token reset tomorrow?** No. One persistent sequence spans dates and order sources.
19. **Why keep order snapshots?** Later edits to a dish or profile must not rewrite an earlier receipt.
20. **How does QR ordering differ?** The scanned link records the source in the tab. The same authenticated checkout validates both sources.
21. **How is FIFO enforced?** Before advancing a kitchen stage, the server checks smaller tokens still at or behind that stage.
22. **When can a customer cancel?** While Pending or Accepted and unpaid. Preparing is too late.
23. **What can the public tracker disclose?** With the correct token and six-digit code it returns token, status and wait time only.
24. **What updates the bell?** Stored order notifications survive refreshes. Server-sent events trigger authenticated reads and polling provides a fallback.
25. **Why might the estimate be wrong?** It uses configured preparation times and elapsed minutes. Kitchen interruptions are outside the model.
26. **Does selecting UPI transfer money?** No. The cashier verifies receipt externally and records the actual method.
27. **What prevents recording the same payment twice?** Only Ready orders with Pending payment qualify. The order version detects concurrent edits.
28. **What counts as paid revenue?** Paid orders excluding cancelled and rejected ones. The date basis depends on the view.
29. **How are best sellers calculated?** The report expands order lines, groups by food ID and sums paid portions and line amounts.
30. **How do holidays work on a UTC server?** The instant is converted to Kolkata time before matching the date and weekday.

### Quality and operations

31. **Who may review a dish?** A customer who bought that dish on their own completed order.
32. **How do simultaneous complaint resolutions behave?** A conditional update matches only an unresolved complaint. The second request receives a conflict.
33. **Why keep an immutable image ID?** It helps detect a replaced asset before cleanup deletes anything.
34. **How are tests isolated?** A temporary replica set supports real transactions. Browser tests run the built app with disposable accounts.
35. **What would change for multiple servers?** Rate limiting and live event delivery need shared infrastructure across processes.
36. **What remains manual?** Inventory quantities, payment verification, complaint follow-up and institutional identity checks. Future options include inventory reservations and campus identity integration.

## Two-minute presentation

Good morning. My project is Smart Canteen, a web application for a college pickup counter. During a short break, even deciding what to order takes time at the front of a queue. I wanted customers to make that decision earlier and give the kitchen a clear list of what to prepare.

A student, teacher or staff member can open the menu on a phone or scan a QR code, filter dishes and check prices. After signing in, the customer confirms the cart and receives a token. The application estimates the wait and shows status updates. At pickup, the cashier accepts Cash or UPI and records the payment.

The frontend uses React and Vite. Express handles the API, and MongoDB stores the records. Let me explain one design decision through an example. Imagine two people submitting orders at the same moment. Counting existing orders could give both the same number. Smart Canteen increments one database counter atomically. It also checks a cart key so retrying the same checkout can return the original receipt. Saving a price snapshot keeps that receipt accurate even if the menu changes tomorrow.

On the Admin side, staff with management access move orders through preparation, record payments and inspect sales. The system treats opening hours and reports as Indian local time while storing timestamps in UTC.

I tested the workflow with separate customer and Admin browsers and an isolated database. I also tested failures, including changed prices and unauthorized requests. A next step would be reserving stock across simultaneous carts so the kitchen can manage limited quantities more accurately.

## Resume bullets

- Developed a MERN college canteen application with QR and web ordering, role-based access, persistent carts and live order updates using server-sent events.
- Implemented transactional checkout with MongoDB, atomic order tokens, FIFO preparation checks, price snapshots and IST-based Cash and UPI reporting.
- Tested customer and Admin workflows with Node.js integration tests and Playwright, covering concurrent requests, access controls, responsive layouts and production serving on Express.
