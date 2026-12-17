# Smart Canteen progress

- [x] Inspect existing authentication, models, database configuration and requirements.
- [x] Prepare original menu and hero assets.
- [x] Implement catalogue, cart, checkout, FIFO, tracking, payment and in-app order updates.
- [x] Implement customer, review, report and Admin operations.
- [x] Build customer and Admin interfaces and the common QR code.
- [x] Verify on an isolated database, desktop and mobile. Record results and deployment steps.

## Release verification on 17 December 2026

- The server now supplies its Asia/Kolkata decision and next schedule boundary. Customer pages refresh on schedule changes. Tests cover IST midnight, holidays, opening and closing, report boundaries and checkout on a UTC host.
- Customers can see their own support history. Admins can resolve a complaint once. Regression checks cover cross-account isolation, permissions, repeat resolution and the browser workflow.
- Search suggestions now retain keyboard focus. Tab reaches a result, Escape returns to the input, and Enter opens a dish even when its image fails.
- Local verification passed 47 backend tests and 18 browser tests, lint and the Vite build. Concurrent complaint resolutions produce one success and one conflict. The test databases are disposable. No test receipts are evidence of canteen revenue.
- Live Google account consent and Cloudinary writes remain separate manual checks. Verify the running Render revision after deploying the latest private main.

## Gujarat menu on 17 December 2026

- Added the [repeatable menu command](README.md#seed-the-gujarat-sample-menu) and populated the existing Atlas database with eight categories and 48 vegetarian dishes. The second run skipped all 48. IDs and modification timestamps remained the same across the repeat.
- Confirmed all 48 names, prices and images on the [deployed menu](https://smart-canteen-rmqj.onrender.com/menu). Eleven use bundled photographs and 37 use embedded illustrations. The Cloudinary credential check returned HTTP 401, so no assets were uploaded.
- The updated homepage separates eight featured dishes from real sales and ratings. Mobile category buttons retain their label widths and scroll horizontally. The production browser suite checks each category at phone width.
- An Admin already exists. Keep the current account. Verify hours, sample stock, prices, allergen information and nutrition estimates before taking orders.

## Single-service Render preparation on 12 December 2026

**Ready for Render configuration.** The [free service blueprint](render.yaml) passed local validation against Render's published schema. The [deployment guide](README.md#render-deployment) covers the root commands, variables and release checks. No service was created or deployed.

| Check | Result |
| --- | --- |
| Clean build | The blueprint install and build commands succeeded in a clean copy without local environment files. |
| Automated tests | 38 of 38 backend tests and 15 of 15 Playwright tests passed. ESLint passed. |
| Production process | The actual entry point ran locally with disposable MongoDB. Express served React and the API on the assigned port. Health, deep links, asset caching, JSON errors, QR destination, Google redirect and secure login cookie headers passed. |
| Development | The Atlas-backed API and Vite proxy returned connected health checks and the expected Google sign-in redirects. |
| Secret handling | No configured credentials matched the browser build. Ignore rules were verified in a temporary Git repository. This workspace had no Git metadata to check for previously tracked files. |

Live Render networking, TLS, Google consent and Cloudinary uploads still require the external checks below.

## Earlier end-to-end audit on 12 December 2026

**Release decision — hold public deployment.** The persistent API and Vite proxy returned HTTP 200 with MongoDB connected. The public menu had no listed dishes and no configured opening days. The application will stay closed until an Admin sets the schedule and adds available items. All automated orders, payments, account creation and menu edits ran in temporary databases.

| Check | Result |
| --- | --- |
| `npm test` | 37 of 37 backend tests passed. No failures or skipped tests. |
| `npm run test:ui` | Vite production build succeeded and 13 of 13 Playwright scenarios passed in Chrome. |
| `npm run lint` | Passed. |
| Atlas-backed API | The public health and menu checks succeeded on ports 5000 and 5173. No customer or order data was written during this check. |
| Live providers | Google reached its sign-in screen. Cloudinary rejected the credentials before the test upload. |

### Verified workflows

| Area | Evidence |
| --- | --- |
| Accounts and access | Registration, immediate login, rejected duplicates, password changes, logout, expired sessions, Admin seed and sign-in, protected dashboard, role checks, customer profile changes and account-specific order access. |
| Authentication configuration | Tests checked production cookie settings, required database and JWT configuration, request origin checks, login throttling and Google state, nonce, audience, profile completion and account separation. No configured server credentials matched the production client files. The Git ignore rules cover local environment files. No SMTP settings or mail packages were needed. |
| Menu and Admin | Category creation, hiding and deletion, food creation, price editing, photo replacement, archival, restoration, manual stock and category restrictions. Search, autocomplete, ingredient matching, diet, price and availability filters, all five sorts and wishlist persistence were checked. |
| Orders | QR image and destination, sequential counter across concurrent writes and reconnects, guest tracking, duplicate checkout prevention, stale-price rejection, dynamic wait estimates, FIFO at each kitchen stage, rejection and cancellation rules. |
| Pickup and feedback | Separate customer and Admin browsers completed Cash and UPI pickups. Tests covered payment confirmation, live order updates, notification ownership and read state, reviews and complaints. |
| Scheduling, totals and layout | IST hours, holidays and announcement windows, including an Admin browser in UTC. Mixed paid and unpaid balances, Cash and UPI totals and downloaded CSV rows. Chrome viewport widths included 320, 375, 390, 768, 1280 and 1440 pixels. |

### Fixes and regression checks

- A QR order could cause later regular orders in the same tab to be attributed to QR. The marker now survives login and ends on successful checkout or sign-out.
- Editing a cart from confirmation retained the old confirmation. The app now keeps the pickup draft, requires a fresh review after edits and sends customers back to the updated cart if prices change before submission.
- Report requests with no dates returned HTTP 400. JSON and CSV now default to the current IST day. Invalid custom ranges still return HTTP 400.
- Admin order details now include the queue estimate. Search accepts displayed tokens such as `#001`, and the Admin queue shows outstanding pickups in token order before history.

### Decisions and remaining work

- Public tracking requires both a numeric token and the six-digit pickup code. Payment is recorded once at Ready, before collection. Quantity is bounded by manually recorded stock. The wait estimate uses batch preparation and the earlier active queue.
- Registration, login and order notifications run without any email service. Automated Google callbacks used locally signed test tokens. The configured development app reached Google's sign-in screen. Live consent and token exchange still require the test account owner.
- Browser tests uploaded, replaced and removed temporary photos with local storage and checked rendered images on the customer menu and Admin dashboard. Separate tests simulated Cloudinary responses and persisted asset metadata in disposable MongoDB. The live check stopped at HTTP 401 for an API secret mismatch. No live folder, role or asset was changed.
- [Installation and production instructions](README.md) and [API contracts](API.md) are ready. Deployment remains a separate authorized step.

## External integration checklist

- [x] Load the Google OAuth settings on the backend and verify the local button, callback URL, redirect and Google sign-in screen.
- [ ] Complete [Google sign-in with an authorized test account](README.md#test-google-sign-in-locally), then log out and sign in again to verify the live exchange and returning profile.
- [ ] Correct the runtime Cloudinary key and secret pair. Run the [folder check](README.md#cloudinary-food-photos), arrange folder Manager access if needed and repeat the temporary upload, delivery and deletion check.
- [x] Confirm an existing Admin account without reseeding it.
- [ ] Configure the real categories, dishes, prices, stock, pickup details and opening schedule. Confirm the customer menu and opening status.
- [ ] When deployment is authorized, follow the [Render release checklist](README.md#release-checklist). Confirm Atlas backups and network access, register the public Google callback, verify HTTPS cookies and event streaming, and scan the final QR on a phone. The blueprint generates the signing key and uses Render's public origin by default.

## Asset provenance

Built-in ImageGen produced the source photographs. The optimized outputs are in `client/public/hero.webp` and `client/public/food/0.webp` through `11.webp`.

<details><summary>Image prompts</summary>

A very wide advertising website hero background, ultra landscape aspect ratio 2.75:1. Warm very light peach cream background throughout (#fff1dc) with the entire left 47 percent absolutely plain empty cream space suitable for later text overlay. On RIGHT half only, stunning high-end commercial photography of a freshly made, juicy crispy paneer burger with glossy sesame bun, cheese slice, fresh green wavy lettuce, red tomato, and golden crumb-fried patty, spicy orange mayo, with golden french fries spilling out of a small unbranded orange paper fry carton nestled to the left behind burger and a tall iced cola with ice cubes and orange and white striped straw behind to its right. Hero burger large center-right, very tactile. Resting on a piece of rumpled cream and orange checkered deli paper with a few loose fries, slight shadows. A giant vivid warm tangerine orange circular shape graphic behind food on the right, cropped off bottom and right edge, with several playful hand-drawn white energetic radiating strokes, little star doodles next to the burger. Editorial, beautifully composed appetizing bright colors. Close-up side view from just above burger. Keep group large occupying right 53% of whole composition, burger wholly in frame with minimal bottom margin. No people, NO writing, no text, no branding, no UI or borders.

A rectangular contact sheet of exactly 12 distinct photorealistic food photos, four equal columns by three equal rows, full bleed panels no borders no text no typography. Overall landscape aspect ratio 4:3, each square cell equally sized, food centered, fill each square, images cleanly aligned. A consistent professional food photography style, warm daylight, vivid natural colors, close ups at a 40 degree overhead angle, beautifully plated food on light stone backgrounds, inviting Indian campus cafe menu. First row left to right: 1. Indian paneer tikka wrap torn open, two halves showing spicy orange paneer cubes peppers and purple onion, 2. white bowl of colorful vegetable Hakka noodles and chopsticks, 3. glossy sesame cheeseburger with lettuce and a golden crispy breaded veg patty on a tray, 4. tall glass of chocolate cold coffee with whipped topping and chocolate drizzle. Second row left to right: 1. masala dosa served with sambar and coconut chutney on a banana leaf, 2. a bowl of Indian chicken biryani with basmati rice and fresh mint, 3. two triangle grilled veggie cheese sandwich halves with grill marks and green chutney, 4. a warm square dark chocolate brownie with a scoop of vanilla ice cream. Third row left to right: 1. two golden Indian samosas with mint chutney, 2. a bowl of creamy penne pasta with herbs and red peppers, 3. a small round margherita pizza with basil, 4. a tall glass of iced lemon mint soda with lime and mint leaves. Uniform perfect 4 x 3 grid of square photos, no labels or margins.

</details>
