# DiffLens — Private Text Compare

A fast, client-side text comparison tool. All processing happens in your browser — nothing is ever sent to a server, stored in a database, or saved in cookies.

## Quick Start (Local Development)

```bash
# 1. Install dependencies
npm install

# 2. Start dev server (opens at http://localhost:5173)
npm run dev

# 3. Build for production
npm run build
```

## Deploy to Cloudflare Pages via GitHub

### Step 1 — Push to GitHub

```bash
# Initialize git repo
git init
git add .
git commit -m "Initial commit: DiffLens text compare tool"

# Create repo on GitHub (use GitHub CLI or do it manually at github.com)
gh repo create difflens --public --source=. --push

# Or manually:
git remote add origin https://github.com/YOUR_USERNAME/difflens.git
git branch -M main
git push -u origin main
```

### Step 2 — Connect to Cloudflare Pages

1. Go to [Cloudflare Dashboard](https://dash.cloudflare.com)
2. Click **Workers & Pages** in the left sidebar
3. Click **Create** → **Pages** → **Connect to Git**
4. Authorize Cloudflare to access your GitHub account
5. Select the **difflens** repository

### Step 3 — Configure Build Settings

When Cloudflare asks for build settings, enter:

| Setting              | Value         |
|----------------------|---------------|
| Framework preset     | Vite          |
| Build command        | `npm run build` |
| Build output directory | `dist`      |
| Node.js version      | 18 (or higher)|

Click **Save and Deploy**.

### Step 4 — Done!

Cloudflare will build and deploy your site. You'll get a URL like:
```
https://difflens.pages.dev
```

Every future `git push` to `main` will auto-deploy.

### Optional: Custom Domain

1. In Cloudflare Pages → your project → **Custom domains**
2. Click **Set up a custom domain**
3. Enter your domain (e.g., `difflens.yourdomain.com`)
4. Cloudflare handles DNS + SSL automatically

## Project Structure

```
difflens/
├── public/
│   └── favicon.svg          # App icon
├── src/
│   ├── main.jsx              # React entry point
│   └── App.jsx               # Entire app (diff engine + UI)
├── index.html                # HTML shell
├── package.json              # Dependencies & scripts
├── vite.config.js            # Vite configuration
├── .gitignore                # Git ignore rules
└── README.md                 # This file
```

## Privacy Guarantee

- Zero network calls for user data
- No analytics, no tracking, no cookies
- No localStorage or sessionStorage
- All diff computation runs in-browser via JavaScript
- Close the tab = data is gone from memory

## License

MIT
