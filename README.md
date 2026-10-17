# Guidify

Travel planning and local tour guide marketplace with **Guidify Smart Chat**: limited chat before booking,
full chat after the guide confirms.

| Part     | Stack                                                                  |
| -------- | ---------------------------------------------------------------------- |
| Frontend | React 18, Vite 6, TypeScript, Tailwind CSS 4, TanStack Query, Lucide   |
| Backend  | Node.js, Express, TypeScript, Socket.IO, Zod, JWT (httpOnly cookie)    |
| Database | MySQL 8 with Prisma 7                                                  |

---

## 1. Prerequisites

- **Node.js 20.19 or newer** (22 LTS recommended) — check with `node -v`
- **MySQL 8** (local install, XAMPP/Laragon, or `docker compose up -d` using the included file)

## 2. First-time setup

Run these in the project root (`guidify/`):

```bash
# Install everything (server + client)
npm install

# Create the server environment file
#   macOS/Linux:  cp server/.env.example server/.env
#   Windows:      copy server\.env.example server\.env
```

Open `server/.env` and set:

- `DATABASE_URL` → your MySQL user, password and database name,
  e.g. `mysql://root:@localhost:3306/guidify` for XAMPP with an empty root password.
- `JWT_SECRET` → any random string of at least 32 characters.

Then create the tables and demo data:

```bash
cd server
npx prisma migrate dev --name init   # creates the tables + generates the Prisma client
npm run db:seed                      # demo guides, travelers and reviews
cd ..
```

> The database itself must exist first. In MySQL/phpMyAdmin run: `CREATE DATABASE guidify;`

## 3. Run the app (two terminals)

```bash
# Terminal 1 — backend API + Socket.IO on http://localhost:4000
npm run dev:server

# Terminal 2 — frontend on http://localhost:5173
npm run dev:client
```

Open **http://localhost:5173**. The frontend forwards `/api` and `/socket.io` to the backend.

### Demo accounts (password: `Password123!`)

| Role     | Email                                                                  |
| -------- | ---------------------------------------------------------------------- |
| Traveler | `alice@guidify.test`, `ben@guidify.test`                               |
| Guide    | `wayan@`, `sari@`, `yosef@`, `rina@`, `dimas@`, `lalu@` + `guidify.test` |

**Try the Smart Chat flow:** log in as Alice → open Wayan's profile → *Message Wayan* → watch the quota
("You have 9 of 10 messages remaining") → *Book to unlock full chat* → in another browser (or incognito)
log in as Wayan → *Booking requests* → *Accept booking* → Alice's chat unlocks instantly.

---

## 4. Smart Chat rules

| Booking state           | Chat mode    | What users can do                                             |
| ----------------------- | ------------ | ------------------------------------------------------------- |
| No booking / `PENDING`  | Pre-booking  | 10 text messages for the traveler, 10 replies for the guide   |
| `CONFIRMED`             | Full         | Unlimited text messages                                       |
| `COMPLETED`             | Full → read  | Open for 3 days after the trip ends, then read-only           |
| `REJECTED`, `CANCELLED` | Read-only    | History stays visible; no new messages                        |

- All rules live in **`server/src/services/chatPolicy.ts`** and are used by both REST and Socket.IO.
- The quota is enforced in a database transaction that locks the conversation row
  (`SELECT … FOR UPDATE`), so simultaneous messages cannot exceed 10. Failed messages use no quota.
- A retried message with the same `clientMessageId` is stored only once.
- Attachments and location sharing are **not implemented yet**, so their controls are hidden.

**Conversation strategy (multiple trips with the same guide):** a traveler has at most one *open*
pre-booking chat per guide. Booking attaches the booking to that chat. A later trip starts a new chat,
so one trip's confirmed booking can never unlock another trip's conversation.

---

## 5. Project structure

```
guidify/
├── server/
│   ├── prisma/schema.prisma          # database models
│   ├── prisma/seed.ts                # demo data
│   ├── prisma.config.ts              # Prisma 7 config (DB URL, migrations, seed)
│   ├── src/
│   │   ├── app.ts / index.ts         # Express app + HTTP/Socket.IO server
│   │   ├── routes/                   # auth, guides, bookings, conversations
│   │   ├── services/chatPolicy.ts    # ★ who may send what, when
│   │   ├── services/chatService.ts   # ★ send message, quota, unread, read position
│   │   ├── realtime/socket.ts        # Socket.IO auth + events
│   │   └── middleware/               # auth, rate limits, error handler
│   └── tests/                        # Vitest + Supertest + socket.io-client
└── client/
    └── src/
        ├── pages/                    # Home, Guides, Guide profile, Book, Bookings, Messages, Planner, Auth
        ├── components/chat/          # Inbox list, chat panel, trip details
        ├── hooks/useRealtime.ts      # Socket.IO → React Query cache
        └── index.css                 # design tokens (warm "sun" palette)
```

## 6. API overview

| Method | Path                                   | Notes                                     |
| ------ | -------------------------------------- | ----------------------------------------- |
| POST   | `/api/auth/register`, `/api/auth/login`, `/api/auth/logout` |                      |
| GET    | `/api/auth/me`                         | `{ user: null }` when logged out          |
| GET    | `/api/guides?q=&language=&sort=`       | public                                    |
| GET    | `/api/guides/destinations`             | public                                    |
| GET    | `/api/guides/:slug`                    | public profile, tours, reviews            |
| GET    | `/api/conversations`                   | inbox with last message + unread count    |
| POST   | `/api/conversations`                   | traveler starts/reopens a pre-booking chat |
| GET    | `/api/conversations/:id`               | details + `access` (mode, quota, canSend) |
| GET    | `/api/conversations/:id/messages`      | `?before=ISO&limit=30`, oldest first      |
| POST   | `/api/conversations/:id/messages`      | `{ content, clientMessageId? }`           |
| PATCH  | `/api/conversations/:id/read`          | marks as read                             |
| POST   | `/api/bookings`                        | traveler; price is calculated on the server |
| GET    | `/api/bookings`                        | own bookings (traveler) / requests (guide) |
| POST   | `/api/bookings/:id/accept·reject·cancel·complete` | status changes             |
| POST   | `/api/bookings/:id/review`             | after a completed trip                    |

Socket.IO events: `conversation:join`, `conversation:leave`, `message:send` (with ack),
`conversation:read` → server sends `message:new`, `message:error`, `conversation:read`,
`conversation:updated`, `booking:updated`.

Errors always look like `{ "error": { "code": "QUOTA_EXCEEDED", "message": "..." } }`.

## 7. Tests

Tests delete data, so they use a **separate** database.

```bash
# once: create the test database in MySQL
#   CREATE DATABASE guidify_test;
cd server
copy .env.test.example .env.test     # macOS/Linux: cp .env.test.example .env.test
npm run test:db                      # creates the tables in guidify_test
npm test
```

Covered: starting chats, unauthorized access, 10-message limits for both sides, 11th message rejected,
failed requests not using quota, concurrent sends, PENDING vs CONFIRMED, rejected/cancelled bookings,
persistence across logout/login, Socket.IO permissions (including a socket that stays open while the
booking is cancelled), and unread counts.

## 8. Troubleshooting

- **`Invalid environment variables`** → check `server/.env` (especially `JWT_SECRET` length).
- **Cannot connect to MySQL** → is MySQL running? Is the database created? Is the password in `DATABASE_URL` right?
  Special characters in the password must be URL-encoded (e.g. `@` → `%40`).
- **`Cannot find module '../generated/prisma/client'`** → run `npx prisma generate` inside `server/`.
- **Changed `schema.prisma`?** → `cd server && npx prisma migrate dev --name describe_change`.
