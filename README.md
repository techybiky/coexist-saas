# Coexist — SWIFT & ISO 20022 Validator (Freemium SaaS)

A field-level validator for MT103, MT202, and ISO 20022 (pain.001) payment messages,
with a free tier (5 validations/day) and a Pro subscription via Stripe.

## What's built

- `lib/validators.ts` — the validation engine (MT103, MT202, ISO 20022 rules)
- `app/page.tsx` — landing page
- `app/validate/page.tsx` — the working tool
- `app/pricing/page.tsx` — Stripe Checkout trigger
- `app/api/validate/route.ts` — validation endpoint with free-tier daily limit enforcement
- `app/api/stripe/checkout/route.ts` + `webhook/route.ts` — subscription flow
- `supabase/schema.sql` — DB schema (profiles + usage tracking)

## Setup (in order)

1. **Supabase** (free tier): create a project at supabase.com -> SQL Editor -> run `supabase/schema.sql`.
   Enable Email auth under Authentication > Providers (or add Google/GitHub OAuth later).
   Copy your Project URL, anon key, and service_role key into `.env.local`.

2. **Stripe** (free to set up, only takes a cut per transaction):
   - Create a $15/month recurring Price under Products -> copy its ID into `STRIPE_PRICE_ID`.
   - Copy your secret key into `STRIPE_SECRET_KEY`.
   - After deploying, add a webhook endpoint pointing to `https://yourdomain.com/api/stripe/webhook`
     listening for `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`.
     Copy the signing secret into `STRIPE_WEBHOOK_SECRET`.

3. **Local dev:**
   ```bash
   cp .env.example .env.local   # fill in the values above
   npm install
   npm run dev
   ```

4. **Deploy (Vercel, free tier):**
   ```bash
   npm i -g vercel
   vercel
   ```
   Add all `.env.local` values as Environment Variables in the Vercel project settings,
   then set `NEXT_PUBLIC_SITE_URL` to your live Vercel URL and redeploy.

## Auth note

The tool currently gates *batch validation* and *usage limits* behind Supabase auth (`user` must
be signed in). You'll want a simple `/login` page using Supabase's email-magic-link or Google OAuth --
this wasn't built yet since it's a quick addition once you've chosen a provider. Say the word and
I'll add it next.

## Next steps to actually make money

1. Add the login page (above) -- 30 min job.
2. Deploy to Vercel + wire up Supabase/Stripe (this README, ~1 hour).
3. Post it in QA/fintech communities you already have credibility in -- LinkedIn, banking-QA
   Slack/Discord groups, r/fintech. Your CommBiz/Wells Fargo/BofA background is real
   credibility here -- lead with that.
4. Add MT <-> MX conversion (Pro feature promised on the pricing page -- not yet built, happy to
   build next) since that's the highest-value differentiator for the audience you know best.
