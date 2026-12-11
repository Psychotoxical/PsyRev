# PsyRev

Video review with sign-in, user management and folder sharing in the app.

## Quick start (local)

```sh
cp .env.example .env        # serves at http://127.0.0.1:8080/
docker compose up -d --build
```

Open <http://127.0.0.1:8080/> and sign in as `admin`. The password is in the
`htwicket-init` log (`docker compose logs htwicket-init`) unless you set
`CLAPSHOT_INITIAL_ADMIN_PASSWORD`. The `admin` account is created only while the
instance has no admin at all, so renaming it later is safe.

Create further accounts in the app under **Users**. Share a folder with an account
from the folder's **Share** button; that account then sees it under **Shared with me**.

## Moving from the Clapshot HTWicket recipe

The `.env` variables are the same, so an existing `.env` works unchanged. Docker
names volumes after the project (`psyrev` here), so point `CLAPSHOT_DATA_DIR` and
`HTWICKET_DATA_DIR` at the existing videos and accounts to keep them.
Administrators are the accounts with `is_admin = true` in the account data, whatever
their name; an account still named `admin` also counts as one.

## Files

| File | Edit? | Purpose |
|------|-------|---------|
| `.env` (from `.env.example`) | **yes** | configuration |
| `compose.yml` | no | the stack (Caddy, web, server, sign-in service) |
| `site.conf` | no | nginx: app, `/api` proxy, `auth_request` to the sign-in service |
| `htwicket.toml` | no | sign-in service: accounts, profile fields, forwarded headers |
