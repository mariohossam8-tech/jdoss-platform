# Deploying JDOSS on Railway

One service runs both the website and the background worker, so they share one media volume.

1. **New project.** In Railway, choose *New Project → Deploy from GitHub repo → jdoss-platform*. Railway finds the `Dockerfile` and starts a build.
2. **Database.** In the same project, click *+ Create → Database → PostgreSQL*.
3. **Variables** (on the jdoss-platform service → *Variables*):
   - `DATABASE_URL` = `${{Postgres.DATABASE_URL}}`
   - `APP_SECRET` = 40+ random characters (keep a copy; never change it once API keys are saved)
   - `APP_URL` = the service's public URL, e.g. `https://jdoss-platform-production.up.railway.app` (later your own domain)
   - `STORAGE_DIR` = `/data/storage`
   - `SEED_PASSWORD` = a temporary password for the four starter accounts (optional; otherwise they are random)
4. **Volume.** On the service, *+ Create → Volume*, mount path `/data`. This keeps uploaded photos and videos across deploys.
5. **Public URL.** *Settings → Networking → Generate Domain* (port 3000). Update `APP_URL` to match, then redeploy.
6. **First-run content.** Open the service's shell (*⋯ → Shell*, or `railway ssh`) and run `npm run seed`. It creates the categories, four team accounts (admin@, creative@, production@, management@jdoss.events) and imports the 2027 Ideas designs.
7. **Sign in** at `/admin`, change the passwords under *Team & roles*, and paste your Anthropic key under *Integrations*.

Your own domain: *Settings → Networking → Custom Domain*, add the CNAME Railway shows at your DNS provider, then set `APP_URL` to it.

To split the worker into its own service later, switch media to S3/R2 storage (see `.env.example`) and deploy the repo twice with `ROLE=web` and `ROLE=worker`.
