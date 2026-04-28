# BloodConnect v3 — Deployment Guide

A complete guide to deploying the BloodConnect backend + frontend to production.

---

## What Was Changed for Production

| File | Change |
|------|--------|
| `backend/server.js` | Helmet security headers, dynamic CORS from env, rate limiting (200 req/15 min general, 20 req/15 min on auth), graceful SIGTERM/SIGINT shutdown, 404 handler |
| `backend/middleware/auth.js` | Crashes on startup if `JWT_SECRET` is missing (no more hardcoded fallback) |
| `backend/routes/auth.js` | Removed hardcoded fallback secret |
| `backend/db.js` | `DB_PATH` configurable via `DB_PATH` env var; auto-creates directory |
| `backend/package.json` | Added `helmet`, `express-rate-limit`; added `engines.node >=18` |
| `frontend/src/api.js` | `BASE` URL now reads from `REACT_APP_API_URL` env var instead of hardcoded `localhost:5000` |
| `backend/.env.example` | Documents all required env vars |
| `frontend/.env.example` | Documents frontend env vars |
| `.gitignore` | Excludes `.env`, `node_modules`, `.db` files, build output |
| `render.yaml` | One-click Render.com deployment blueprint |

---

## Option 1: Deploy to Render.com (Recommended — Free Tier)

### Step 1 — Push to GitHub
```bash
git add -A
git commit -m "feat: production-ready deploy"
git push origin main
```

### Step 2 — Create a new Render Blueprint
1. Go to https://dashboard.render.com
2. Click **New → Blueprint**
3. Connect your GitHub repo
4. Render will detect `render.yaml` and create both services automatically

### Step 3 — Set required environment variables
In **Render Dashboard → bloodconnect-backend → Environment**:

| Key | Value |
|-----|-------|
| `JWT_SECRET` | Generate: `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"` |
| `ALLOWED_ORIGINS` | Your frontend URL, e.g. `https://bloodconnect-frontend.onrender.com` |
| `DB_PATH` | `/data/blood.db` (already set in render.yaml) |
| `BREVO_SMTP_USER` | *(optional)* Your Brevo SMTP login |
| `BREVO_SMTP_PASS` | *(optional)* Your Brevo SMTP key |

In **Render Dashboard → bloodconnect-frontend → Environment**:

| Key | Value |
|-----|-------|
| `REACT_APP_API_URL` | Your backend URL, e.g. `https://bloodconnect-backend.onrender.com` |

### Step 4 — Deploy
Click **Manual Deploy → Deploy latest commit** on both services.

---

## Option 2: Deploy to Railway

### Backend
```bash
cd backend
railway init
railway add --plugin sqlite  # or use a persistent volume
railway env set JWT_SECRET=<your-secret>
railway env set NODE_ENV=production
railway env set ALLOWED_ORIGINS=https://your-frontend.up.railway.app
railway up
```

### Frontend
```bash
cd frontend
railway init
railway env set REACT_APP_API_URL=https://your-backend.up.railway.app
npm run build
# Deploy the build/ folder as a static site
```

---

## Option 3: Deploy to a VPS (Ubuntu/Debian)

```bash
# 1. Install Node 18+ and pm2
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs
sudo npm install -g pm2

# 2. Clone and install
git clone <your-repo>
cd blood-connect-backend-done/backend
npm install --production

# 3. Set environment variables
cp .env.example .env
nano .env   # fill in JWT_SECRET, ALLOWED_ORIGINS, etc.

# 4. Start with pm2
pm2 start server.js --name bloodconnect
pm2 save
pm2 startup

# 5. Build frontend
cd ../frontend
npm install && npm run build
# Serve build/ with Nginx or any static host
```

---

## Environment Variables Reference

### Backend
| Variable | Required | Description |
|----------|----------|-------------|
| `JWT_SECRET` | **Yes** | Random 64+ char secret. App crashes without it. |
| `NODE_ENV` | Yes | Set to `production` |
| `PORT` | No | Default: 5000 |
| `ALLOWED_ORIGINS` | Yes (prod) | Comma-separated frontend origins |
| `DB_PATH` | No | Absolute path to SQLite file. Default: `../database/blood.db` |
| `BREVO_SMTP_USER` | No | Brevo SMTP login |
| `BREVO_SMTP_PASS` | No | Brevo SMTP key |
| `SMTP_HOST` | No | Generic SMTP host |
| `SMTP_PORT` | No | Default: 587 |
| `SMTP_USER` | No | SMTP username |
| `SMTP_PASS` | No | SMTP password |
| `MAIL_FROM` | No | From address in emails |

### Frontend
| Variable | Required | Description |
|----------|----------|-------------|
| `REACT_APP_API_URL` | Yes (prod) | Backend URL, e.g. `https://api.example.com` |

---

## SQLite in Production

SQLite works great for projects at this scale, **but you must use a persistent disk**.
- On **Render**: add a Disk (already in `render.yaml`) and set `DB_PATH=/data/blood.db`
- On **Railway**: attach a volume
- On **Fly.io**: attach a volume
- On a **VPS**: any directory on the host (not inside the container)

Do **not** rely on the default path (`../database/blood.db`) in production — it will be wiped on re-deploy on most platforms.

---

## Generating a Strong JWT Secret

```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```
