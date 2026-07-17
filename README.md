# BNA Terminal

A simple front-desk point of sale for a gym, built on [Stripe Terminal's server-driven integration](https://docs.stripe.com/terminal/payments/collect-card-payment?terminal-sdk-platform=server-driven) with a BBPOS WisePOS E reader.

- Product tiles come straight from the Stripe account — edit products/prices in the Stripe Dashboard, no code changes needed
- Custom amounts, quantities, itemized cart shown on the reader screen
- On-reader tipping, email receipts, full refunds, transaction history
- Staff PIN login; the Stripe secret key never leaves the server
- The reader only needs internet — the app can be hosted anywhere (built for Vercel)

## Local development

1. `npm install`
2. Copy `.env.local.example` to `.env.local` and fill in:
   - `STRIPE_SECRET_KEY` — a **test** key (`sk_test_...`) from [Dashboard → Developers → API keys](https://dashboard.stripe.com/test/apikeys)
   - `POS_PIN` — the staff login PIN
   - `SESSION_SECRET` — `openssl rand -hex 32`
3. `npm run dev` and open http://localhost:3000
4. Log in with the PIN, go to **Settings → Create simulated reader (test mode)**
5. Add some test products (with a default price) in the [test Dashboard](https://dashboard.stripe.com/test/products), then make a sale. While "Waiting for customer", use the **Simulate tap ✓ / decline ✗** buttons.

## Deploying to Vercel

1. Push this repo to GitHub and import it in Vercel
2. Set the three environment variables (use the **live** `sk_live_...` key for production)
3. Deploy — then open the Vercel URL on the front-desk device and bookmark it

## One-time gym setup (real reader)

1. **Connect the reader to Wi-Fi**: on the WisePOS E, swipe right from the left edge → Settings → enter `07139` → WiFi settings. (The optional Ethernet dock is more reliable if available.)
2. **Register the reader**: in the same settings menu, generate a pairing code, then in the Stripe Dashboard go to **Terminal → Readers → Register reader** and enter the code. Create a Location for the gym when prompted.
3. **Enable tipping** (optional): Dashboard → **Settings → Terminal → Reader configurations** → enable tipping and set the suggested amounts.
4. In the app, go to **Settings** and select the reader. Run a small live test charge and refund it.

## Day-to-day

- **Add/edit products & prices**: Stripe Dashboard → Product catalog. Each product needs a default price; changes show up in the app immediately.
- **Refunds & receipts**: the app's **Transactions** page.
- **Reports/payouts**: Stripe Dashboard.

## Notes

- Charges use `capture_method: automatic`; tips are collected on the reader before authorization.
- Sales are tagged with `metadata.app = bna-terminal`, which is how the Transactions page filters them.
- Payment status is polled (~1.5s) during an active charge; no webhooks required.
- Test receipts aren't emailed by Stripe in test mode — that's expected.
