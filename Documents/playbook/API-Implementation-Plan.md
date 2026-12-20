# Xpenstrack — API Implementation Plan (No Code)

## 1. Scope & API Architecture

The Xpenstrack backend is a **PHP REST API** that enforces authentication, rate limiting, CORS, request validation, and user-scoped authorization before delegating all data reads, writes, and aggregations to **MySQL stored procedures** via a PDO gateway. Supporting services (external cron workers, object storage queues) are excluded from this architecture.

### 1.1 API Architecture Diagram

```mermaid
flowchart TB
    subgraph Client["Xpenstrack Angular SPA"]
        Int["HTTP Interceptors<br/>(Bearer JWT, Refresh Queue, Error Map)"]
    end

    subgraph API["Xpenstrack PHP REST API"]
        Router["Front Controller / Router"]
        CORS["CORS & Security Headers"]
        RL["Rate Limiter Middleware"]
        JWT["JWT Auth & Claims Verifier<br/>(sub = user sec_id, role, exp, jti)"]
        Val["Request Validation / DTOs<br/>(UUID sec_id checks)"]
        Ctrl["Controllers<br/>(Auth, Expenses, Categories, Budgets, Reports, User)"]
        GW["Stored Procedure Gateway<br/>(PDO Prepared CALLs)"]
        Router --> CORS --> RL --> JWT --> Val --> Ctrl --> GW
    end

    subgraph DB["MySQL 8.x"]
        SP["Stored Procedures (sp_*)"]
        Views["Reporting Views (v_*)"]
        Trig["Triggers (trg_*)"]
        Tables[("Tables & Audit Logs")]
        SP --> Views
        SP --> Trig
        Trig --> Tables
        SP --> Tables
    end

    Int -->|"HTTPS / JSON + Bearer JWT"| Router
    GW -->|"CALL sp_*(:user_id, :sec_id, ...)"| SP
```

## 2. JWT Authentication & Session Lifecycle

* **Access Token (JWT):** Short-lived (e.g., 15 minutes), signed with `HS256` or `RS256`, containing `sub` (`user.sec_id`), `role`, `iat`, `exp`, and `jti`. Sequential internal `id` values are never exposed in tokens or JSON payloads.
* **Refresh Token:** Longer-lived, rotated on every refresh, stored as a SHA-256 hash in `refresh_tokens` (and preferably transported via an `HttpOnly; Secure; SameSite` cookie to reduce XSS exposure).
* **Token Rotation & Reuse Detection:** Presenting an already-revoked refresh token invalidates the session family and forces re-authentication.
* **User Scoping (IDOR Prevention):** Controllers extract `sub` from the verified JWT, resolve it to the internal `user_id` within the API/SP layer, and pass `p_user_id` to stored procedures. Client-supplied `user_id` or `user_sec_id` fields in query strings or bodies are rejected or ignored.
* **Logout Controls:** Single-session logout revokes the current refresh token; "Log Out All" calls `sp_user_revoke_sessions` to revoke all active refresh tokens for the user.

## 3. REST Endpoint Map & Stored Procedure Contracts

All endpoints use versioned prefix `/api/v1`, standardize on **`sec_id`** (UUID string) in URL path parameters and JSON request/response bodies, and return a standardized JSON envelope (`data`, `meta`, `error`, `correlation_id`).

### 3.1 Auth Endpoints
* `POST /api/v1/auth/register` — Validates registration DTO, hashes password in PHP, calls `sp_user_register`.
* `POST /api/v1/auth/login` — Calls `sp_user_auth_lookup`, verifies password hash in PHP, issues JWT access token (`sub = sec_id`) + rotated refresh token.
* `POST /api/v1/auth/refresh` — Validates & rotates refresh token, issues a new JWT access token.
* `POST /api/v1/auth/logout` — Revokes the active refresh token.
* `POST /api/v1/auth/logout-all` — Calls `sp_user_revoke_sessions`.

### 3.2 Expenses Endpoints
* `GET /api/v1/expenses` — Supports `search`, `category_sec_id`, `payment_method`, `date_from`, `date_to`, `sort`, `page`, `per_page` → `sp_expenses_list`.
* `POST /api/v1/expenses` — Validates amount, date, `category_sec_id`, payment method → `sp_expense_create`.
* `GET /api/v1/expenses/{sec_id}` — Fetches single user-owned expense → `sp_expense_get`.
* `PUT /api/v1/expenses/{sec_id}` — Updates user-owned expense → `sp_expense_update`.
* `DELETE /api/v1/expenses/{sec_id}` — Soft-deletes user-owned expense → `sp_expense_soft_delete`.

### 3.3 Categories Endpoints
* `GET /api/v1/categories` — Lists active or archived categories by `type` → `sp_categories_list`.
* `POST /api/v1/categories` — Creates custom category → `sp_category_create`.
* `PUT /api/v1/categories/{sec_id}` — Updates category metadata → `sp_category_update`.
* `POST /api/v1/categories/{sec_id}/archive` — Archives or restores a custom category → `sp_category_set_archived`.

### 3.4 Budgets & Reporting Endpoints
* `GET /api/v1/budgets` — Lists budgets with current spend & threshold flags → `sp_budgets_status`.
* `POST /api/v1/budgets` — Creates or updates overall/category budget (`category_sec_id` optional) → `sp_budget_upsert`.
* `DELETE /api/v1/budgets/{sec_id}` — Removes user-owned budget → `sp_budget_delete`.
* `GET /api/v1/dashboard/summary` — Period KPIs, alerts, recent transactions → `sp_dashboard_summary`.
* `GET /api/v1/reports/category-breakdown` — Aggregated spend by category → `sp_report_category_breakdown`.

### 3.5 User & Settings Endpoints
* `GET /api/v1/user/profile` — Reads profile & preferences (returns `sec_id`) → `sp_user_get_profile`.
* `PUT /api/v1/user/profile` — Updates name, currency, timezone, budget cycle day → `sp_user_update_profile`.
* `PUT /api/v1/user/password` — Verifies current password, updates hash → `sp_user_change_password`.

## 4. Gateway, Validation & Error Mapping

* **UUID Validation:** Validate all `{sec_id}` path parameters and `*_sec_id` body/query fields against UUID format in DTO validation before invoking stored procedures.
* **PDO Gateway Rules:** Use prepared `CALL` statements, disable emulated prepares where appropriate for strict typing, bind parameters explicitly, and clear multi-result sets between calls.
* **SQLSTATE to HTTP Mapping:**
  * Validation / domain errors (`45000` / business codes) → `400` or `422`
  * Missing or non-owned resource → `404`
  * Duplicate email / conflict → `409`
  * Auth / expired / revoked token → `401`
  * Insufficient role/scope → `403`
  * Rate limit exceeded → `429`
  * Unexpected DB/driver faults → `500` (log details with `correlation_id`, return generic message).

## 5. Implementation Phases

1. **Core Bootstrap:** Router, CORS allowlist, security headers, rate-limiter middleware, environment config, and JSON error envelope.
2. **Auth & JWT Layer:** Password hashing policy, JWT issuer/verifier (`sub = sec_id`), refresh-token rotation/revocation, and auth controllers.
3. **SP Gateway:** Parameterized `CALL` executor, result-set cleanup, and SQLSTATE-to-HTTP mapper.
4. **Domain Controllers:** Expenses, Categories, Budgets, Reports, and User Settings endpoints with `sec_id` path parameters and DTO validation.
5. **Verification:** Auth/refresh race-condition checks, IDOR boundary tests (including invalid/foreign `sec_id`), pagination/filter tests, and OpenAPI/Postman contract docs.