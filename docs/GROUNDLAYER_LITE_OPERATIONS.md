# GroundLayer Lite — operator runbook (1–2 people)

This site is a **managed AI evaluation service**, not a public job marketplace. Keep one contact path for clients and experts: **info@cristmascription.com**.

## Scope to run now

- Expert: create account → verify email → complete profile and private PDF resume → one specialist assessment → human decision → optional approval.
- Client: submit a short evaluation inquiry without signing up → manual scoping → approved test cases → evidence-based QA report.
- Operator: three areas under `/admin`: **Experts**, **Client requests**, **QA cases**.
- The evaluation console records **human-run** tests; it does not connect to or execute a client's production AI model automatically.
- Never promise job openings, earnings, automated benchmarks, or response times that have not been established.

## Daily routine (10–15 minutes, as capacity permits)

1. Open Hostinger **Deployments** and **Runtime logs**; check for failures and the active commit.
2. Check `/admin` → Experts. Review only complete applications with passed human-reviewed qualification assessments and PDF resumes. Do not approve based on profile claims alone.
3. Check `/admin` → Client requests. Contact new prospects by email to confirm scope, authorization, budget and data sensitivity. Never request production secrets through website forms.
4. Check `info@cristmascription.com` for messages, verification delivery issues, or support requests.
5. Update simple statuses in the dashboard. Avoid keeping duplicate applicant spreadsheets.

## Weekly routine

1. Verify backup and **restore** capability for Supabase Postgres; Supabase Free may not supply scheduled automatic backups. Keep backups encrypted and restrict access.
2. Review registration/error trends, database capacity, rate limiting and storage footprint.
3. Run a synthetic signup + verification + login + assessment flow; test authorization with a normal expert account and an admin account separately.
4. Review dependencies and security advisories before updating. Verify the CI build and an actual staging deployment prior to pushing production changes.
5. Remove unnecessary access and review who has admin, GitHub, Hostinger and Supabase permissions.

## Security and privacy before public launch

- The application currently stores applicant resumes/photos as PostgreSQL binary data. It limits size and validates signatures but does **not** implement malware scanning or a full file-review sandbox. Do not open unsolicited files on a personal workstation. Add scanning or private-object-storage workflows as usage increases.
- Publish a reviewed privacy notice specifying controller/contact, collection/use of applicant information, processors, retention/deletion procedures and rights. The site should not solicit real applicant data before this is addressed.
- Restrict `/admin` via verified `ADMIN_EMAIL`; use strong passwords and MFA on infrastructure accounts.
- Protect SMTP, database connection strings and CA settings in Hostinger environment variables, not Git or chat.
- Monitor outbound SMTP for `535 Authentication failed`; failed verification emails will block registration.
- Hostinger runs behind a reverse proxy; confirm the trusted-hop setting matches the production network before enabling higher-volume traffic.
- Implement secure upload scanning, incident procedures, password-reset test coverage, centralized backups, and deletion controls before expanding beyond a private pilot.

## Support flow

A single shared inbox is enough initially. Use four email labels: `Applicant access`, `Qualification`, `Client request`, `Technical issue`. Reply manually, avoid publishing unsupported SLAs. Log only the minimum necessary support details, and never ask users to email passwords, IDs or confidential datasets.

## When to add more software

Add project invitations, client sign-in, and expert assignment management **only after** active clients are requesting repeated work. Do not build chat, in-app wallets, payouts, AI-video interviews, applicant rankings, matching algorithms or live AI integrations without a validated business requirement.
