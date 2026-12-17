# Smart Canteen

Smart Canteen is a college pickup ordering system. Customers browse the menu, order ahead, track a token and pay at one counter. Admins manage food, the queue, payments, reports, notices, feedback and opening hours. The client uses React with Vite. The Express API uses Mongoose and MongoDB Atlas.

[Ordering and management API](API.md) · [Progress, test results and integration checklist](PROJECT_PROGRESS.md) · [Render deployment](#render-deployment)

[Live website](https://smart-canteen-rmqj.onrender.com) · [Project guide and viva practice](PROJECT_GUIDE.md)

## Why order ahead?

Short college breaks put everyone in the same queue to read the menu, order, pay and collect. Smart Canteen moves browsing and ordering to a phone. A shared QR code opens the same menu as the website. Students, teachers and staff can check availability, save favourites and follow their token while the kitchen works. The counter still takes Cash or UPI in person.

![Desktop menu with category, diet, price and availability filters](docs/images/menu-desktop.png)

<details>
<summary>See the mobile menu</summary>

<img src="docs/images/menu-mobile.png" width="320" alt="Two-column menu with scrolling categories on a phone">

</details>

Both screenshots show an isolated seeded catalogue outside operating hours. Featured picks are editorial. Popularity and ratings come from completed purchases and reviews. See the [photo sheet, replacement checklist and image rollback instructions](docs/food-photography.md) for the full set of 48 AI-generated food photos.

## Architecture

```mermaid
flowchart LR
  Browser[React and Vite] -->|HTTPS JSON and cookies| API[Node.js and Express on Render]
  API -->|Server-sent events| Browser
  API -->|Mongoose| DB[(MongoDB Atlas)]
  API -->|OAuth code exchange| Google[Google Identity]
  API -->|Validated Admin uploads| Cloudinary
  Browser -->|Photo requests| Cloudinary
```

### Customer workflow

```mermaid
flowchart LR
  A[QR or web] --> B[Search and filter menu] --> C[Sign in]
  C --> D[Wishlist or cart] --> E[Confirm price and hours]
  E --> F[Track token] --> G[Pay and collect] --> H[Review or contact support]
```

### Admin workflow

```mermaid
flowchart TD
  A[Admin session] --> B[Dashboard]
  B --> C[Categories, dishes and photos] --> D[Stock and availability]
  B --> E[Hours, holidays, notices and QR]
  B --> F[FIFO queue] --> G[Record counter payment and pickup] --> H[Reports and CSV]
  B --> I[Customer directory, review moderation and complaint resolution]
```

### Order lifecycle

```mermaid
stateDiagram-v2
  [*] --> Pending
  Pending --> Rejected
  Pending --> Cancelled
  Accepted --> Cancelled
  Pending --> Accepted
  Accepted --> Preparing
  Preparing --> Ready
  Ready --> Collected : Paid at counter
  Collected --> Completed
```

## Run locally

Start with a fresh clone if you do not already have a checkout.

```sh
git clone https://github.com/urvashi-sarvaiya/Smart-Canteen.git
cd Smart-Canteen
```

Use Node.js 22.12 or newer in the 22.x line, or Node.js 24 or newer, with npm.

### Disposable demo

From the project root, install the dependencies and start an isolated development session.

```sh
npm ci
npm run demo
```

Open the [demo](http://localhost:5180). The demo starts its own local MongoDB replica set and a loopback API on port 5001. On first use, the test runner downloads and caches a MongoDB binary. Allow time for the database and the seed script to finish. The menu includes 12 dishes and eight categories. Example completed orders and reviews supply real inputs to ranking and reporting.

Register with disposable details, then sign in immediately with your email and password. Use the bell to see order updates. Uploaded photos persist in the private, Git-ignored `server/.local/images/` directory. The database is temporary and resets on every demo restart. Google sign-in stays disabled. Admin browser tests create their own disposable accounts.

### Persistent application

Run `npm run dev` after configuring the environment and database below. This uses the configured database. Create the Admin once, add categories and dishes, then set opening hours and contact details. An empty schedule is closed. Demo seeding is confined to a fresh local database.

- [Frontend](http://localhost:5173) opens the customer site.
- [API health](http://localhost:5000/api/health) reports the API and database status.
- [Proxied health](http://localhost:5173/api/health) checks the API through Vite's development proxy.

Use `npm run dev:client` or `npm run dev:server` to start either app in its own terminal. Use `npm ci` for a reproducible install from the lockfile.

### Seed the Gujarat sample menu

From the repository root, use the existing `server/.env` and the Atlas database named `smart_canteen`. Preview the insert counts first.

```sh
npm run seed:menu -- --dry-run
npm run seed:menu
```

The [catalogue](server/scripts/menu/catalogue.js) has six vegetarian dishes in each of eight categories, priced from ₹12 to ₹95. One dish in each category is featured. Popularity comes from completed orders and ratings come from reviews. The preview makes no writes or Cloudinary requests.

- The [seeder](server/scripts/seed-menu.js) inserts missing categories and dishes in one MongoDB transaction. It skips inactive categories and matches existing names across categories, ignoring case and extra spaces. Stable IDs protect renamed or archived sample dishes. Rerunning preserves prices, photos, availability and stock. Run one seed at a time.
- New menu items use individual 1200 × 900 WebP photos. The seeder uploads them when the Cloudinary folder check passes and uses bundled files when uploads are unavailable. Bundled list images have 480 × 360 previews. A repeat seed never replaces an existing picture.
- Existing installations can preview eligible changes with `npm run photos -- --dry-run`. This command reads only the catalogue. See [photo rollout and rollback](docs/food-photography.md#rollout-and-rollback) before applying changes. Admin uploads and order snapshots stay intact.
- The seed leaves accounts, settings, orders, ratings and reviews alone. Opening hours remain under Admin control. Before accepting orders, verify prices, portions, stock, vegetarian ingredients, allergens and preparation times with the kitchen. Nutrition figures are sample estimates per serving.

## Local environment variables

Local `.env` files are ignored by Git. On a new checkout, create missing files from the project root in PowerShell.

```powershell
if (!(Test-Path client/.env)) { Copy-Item client/.env.example client/.env }
if (!(Test-Path server/.env)) { Copy-Item server/.env.example server/.env }
```

| File | Variable | Purpose |
| --- | --- | --- |
| `client/.env` | `API_PROXY_TARGET` | Vite's local target for `/api` requests. Defaults to `http://127.0.0.1:5000`. |
| `server/.env` | `PORT` | Express port. Defaults to `5000`. Update the proxy target if this port changes. |
| `server/.env` | `CLIENT_ORIGIN` | Browser origin allowed by CORS. Defaults to `http://localhost:5173`. |
| `server/.env` | `MONGODB_URI` | MongoDB Atlas connection string. Keep this value on the server. |
| `server/.env` | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Copy the cloud name and a key pair from the Cloudinary console. The server uses signed uploads. [Cloudinary Node setup](https://cloudinary.com/documentation/node_quickstart) |

### Connect MongoDB Atlas

In Atlas, add your machine's IP address to the project's IP access list and create a database user. In **Connect → Drivers**, copy the connection string into `MONGODB_URI` in `server/.env`. Fill in the database credentials and put `smart_canteen` in the URI's database path. Percent-encode any reserved characters in the password. Restart the API after changing the file. [MongoDB Atlas connection guide](https://www.mongodb.com/docs/atlas/driver-connection/).

The API waits for MongoDB and model indexes before listening when the URI is configured. Use Atlas or a replica set so checkout can use transactions. With an empty URI only the development health check is available.

| HTTP status | `status` | `database` |
| --- | --- | --- |
| 200 | `ok` | `not_configured` in local development with an empty URI |
| 200 | `ok` | `connected` when Mongoose is connected |
| 503 | `unavailable` | `disconnected` if a configured connection drops |

## Cloudinary food photos

Use one product environment in [dynamic folder mode](https://cloudinary.com/documentation/folder_modes). Set the cloud name, Media Library User key and its full matching secret in `server/.env`. Restart the API after changing settings. Run these commands from the project root.

| Command | Purpose |
| --- | --- |
| `npm run cloudinary:check --workspace server` | Check the runtime credentials, the exact root folder and its role assignments without writing anything. |
| `npm run cloudinary:setup --workspace server` | Optional privileged setup. Create `smart-canteen` if absent and add Manager for the runtime API key on that folder only. |
| `npm run cloudinary:check --workspace server -- --test-upload` | Check Manager access, upload a unique temporary photo, verify WebP delivery and remove only that asset. No database changes. |

**If authentication fails**, first check that the secret belongs to the exact API key in this cloud. A secret mismatch cannot be fixed by adding folder permissions.

**If the folder is missing or unshared**, a Cloudinary administrator can run the setup command with separate `CLOUDINARY_SETUP_API_KEY` and `CLOUDINARY_SETUP_API_SECRET` values supplied by a secret manager to that process only. The setup identity needs access to create the folder if needed and manage its sharing. Keep these values out of `.env`, command arguments, logs and the running server. The script uses Cloudinary's [folder roles API](https://cloudinary.com/documentation/admin_api#folder_operations). [Manager](https://cloudinary.com/documentation/permissions_system_roles_policies) permits deletion of retired photos. It is scoped to this dedicated folder and its descendants. Confirm the folder is reserved for Smart Canteen before granting access. Run the check again with the runtime key.

**Using the dashboard** — Sign in as Admin, open **Food management**, edit a dish and choose a single JPEG, PNG or WebP up to 5 MiB and 25 megapixels. Save the dish. Choose a different photo to replace it, or select **Remove current photo** to clear it. Inspect the dish in the customer menu and the Admin food list. Top sellers also show their current photos on the dashboard.

The API verifies the type and decodes the image before converting it to WebP at up to 1200 × 1200. Each upload uses a new public ID with overwriting disabled. MongoDB stores the HTTPS URL in `image`, public ID in `imageKey` and immutable asset ID in `imageAssetId`. Cleanup skips photos used by orders or other dishes. Assets lacking a recorded immutable ID are left in storage for manual review. A configured provider failure never switches the upload to local storage.

## Authentication setup

Edit the existing `server/.env` and restart the API after changes. Keep credentials on the server. The active database must be connected for account operations.

1. **Sessions.** Set `JWT_SECRET` to a private random value generated by a password manager with at least 32 bytes of randomness. Use the same key across server instances. Development generates a temporary key when this field is empty. Production requires a configured key.
2. **Google sign-in.** In Google Cloud, select a project, configure the Google Auth Platform branding and audience, and add test users if needed. Create an OAuth client of type **Web application**. Register the exact redirect URI `http://localhost:5000/api/auth/google/callback` for development. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `GOOGLE_REDIRECT_URI` to the corresponding values. For deployment, register and use the HTTPS callback on the API origin. [Google Cloud clients](https://console.cloud.google.com/auth/clients) · [Google OAuth setup](https://developers.google.com/identity/protocols/oauth2/web-server)
3. **Admin.** Temporarily set `ADMIN_NAME`, `ADMIN_EMAIL` and `ADMIN_PASSWORD`. Run `npm run seed:admin --workspace server` from the root, then remove the seed credentials from the environment. The command creates an Admin, skips an existing Admin, and rejects an email belonging to a Customer. Admins use the regular password login.

The application sends no email and needs no mail provider. A password account uses its email address as a unique login ID. Anyone with the correct password can sign in immediately, including customers whose old verification was pending. Do not use an address as proof of identity or college membership. Existing account records and password hashes need no migration. Google sign-in remains optional and requires its own OAuth configuration.

### Test Google sign-in locally

1. Run `npm run dev` from the project root. Restart the API after editing `server/.env`. Open [Log in](http://localhost:5173/login) using `localhost` throughout so the browser sends the sign-in cookie to the callback. The disposable demo on port 5180 disables Google.
2. Choose **Continue with Google** on Login or Register. The browser visits `/api/auth/google` through Vite and returns from Google to `http://localhost:5000/api/auth/google/callback`. Use a Google test account on the configured audience list with an address unused in the app.
3. Approve consent. For a new customer, confirm the displayed email, fill in your full name, phone number, unique college ID and customer type, then choose **Complete registration** within 10 minutes. This creates a Customer in the configured database. The profile step alone does not grant account access.
4. Open **Profile**, check the saved details, log out and sign in again with the same Google account. You should land on your existing profile without another registration form.
5. Cancelling consent takes you back to Login. If an address already belongs to a password account, use its original login. The app does not link accounts by matching email or grant an Admin role through Google.

The server checks the signed state cookie, PKCE verifier, ID token signature, issuer, audience, nonce and Google's verified-email claim. It uses the [Google subject identifier](https://developers.google.com/identity/openid-connect/openid-connect) to recognize returning users. No application email verification is needed. Keep credentials, callback query strings and cookies private.

### API reference

Send JSON for POST requests and retain cookies between calls. For browser requests from `CLIENT_ORIGIN`, include credentials. The Vite proxy also accepts relative `/api` paths. New passwords require at least 12 characters and a maximum of 72 UTF-8 bytes. Use `Student`, `Teacher` or `Staff` for `customerType`. All public registrations receive the Customer role.

| Method and path | Request or result |
| --- | --- |
| `POST /api/auth/register` | Send `name`, `email`, `password`, `phoneNumber`, `collegeId`, `customerType`. Returns HTTP 201. Sign in separately. |
| `POST /api/auth/login` | Send `email` and `password`. Returns the profile and sets the session cookie. |
| `GET /api/auth/me` | Returns the signed-in user's profile. |
| `POST /api/auth/logout` | Clears cookies and revokes the account's active sessions. |
| `POST /api/auth/change-password` | Send `currentPassword` and `newPassword` while signed in. |
| `GET /api/auth/google` | Open in a browser to start Google sign-in. |
| `GET /api/auth/google/callback` | Google redirects here. Returning customers go to `/profile`. New customers go to `/complete-profile`. |
| `GET /api/auth/google/profile` | Returns the pending Google name and email. |
| `POST /api/auth/google/profile` | Within 10 minutes, send `phoneNumber`, `collegeId`, `customerType` and `name` if Google omitted it. |
| `GET /api/admin/me` | Requires the Admin role. |

To change a password, open **Profile**, enter the current password and a different new one, then sign in again. Changing it revokes every session for that account. There is no forgotten-password or public password reset flow. Google sign-in validates the provider identity and uses the Google subject identifier. A matching email alone never links accounts.

Session JWTs expire after eight hours. Production uses HTTPS-only, HttpOnly, SameSite=Lax cookies. Deploy the browser and API on the same site. Failed logins are limited to 10 per IP per 15 minutes per Node process. For multiple instances, use a shared rate-limit store and configure the trusted proxy addresses for your deployment.

## In-app order updates

The customer bell shows the latest 30 updates with unread counts. Open an update to view its order or choose **Mark all read** to acknowledge the visible feed. Checkout and each successful status change save an update in the same database write as the order. Older orders remain available and receive updates on future transitions.

The browser receives a private refresh signal after a committed order or payment change. It fetches the latest data using the signed-in session. Automatic refresh also runs every 15 seconds on order details, 20 seconds on the order list and 30 seconds on the notification feed. Immediate signals are local to one API process. For multiple API workers, use a shared event channel for immediate delivery across workers.

## Check an order from start to finish

Use separate browser profiles for the customer and Admin. To run the workflow without changing any live records, run `npm run test:ui` against the disposable fixtures. A manual order on the persistent app creates real records and consumes a token.

1. Enter through the menu QR or the normal **Menu** link. Sign in, filter dishes, save a favourite and add a dish. The QR marker survives sign-in and applies to the next successful checkout in that tab. A later regular checkout is recorded as Website.
2. Check the quantity, price and wait estimate. Choose Cash or UPI and review the pickup details. Editing the cart requires fresh confirmation. The server rechecks prices, opening hours and manual stock when the order is submitted. Staff maintain stock quantities manually.
3. Keep the pickup code private. The public tracker requires both the token and the six-digit code. In **Admin → Orders**, search by pickup name or token, including a displayed token such as `#001`. Uncollected orders appear first in token order. The kitchen processes earlier tokens first at each preparation stage.
4. Move the order through Accepted, Preparing and Ready. Check the customer's bell and order details. Customers can cancel only while Pending or Accepted. Admins can reject only Pending orders.
5. Confirm the payment actually received at the counter. Cash and UPI are manual records. The app does not process a transfer. Mark the order Collected and Completed, then leave a review from the customer's receipt.
6. Check **Sales reports** and its CSV for the selected IST dates. Reports group orders by placement date, while today's dashboard revenue uses payment date. A pickup after midnight can therefore appear on different days. Unpaid amounts are separate, and cancelled and rejected orders contribute to neither financial total.

## Verification

Run from the repository root. Each test suite starts disposable databases. Browser tests use the production React build and real Express API. The Render tests also start the production entry point with an isolated database, test credentials and an assigned port. They check browser navigation, assets, JSON errors, health, QR links, OAuth redirects and session cookie headers. The test provider in `server/test-support/` issues locally signed ID tokens so the Google SDK can validate them offline. Only the manual sign-in checks live consent and code exchange.

| Command | Coverage |
| --- | --- |
| `npm run lint` | ESLint for client, server, scripts and tests |
| `npm test` | Authentication, models, checkout, roles, lifecycle, reporting, images and scheduling |
| `npm run test:ui` | Build and run Playwright against installed Chrome. Set `PLAYWRIGHT_CHANNEL=msedge` to use Edge. |
| `npm run build` | Production bundle in `client/dist` |

See [the audit results and remaining deployment checks](PROJECT_PROGRESS.md) for the distinction between browser tests, live provider checks and manual verification. The test suite uses temporary accounts and local image storage. A separate Cloudinary test simulates the provider and verifies metadata persistence in MongoDB. Only the explicit Cloudinary upload check writes a live test asset.

## Project structure

```text
smart-canteen/
├── client/
│   ├── src/
│   │   ├── App.jsx           React routes and protected page boundaries
│   │   ├── Store.jsx         Shared session, cart and wishlist state
│   │   ├── Menu.jsx          Discovery, filters and dish details
│   │   ├── Orders.jsx        Checkout, history and tracking
│   │   ├── Notifications.jsx Order updates, unread count and live refresh
│   │   ├── Account.jsx       Authentication, profile and support
│   │   ├── Admin.jsx         Dashboard, queue and reports
│   │   ├── Manage.jsx        Catalogue, announcements and settings
│   │   └── main.jsx          Browser entry point
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   └── vite.config.js       React plugin and development API proxy
├── server/
│   ├── scripts/             Admin seeding and disposable demo
│   ├── src/
│   │   ├── auth/            Registration, credentials, sessions and Google OAuth
│   │   ├── config/          Environment settings and Mongoose connection
│   │   ├── middleware/      Centralized error handling
│   │   ├── models/          Mongoose schemas, indexes and relationships
│   │   ├── routes/          API route modules
│   │   ├── services/        Orders, live updates, hours, reporting and photo storage
│   │   ├── app.js           Express middleware and routes
│   │   └── server.js        Startup and shutdown
│   ├── test/                Database integration tests
│   ├── .env.example
│   └── package.json
├── e2e/                     Playwright workflows and production server checks
├── .gitignore
├── render.yaml              Single Render web service
├── package-lock.json
├── package.json             npm workspaces and shared commands
└── README.md
```

## Database models

Import models from `server/src/models/index.js`. The API waits for model indexes to initialize on connection. Run `npm test --workspace server` from the root to check the models against a disposable local MongoDB instance. The first run downloads and caches the MongoDB binary.

- Each food item belongs to a category. Set `isDeleted` to hide a retired item. A customer can have one cart and one wishlist. Use document `save()` when editing either list so the full array is checked for duplicates.
- Create an order with `Order.create()` or a new order's `save()`. Supply `customer`, `items` with `foodItem` and `quantity`, `orderSource` and `paymentMethod`. The model copies customer details and item names, images, food types and prices into the order. Prices and totals use integer paise, so ₹40.50 is stored as `4050`.
- The `orderToken` counter increments atomically for each new order. Keep it across restarts and include it in backups. A failed insert after allocation can leave a gap. Tokens are never recycled.
- A review links a customer to one food item in their order. A complaint can link to the customer's order by token. Announcements start as drafts.
- The single canteen settings document stores one local opening interval per weekday (`HH:mm`) or `null` for a closed day. Holidays use `YYYY-MM-DD`. Edit settings with document `save()` to validate opening and closing times together.

## Security and limitations

Express checks the caller's role, request origin, input shape and resource ownership. Public tracking requires a token and pickup code. Passwords are hashed with bcrypt. Customer contact details and college IDs are self-reported. Google sign-in establishes control of a Google identity only. There is no email recovery service. Never use real student details in demos.

The system serves one canteen with one interval per weekday. Asia/Kolkata determines the business day. Opening is inclusive and closing exclusive. The server rechecks checkout even when a page is stale. Inventory limits are maintained manually. Wait times are estimates. The cashier verifies actual receipt of funds. The app has no payment gateway or automatic UPI reconciliation.

Future improvements include stock reservation across simultaneous carts, multiple shifts per day, shared event delivery for multiple workers and an institution-approved way to verify campus membership.

**Author** [SARVAIYA URVASHI HARESHBHAI](https://github.com/urvashi-sarvaiya)

## Render deployment

For the existing service, confirm the connected branch is `main`. With automatic deployments off, choose **Manual Deploy → Deploy latest commit** and compare the deployed commit with GitHub. Check [live health](https://smart-canteen-rmqj.onrender.com/api/health) and the [menu](https://smart-canteen-rmqj.onrender.com/menu). The blueprint creation steps below apply only to a first installation.

[render.yaml](render.yaml) defines one free Node web service. Run both commands from the **repository root** with the root directory setting left blank. Express serves the Vite build in `client/dist`, handles React page refreshes and serves `/api` on the same origin. No separate frontend service or rewrite rules are required. Local development still uses `npm run dev` or `npm run demo`.

| Render setting | Value |
| --- | --- |
| Build command | `npm ci --include=dev && npm run build` |
| Start command | `node server/src/server.js` |
| Health check path | `/api/health` |
| Instance | Free, one process, automatic Git deployments off |

The build installs Vite with the development dependencies. The start command reads the service environment directly. Express waits for MongoDB and indexes before listening on `0.0.0.0` at the assigned port. Health returns HTTP 200 with `{"status":"ok","database":"connected"}` when ready and HTTP 503 if the database disconnects.

### Render environment variables

| Variables | How to configure |
| --- | --- |
| `NODE_ENV`, `NODE_VERSION` | Blueprint sets `production` and `22.23.1`. |
| `MONGODB_URI` | Required at startup. Enter the private Atlas URI with database path `/smart_canteen`. |
| `JWT_SECRET` | Required at startup. The blueprint generates this once. For manual setup, supply a persistent random key with at least 32 bytes of entropy. Changing it invalidates sessions. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Enter the Google Web application credentials for sign-in. |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Enter the matching runtime credentials for uploads to the `smart-canteen` folder. |
| `PORT`, `RENDER`, `RENDER_EXTERNAL_URL` | [Provided by Render](https://render.com/docs/environment-variables). Leave these unchanged. The external HTTPS URL determines the default browser origin, QR code and Google callback. |
| `CLIENT_ORIGIN` | Optional. For a custom domain, set the canonical HTTPS origin, without a path. Open the app on that exact origin. |
| `GOOGLE_REDIRECT_URI` | Optional. Derived from the public origin. If supplied, it must equal the exact HTTPS callback below. |

The [Blueprint](https://render.com/docs/blueprint-spec) prompts for the six Atlas, Google and Cloudinary values marked `sync: false` during initial creation. Manage later changes in the service's Environment settings. Keep local `.env` files, development URLs, `API_PROXY_TARGET`, Admin seed credentials and Cloudinary setup credentials out of Render. Never put secrets in `VITE_*` variables, source files or YAML. No SMTP settings are needed.

### Release checklist

1. Review the files staged for Git. Include the lockfile, blueprint and sanitized `.env.example` templates. Exclude real environment files, private keys and generated files. Confirm the Atlas backup and [Cloudinary checks](#cloudinary-food-photos) before launch.
2. **Only when ready to publish**, connect the approved repository in Render and create a Blueprint from `render.yaml`. Confirm the Free plan. Applying the Blueprint starts the first deployment even with automatic Git deployments off. Add the service's outbound IP ranges to the Atlas access list and retry startup if necessary.
3. In [Google Cloud clients](https://console.cloud.google.com/auth/clients), add `https://<actual-service-host>/api/auth/google/callback` to the Web client's authorized redirect URIs. Replace the placeholder with the assigned Render hostname or configured custom hostname. Keep the development callback for local use. Do not append a slash. Confirm the intended audience can sign in.
4. Check `/api/health`, reload `/menu` and `/admin/orders`, and verify login, logout, Google consent and returning sign-in over HTTPS. Production session cookies are host-only, Secure, HttpOnly and SameSite=Lax. Confirm order updates through `/api/customer/events` and photo delivery.
5. If an Admin is needed, run the [Admin seeder](#authentication-setup) privately once, outside the build and start commands. Configure the real menu, prices, stock and hours. Download the QR from **Admin → Settings** after the public URL is final and scan it on a phone.

[Render's free service](https://render.com/docs/free) can sleep after 15 minutes of inactivity. Allow for a cold start before taking orders. Its filesystem is ephemeral. Atlas stores persistent data and Cloudinary stores uploaded photos. Production has no local upload fallback. Keep a single instance while notifications and rate limits use process memory.
