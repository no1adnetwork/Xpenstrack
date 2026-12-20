# Xpenstrack — UI Implementation Plan (No Code)

## 1. Scope & Angular Architecture
* **Framework:** Angular v21+ (Standalone components, Zoneless change detection, Signals, `OnPush` default, `@let` template syntax, and control flow `@for` / `@if`).
* **UI & Styling:** Bootstrap 6 (`bootstrap@6.0.0-alpha.2`) with **SCSS** (Sass modules `@use` / `@forward`, token maps, CSS cascade `@layer`, `oklch()` color tokens, `light-dark()`).
* **Icons:** **Lucide Icons** (`lucide-angular`) instead of Bootstrap Icons for clean, consistent, tree-shakable SVG iconography across navigation, KPI cards, categories, and modals.
* **JS Interactivity:** Native Bootstrap 6 ESM TypeScript modules (`Dropdown`, `Drawer`/Offcanvas, `Collapse`/Accordion) initialized safely via `afterNextRender()` and cleaned up via `DestroyRef`.
* **Routing:** Multi-route + fragment scrolling (`withInMemoryScrolling({ anchorScrolling: 'enabled', scrollPositionRestoration: 'enabled' })`) to support both section anchor links and dedicated application pages.
* **App Shell:** Persistent left sidebar (`Dashboard`, `Expenses`, `Budgets`, `Categories`, `Settings`, `Logout`) for authenticated views and a clean public shell (announcement bar, sticky navbar, footer) for marketing/auth entry points.
* **Design Goals:** Fast expense entry, clear budget-threshold visibility, accessible tables/forms, and responsive layouts across desktop and mobile viewports.

## 2. Routes & Feature Modules
| Route | Feature Area | Access Guard | Primary Purpose |
| :--- | :--- | :--- | :--- |
| `/` | Public Landing (Optional) | Public | Product overview, features, use cases, pricing, FAQ, contact, footer |
| `/auth/login` | Auth | `GuestGuard` | Sign in with email and password |
| `/auth/register` | Auth | `GuestGuard` | Create a new Xpenstrack account |
| `/dashboard` | Dashboard | `AuthGuard` | KPI cards, category spending chart, budget health, recent items |
| `/expenses` | Expenses Ledger | `AuthGuard` | Search, filter, paginate, add, edit, and soft-delete expenses |
| `/budgets` | Budgets | `AuthGuard` | Set overall and category spending limits and alert thresholds |
| `/categories` | Categories | `AuthGuard` | Manage custom/default income and expense categories and archives |
| `/settings` | Settings | `AuthGuard` | Profile, currency, timezone, budget cycle, password, sessions |

### 2.1 Lazy-Loaded Dashboard Components (`@defer`)
Within `/dashboard`, heavy analytical widgets are split into independent lazy-loaded components using Angular `@defer` blocks so KPIs and navigation remain interactive immediately:
* **Above-the-fold KPI Cards:** Load immediately with `sp_dashboard_summary` (skeleton displayed while API responds).
* **Category Spending Chart Widget:** Deferred (`@defer (on viewport)`) with a donut/bar skeleton placeholder until in view or ready.
* **Budget Health Progress Widget:** Deferred (`@defer (on viewport)`) with horizontal progress-bar skeletons.
* **Recent Transactions Table Widget:** Deferred (`@defer (on idle)`) with 5-row table skeleton placeholders.
* **Add/Edit Expense Modal:** Loaded dynamically only when the user clicks `+ Add Exp` or `Edit` (`@defer (on interaction)`).

---

## 3. Skeleton Loading Strategy (UI Sections)
Replace blocking full-page spinners with section-level **skeleton loaders** (Bootstrap 6 placeholder utilities / shimmer animation matching exact component dimensions to avoid layout shift/CLS).

| UI Section / Screen | Skeleton Shape & Layout | Error / Empty Fallback |
| :--- | :--- | :--- |
| **Dashboard KPI Cards** | 3 equal-width card skeletons with 2 shimmer lines (label + value) + pill | Retry button inside card if request fails |
| **Dashboard Category Chart** | Circular donut placeholder + 4 stacked legend bar skeletons | "No expenses for this period" empty state + `+ Add Exp` |
| **Dashboard Budget Health** | 4 stacked rows: label line + thin horizontal progress bar shimmer | "Set your first budget" CTA link |
| **Dashboard Recent Table** | 5 shimmer table rows (date, category badge, merchant, right-aligned amount) | Empty illustration + quick-add prompt |
| **Expenses Ledger Table** | Filter bar visible immediately; 10 shimmer table rows while paginating/filtering | "No matching expenses" + `Clear Filters` button |
| **Categories Grid** | 6 card skeletons (circle swatch + title line + count line + action pill) | "No custom categories yet" + `+ New Category` |
| **Budgets Screen** | 1 overall budget bar skeleton + 3 category budget card skeletons | "Create a budget limit" prompt |
| **Settings Profile Form** | Stacked input-height shimmer blocks matching Full Name, Email, Currency, Timezone | Inline error banner with retry option |

---

## 4. State Management (Signals / Feature Stores)
* **`AuthState`:** Holds the short-lived access token in memory, refresh session status, and current user profile (`full_name`, `email`, `currency_code`, `timezone`, `budget_cycle_day`, `role`).
* **`ExpenseState`:** Tracks active filter criteria (search text, category, payment method, date range), sort order, pagination metadata, selected row for edit/delete modal, and refresh triggers.
* **`CatalogState`:** Maintains active and archived categories plus current budget limit/usage snapshots.
* **`UiState`:** Centralizes global loading indicators, toast/snackbar notifications, confirmation dialogs, and modal open/close states.

## 5. Shared UI Primitives & Bootstrap 6 Wrappers (`src/app/shared/`)
* **`ThemeService` (`shared/services/theme.service.ts`):** Signal-based theme state (`'light' | 'dark' | 'auto'`) updating `<html data-bs-theme="...">` and CSS `color-scheme`.
* **`BsDropdownDirective` (`shared/directives/bs-dropdown.directive.ts`):** Wraps Bootstrap 6 ESM `Dropdown` (Floating UI powered) inside `afterNextRender()` and calls `.dispose()` in `DestroyRef.onDestroy()`.
* **`BsDrawerDirective` (`shared/directives/bs-drawer.directive.ts`):** Wraps Bootstrap 6 `Drawer` / Offcanvas for the mobile navigation menu and filter drawers.
* **`SectionHeaderComponent` (`shared/components/section-header.component.ts`):** Reusable centered header accepting `eyebrow`, `title`, and `subtitle` inputs (`input<string>()`).
* **`LucideAngularModule` Icons:** Centralized icon registration/imports for Xpenstrack (e.g., `LayoutDashboard`, `Receipt`, `Wallet`, `Tags`, `Settings`, `LogOut`, `Plus`, `Search`, `Pencil`, `Archive`, `Trash2`, `Eye`, `EyeOff`, `Sun`, `Moon`).

## 6. Route Guards
* **`GuestGuard`:** Prevents already-authenticated users from viewing `/auth/login` or `/auth/register`, redirecting them to `/dashboard`.
* **`AuthGuard`:** Protects all application routes. Checks `AuthState` for a valid access token; if missing/expired, attempts a single silent refresh before redirecting to `/auth/login` with the original return URL preserved.

## 7. HTTP Interceptors
* **`AuthInterceptor`:** Clones outgoing API requests and attaches `Authorization: Bearer <jwt>`, skipping public auth/refresh endpoints.
* **`RefreshInterceptor`:** Intercepts `401 Unauthorized` responses on expired access tokens, queues concurrent in-flight requests while a single `/auth/refresh` call executes, replays queued requests with the new token, or clears state and redirects to login on failure.
* **`ErrorInterceptor`:** Normalizes API error envelopes (`code`, `message`, `correlation_id`), maps `403`, `404`, `422`, `429`, and `500` responses to user-safe toast or inline form feedback, and records non-sensitive client diagnostics.

---

---

## 7. Wireframes & Mock-Ups 

Public entry point with a clean top navbar, hero preview, core feature grid, 3-step how-it-works strip, FAQ, and footer.
```text
+-------------------------------------------------------------------+
| [ $ ] Xpenstrack     Features   How it Works   FAQ   (o) [Log In] |
|                                                      [Get Started]|
+-------------------------------------------------------------------+
|                                                                   |
|                    Track every rupee, effortlessly.               |
|        Simple budgets, clear category insights, and fast          |
|        expense logging — built for everyday clarity.              |
|                                                                   |
|           [  Start Tracking Free  ]   [  See Features  ]          |
|                                                                   |
|          +---------------------------------------------+          |
|          |   [ Dashboard Preview Mockup / Screenshot ] |          |
|          +---------------------------------------------+          |
|                                                                   |
|  ---------------------------------------------------------------  |
|  Why Xpenstrack?                                                  |
|  +------------------+  +------------------+  +------------------+ |
|  | [Icon] Fast Log  |  | [Icon] Budgets   |  | [Icon] Insights  | |
|  | Log in seconds   |  | Threshold alerts |  | Category charts  | |
|  +------------------+  +------------------+  +------------------+ |
|                                                                   |
|  How it Works:   1. Create Account  ->  2. Log Expenses  ->  3. Track |
|  ---------------------------------------------------------------  |
|  Xpenstrack    Product | Security | Support        © 2026         |
+-------------------------------------------------------------------+
```

### 7.1 Auth Screen (Sign In / Create Account)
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

### 7.2 Dashboard Overview Screen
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

### 7.3 Expenses Ledger Screen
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

### 7.4 Add / Edit Expense Modal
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

### 7.5 Budgets Screen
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

### 7.6 Categories Screen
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
|  Icon (Lucide)                  Color Tag             |
|  [ tv  Choose Icon        v ]   (■) (■) (■) (■) (■)   |
|                                                       |
|                     [ Cancel ]   [  Save Category  ]  |
+-------------------------------------------------------+
```

### 7.7 Settings Screen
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

## 8. Implementation Phases (Core App)
1. **Foundation & Tooling:** Scaffold Angular v21 zoneless workspace with SCSS, install `bootstrap@6.0.0-alpha.2` + `lucide-angular`, configure `oklch()` / `light-dark()` tokens, `@layer` Sass modules, and `withInMemoryScrolling`.
2. **Shared Primitives & Guards:** Implement `ThemeService`, `BsDropdownDirective`, `BsDrawerDirective`, `SectionHeaderComponent`, centralized Lucide icon imports, `GuestGuard`/`AuthGuard`, and `AuthInterceptor` + `RefreshInterceptor` + `ErrorInterceptor`.
3. **Auth & Session:** Build Sign In / Register views and `AuthState` hydration/logout flows.
4. **Catalog & Preferences:** Build Categories (tabs, search, archive/restore modal) and Settings (currency, timezone, budget cycle, password change).
5. **Core Tracking:** Build Expenses Ledger (filters, sorting, server pagination), Add/Edit Expense modal, and Budgets management view.
6. **Analytics & QA:** Build Dashboard KPIs, category chart, budget health indicators, empty/loading/error states, accessibility checks, and Bootstrap 6 prefix-utility audit (`md:col-6`, `lg:d-flex`, `sm:row-cols-2`).

---

## 9. Accessibility & Performance Checklist
* Ensure keyboard navigation, focus trapping inside modals/drawers, and clear `aria-label` attributes on icon-only Lucide buttons.
* Lock skeleton loader dimensions to final rendered heights to eliminate Cumulative Layout Shift (CLS).
* Respect `prefers-reduced-motion` for shimmer animations and smooth scrolling.

---

# 10. Color schemes

| Token / Role | Value | Usage Guidelines |
| :--- | :--- | :--- |
| **Accent Color** | `#D4FF3A` | Home page — primary buttons, interactive fields, highlights |
| **Primary Color** | `#001BFD` | Home page — background color, brand anchors |
| **Secondary Color** | `#F6F1E7` | Supporting surfaces, cards, warm contrast panels |
| **Background Color** | `#F8FAFC` | Application shell and light workspace canvas |
| **Text & Heading Color** | `#18181C` | Primary body text and headings across light surfaces |
| **Heading Font** | `Inter Tight` (weight `700`) | **Strict \*** — all headings (`h1`–`h6`, KPI values, card titles) |
| **Body Text Font** | `Geist` | **Strict \*** — all body copy, labels, tables, inputs, and buttons |
---

## 11. Reference Appendix: Attached SaaS Landing Page Plan

> Included below as a reference template for Angular v21 + Bootstrap 6 (`bootstrap@6.0.0-alpha.2`) + Lucide icons (`lucide-angular`) landing page architecture, section composition, and tooling setup.

# Implementation Plan: Xpenstrack SaaS Landing Page (Angular v21 + Bootstrap 6)

## 1. Architecture & Tech Stack Overview
- **Framework:** Angular v21+ (Standalone components, Zoneless change detection, Signals, `OnPush` default, `@let` template syntax, and control flow `@for` / `@if`)
- **UI & Styling:** Bootstrap 6 (`bootstrap@6.0.0-alpha.2`)
- **Icons:** Lucide Icons (`lucide-angular`)
- **CSS Preprocessor:** SCSS (Bootstrap 6 Sass modules `@use` / `@forward`, token maps, CSS cascade `@layer`, `oklch()` color tokens, `light-dark()`)
- **JS Interactivity:** Native Bootstrap 6 ESM TypeScript modules (`Dropdown`, `Drawer`/Offcanvas, `Collapse`/Accordion) initialized safely via `afterNextRender()` and cleaned up via `DestroyRef`
- **Routing:** Multi-route + fragment scrolling (`withInMemoryScrolling({ anchorScrolling: 'enabled' })`) to support both section anchor links (`#features`) and dedicated pages (`/pricing`, `/blog`, `/login`, `/signup`)

---

## 2. Page Section Breakdown (Analyzed from Xpenstrack SaaS Demo)
The reference page consists of **10 distinct vertical sections** from top to bottom:

1. **Announcement Top Bar**
   - Single-line banner (`"NEW Astro v7 is now available! »"`) with subtle badge styling and link action.
2. **Main Sticky Navbar (`HeaderComponent`)**
   - Brand logo (`Xpenstrack`).
   - Multi-level dropdown navigation menus (`Homes`, `Pages`, `Landing`, `Blog`, `Widgets`).
   - Dark/Light mode toggle button + `Login` and `Sign Up` CTAs.
   - Mobile responsive drawer/collapse toggle (`Toggle Menu`).
3. **Hero Section (`HeroSectionComponent`)**
   - Eyebrow badge (`SaaS Web Demo`), H1 headline, subtitle copy, dual CTA buttons (`Get Started` primary, `Learn more` secondary), and a prominent 1:1 square hero showcase image.
4. **Features Grid (`FeaturesSectionComponent`)**
   - Section header (`Why choose Xpenstrack?` + subtitle).
   - 2-column × 3-row (6-item) Lucide icon + title + description grid covering tech stack integration, versatile design, portfolio customization, landing/blog optimization, fast load times, and SEO structure.
5. **Alternating Use Cases Showcase (`UseCasesSectionComponent`)**
   - Section header (`Use cases` + intro text).
   - 4 alternating 2-column rows (text + checklist benefits on one side, square showcase image on the other):
     1. *Startup success stories* (Image Right)
     2. *SaaS showcase* (Image Left)
     3. *Creative portfolios* (Image Right)
     4. *Small business growth* (Image Left)
6. **Pricing Tiers (`PricingSectionComponent`)**
   - Section header (`Flexible pricing plans`).
   - 3-column pricing card grid (`Free` $0/mo, `Pro` $15/mo highlighted with a `POPULAR` badge, `Enterprise` $45/mo) with feature lists and action buttons.
7. **Frequently Asked Questions (`FaqSectionComponent`)**
   - Section header (`Frequently Asked Questions`).
   - 2-column or single-column interactive Q&A grid/accordion covering compatibility, licensing, required coding level, and customer support.
8. **Contact & Support Channels (`ContactSectionComponent`)**
   - Header (`Reach out to us`), primary `Contact us` CTA button, and a 3-column horizontal contact card strip (`Email us`, `Call us`, `Follow us`).
9. **Latest Blog Posts (`BlogPreviewSectionComponent`)**
   - Header (`Stay informed with Xpenstrack's blog`) + `View all posts »` link + intro description.
   - 4-column card grid featuring 16:9 thumbnail images, article titles, and short excerpts.
10. **Multi-Column Site Footer (`FooterComponent`)**
    - Brand column (`Xpenstrack` + `Terms · Privacy Policy`) + 4 link columns (`Product`, `Platform`, `Support`, `Company`).
    - Bottom bar with social media icon links and attribution (`Made by Arthelokyo · All rights reserved • Distributed by ThemeWagon`).

---

## 3. Phase 1: Project Initialization & Tooling Setup
- [ ] **Scaffold Angular v21 Workspace**
  - Run `ng new Xpenstrack --style=scss --routing=true --zoneless`.
  - Enable strict TypeScript compiler checks in `tsconfig.json`.
- [ ] **Install Bootstrap 6 Alpha 2 & Lucide Icons**
  ```bash
  npm install bootstrap@6.0.0-alpha.2 lucide-angular
  ```
- [ ] **Configure Sass Modules & Cascade Layers (`src/styles.scss`)**
  - Load Bootstrap 6 via `@use 'bootstrap/scss/bootstrap' with (...)`.
  - Define `oklch()` primary brand tokens (indigo/blue SaaS palette) and `light-dark()` surfaces.
  - Configure Angular router in `app.config.ts`:
    ```ts
    provideRouter(
      routes,
      withInMemoryScrolling({ anchorScrolling: 'enabled', scrollPositionRestoration: 'enabled' })
    )
    ```

---

## 4. Phase 2: Shared UI Primitives & Bootstrap 6 Wrappers
Create reusable building blocks in `src/app/shared/`:
- [ ] **`ThemeService` (`shared/services/theme.service.ts`)**
  - Signal-based theme state (`'light' | 'dark' | 'auto'`) updating `<html data-bs-theme="...">` and CSS `color-scheme`.
- [ ] **`BsDropdownDirective` (`shared/directives/bs-dropdown.directive.ts`)**
  - Wraps Bootstrap 6 ESM `Dropdown` (Floating UI powered) inside `afterNextRender()` and calls `.dispose()` in `DestroyRef.onDestroy()`.
- [ ] **`BsDrawerDirective` (`shared/directives/bs-drawer.directive.ts`)**
  - Wraps Bootstrap 6 `Drawer` / Offcanvas for the mobile navigation menu.
- [ ] **`SectionHeaderComponent` (`shared/components/section-header.component.ts`)**
  - Reusable centered header accepting `eyebrow`, `title`, and `subtitle` inputs (`input<string>()`).

---

## 5. Phase 3: Step-by-Step Section Implementation (Angular v21 Components)

### Step 1: Shell Layout (Sections 1, 2 & 10)
- [ ] **`AnnouncementBarComponent` (`layout/announcement-bar.component.ts`)**
  - Dismissible or static top strip using Bootstrap 6 flex utilities (`d-flex justify-content-center align-items-center py-2 px-3 bg-body-tertiary border-bottom`).
- [ ] **`NavbarComponent` (`layout/navbar.component.ts`)**
  - Store navigation tree (`Homes`, `Pages`, `Landing`, `Blog`, `Widgets`) in a typed Signal/constant config.
  - Render desktop dropdowns with `bsDropdown` and mobile menu via Bootstrap 6 `Drawer`.
  - Wire theme switcher button to `ThemeService` and add `Login` / `Sign Up` buttons.
- [ ] **`FooterComponent` (`layout/footer.component.ts`)**
  - Use Bootstrap 6 prefix-based responsive grid (`row g-4`, `col-12 lg:col-4` for brand info, `col-6 md:col-3 lg:col-2` for `Product`, `Platform`, `Support`, and `Company` columns).

### Step 2: Above-the-Fold & Value Proposition (Sections 3 & 4)
- [ ] **`HeroSectionComponent` (`features/home/sections/hero-section.component.ts`)**
  - Use `container py-5 text-center` with constrained reading width (`mx-auto`, `max-width: 48rem`).
  - Render eyebrow pill (`SaaS Web Demo`), display heading, dual CTAs (`btn btn-primary btn-lg`, `btn btn-outline-secondary btn-lg`), and `NgOptimizedImage` (`priority`) for the 600×600 hero visual.
- [ ] **`FeaturesSectionComponent` (`features/home/sections/features-section.component.ts`)**
  - Bind `#features` anchor ID for navbar smooth scrolling.
  - Loop over 6 feature items using `@for (item of features(); track item.title)` inside a `row row-cols-1 md:row-cols-2 g-4` grid with Lucide icon badges.

### Step 3: Alternating Use Cases & Pricing (Sections 5 & 6)
- [ ] **`UseCasesSectionComponent` (`features/home/sections/use-cases-section.component.ts`)**
  - Iterate over the 4 use-case blocks (`Startup`, `SaaS`, `Creative portfolios`, `Small business`).
  - Alternate column order dynamically on desktop via `@if ($odd)` applying `lg:order-2` to the text column and `lg:order-1` to the 500×500 image column.
  - Render benefit bullet lists with Lucide checkmark icons.
- [ ] **`PricingSectionComponent` (`features/home/sections/pricing-section.component.ts`)**
  - Render 3 equal-height cards (`row row-cols-1 md:row-cols-3 g-4 align-items-stretch`).
  - Highlight the `Pro` tier (`$15 / Month`) with `border-primary shadow` and an absolute-positioned `Popular` badge.

### Step 4: FAQ, Contact & Blog Grid (Sections 7, 8 & 9)
- [ ] **`FaqSectionComponent` (`features/home/sections/faq-section.component.ts`)**
  - Implement using either a clean 2-column Q&A card grid (`row-cols-1 md:row-cols-2 g-4`) or Bootstrap 6 Accordion (`Collapse` ESM module) for interactive expand/collapse.
- [ ] **`ContactSectionComponent` (`features/home/sections/contact-section.component.ts`)**
  - Render CTA banner + 3-column contact method cards (`Email us`, `Call us`, `Follow us`) using `row-cols-1 md:row-cols-3 g-4`.
- [ ] **`BlogPreviewSectionComponent` (`features/home/sections/blog-preview-section.component.ts`)**
  - Header flex row (`justify-content-between align-items-end`) with `View all posts »` router link.
  - 4-column card grid (`row-cols-1 sm:row-cols-2 lg:row-cols-4 g-4`) with 16:9 aspect-ratio (`ratio ratio-16x9`) images, titles, and excerpts.

### Step 5: Assemble Home Landing Page (`SaasHomePageComponent`)
- [ ] Compose all 7 main content sections sequentially inside `SaasHomePageComponent` (`features/home/saas-home-page.component.ts`) wrapped by `ShellComponent` (Announcement Bar + Navbar + `<router-outlet />` + Footer).

---

## 6. Phase 4: Image Optimization, Accessibility & QA
- [ ] **Optimize Images:** Replace external image links with local assets or configure `NgOptimizedImage` preconnect/loaders with explicit `width` and `height` attributes (`600x600`, `500x500`, `900x506`) to prevent Cumulative Layout Shift (CLS).
- [ ] **Verify Bootstrap 6 Responsive Syntax:** Audit all templates to ensure v6 prefix utilities (`md:col-6`, `lg:d-flex`, `sm:row-cols-2`) are used consistently instead of v5 infix classes.