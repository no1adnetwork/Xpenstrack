# Xpenstrack — DB Implementation Plan (No Code)

## 1. Scope & Database Design Principles

The **Xpenstrack** database runs on **MySQL 8.x** and acts as the authoritative layer for data integrity, user isolation, auditability, and aggregations. Every read, write, filter, and rollup invoked by the PHP REST API executes through **stored procedures**, backed by **views** for reusable query composition and **triggers** for validation and immutable audit logging.

* **Core Principles:**
  * Strict normalization with foreign key enforcement and UTC timestamps.
  * Public-facing surrogate identifier `sec_id` (`VARCHAR(255) DEFAULT (UUID()) UNIQUE KEY`) on domain tables (`users`, `categories`, `expenses`, `budgets`) so external APIs never expose sequential internal primary keys (`id`). Excluded from internal security/logging tables (`refresh_tokens`, `audit_logs`).
  * Soft-deletes for financial records (`expenses.is_deleted`) and archiving for categories (`categories.is_archived`) so historical reports stay accurate.
  * Mandatory `p_user_id` scoping on every user-facing stored procedure to prevent cross-user data leaks (IDOR).
  * Least-privilege API database account granted `EXECUTE` on stored procedures only—no direct table `SELECT/INSERT/UPDATE/DELETE` access.

## 2. Entity-Relationship (ER) Diagram

```mermaid
erDiagram
    USERS ||--o{ CATEGORIES : owns
    USERS ||--o{ EXPENSES : records
    USERS ||--o{ BUDGETS : sets
    USERS ||--o{ REFRESH_TOKENS : holds
    USERS ||--o{ AUDIT_LOGS : triggers

    CATEGORIES ||--o{ EXPENSES : classifies
    CATEGORIES ||--o{ BUDGETS : scopes

    USERS {
        bigint id PK
        varchar sec_id UK "VARCHAR(255) DEFAULT (UUID())"
        varchar email UK
        varchar password_hash
        varchar full_name
        char currency_code
        varchar timezone
        tinyint budget_cycle_day
        varchar role
        boolean is_active
        timestamp created_at
        timestamp updated_at
    }

    CATEGORIES {
        bigint id PK
        varchar sec_id UK "VARCHAR(255) DEFAULT (UUID())"
        bigint user_id FK
        varchar name
        varchar type "expense | income"
        varchar icon
        varchar color_hex
        boolean is_default
        boolean is_archived
        timestamp created_at
    }

    EXPENSES {
        bigint id PK
        varchar sec_id UK "VARCHAR(255) DEFAULT (UUID())"
        bigint user_id FK
        bigint category_id FK
        decimal amount "12,2"
        char currency_code
        date expense_date
        varchar payment_method "cash | card | upi | bank"
        varchar merchant
        varchar description
        boolean is_deleted
        timestamp created_at
        timestamp updated_at
    }

    BUDGETS {
        bigint id PK
        varchar sec_id UK "VARCHAR(255) DEFAULT (UUID())"
        bigint user_id FK
        bigint category_id FK "nullable for overall"
        decimal limit_amount "12,2"
        varchar period_type "monthly | weekly | yearly"
        date start_date
        date end_date
        int alert_threshold_pct
        timestamp created_at
        timestamp updated_at
    }

    REFRESH_TOKENS {
        bigint id PK
        bigint user_id FK
        varchar token_hash UK
        timestamp expires_at
        timestamp revoked_at "nullable"
        timestamp created_at
    }

    AUDIT_LOGS {
        bigint id PK
        bigint user_id FK
        varchar entity_type
        bigint entity_id
        varchar action
        json old_values "nullable"
        json new_values "nullable"
        timestamp created_at
    }
```

## 3. Indexing & Constraint Strategy

* **`users`:** Unique index on `email`; unique index on `sec_id` (`VARCHAR(255) DEFAULT (UUID())`); default `currency_code = 'INR'`, `timezone = 'Asia/Kolkata'`, `budget_cycle_day = 1`.
* **`categories`:** Unique index on `sec_id` (`VARCHAR(255) DEFAULT (UUID())`); unique composite constraint on `(user_id, type, name)` so a user cannot create duplicate category names within the same type; index on `(user_id, is_archived, type)`.
* **`expenses`:**
  * Unique index on `sec_id` (`VARCHAR(255) DEFAULT (UUID())`).
  * Composite index `(user_id, is_deleted, expense_date)` for fast dashboard summaries and paginated ledgers.
  * Composite index `(user_id, category_id, expense_date)` for category breakdowns and budget spend checks.
  * Composite index `(user_id, payment_method, expense_date)` for payment-mode filters.
* **`budgets`:** Unique index on `sec_id` (`VARCHAR(255) DEFAULT (UUID())`); index on `(user_id, period_type, start_date, end_date)` and nullable `category_id` (where `NULL` represents the user's overall budget for that period).
* **`refresh_tokens`:** No `sec_id` column. Unique index on `token_hash`; index on `(user_id, revoked_at, expires_at)` for fast session checks and logout-all revocations.
* **`audit_logs`:** No `sec_id` column. Index on `(user_id, entity_type, entity_id, created_at)` for chronological change tracing.

## 4. Stored Procedures Contract (No Code)

All procedures accept `p_user_id` as the first parameter (except registration and email-based auth lookup), wrap multi-row writes in explicit transactions with rollback handlers, and emit structured `SIGNAL SQLSTATE '45000'` messages for business-rule violations. External API endpoints pass and receive `sec_id` (never sequential internal `id`); procedures resolve `sec_id` to internal `id` scoped to `p_user_id`.

### 4.1 Auth & User Procedures

| Procedure | Purpose | Key Inputs | Outputs / Behavior |
| :--- | :--- | :--- | :--- |
| `sp_user_register` | Create user & seed default categories | email, password_hash, full_name, currency, timezone | Fails with conflict on duplicate email; returns new `user_id` and `sec_id` |
| `sp_user_auth_lookup` | Fetch credentials for login verification | email | Returns `id`, `sec_id`, `password_hash`, `role`, `is_active` |
| `sp_user_get_profile` | Load user profile & preferences | `p_user_id` | Returns safe profile fields including `sec_id` (never `password_hash`) |
| `sp_user_update_profile` | Update name, currency, timezone, budget cycle | `p_user_id`, full_name, currency, timezone, cycle_day | Validates allowed ranges; returns updated profile |
| `sp_user_change_password` | Replace password hash & revoke sessions | `p_user_id`, new_password_hash | Updates hash and revokes existing refresh tokens |
| `sp_user_revoke_sessions` | Revoke all active refresh tokens | `p_user_id` | Marks all non-revoked tokens as revoked |

### 4.2 Expense Procedures

| Procedure | Purpose | Key Inputs | Outputs / Behavior |
| :--- | :--- | :--- | :--- |
| `sp_expense_create` | Insert a new expense entry | `p_user_id`, `category_sec_id`, amount, currency, date, payment, merchant, note | Validates ownership & active category; returns created row with `sec_id` |
| `sp_expense_get` | Fetch a single active expense | `p_user_id`, `expense_sec_id` | Returns row only if owned and not soft-deleted |
| `sp_expense_update` | Update mutable fields of an expense | `p_user_id`, `expense_sec_id`, mutable fields | Enforces ownership; triggers audit log snapshot |
| `sp_expense_soft_delete` | Soft-delete an expense | `p_user_id`, `expense_sec_id` | Sets `is_deleted = 1`; preserves historical integrity |
| `sp_expenses_list` | Filtered, sorted, paginated ledger | `p_user_id`, search, `category_sec_id`, payment, date_from/to, sort, page, per_page | Returns paged rows (including `sec_id`) plus total count metadata |

### 4.3 Category Procedures

| Procedure | Purpose | Key Inputs | Outputs / Behavior |
| :--- | :--- | :--- | :--- |
| `sp_categories_list` | List user categories with usage counts | `p_user_id`, type (optional), is_archived | Joins expense counts for UI cards and exposes `sec_id` |
| `sp_category_create` | Create a custom category | `p_user_id`, name, type, icon, color_hex | Rejects duplicates for the same user/type; returns `sec_id` |
| `sp_category_update` | Update category name/icon/color | `p_user_id`, `category_sec_id`, fields | Respects default-category lock trigger |
| `sp_category_set_archived` | Archive or restore a custom category | `p_user_id`, `category_sec_id`, is_archived | Blocks archiving system default categories |

### 4.4 Budgets & Reporting Procedures

| Procedure | Purpose | Key Inputs | Outputs / Behavior |
| :--- | :--- | :--- | :--- |
| `sp_budget_upsert` | Create or update overall/category budget | `p_user_id`, `category_sec_id` (nullable), limit_amount, period_type, start/end dates, alert_pct | Enforces `limit_amount > 0` and valid date window; returns `sec_id` |
| `sp_budget_delete` | Delete a user-owned budget rule | `p_user_id`, `budget_sec_id` | Deletes only matching `p_user_id` row |
| `sp_budgets_status` | Return budgets with live spend & alert flags | `p_user_id`, reference_date | Uses `v_monthly_category_spend` to compute % used and threshold status |
| `sp_dashboard_summary` | KPI totals, period delta, budget health, recent 5 | `p_user_id`, period_start, period_end | Returns multi-result set or structured summary using `sec_id` |
| `sp_report_category_breakdown` | Spend totals & % share per category | `p_user_id`, date_from, date_to | Uses `v_active_expenses` for consistent rollups |

## 5. Views (Read Composition)

* **`v_active_expenses`:** Filters `expenses.is_deleted = 0` and joins `categories` to expose `sec_id`, `category_sec_id`, `category_name`, `category_type`, `icon`, and `color_hex` consistently across list and report procedures.
* **`v_monthly_category_spend`:** Aggregates `user_id`, year-month bucket, and `category_id` over `v_active_expenses` to keep budget progress and dashboard rollup logic concise and reusable.

## 6. Triggers (Integrity & Audit)

* **`trg_expenses_before_insert_validate`:** Rejects non-positive amounts (`amount <= 0`), verifies the referenced `category_id` belongs to the same `user_id`, and ensures the category is not archived on new entries.
* **`trg_expenses_after_insert_audit`:** Writes a `create` record into `audit_logs` with `new_values` JSON snapshot.
* **`trg_expenses_after_update_audit`:** Writes an `update` (or `delete` when `is_deleted` transitions from `0` to `1`) record into `audit_logs` capturing `old_values` and `new_values`.
* **`trg_categories_before_update_lock_default`:** Prevents changing `type` or archiving system default categories (`is_default = 1`) so baseline reporting remains stable.

## 7. Security & Migration Rollout Order

1. **Schema & Constraints:** Create tables, primary/foreign keys, `sec_id` (`VARCHAR(255) DEFAULT (UUID()) UNIQUE KEY`) on `users`, `categories`, `expenses`, and `budgets` (excluded from `refresh_tokens` and `audit_logs`), unique rules, and composite indexes.
2. **Views:** Deploy `v_active_expenses` and `v_monthly_category_spend`.
3. **Triggers:** Deploy validation and audit triggers.
4. **Stored Procedures:** Deploy auth/user, category, expense, budget, and reporting procedures.
5. **Least-Privilege Roles:** Create the PHP API database user with `EXECUTE`-only privileges on the Xpenstrack schema procedures (revoking direct table writes).
6. **Verification:** Test `sec_id` uniqueness and UUID generation, ownership isolation, rollback behavior on mid-transaction errors, soft-delete exclusion in views, trigger audit snapshots, and query plans on high-volume mock data.