# ScholarBridge — connected staging release

Public site and server-side research portal. Supabase enforces ownership and staff MFA. Requests, versioned quotations, acceptance, project stages and messages have a connected API. Database transactions were tested with rolled-back QA fixtures. Real Google OAuth and TOTP enrollment still need end-to-end verification; Google provider configuration is required. Payments and file uploads/downloads are intentionally disabled until provider details and security tests are complete. No real customer data should be entered during staging. Do not commit secrets. Deployment uses SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, and SITE_URL configured in the hosting environment. No service-role key is used by the portal.

## Launch blockers
Google Cloud OAuth client ID and secret (enter directly in Supabase), redirect allowlist, live MFA checks, business policies and consent, payment merchant and bank details, malware scanning and secure file handling, independent security and accessibility review. The original Next.js source package remains an earlier separate foundation; this repository contains the connected Vercel staging implementation.
