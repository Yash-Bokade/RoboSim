# Project service

The lab uses the same host for the browser app, its assets and the JSON API. Run `npm ci`, `npm run build` and `npm start` in `app/` with Node 24 and open `http://localhost:3030`. For local development, start `npm run api` and `npm run dev` in separate terminals. Use the Vite URL in that case. The dev proxy sends API requests to port 3030.

## Storage and sessions

- Projects saved from **Account** live in a SQLite database. A new save creates a separate project. **Save version** writes a revision to an existing project after checking its current version. **Open** makes a local working copy. The service keeps the last 25 versions of each project, with up to 100 projects per account.
- **Share** creates a separate snapshot containing the entire project including code and firmware. Anyone who has the link can read and copy the snapshot. Changes and deletions of the original do not change the snapshot. **Revoke** removes it from the server. Guest links expire after 30 days. Guest revocation needs the same browser cookie while signed out. Accounts may keep 100 live links and guest browsers may keep 20.
- There is no password recovery or email verification service. Use unique test credentials when evaluating the app. Passwords use scrypt with a random salt. A random HttpOnly, SameSite=Lax cookie authorizes a session for seven days. Signing out invalidates the current cookie. Local working copies persist in the browser even after sign-out.
- Projects are capped at 8 MiB of compact JSON. The validator blocks API key fields and private settings. It cannot detect every secret in free text. Remove sensitive content before uploading code, firmware or other project data.

## Deployment

| Setting | Meaning |
| --- | --- |
| `HOST`, `PORT` | Listen address and port, default `0.0.0.0` and `3030` |
| `DATABASE_PATH` | Writable SQLite path, defaults to `app/data/robosim.sqlite` |
| `PUBLIC_ORIGIN` | Exact browser origin such as `https://lab.example.edu`. Set on HTTPS hosts to require the correct request origin and issue Secure cookies. |

Use a TLS terminator and persistent storage for any shared installation. Keep the database, WAL, and backups outside the static `dist` directory. Back up a live database with the SQLite backup API or `.backup`. The service is single-process and its rate limits are in memory, keyed by the connecting socket. A shared reverse proxy appears as a single client. Set appropriate quotas, upstream rate limits, access control and a retention policy before exposing registration or anonymous uploads to a large class or the internet. Use a dedicated origin and keep share tokens out of proxy logs.

## API

All JSON writes require `Content-Type: application/json`, the `X-RoboSim: 1` header and same-origin requests. DELETE accepts an empty JSON object. A server error response contains an `error` message. Read requests do not mutate projects.

| Route | Methods | Purpose |
| --- | --- | --- |
| `/api/health` | GET | Check the service |
| `/api/session` | GET | Current account email or null |
| `/api/auth/register`, `/api/auth/login` | POST | Send email and password, 12 to 256 characters |
| `/api/auth/logout` | POST | End current session |
| `/api/projects` | GET, POST | List owned projects or send a document to create one |
| `/api/projects/:id` | GET, PUT, DELETE | Read, save a document with its expected revision, or delete |
| `/api/projects/:id/versions` | GET | List available revisions |
| `/api/projects/:id/versions/:revision` | GET | Read a saved revision |
| `/api/shares` | GET, POST | List managed links or send a document to publish a snapshot |
| `/api/shares/:token` | GET, DELETE | Read a snapshot or revoke an owned link |

Run `npm test` to exercise the service on ephemeral local ports and temporary SQLite databases.
