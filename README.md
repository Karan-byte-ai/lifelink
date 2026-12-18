# LifeLink Mumbai (PS23 · Team Pacific Coders)

AI-powered smart emergency blood donor matching, 30-minute atomic reservation, cold-chain delivery, and 7-day shortage prediction platform scoped to **Mumbai**.

- **Real Facilities, Simulated Stock**: Real Mumbai government & private hospitals/blood banks (via Google Places + verified Mumbai catalog). Stock counts are simulated and labelled **Demo data**.
- **Regulatory Compliance (India)**: Blood is never sold; all booking flows use **Reserve / Request** and note that only processing fees apply.
- **Privacy First**: Donor phones and exact coordinates are never exposed publicly until a donor accepts an SOS request. Delivery riders only see `"Medical package"` and never see blood group or unit counts.

---

## Local Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Configure environment**:
   Copy `.env.example` to `.env.local` and fill in your Supabase, Google Maps/Places, Gemini, and `CRON_SECRET` values.
3. **Run Supabase migrations** (in Supabase Dashboard → SQL Editor, in order):
   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/migrations/002_grants.sql`
   - `supabase/migrations/003_fix_rls_recursion.sql`
   - `supabase/migrations/004_blood_delivery.sql`
   - `supabase/migrations/005_delivery_payout_fields.sql`
4. **Seed Mumbai blood banks, simulated stock, 21-day logs, demo accounts & campaigns**:
   ```bash
   npm run seed
   ```
5. **Run locally**:
   ```bash
   npm run dev
   ```

---

## Deploy to AWS

### 1. AWS Amplify Hosting (Recommended from GitHub)
1. Push this repository to GitHub (`.env*.local`, `_archive`, `*.db`, `venv`, `__pycache__` are excluded via `.gitignore`).
2. Open **AWS Amplify Console → Host web app → GitHub**, select your repository and branch.
3. Amplify automatically detects `amplify.yml` (`npm ci`, `npm run build`, `.next` SSR artifacts).
4. Under **App settings → Environment variables**, add every variable listed in `.env.production.example`:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`
   - `GOOGLE_PLACES_API_KEY`
   - `GEMINI_API_KEY`
   - `NEXT_PUBLIC_DEMO_MODE` (`false` in production, `true` for hackathon demos)
   - `CRON_SECRET` (strong random secret)
5. Deploy and note your Amplify domain (e.g. `https://main.<app-id>.amplifyapp.com`).

### 2. Supabase Auth URL Configuration
In **Supabase Dashboard → Authentication → URL Configuration**:
- Set **Site URL** to your Amplify URL (`https://main.<app-id>.amplifyapp.com`).
- Add `https://main.<app-id>.amplifyapp.com/**` to **Redirect URLs**.
- Restrict `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` in Google Cloud Console to your Amplify domain.

### 3. Schedule Cron Jobs with Amazon EventBridge Scheduler
Configure two **Amazon EventBridge Scheduler** targets (using an API Destination or Lambda/HTTP target) calling your deployed Amplify URL:
1. **Release expired 30-minute reservation holds** (every 5 minutes, `rate(5 minutes)`):
   - Method: `POST`
   - URL: `https://<your-amplify-domain>/api/cron/release-expired-holds`
   - Header: `x-cron-secret: <CRON_SECRET>`
2. **Escalate open SOS alerts (3 km → 5 km → 10 km)** (every 1 minute, `rate(1 minute)`):
   - Method: `POST`
   - URL: `https://<your-amplify-domain>/api/cron/escalate-sos`
   - Header: `x-cron-secret: <CRON_SECRET>`

### 4. Alternative: Container Deployment (AWS App Runner / ECS)
A multi-stage `Dockerfile` using Next.js `output: "standalone"` is included:
```bash
docker build -t lifelink-mumbai .
docker run -p 3000:3000 --env-file .env.local lifelink-mumbai
```
