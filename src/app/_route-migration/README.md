# IndieKonnect — complete src route migration

This ZIP replaces the **entire uploaded `src/` directory**. It is not a standalone Next.js project or a compiled deployment. Keep the project's original package.json, lockfile, Next.js configuration, tsconfig, public assets and environment files. Back up the old src directory and replace it (do not simply merge, especially on a case-insensitive filesystem).

## Canonical URL decisions
- Customer login, registration and OTP: `/login`, `/register`, `/verify-otp`.
- Distributor login and registration: `/distributor/login`, `/distributor/register`. Distributor OTP is inline in registration, not a separate implemented page.
- Existing distributor routes retain their role prefix; both distinct dashboard and binary-tree screens are preserved. See `route-map.json` for all 18 changed patterns.
- Policy URLs use `/policies/<slug>`, including lowercase `/policies/faqs`.
- The root landing page and authenticated `/home` storefront are distinct and both remain available.
- Existing product slug routes, backend APIs, physical public asset prefixes, role guards and session storage are preserved.
- Central route constants now point to implemented screens. Unsupported placeholder careers, press and shipping links were removed from the unused duplicate navigation configuration; no new screens were fabricated. Distributor rank link points to the rank page and the existing weekly commission page has its own menu item.
- Domain URLs use the existing environment-aware `appConfig` helpers. The production customer and distributor domains remain `https://indiekonnect.com` and `https://distributor.indiekonnect.com` unless explicitly configured otherwise. No credentials or session tokens are transferred between domains.

## Integration and deployment
1. Replace the entire project `src/` with this ZIP's `src/` directory. Retain root-level configuration and `public/` unchanged. In particular, preserve `public/indiekonnect-web/images/`.
2. From the project root run `node src/app/_route-migration/audit-routes.cjs`, then `node src/app/_route-migration/verify-source-routes.cjs`. The latter requires the project's installed TypeScript dependency.
3. Install existing dependencies from the lockfile if needed. Run existing `npm run typecheck`, `npm run lint`, and build commands. Build each customer/distributor panel with its existing environment settings, including `NEXT_PUBLIC_APP_PANEL` and `NEXT_PUBLIC_CUSTOMER_APP_URL` / `NEXT_PUBLIC_DISTRIBUTOR_APP_URL`. Verify root-domain basePath and trailingSlash settings in next.config. Do not use this source archive as the cPanel deployable output.
4. For static cPanel hosting, merge `apache-redirects.txt` into the document-root .htaccess for each relevant frontend deployment, before catch-all rules. Do not overwrite API/backend, security, existing redirect or asset rules. The supplied redirect snippet assumes root-domain deployment with trailing-slash URLs, GET/HEAD only, and uses temporary 302 redirects. Check existing rules for conflicts. Use equivalent server redirects for Node-hosted deployments. Case-only legacy `/distributor/TC-Bank` and `/policies/FAQs` require server redirects to avoid case-insensitive filesystem conflicts. Other legacy page redirects have browser fallbacks preserving query strings and fragments.
5. Deploy the rebuilt frontend output to staging. Verify new URLs, old bookmarks, direct visits/refresh, signup/login/OTP including query parameters, customer/distributor switching, token expiration and logout, sidebar highlights, policy content, cart, checkout, and order history. Check API authentication in both panels. Switch temporary redirects to permanent only after staging passes.

## Validation performed against the supplied src ZIP
- 534 JS/JSX/TS/TSX files parsed without syntax errors (TypeScript parser; not semantic type checking).
- 62 page files, 46 canonical route patterns, 16 legacy redirect page patterns; no duplicate or case-insensitive conflicting page paths.
- 139 literal navigation/route-constant targets checked; zero unmatched targets. Legacy redirect destinations and dynamic URL constructions reviewed separately.
- Existing legacy route audit: zero candidates outside compatibility code. Both computed legacy login URLs were corrected.
- 251 API `url` and `method` property declarations compared before/after; identical.
- 14 unresolved original relative imports refer to images in the absent public folder; zero new unresolved local imports. Preserve the public folder and check image files during integration.
- No package.json, dependency lockfile, Next.js config, tsconfig, public directory or runtime environment was included. Full Next.js build, semantic typecheck, lint and browser/server end-to-end tests cannot be certified from this archive.
