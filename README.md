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
