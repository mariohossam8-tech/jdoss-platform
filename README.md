# JDOSS Events · Creative Event Experience Platform

Luxury agency website, wedding and corporate design libraries, admin workspace and background AI processing for JDOSS Events.

## What’s in phase 1

**Website:** cinematic home, Wedding and Corporate libraries (masonry, editorial, slideshow and immersive full-screen views, colour/style/theme/event/setting/year/production/tag filters, search), design detail pages with full-screen viewer and before/after slider, collections, portfolio, services, AI studio overview, inquiry form.

**Workspace (`/admin`):** roles (Super Admin, Creative, Production, Management); dashboard with recent uploads, edits, favourites, AI history, team activity and storage; design editor with streaming uploads (unlimited files, images to 60 MB, video to 8 GB, live progress, retry), drag-to-reorder, replace, delete, cover, roles (gallery / reference / before / after), auto-extracted colour palettes; bulk publish / archive / favourite / feature / move / add to collection / AI analyse / delete; categories (create, rename, reorder, delete with move); collections; team accounts; encrypted API key settings; background job monitor with retry; inquiries; search across everything.

**Worker:** Postgres-backed job queue (no Redis). Video uploads get real ffprobe metadata and an ffmpeg poster frame. “AI design analysis” sends a design’s photos to Claude and proposes name, description, style, theme, materials and tags, which a person reviews and applies.

## Stack

Next.js 15 (App Router) · PostgreSQL + Prisma · local disk or any S3-compatible storage · sharp for image variants · ffmpeg · Anthropic SDK · Tailwind CSS 4.

## Run locally

```bash
cp .env.example .env            # set DATABASE_URL and APP_SECRET
npm install
npx prisma migrate deploy
npm run seed                    # categories, 4 team accounts, 2027 Ideas content
npm run dev                     # http://localhost:3000
npm run worker                  # second terminal
```

## Deploy (one Docker server)

```bash
cp .env.example .env            # APP_URL, APP_SECRET, POSTGRES_PASSWORD
docker compose up -d --build
docker compose exec web npm run seed
```

Put a TLS proxy (Caddy, Nginx, or Railway’s built-in domain) in front of port 3000. On Railway, deploy this repo twice from the same Dockerfile (`ROLE=web` and `ROLE=worker`), add a Postgres plugin, and attach one volume at `/data/storage` to the web service, or use S3/R2 storage so both services share media.

Then sign in at `/admin`, change the seeded passwords under Team & roles, and add the Anthropic key under Integrations.
