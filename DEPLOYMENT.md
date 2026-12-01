# Deploying FurahaBox on Hostinger via GitHub

This repository is ready for **Hostinger Node.js Web App** or **Hostinger Cloud/VPS** deployment straight from GitHub (`https://github.com/DrewGalowayDev/Fungifted-it.git`).

## 1. Create the MySQL Database in Hostinger hPanel
1. Go to **Hostinger hPanel -> Databases -> Management**.
2. Create a new MySQL database and user (e.g. `u123456789_furahabox`, `u123456789_admin`).
3. Note the **Host** (usually `127.0.0.1` or `localhost` on shared/cloud plans, or your remote DB host), **Database Name**, **Username**, and **Password**.
4. You can import [database/furahabox.sql](database/furahabox.sql) directly in **phpMyAdmin -> Import** (select your database first, then upload `database/furahabox.sql`), OR let the Node app create/seed tables automatically on first boot via `server/src/config/database.js`.

## 2. Connect GitHub in Hostinger Node.js App Hosting
1. In **Hostinger hPanel -> Websites -> Add Website -> Node.js Web App** (or connect Git under **Advanced -> Git**).
2. Connect your GitHub repository: `DrewGalowayDev/Fungifted-it`, branch `main`.
3. Use these build/start settings:
   - **Node.js Version**: `20 LTS` or `22 LTS` (minimum `>= 18.0.0`)
   - **Root Directory**: `/`
   - **Build Command**: `npm run build` (or leave blank — no frontend bundler required)
   - **Install Command**: `npm install --omit=dev`
   - **Start Command / Entry File**: `npm start` (runs `node server.js` -> `server/src/server.js`)

## 3. Configure Environment Variables in Hostinger
Do **not** commit `.env` or `server/.env` to GitHub (both are listed in `.gitignore`).
Add these variables in **Hostinger hPanel -> Environment Variables** (or create a `.env` file on the server matching `.env.example`):

| Variable | Example / Description |
| :--- | :--- |
| `NODE_ENV` | `production` |
| `PORT` | Assigned automatically by Hostinger (defaults to `3000` if unset) |
| `DB_HOST` | Hostinger MySQL host (`127.0.0.1` / `localhost`) |
| `DB_PORT` | `3306` |
| `DB_USER` | Your Hostinger MySQL username |
| `DB_PASSWORD` | Your Hostinger MySQL password |
| `DB_NAME` | Your Hostinger MySQL database name |
| `ADMIN_USER` | Admin login username |
| `ADMIN_PASS` | Strong admin password |
| `SESSION_SECRET` | Random 64-character secret string |
| `PAYSTACK_PUBLIC_KEY` | Live public key from Paystack Dashboard |
| `PAYSTACK_SECRET_KEY` | Live secret key from Paystack Dashboard |
| `PAYSTACK_WEBHOOK_SECRET` | Optional override (defaults to `PAYSTACK_SECRET_KEY`) |
| `PAYSTACK_CURRENCY` | `KES` |

## 4. Configure Paystack Production URLs
Once your live domain (`https://yourdomain.com`) is active:
1. Log in to **Paystack Dashboard -> Settings -> API Keys & Webhooks**.
2. Set **Live Webhook URL** to:
   `https://yourdomain.com/api/payments/paystack/webhook`
3. Set **Live Callback URL** to:
   `https://yourdomain.com/shop-checkout-complete.html`
4. Verify your gateway after deploy by visiting:
   - `https://yourdomain.com/api/health`
   - `https://yourdomain.com/api/payments/config` (should show `"configured": true, "currency": "KES"`)

## 5. VPS / PM2 Deployment (Optional Alternative)
If hosting on a Hostinger VPS instead of shared Node.js Web App hosting:
```bash
git clone https://github.com/DrewGalowayDev/Fungifted-it.git
cd Fungifted-it
cp .env.example .env
# Edit .env with MySQL and Paystack credentials
npm install --omit=dev
npx pm2 start ecosystem.config.js
npx pm2 save
```
Point your Nginx or LiteSpeed reverse proxy for `yourdomain.com` to `http://127.0.0.1:3000` (with SSE/buffering disabled for `/api/events` if using Nginx: `proxy_buffering off;`).
