# Xpenstrack — UI Implementation Plan (No Code)

## 1. Scope & Angular Architecture
* **App Shell:** Standalone Angular SPA for **Xpenstrack** using reactive forms, signals/store-style feature state, and a persistent left sidebar (`Dashboard`, `Expenses`, `Budgets`, `Categories`, `Settings`, `Logout`).
* **Design Goals:** Fast expense entry, clear budget-threshold visibility, accessible tables/forms, and responsive layouts across desktop and mobile viewports.

## 2. Routes & Feature Modules
| Route | Feature Area | Access Guard | Primary Purpose |
| :--- | :--- | :--- | :--- |
| `/auth/login` | Auth | `GuestGuard` | Sign in with email and password |
| `/auth/register` | Auth | `GuestGuard` | Create a new Xpenstrack account |
| `/dashboard` | Dashboard | `AuthGuard` | KPI cards, category spending chart, budget health, recent items |
| `/expenses` | Expenses Ledger | `AuthGuard` | Search, filter, paginate, add, edit, and soft-delete expenses |
| `/budgets` | Budgets | `AuthGuard` | Set overall and category spending limits and alert thresholds |
| `/categories` | Categories | `AuthGuard` | Manage custom/default income and expense categories and archives |
| `/settings` | Settings | `AuthGuard` | Profile, currency, timezone, budget cycle, password, sessions |

## 3. State Management (Signals / Feature Stores)
* **`AuthState`:** Holds the short-lived access token in memory, refresh session status, and current user profile (`full_name`, `email`, `currency_code`, `timezone`, `budget_cycle_day`, `role`).
* **`ExpenseState`:** Tracks active filter criteria (search text, category, payment method, date range), sort order, pagination metadata, selected row for edit/delete modal, and refresh triggers.
* **`CatalogState`:** Maintains active and archived categories plus current budget limit/usage snapshots.
* **`UiState`:** Centralizes global loading indicators, toast/snackbar notifications, confirmation dialogs, and modal open/close states.

## 4. Route Guards
* **`GuestGuard`:** Prevents already-authenticated users from viewing `/auth/login` or `/auth/register`, redirecting them to `/dashboard`.
* **`AuthGuard`:** Protects all application routes. Checks `AuthState` for a valid access token; if missing/expired, attempts a single silent refresh before redirecting to `/auth/login` with the original return URL preserved.

## 5. HTTP Interceptors
* **`AuthInterceptor`:** Clones outgoing API requests and attaches `Authorization: Bearer <jwt>`, skipping public auth/refresh endpoints.
* **`RefreshInterceptor`:** Intercepts `401 Unauthorized` responses on expired access tokens, queues concurrent in-flight requests while a single `/auth/refresh` call executes, replays queued requests with the new token, or clears state and redirects to login on failure.
* **`ErrorInterceptor`:** Normalizes API error envelopes (`code`, `message`, `correlation_id`), maps `403`, `404`, `422`, `429`, and `500` responses to user-safe toast or inline form feedback, and records non-sensitive client diagnostics.

---

## 6. Wireframes & Mock-Ups

### 6.1 Auth Screen (Sign In / Create Account)
```text
+-------------------------------------------------------------------+
|                        [ $ ] Xpenstrack                         |
|                                                                   |
|        +-------------------------------------------------+        |
|        |   [ Sign In ]   |   Create Account              |        |
|        +-------------------------------------------------+        |
|        |                                                 |        |
|        |   Email Address                                 |        |
|        |   [ you@example.com                        ]    |        |
|        |                                                 |        |
|        |   Password                                      |        |
|        |   [ ••••••••••••                       (o) ]    |        |
|        |                                                 |        |
|        |   [ ] Remember me           Forgot password?    |        |
|        |                                                 |        |
|        |   [              Sign In                    ]   |        |
|        |                                                 |        |
|        |   New here? Create an account                   |        |
|        +-------------------------------------------------+        |
+-------------------------------------------------------------------+
```

### 6.2 Dashboard Overview Screen
```text
+---------------+---------------------------------------------------+
| Xpenstrack    |  Dashboard           [ Dec 2026 v ]  [+ Add Exp]  |
+---------------+---------------------------------------------------+
| > Dashboard   |  +--------------+ +--------------+ +------------+ |
|   Expenses    |  | Total Spent  | | Monthly Bdgt | | Remaining  | |
|   Budgets     |  | ₹24,850.00   | | ₹40,000.00   | | ₹15,150.00 | |
|   Categories  |  | +8% vs Nov   | | 62% used     | | 11 days    | |
|   Settings    |  +--------------+ +--------------+ +------------+ |
|               |                                                   |
|               |  +-----------------------+ +--------------------+ |
|               |  | Spending by Category  | | Budget Health      | |
|               |  |    (Donut / Bar)      | | Food    [====--]   | |
|               |  |  ■ Food      40%      | | Travel  [==----]   | |
|               |  |  ■ Travel    22%      | | Bills   [======] ! | |
|               |  |  ■ Bills     25%      | | Shop    [=-----]   | |
|               |  |  ■ Other     13%      | |                    | |
|               |  +-----------------------+ +--------------------+ |
|               |                                                   |
|               |  Recent Transactions                   [View All] |
|               |  ------------------------------------------------ |
|               |  Date       Category   Merchant          Amount   |
|               |  19 Dec     Food       Swiggy           -₹480.00  |
|               |  18 Dec     Travel     Metro Card       -₹200.00  |
|               |  17 Dec     Bills      Electricity    -₹1,850.00  |
|               |                                                   |
|  [ Logout ]   |                                                   |
+---------------+---------------------------------------------------+
```

### 6.3 Expenses Ledger Screen
```text
+---------------+---------------------------------------------------+
| Xpenstrack    |  Expenses                            [+ Add Exp]  |
+---------------+---------------------------------------------------+
|   Dashboard   |  [ Search merchant or note... ] [ Category: All v]|
| > Expenses    |  [ Date: 01 Dec – 20 Dec v ]    [ Payment: All v ]|
|   Budgets     |  ------------------------------------------------ |
|   Categories  |  Date     Category  Payment  Merchant     Amount  |
|   Settings    |  ------------------------------------------------ |
|               |  19 Dec   Food      UPI      Swiggy      -₹480.00 |
|               |                              [Edit] [Delete]      |
|               |  18 Dec   Travel    Card     Metro Card  -₹200.00 |
|               |                              [Edit] [Delete]      |
|               |  17 Dec   Bills     Bank     TNEB      -₹1,850.00 |
|               |                              [Edit] [Delete]      |
|               |  15 Dec   Shop      Card     Amazon    -₹2,400.00 |
|               |                              [Edit] [Delete]      |
|               |  ------------------------------------------------ |
|               |  Showing 1–10 of 42       < Prev  [1] 2 3  Next > |
|  [ Logout ]   |                                                   |
+---------------+---------------------------------------------------+
```

### 6.4 Add / Edit Expense Modal
```text
+-------------------------------------------------------+
|  Add New Expense                                 [X]  |
+-------------------------------------------------------+
|  Amount (₹) *                   Date *                |
|  [ 480.00                ]      [ 2026-12-20    📅 ]  |
|                                                       |
|  Category *                     Payment Method *      |
|  [ Food & Dining       v ]      [ UPI            v ]  |
|                                                       |
|  Merchant                                             |
|  [ Swiggy                                          ]  |
|                                                       |
|  Description / Notes                                  |
|  [ Lunch order with team                           ]  |
|  [                                                 ]  |
|                                                       |
|                     [ Cancel ]   [  Save Expense  ]   |
+-------------------------------------------------------+
```

### 6.5 Budgets Screen
```text
+---------------+---------------------------------------------------+
| Xpenstrack    |  Budgets & Categories         [+ New Budget/Cat]  |
+---------------+---------------------------------------------------+
|   Dashboard   |  [ Budgets ]   |   Categories                     |
|   Expenses    |  ------------------------------------------------ |
| > Budgets     |  Monthly Overall Budget                           |
|   Categories  |  ₹24,850 / ₹40,000 (62%)                          |
|   Settings    |  [==================------------]  Alert at 80%   |
|               |  ------------------------------------------------ |
|               |  Food & Dining                 [Edit] [Archive]   |
|               |  ₹9,940 / ₹12,000  [================----]  83% !  |
|               |                                                   |
|               |  Bills & Utilities             [Edit] [Archive]   |
|               |  ₹6,200 / ₹6,500   [===================-]  95% !  |
|               |                                                   |
|               |  Travel                        [Edit] [Archive]   |
|               |  ₹5,460 / ₹10,000  [===========---------]  55%    |
|  [ Logout ]   |                                                   |
+---------------+---------------------------------------------------+
```

### 6.6 Categories Screen
```text
+---------------+---------------------------------------------------+
| Xpenstrack    |  Categories                       [+ New Category]|
+---------------+---------------------------------------------------+
|   Dashboard   |  [ Expense (6) ]   |   Income (2)   |  Archived   |
|   Expenses    |  ------------------------------------------------ |
|   Budgets     |  Search: [ Filter categories...        ]          |
| > Categories  |                                                   |
|   Settings    |  +-------------------+  +-------------------+     |
|               |  | [●] Food & Dining |  | [●] Travel        |     |
|               |  | Default  • 18 exp |  | Default  • 9 exp  |     |
|               |  | [Edit]            |  | [Edit]            |     |
|               |  +-------------------+  +-------------------+     |
|               |                                                   |
|               |  +-------------------+  +-------------------+     |
|               |  | [●] Bills & Util  |  | [●] Shopping      |     |
|               |  | Default  • 5 exp  |  | Custom   • 10 exp |     |
|               |  | [Edit]            |  | [Edit]  [Archive] |     |
|               |  +-------------------+  +-------------------+     |
|               |                                                   |
|               |  +-------------------+  +-------------------+     |
|               |  | [●] Health        |  | [●] Entertainment |     |
|               |  | Custom   • 2 exp  |  | Custom   • 4 exp  |     |
|               |  | [Edit]  [Archive] |  | [Edit]  [Archive] |     |
|               |  +-------------------+  +-------------------+     |
|  [ Logout ]   |                                                   |
+---------------+---------------------------------------------------+
```

**Add / Edit Category Modal:**
```text
+-------------------------------------------------------+
|  New Category                                    [X]  |
+-------------------------------------------------------+
|  Name *                         Type *                |
|  [ Subscriptions            ]   [ (•) Expense ( ) Inc]|
|                                                       |
|  Icon                           Color Tag             |
|  [ 📺  Choose Icon        v ]   (■) (■) (■) (■) (■)   |
|                                                       |
|                     [ Cancel ]   [  Save Category  ]  |
+-------------------------------------------------------+
```

### 6.7 Settings Screen
```text
+---------------+---------------------------------------------------+
| Xpenstrack    |  Settings                                         |
+---------------+---------------------------------------------------+
|   Dashboard   |  [ Profile & Prefs ]  |  Security  |  Data        |
|   Expenses    |  ------------------------------------------------ |
|   Budgets     |  Account Profile                                  |
|   Categories  |                                                   |
| > Settings    |  Full Name                                        |
|               |  [ Aravind Kumar                            ]     |
|               |                                                   |
|               |  Email Address (read-only)                        |
|               |  [ aravind@example.com                      ]     |
|               |                                                   |
|               |  ------------------------------------------------ |
|               |  Regional Preferences                             |
|               |                                                   |
|               |  Default Currency         Timezone                |
|               |  [ INR (₹)             v] [ Asia/Kolkata      v]  |
|               |                                                   |
|               |  Budget Cycle Starts On                           |
|               |  [ 1st of every month  v]                         |
|               |                                                   |
|               |  [ Save Preferences ]                             |
|               |                                                   |
|               |  ------------------------------------------------ |
|               |  Security Quick Access                            |
|               |  Last password change: 14 days ago                |
|               |  [ Change Password ]         [ Log Out All ]      |
|  [ Logout ]   |                                                   |
+---------------+---------------------------------------------------+
```

**Security Tab (inside Settings):**
```text
+-------------------------------------------------------------------+
|  Change Password                                                  |
|  Current Password                                                 |
|  [ ••••••••••••                                             (o) ] |
|  New Password                                                     |
|  [ ••••••••••••••••                                         (o) ] |
|  Confirm New Password                                             |
|  [ ••••••••••••••••                                         (o) ] |
|  [ Update Password ]                                              |
|  ---------------------------------------------------------------- |
|  Danger Zone                                                      |
|  [ Deactivate Account ]                                           |
+-------------------------------------------------------------------+
```

---

## 7. Implementation Phases
1. **Foundation:** Set up app shell, navigation sidebar, routing table, `GuestGuard`/`AuthGuard`, and `AuthInterceptor` + `RefreshInterceptor` + `ErrorInterceptor`.
2. **Auth & Session:** Build Sign In / Register views and `AuthState` hydration/logout flows.
3. **Catalog & Preferences:** Build Categories (tabs, search, archive/restore modal) and Settings (currency, timezone, budget cycle, password change).
4. **Core Tracking:** Build Expenses Ledger (filters, sorting, server pagination), Add/Edit Expense modal, and Budgets management view.
5. **Analytics & Polish:** Build Dashboard KPIs, category chart, budget health indicators, empty/loading/error states, accessibility checks, and E2E verification.