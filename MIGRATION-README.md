# IndieKonnect: root-domain migration and FTPS CI/CD

This archive is an overlay for the source ZIP supplied in this conversation. Extract it over the EXISTING project root, not into an empty project. It does not contain public assets, npm lockfile, node_modules, .env.local or Git history. Keep those existing files.

## Before applying

1. In GitHub Settings > Secrets and variables > Actions > Variables, set `DEPLOY_ENABLED=false`. Keep it false until both document roots and FTPS dry-run are verified.
2. Back up or commit your current local changes on a branch. Review the ZIP file list before extracting. The existing workflow filename is `.github/workflows/deploy-cpanel.yml`; the overlay replaces that workflow, not creates a second one. Disable any other old deployment workflow separately.
3. Extract this archive into the project root and review `git diff` (and `git status` for new files).
4. Merge `.env.example` values into your existing `.env.local` without removing any unrelated required variables. Do not commit `.env.local` or credentials. The local and production build scripts set their panel-specific public URLs. Next.js manages NODE_ENV automatically.

Keep the physical asset directory `public/indiekonnect-web/` intact on both builds. The old directory name in image URLs is intentional, not a routing prefix. Remove old routing prefixes from environment values, but don't rename public assets.

## Local validation

```sh
npm ci
npm run quality
npm run build:all
```

The expected outputs are `out-customer/` and `out-distributor/`. Each should contain `index.html`, `404.html` and `_next/static/`. Run `npm run customerdev` on port 3000 and `npm run distributordev` on port 3001 in separate terminals. Check login links, registration, logout, products, image assets and checkout on both.

The product detail static export fetches slugs from the existing API at build time; API access is required, and adding products can require rebuilding. Product slug pagination coverage is not independently verified. This overlay preserves the existing data-fetching approach and does not change the backend contract. Both builds still export the shared route tree; the build panel selects the application, and auth layouts redirect wrong-panel login/registration to the correct login page. This is not server-side authorization; Laravel must enforce all role permissions. Sessions are origin-specific; don't transfer tokens between domains.

## GitHub build-only now

Set repository secret `NEXT_PUBLIC_API_URL` to `https://www.markupdesigns.net/indikonnect/api/`. Push to main only after reviewing changes and confirming `DEPLOY_ENABLED=false`. The existing workflow builds both panels, archives releases and skips FTPS. Default quality checks are strict. Do not enable quality bypass for routine production deployment.

## FTP activation

Once hosting enables FTPS, create two restricted accounts rooted at their actual website document roots. Verify Customer `/home/indiekon/public_html/` in cPanel Domains, and confirm the Distributor path and server separately. Use the provider's certificate-valid direct server hostname (not a Cloudflare-proxied hostname), explicit FTPS on port 21 and confirm passive data connections are allowed from GitHub-hosted runners. Add six repository secrets: FTP_CUSTOMER_HOST, FTP_CUSTOMER_USERNAME, FTP_CUSTOMER_PASSWORD, FTP_DISTRIBUTOR_HOST, FTP_DISTRIBUTOR_USERNAME, FTP_DISTRIBUTOR_PASSWORD. Keep existing `.htaccess` and `.well-known` files; the workflow excludes them. Back up both document roots. Merge appropriate Apache DirectoryIndex/index.html and 404.html settings, protect `.ftp-deploy*.json` files from web access, and bypass Cloudflare cache for release.json.

Run workflow from main in `dry-run` mode while the switch is false. Inspect both destinations and planned changes. Then set `DEPLOY_ENABLED=true`, run in `deploy` mode, and check both domain root pages and `/release.json`. Every subsequent main push deploys both builds. Changing the variable alone does not trigger a run. Avoid selecting a historical release_ref that predates the root-domain migration. FTPS is incremental, not atomic, so verify each site after any failed upload.

## Backend and production checks

Laravel CORS must allow https://indiekonnect.com and https://distributor.indiekonnect.com, and local origins if needed. Also review payment callback/redirect settings and authentication. Existing KYC and payment mode configuration is not changed; confirm actual production credentials and modes with the backend/payment team, not by blindly setting public environment flags. The uploaded source had a reference to a nonexistent Next.js photo-proxy API route. Static hosting cannot run that proxy. The updated PVC export attempts direct CORS-safe image loading and reports a clear error if it fails. The backend/storage must provide suitable image CORS headers before cross-origin PVC photos can be exported. 

## Validation performed in this environment

- TypeScript 5.8.3 syntax and local import verification: 517 source files, 1,078 local import references, zero source/import errors; 14 static asset import references could not be verified because the archive excluded public/.
- Isolated domain/panel tests: 4 development/production combinations; 3 asset prefix tests passed.
- YAML parsed, 6 explicit Bash workflow steps passed bash -n, package.json and tsconfig.json parsed.
- Full npm ci, ESLint, project TypeScript type checking, Next.js compilation, API connectivity and live FTPS uploads were not run. The original lockfile, public assets, dependencies, other root configs and hosting credentials are not included in the uploaded archive.
