# Indiekonnect — staging frontend only

Backend URL: https://indiekonnect.com/testing/api
Customer staging URL: https://customer.testing.indiekonnect.com
Distributor staging URL: https://distributor.testing.indiekonnect.com

The frontend uses separate origins because browser localStorage is origin-scoped, not path-scoped. Create these two subdomains with independent document roots and TLS before deploying. These names are proposed, not confirmed to exist. Keep the Laravel backend outside public_html; only its public entry point belongs under public_html/testing. Do not put this source ZIP in a public directory.

## Before building
- Configure the Laravel staging DB and a dedicated DB user with permissions only on the cloned database. Do not reuse production credentials or keys. Anonymize sensitive cloned records and invalidate copied auth/reset/registration tokens; use dummy accounts. Never run testing against real customer accounts.
- Use new application/JWT keys; old encrypted cloned records may require a controlled migration or fresh fixtures. Disable live integrations and jobs; only use verified sandbox credentials. Review database-backed payment and integration settings as well as .env. Use private staging access (IP restrictions or VPN) on all three endpoints, including storage. Verify hardcoded service URLs and callback URLs in Laravel.
- Configure Laravel CORS for the two staging origins, including needed headers such as Authorization and X-Registration-Token. Do not enable wildcard credentialed CORS. The frontend must receive staging-only absolute URLs from Laravel (including images and redirects).
- Backend API must be available to the build machine; product routes are generated at build time by fetching the staging product list. Keep private access enforced; allow the build machine via IP/VPN. The existing product export requests only page 1 (up to 1000); verify the actual catalogue size and response before rollout.

## Build
```
npm ci
npm run verify
npm run typecheck
npm run build:all
```
Upload CONTENTS of out-customer to the customer staging document root and CONTENTS of out-distributor to the distributor staging document root. Do not upload to the production frontend roots. Keep original live deployments untouched.

## Validation
Check browser network requests (login, registration, catalogues, wallet, payments, uploads), verify they use /testing/api, and confirm sandbox-only redirects. Test login/logout in separate profiles, CORS, image URLs, product links, callback URLs and isolation from production. The staging backend and frontend builds were not executed in the authoring environment. The supplied archive is frontend source, not Laravel backend code. No production credentials are included here.
