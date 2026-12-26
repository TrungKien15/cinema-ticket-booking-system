# E2E tests (Playwright)

End-to-end tests for the five main flows of the course spec (§2.2). They drive the real web app
in Chromium against the real APIs, database and Mailpit, so they run on the Docker Compose stack.

| Spec | Flow |
| --- | --- |
| `01-system-setup.spec.js` | Admin: cinema → room and seat map → genre and movie → pricing → combos → showtime that customers can see |
| `02-registration.spec.js` | Register → verify the email from Mailpit → sign in → profile and booking history → reset a forgotten password |
| `03-customer-booking.spec.js` | Signed-in customer: find movie → showtime → seats → combo → pay → e-ticket and email → history → cancel |
| `04-guest-booking.spec.js` | Guest: book and pay without an account → e-ticket email → look the ticket up by code → cancel it |
| `05-showtime-operations.spec.js` | Manager schedules a showtime → customer books → staff finds the guest and checks in → started → completed → revenue by day; the cinema cancels a showtime → the ticket is refunded by email |
| `06-user-management.spec.js` | Not one of the five flows (§2.1): admin locks and unlocks an account, then makes it staff of a cinema |

Steps that the product cannot do yet are marked `test.fixme` with the missing API in the test body.
Every run creates its own cinema, room, movie, showtimes and accounts, so the suite can run again
on the same database.

## Run on Docker Compose

1. The payment service only accepts calls signed by the core API. Generate a key pair once and
   export both halves before starting the stack (or put them in `.env`):

   ```sh
   openssl genpkey -algorithm ed25519 -out core-ed25519.pem
   export PAYMENT_SERVICE_TOKEN_PRIVATE_KEY=$(openssl pkey -in core-ed25519.pem -outform DER | openssl base64 -A)
   export PAYMENT_SERVICE_TOKEN_PUBLIC_KEY=$(openssl pkey -in core-ed25519.pem -pubout -outform DER | openssl base64 -A)
   ```

2. Start the stack and load the demo accounts and catalog (only needed on a fresh database):

   ```sh
   docker compose up -d --build
   docker compose exec api npm run seed:run --workspace=@cinema/api
   ```

3. Install the browser once, then run the suite:

   ```sh
   npx playwright install chromium
   npm run test:e2e
   ```

   `npx playwright show-report` opens the HTML report; failed tests keep a trace and a screenshot.

The API allows 20 authentication requests per minute, and one full run uses nearly all of them:
wait a minute before running the suite again, or sign-in is refused.

## Settings

| Variable | Default | Use |
| --- | --- | --- |
| `E2E_BASE_URL` | `http://localhost:3000` | Web app (`http://localhost:5173` for `npm run dev`) |
| `E2E_API_URL` | `http://localhost:4001/api/v1` | Core API, used to set up test data |
| `E2E_MAILPIT_URL` | `http://localhost:8025` | Mailpit, used to read verification and ticket emails |
| `E2E_SEED_PASSWORD` | the README demo password | Password of the seeded demo accounts |
| `E2E_BROWSER_CHANNEL` | bundled Chromium | `chrome` reuses an installed Google Chrome |
| `E2E_VIDEO` | off | Set to record videos of failures (needs `npx playwright install ffmpeg`) |

Against the dev servers, use `localhost` rather than `127.0.0.1`: the API only allows the
`CLIENT_URL` origin and the refresh cookie is bound to it.
