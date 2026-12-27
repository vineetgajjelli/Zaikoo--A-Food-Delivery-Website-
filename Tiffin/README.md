# Zaikoo | Hyderabad food delivery

Extract the entire ZIP first. Open Preview.html for an offline screenshot. For the interactive app, install Node.js 24 LTS and Docker Desktop with Compose v2. Start Docker Desktop, then open the project folder containing this README in VS Code. Choose Terminal → Run Task → **Zaikoo: First run** for automatic setup and startup. To run the same steps manually, open Terminal → New Terminal and run each line in order. Windows users can choose Command Prompt if PowerShell blocks npm.

```sh
npm ci
npm run setup
docker compose up -d --wait db redis
npm run db
npm run seed
npm run dev
```

Leave that terminal running. Open http://localhost:3000 once both servers are ready. The API readiness check is http://localhost:4000/ready and Swagger is at http://localhost:4000/docs. Use localhost consistently for cookies. If you get connection refused, check both terminal logs and docker compose ps. Free ports 3000, 4000, 5432 and 6379 before starting. After a restart run docker compose up -d --wait db redis then npm run dev again. Stop with Ctrl+C and docker compose stop.

## Interactive storefront

The three promotion buttons switch between pizza, biryani and desserts. Drag a dish horizontally, or focus it with Tab and rotate with the left and right arrow keys. The Order now button opens the matching restaurant search. Use the moon in the header to change themes.

The home page loads Three.js and React Three Fiber on demand. The pizza uses a custom mesh with a textured crust. The other two dishes use the supplied photos on 3D plates. See frontend/components/Platter.jsx for the geometry and Showcase.jsx for input and fallback behavior. Framer Motion handles page, panel, card and promotion transitions. The scene pauses outside the viewport and settles after a brief entrance. Reduced motion disables idle movement and hover tilt. Browsers without WebGL 2 display the original photos and retain the ordering controls.

## Demo accounts

Read DEMO_PASSWORD in backend/.env after setup. Use customer@tiffin.test, owner@tiffin.test, owner2@tiffin.test, rider@tiffin.test, rider2@tiffin.test or admin@tiffin.test. Credentials are generated locally. Keep all .env files private. Seeding skips populated databases. Use the default Hyderabad address. Try FEAST40 above ₹150. Without SMTP, local verification and password links print in the API terminal. Passwords require 10 characters minimum.

Use separate browser profiles for each role. Place a cash order, confirm with the restaurant owner, advance through preparation and pickup readiness, go online as a rider, accept, pick up and deliver using the customer’s delivery code. Owner accounts alternate across seeded kitchens. Prices in management forms use paise. Options are JSON arrays of objects with name and price.

## Tests

With the local servers running on a disposable demo database, run these commands from a second terminal. The browser test creates a real local COD order and updates docs/store.jpg.

```sh
npm test
npx playwright install chromium
npm run e2e
```

Stop the frontend before running npm run build. The optional Docker Compose app profile is for development only.

## Architecture and deployment

Next.js, React, Tailwind and Zustand communicate with Express under /api/v1 using HTTP-only cookies and X-Tiffin headers. Prisma migrations target PostgreSQL. Socket.IO uses Redis. BullMQ handles configured mail. See backend/prisma/schema.prisma, docs/openapi.json and docs/photos.txt.

1. Provision private PostgreSQL and Redis instances with TLS, backups and restricted access. Use separate staging and production databases. Install with npm ci. Provide environment values through your host’s secret manager using the example files. Set NODE_ENV=production, FRONTEND_URL to the exact HTTPS web origin, two independent random JWT secrets of at least 32 bytes and SMTP credentials. Omit DEMO_PASSWORD. Never run the demo seed in production.
2. Set NEXT_PUBLIC_API_URL to the HTTPS API origin plus /api/v1 and NEXT_PUBLIC_SOCKET_URL to the API origin. Use same-site HTTPS subdomains. Set INTERNAL_API_URL if server-side rendering needs another route. Run npm run db once in a release job and npm run build with frontend environment values. Run npm start -w backend and npm start -w frontend in separate services from the project root. Configure TLS, WebSocket proxying, sticky sessions for multiple workers, and readiness monitoring. Provision the initial verified admin privately through a DBA by promoting a registered verified account.
3. Configure all three Razorpay backend values, automated capture and a signed webhook at /api/v1/payments/webhook. Use test keys in development. Without credentials only COD is offered. Google Routes uses GOOGLE_MAPS_SERVER_API_KEY for distances and duration, otherwise estimates use straight-line distance. Navigation opens Google Maps. Uploads require Cloudinary. Configure SMTP for real email.
4. Before public launch, verify provider callbacks and refunds in staging, review authorization and legal copy, configure monitoring, rate limiting at the proxy, retention and recovery procedures, and perform load and security tests. This reconstructed version has basic reporting and manual address coordinates. It does not include embedded interactive map tracking, full production operations or exhaustive acceptance coverage.
