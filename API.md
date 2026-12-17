# Smart Canteen API

All paths below are relative to `/api`. Use JSON for requests with bodies, except photo uploads. The browser supplies an HttpOnly session cookie. Send requests from the configured browser origin with credentials enabled. See the [authentication reference](README.md#api-reference) for registration, Google OAuth, sessions and password changes.

Money values in JSON are integer paise. For example, `7550` represents ₹75.50. The CSV and interface display rupees. Use MongoDB document IDs in paths. Format numeric order tokens with at least three digits for display. Scheduling and report dates use Asia/Kolkata.

Errors have an `error` message. Check HTTP 400 for validation, 401 for missing or expired login, 403 for access restrictions, 404 for absent resources, 409 for conflicting data or state, 429 for rate limits and 503 for unconfigured providers. New records normally return 201, reads and edits 200, and deletions 204.

## Public

| Endpoint | Result |
| --- | --- |
| GET `/health` | Application and database status |
| GET `/menu` | Active categories, current items, availability, sales counts, average ratings, review counts, active announcements, hours, contact information and Google sign-in availability |
| GET `/food/:id/reviews` | Written reviews, first names, stars and dates |
| GET `/menu-qr.png` | Common menu QR pointing to `CLIENT_ORIGIN/menu?source=qr` |
| POST `/track` | Supply a numeric `token` and six-digit string `pickupCode`. Returns only `token`, `orderStatus` and `waitMinutes`. Limited to 20 requests per IP per ten minutes. |

The catalogue supports client-side filtering, autocomplete and sorting. Popularity ranks completed quantities with rating as a tie breaker. Ratings use existing reviews. A holiday or closed schedule stops checkout while browsing remains available.

## Customer

Every endpoint in this section requires a signed-in Customer session. The server takes customer identity from that session.

| Endpoint | Request or response |
| --- | --- |
| PATCH `/customer/profile` | Send `name` and `phoneNumber`. Email and college ID are read-only. |
| GET `/customer/notifications` | Latest 30 updates, newest first. Each has `id`, `orderId`, `token`, `status`, `createdAt` and `read`. |
| PATCH `/customer/notifications/read` | Send `ids`, an array of 1–30 notification IDs. Marks only the current customer’s entries and returns HTTP 204. |
| GET `/customer/events` | Server-sent events for the current customer. Connect with EventSource. The connection renews every minute to recheck the session. |
| GET `/customer/wishlist` | Saved food IDs |
| PUT `/customer/wishlist/:foodId` | Send boolean `saved`. Returns updated IDs. |
| GET `/customer/cart` | Returns `items`, `totalPaise`, `waitMinutes`, `open`, `key` and `canteen` with the server's IST schedule decision and next check time. |
| PUT `/customer/cart/:foodId` | Send integer `quantity`. Zero removes a line. The available manual stock determines how many portions can be requested. |
| POST `/customer/orders` | Place the confirmed cart. See checkout below. |
| GET `/customer/orders` | Own orders with food and customer snapshots, payment records and status |
| GET `/customer/orders/:id` | Own receipt, pickup code and current waiting estimate |
| POST `/customer/orders/:id/cancel` | Cancel a Pending or Accepted order. No body required. |
| GET `/customer/reviews` | Own reviews |
| POST `/customer/reviews` | Send `order`, `foodItem`, integer `rating` from 1 to 5 and `writtenReview`. Requires an item from a completed purchase. |
| PATCH `/customer/reviews/:id` | Send `rating` and `writtenReview` for an owned review. |
| DELETE `/customer/reviews/:id` | Delete an owned review. |
| GET `/customer/complaints` | Current customer's support history with resolution timestamps. |
| POST `/customer/complaints` | Send `subject`, `description` and optionally a numeric `orderToken` from an owned order. |

### Checkout

1. Set quantities and get the current cart. Remove unavailable lines. Check that ordering is open and display the authoritative total and estimated time.
2. Confirm the pickup details, counter payment method, food and total with the customer.
3. Submit the following fields to `POST /customer/orders`. Use the exact key from the confirmed cart.

```json
{
  "key": "<cart revision from GET /customer/cart>",
  "name": "Sample Student",
  "phoneNumber": "+12025550100",
  "notes": "No onions",
  "orderSource": "Website",
  "paymentMethod": "UPI"
}
```

`notes` is optional. Valid sources are `Website` and `QR`. Valid counter methods are `Cash` and `UPI`. The API calculates totals from stored food prices. Cart revision, quantities, availability, price and opening status are rechecked inside a transaction. Successful insertion also commits the counter increment and cart cleanup. Repeating a committed request with the same customer and key returns the existing order with HTTP 200. After HTTP 409, fetch the current cart and ask for confirmation again.

The wait estimate uses the preparation time of the slowest dish in each order plus extra batch time for additional portions. It includes preceding active tokens and subtracts elapsed preparation time. Ready and terminal orders have no remaining preparation wait.

## Administration

All `/admin` endpoints require an Admin session. The only account provisioning command is described in [the setup guide](README.md#authentication-setup).

| Endpoint | Request or result |
| --- | --- |
| GET `/admin/me` | Current Admin profile |
| GET `/admin/dashboard` | Counts by status, recent orders, today's recorded revenue and popular dishes |
| GET `/admin/orders` | Optional `search` (numeric token, displayed token such as `#001`, or pickup name), `status`, `date` (YYYY-MM-DD) and `source` query parameters |
| GET `/admin/orders/:id` | Full order details and current `waitMinutes` |
| PATCH `/admin/orders/:id/status` | Send `status` for the next valid stage or reject a Pending order. |
| PATCH `/admin/orders/:id/payment` | Send `method` as Cash or UPI once the Ready order has been paid at the counter. |
| GET `/admin/customers` | Customer contact, college ID, type and registration date. The UI filters by email, name and type. |
| GET `/admin/reports` | Inclusive `from` and `to` dates (YYYY-MM-DD) for orders placed in the period. Omit both to select today in IST. Supply both for a custom range. |
| GET `/admin/reports.csv` | Same dates, downloadable order rows, totals and best sellers |
| GET `/admin/reviews` | Reviews with dish and customer names |
| DELETE `/admin/reviews/:id` | Remove a review for moderation |
| GET `/admin/complaints` | Submission details and related customer |
| PATCH `/admin/complaints/:id/resolve` | Send an empty JSON object. Records resolution time once. Repeating returns 409. |
| GET, PUT `/admin/settings` | Read or replace weekly hours, holidays and contact information |

Orders progress through Pending → Accepted → Preparing → Ready → Collected → Completed. The kitchen advances earlier tokens first at each preparation stage. Ready customers can pay and collect individually. Payment confirmation sets Paid, records the actual method and time, and is required before collection. Cancelled and Rejected are terminal. Sales reports separate unpaid amounts and exclude cancelled and rejected orders from both financial totals. The dashboard counts today's payments by payment date, using creation time for older records without a payment timestamp.

Each successful checkout and status transition stores an unread notification on the order. Replaying the checkout returns the same order without duplicating the notification. Payment changes refresh the open order. The event stream carries refresh signals only. Fetch the protected JSON endpoints on connect, reconnect and each message.

### Menu and publishing

| Endpoint | Operation |
| --- | --- |
| GET, POST `/admin/categories` | List or create categories with `name` and boolean `isActive`. |
| PUT, DELETE `/admin/categories/:id` | Replace or delete. Reassign all dishes before deletion, including archived dishes. Deactivation hides the category and its food. |
| GET, POST `/admin/food` | List all dishes including archived items, or create a dish. |
| PUT `/admin/food/:id` | Replace editable dish fields. |
| PATCH `/admin/food/:id/archive` | Send `isDeleted` as true to archive or false to restore. |
| POST, DELETE `/admin/food/:id/image` | Admin only. Upload or replace one multipart `image`, or remove it with DELETE. Static JPEG, PNG or WebP up to 5 MiB and 25 megapixels. The saved dish includes the URL, public ID and immutable asset ID for Cloudinary uploads. An optional `warning` indicates the old photo needs cleanup. Historical order photos are retained. |
| GET, POST `/admin/announcements` | List or create notices with `title`, `content`, `isPublished`, optional `startsAt` and `endsAt` in ISO UTC or null. |
| PUT, DELETE `/admin/announcements/:id` | Replace or delete a notice. Publication begins at the start time and ends at the exclusive end time. |

Food writes require `name`, `category` ID, `description`, `pricePaise`, `foodType` (Veg or Non-Veg), `stockQuantity`, `preparationTimeMinutes`, `isAvailable`, `ingredients` and `allergens` string arrays, and a `nutrition` object. Its optional numeric fields are `caloriesKcal`, `proteinGrams`, `carbohydrateGrams` and `fatGrams`. Stock is updated manually. Ordering leaves the recorded stock quantity intact.

For settings, submit `weeklyHours` with all seven lowercase weekday keys. Use null for a closed day or an object with `opensAt` and `closesAt` in 24-hour HH:mm format. Include `holidays` as unique YYYY-MM-DD dates, `pickupLocation`, `supportEmail` and `supportPhone`. The contact fields can be empty strings.
