# GroundLayer — Independent AI Evaluation & QA

Production-oriented marketing website for GroundLayer. Includes an interactive **illustrative** agent-evaluation demo, services, methodology, a fixed-scope $750 pilot and a rate-limited, SMTP-backed inquiry form.

## Technology
React 19 · TypeScript · Vite · CSS · Express 5 · Zod · Nodemailer.

## Run locally

```bash
npm install
npm run dev
```

For full-stack mode, run `npm run build && npm start` (or run `npm start` alongside the Vite dev server). `npm run build` outputs `dist` and `npm start` serves the built frontend and API on `PORT` (default `3000`).

## Hostinger deployment

1. In Hostinger **Deploy your web app**, choose **Import your Git repository** and select `TechsprintCA/groundlayer-ai` (`main`).
2. Choose Node.js; build command: `npm install && npm run build`, start command: `npm start`. Use Node 20+.
3. Configure environment variables from `.env.example` in Hostinger's secure dashboard. **Don't store passwords in Git.**
4. Set `PUBLIC_ORIGIN` to the *exact* live origin (`https://cristmascription.com` for the current temporary business domain).
5. Deploy, verify `/api/health`, then test a real inquiry after configuring SMTP.
6. Confirm SSL, DNS and whether the previous WordPress website needs restoration to its original domain. The Hostinger onboarding screen indicated it was moved to a temporary hostingersite.com address.

## Contact form
The backend sends inquiry emails only when all SMTP settings are configured. It intentionally responds with `503` when not configured rather than pretending to accept inquiries. Input is validated, rate-limited, payload-size limited and uses plain-text email to avoid HTML injection. Ensure real mailbox deliverability and SPF/DKIM/DMARC are configured on the sending domain. Never send confidential customer data through the public form.

## Demo and claims
The interactive evaluation uses **synthetic example cases** and deterministic rules. It does not connect to or test a live AI model. All metrics are labeled as illustrative. Replace examples with authorized, independently verified pilot case studies before making performance claims. Do not claim certifications or SLAs that have not been independently verified.

## Scope
This is a client-acquisition website, not yet a multi-tenant annotation platform, authenticated client dashboard or payments system. A production evaluation platform requires scoped customer access, isolation, audit trails and a separate security review.

## Expanded evaluation services (December 2026)

- **Evaluation & benchmarking:** interactive examples of grounding, agent tool-use, code correctness and safety/robustness scoring dimensions. The examples are explicitly illustrative and are not live benchmark results.
- **Continuous AI QA:** proposed regression-testing engagement with baseline rubrics, release checks, human adjudication and quality reports.
- **Expert talent network:** applicant interest form for technical evaluation specialists (coding, LLM/agents, STEM and RAG). This is *not* an active paid-job listing. No salary, placements or open client projects are promised.

### Applicant form operation
The form submits `POST /api/experts/apply` and sends a plain-text application to the configured `CONTACT_TO` mailbox. It uses Zod validation, a hidden honeypot, a required contact-consent checkbox, and a separate 3-per-15-minute rate limit. The service does **not** store applicant records in a database or expose them in a public listing.

**Before accepting real applicant data:** configure SMTP correctly; publish an appropriate privacy notice with contact, processing purpose, retention period, and deletion-request process; protect access to the receiving mailbox; and confirm applicable regional privacy requirements. Do not advertise active paid opportunities until they exist. A more capable reviewer dashboard requires authenticated storage, role controls and a separate security assessment.

### Deployment verification
After Hostinger deploys `main`, visit `/api/health`, check the Benchmarking / Continuous QA / Experts sections, and send a test application and contact inquiry using non-sensitive data. A successful commit alone does not confirm that the live website has been updated.


## Phase 1 & Phase 2 — Expert accounts and admin review

**New URLs**
- `/account/register` — create expert profile, email + password, consent
- `/account/verify?token=...` — verify email from an expiring, one-use link
- `/account/login` — authenticated login
- `/account/dashboard` — update profile and view review status
- `/account/forgot` and `/account/reset?token=...` — password reset
- `/admin` — list and review the newest 200 applications; only for the verified `ADMIN_EMAIL` account

**Data layer:** PostgreSQL via `pg`. The app automatically initializes `talent_users`, `talent_applications`, `talent_tokens`, and `talent_sessions` on startup. The DB user requires CREATE TABLE privileges at first startup. Create an encrypted backup policy before receiving real applicants. Avoid an admin credential in source control.

**Required Hostinger configuration (set as environment variables, never in Git):**

```env
PUBLIC_ORIGIN=https://cristmascription.com
DATABASE_URL=postgresql://<user>:<password>@<host>:5432/<database>
DATABASE_SSL=false
ADMIN_EMAIL=<an-email-you-control>
SMTP_HOST=<smtp-host>
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=<smtp-username>
SMTP_PASS=<smtp-password>
CONTACT_FROM=<verified-sender-address>
CONTACT_TO=<business-contact-address>
```

Configure TLS according to your PostgreSQL provider. If your Hostinger plan does not offer PostgreSQL, use a trusted managed PostgreSQL provider. Do **not** paste secrets into GitHub or a public form. `DATABASE_SSL=true` enables Node's verified-TLS configuration, which requires a trusted database certificate. The provider may also encode SSL options in `DATABASE_URL`.

**Registration is intentionally unavailable** (HTTP 503) when `DATABASE_URL` is missing, the database cannot be initialized, or outbound SMTP is not configured. This should not prevent the marketing homepage from serving, though an unreachable database can delay startup while the connection times out.

**Security:** Passwords are salted with scrypt; session IDs and one-time tokens are stored as SHA-256 hashes; session cookies are HttpOnly, SameSite=Lax, and Secure when PUBLIC_ORIGIN uses HTTPS. Email verification is required before login. Mutating endpoints enforce the configured Origin; endpoints are rate-limited. All application data is restricted to the signed-in applicant or an admin. The admin role depends on a verified exact email match with `ADMIN_EMAIL`. Use strong unique database, SMTP, and admin credentials.

**Before enabling public registration:**
1. Publish an organization-specific applicant privacy notice covering controller details, purpose, processing basis, retention, subprocessors, rights and a working contact route.
2. Confirm consent wording, applicable privacy obligations, deletion handling and data retention periods with counsel.
3. Verify email delivery (including SPF, DKIM, DMARC), database backups, disaster recovery and logging restrictions.
4. Test signup, verification, login, logout, reset, profile update and admin authorization with synthetic accounts.
5. Verify that a normal applicant cannot list applicants or read another person's profile.
6. Add a centralized rate limiter / abuse mitigation if traffic scales or multiple replicas are deployed.
7. Retire or redirect the legacy email-only `/api/experts/apply` endpoint when legacy clients no longer need it.

**Implementation scope:** A functioning registration/login and database-backed application review MVP. Not yet a complete staffing marketplace, project assignment system, resume-upload service, production evaluation console, multi-admin RBAC system, or certification of enterprise privacy compliance.

**Build verification:** `npm install && npm run build`; `node --check server.mjs` and `node --check server/talent.mjs`; then `npm start` and verify `/api/health`. If Hostinger deployments fail, inspect the full build logs before changing source.


### Supabase session pooler certificate trust (Hostinger)

If runtime logs report `self signed certificate in certificate chain`, keep `DATABASE_SSL=true` and provide the official Supabase CA certificate. Download the PEM certificate from Supabase project **Database Settings → SSL Configuration**. Convert the downloaded certificate file to base64 on your own computer (Windows PowerShell):

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes('C:\\path\\to\\prod-supabase.cer')) | Set-Clipboard
```

Paste the clipboard value into Hostinger's `DATABASE_CA_CERT_BASE64` environment variable. The app decodes it as a PEM CA certificate and keeps `rejectUnauthorized: true`. Do **not** put database passwords or certificates into Git. PEM public CA certificates are not passwords, but environment variables avoid adding provider-specific configuration to source.

Supabase session-pooler URI SSL query parameters (`sslmode`, `sslrootcert`, `sslcert`, `sslkey`) are stripped by the app because node-postgres otherwise overrides the explicit verified TLS configuration. Keep `DATABASE_SSL=true` and the full session-pooler URI with percent-encoded password under `DATABASE_URL`. If a different TLS failure occurs, inspect runtime logs and verify the downloaded CA belongs to the connected pooler. Never disable certificate checks to resolve this error.


## Expert workspace redesign — December 2026

The applicant workspace now includes:
- A simple sidebar with **Overview, My Profile, Application Status, Opportunities**.
- A profile completion checklist and percentage based on the five existing fields.
- A real application status backed by the database, with no invented interview stages or offers.
- An honest empty state for opportunities: no actual jobs are published by this version.
- A profile editor that saves to the existing authenticated `PATCH /api/talent/me` API.
- An admin operations view with searchable/filterable application records, real status counts, and a review dialog backed by existing authenticated `PATCH /api/talent/admin/applications/:id`.

The redesign is inspired by straightforward job-tracker and candidate-onboarding conventions, not a clone of any third-party product. It does not implement a job board, matching algorithm, interviews, assessment engine, payments, messaging, or offers. Those require real client jobs, additional backend functionality, and appropriate access controls.

**Activation check:** The frontend still requires functioning Supabase PostgreSQL, valid SMTP credentials and a deployed Hostinger build. Check runtime logs for SMTP authentication failures and reverse proxy / rate-limit warnings before inviting public registrations. A successful GitHub build is not equivalent to live deployment.


## Phase 3 MVP — fast expert qualification and client evaluation intake

This version adds:
- Private expert resume (PDF, up to 2 MB) and profile image (JPG/PNG, up to 1 MB) uploads. These files are authenticated, stored in PostgreSQL `BYTEA` columns, and not publicly listed. Use dedicated private object storage, scanning and stronger operational controls before scaling.
- A specialty-specific written evaluation scenario submitted to the server. **Not an automated credential or job qualification**; a GroundLayer admin must review and mark `passed` or `failed`. One first attempt is currently allowed; reassessment requires an admin-supported process that has not been built yet.
- A server-side approval restriction: admins may only approve an applicant if their first assessment is marked `passed` **and** a PDF resume exists.
- Specialty is locked after assessment submission so the approved field cannot change without requalification.
- A new lightweight client evaluation request form (name, email, company, workflow type, objective), stored in `client_evaluation_requests` and viewable as a secured admin pipeline.
- An administrator switch between expert applications and client evaluation inquiries.

**Routes:** `/account/dashboard` → Qualification and `/#evaluation-request` → quick client intake; `/admin` → both queues.

**Tables created automatically:** `talent_private_files`, `talent_assessments`, `client_evaluation_requests` (requires CREATE permission). Uploaded PDFs may contain malicious content; do not open unsolicited files outside a protected environment. Review data retention, file deletion policy, backups, DPA, and access policies before accepting real personal information. Applicants currently do not have self-service deletion or automatic file scanning. No uploads are exposed through the Supabase Data API when it is disabled.

**Not yet implemented:** real project task execution and benchmarking, automatic model evaluations, payments, employer accounts, real job listing/matching, video assessments, machine-graded exams, applicant appeal/reassessment, fraud detection, identity verification, and SLA enforcement. The AI evaluation arena remains a synthetic demo; client requests are for human scoping. The written assessment is a lightweight screening signal, not professional certification.

**Launch checks:** confirm secure Hostinger proxy (the app currently trusts one reverse-proxy hop), verified-TLS PostgreSQL connection, functioning outbound email for account verification, a tested admin login, privacy notice, and manual end-to-end testing using synthetic accounts before public recruitment. `npm run build` passing does not establish live database or email operation.


### Human evaluation console MVP

The administrator dashboard now has an **Evaluation workspace** tab:
1. Create a project, optionally linked to a real client evaluation inquiry.
2. Add a case with evaluation dimension, title, expected behavior, observed behavior, severity, documented reviewer evidence and verdict.
3. Review recorded pass/fail rates and unresolved cases.
4. Export a JSON summary labeled as *human-recorded test results*.

Backed by `evaluation_projects` and `evaluation_cases` tables, created at startup with the rest of the application. All project and case management endpoints are protected by verified admin session, request-origin checking for mutations, input validation and rate limits.

This is **not** an automated LLM benchmark engine. There is no remote model execution, dataset upload, code sandbox, rubric automation, client portal, payment collection or externally verified score. Test outcomes are submitted by authorized human reviewers, and customers should not grant production credentials until an explicit authorization and data protection agreement exists.

### GroundLayer differentiation

The first version focuses on a small number of understandable steps: experts verify their email, privately upload a resume and optional profile picture, complete one specialist assessment, then receive a human decision; clients request one workflow evaluation without creating an account; administrators can qualify experts and manage reproducible evaluation findings. Keep the claims and job listings accurate, and make no guarantees about future paid assignments.


## GroundLayer Lite launch scope (2026-12-05)

The public site has been simplified for one or two maintainers. Navigation now prioritizes **Services**, **How it works**, **Request evaluation**, and **Join as expert**. A single short, database-backed evaluation request form replaces the duplicate general inquiry form on the landing page. The sample evaluation arena, benchmark explanation, methodology and fixed-scope pilot remain, but enterprise-scale and redundant marketing sections are no longer displayed. Older API routes remain for backward compatibility.

Expert workspace shows **Overview**, **My Profile**, **Qualification**, and **Application Status**. The speculative opportunities menu has been removed. Administrators can handle three small queues: **Experts**, **Client requests**, and **QA cases**. Direct support is via `info@cristmascription.com`; no ticket system or live chat is implied.

A small-team operator guide is available at `docs/GROUNDLAYER_LITE_OPERATIONS.md`. Follow its required security, privacy, database recovery, SMTP and file-handling checks before launching public recruitment. Feature flags / scheduling, billing, in-app project invitations, bulk assessments and automated model integrations are out of scope for this lean release.

Deploy only after the GitHub build is green and validate the live app's SMTP, database, upload and normal-user/admin permissions. This work is a code update, not an independently verified Hostinger production release.


## GroundLayer Lite — managed AI training and evaluation tasks

A small, server-enforced task manager is now connected to GroundLayer's approved expert accounts, admin review workflow and existing evaluation projects.

**Admin** (`/admin` → **Assignments**): choose a previously created evaluation project, draft tasks with instructions and acceptance criteria, assign only to verified/approved experts, review submitted evidence, approve work or request revisions. For each project the admin can generate a private 7-day client progress link (one active link per project, replacing the link revokes the previous one).

**Expert** (`/account/dashboard` → **My tasks**): see only personally assigned tasks, complete the requested review, submit written evidence, and respond to QA feedback. There is no open marketplace, task self-claiming, automatic hiring or promised paid work.

**Client** (`/client/project?token=...`): read-only progress, showing only the project name/objective and task titles/progress counts. **It does not expose expert identities, unapproved submissions or private reviewer notes.** Admins must deliver approved findings and invoices directly by email. Private access links are bearer secrets and must be sent only to the authorized client; they expire in seven days and can be revoked by generating a new link. Do not distribute them over public channels or paste into issue trackers.

**Tables:** `gl_project_tasks`, `gl_client_access`. These are created at server startup by the existing PostgreSQL initialization process. Task changes use authenticated HTTP-only cookie sessions, ownership checks, server-side approval restrictions, origin checks and rate limits.

**Still out of scope:** client signup/login, timesheets, payout automation, public job applications, Slack-like chat, model execution, arbitrary file attachments to tasks, real-time collaboration, and bulk task ingestion. Validate the server and UI on Hostinger before onboarding real client projects. Add customer authentication and stronger access auditing before handling confidential or regulated client data.
