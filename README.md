# Note Taking API

REST API for a note taking app with JWT authentication and role based access control.

Built with Express, TypeScript, MongoDB and Mongoose.

## Running it

MongoDB has to be reachable first. With Docker:

```bash
docker run -d --name note-taking-mongo -p 27017:27017 -v note_taking_mongo_data:/data/db mongo:7
```

Then:

```bash
npm install
cp .env.example .env      # set JWT_SECRET to something long and random
npm run seed              # optional sample data
npm run dev               # http://localhost:5000
```

Other scripts:

| Script | What it does |
| --- | --- |
| `npm run dev` | development server with reload |
| `npm run build` / `npm start` | compile to `dist` and run it |
| `npm run seed` | wipe and reload sample users, notes and posts |
| `npm run explain` | run every query through `explain()` and print the index it used |

Seeded logins:

- `admin@example.com` / `admin1234` (admin)
- `user1@example.com` … `user12@example.com` / `user1234` (users)

## Roles

| | User | Admin |
| --- | --- | --- |
| create, update, delete, list own notes | yes | yes |
| read any note | no | yes |
| list everyone's notes | no | yes |
| add, update, delete, list users | no | yes |
| view users grouped by interest | no | yes |
| write a post | yes | yes |
| read anyone's posts | yes (public) | yes (public) |

The role is read from the database on every request rather than taken from the
token, so revoking or changing a role takes effect immediately instead of when
the token expires.

## Endpoints

All responses are `{ success, data, meta?, message? }`. List endpoints accept
`?page=` and `?limit=` (default 10, capped at 100) and return a `meta` block
with `page`, `limit`, `total`, `totalPages`, `hasNextPage`, `hasPrevPage`.

### Auth

| Method | Path | Access |
| --- | --- | --- |
| POST | `/api/auth/register` | public, always creates a `user` |
| POST | `/api/auth/login` | public |
| GET | `/api/auth/me` | authenticated |

### Notes

| Method | Path | Access |
| --- | --- | --- |
| GET | `/api/notes` | own notes; admin sees all, `?owner=<id>` narrows it |
| POST | `/api/notes` | authenticated |
| GET | `/api/notes/:id` | owner or admin |
| PATCH | `/api/notes/:id` | owner or admin |
| DELETE | `/api/notes/:id` | owner or admin |

### Users

| Method | Path | Access |
| --- | --- | --- |
| GET | `/api/users` | admin |
| POST | `/api/users` | admin, can set the role |
| GET | `/api/users/grouped-by-interests` | admin, `?interest=` optional |
| GET | `/api/users/:id` | admin, or the user reading their own profile |
| PATCH | `/api/users/:id` | admin |
| DELETE | `/api/users/:id` | admin, cannot delete self, cascades to their notes |

### Posts

| Method | Path | Access |
| --- | --- | --- |
| POST | `/api/posts` | authenticated |
| GET | `/api/posts/user/:userId` | public |

## Security

- Passwords are hashed with bcrypt (12 rounds) in a `pre('save')` hook, so
  hashing also covers admin created users and password changes, not just
  registration.
- The password field is `select: false`, so it never leaves the database unless
  a query asks for it. Login is the only place that does.
- Login answers with the same message whether the email or the password was
  wrong, so the endpoint cannot be used to discover which emails exist.
- Every request body is validated with zod before it reaches a service.
- Ownership on update and delete is part of the query filter rather than a
  separate read, which removes the gap between checking and acting.

## Indexes

Every index is declared with `schema.index()` in the model files. There are six
of them plus the three `_id` indexes MongoDB creates on its own. `syncIndexes()`
runs at startup, which builds these and drops anything else, so what the code
declares is exactly what the database has.

| Collection | Index | The query it exists for |
| --- | --- | --- |
| users | `{ email: 1 }` unique | `findOne({ email })` on every login, plus the uniqueness rule |
| users | `{ createdAt: -1 }` | admin user list, sorted newest first and paginated |
| users | `{ interests: 1 }` | multikey index for the `$match` that opens the interests aggregation |
| notes | `{ owner: 1, createdAt: -1 }` | a user listing their own notes, and the admin list filtered by `?owner=` |
| notes | `{ createdAt: -1 }` | the admin list of everyone's notes, which has a sort but no filter |
| posts | `{ author: 1, createdAt: -1 }` | the `$lookup` join in the posts aggregation, and its sort |

Deliberately **not** indexed:

- `GET /api/users/:id` and `GET /api/notes/:id` read by primary key, which the
  default `_id` index already serves. A single note read also filters on
  `owner`, but `_id` narrows the query to one document, so an index covering
  both fields would not save any work.
- `role` has no index. Nothing filters by it; access control checks the role of
  the one user already loaded by the auth middleware.
- Note and post text is not indexed, because there is no search endpoint.
- There is no global "all posts" feed, so `posts` needs no `{ createdAt: -1 }`
  index. The only way to read posts is by author, which `{ author: 1, createdAt: -1 }`
  already covers.

Sorting is always on the same field the index is built on, so pagination reads
straight off the index instead of loading the collection and sorting it in
memory.

### Checking the plans

`npm run explain` runs each query and reports the chosen index. Current output:

```
login  ->  User.findOne({ email })                              email_1
admin user list  ->  User.find().sort({ createdAt: -1 })        createdAt_-1
user profile  ->  User.findById(id)                             _id_
scenario 1  ->  grouped by interests (unfiltered)               interests_1
scenario 1  ->  grouped by interests (?interest=chess)          interests_1
my notes  ->  Note.find({ owner }).sort({ createdAt: -1 })      owner_1_createdAt_-1
admin note list  ->  Note.find().sort({ createdAt: -1 })        createdAt_-1
single note  ->  Note.findOne({ _id, owner })                   _id_
scenario 2  ->  posts of one user through $lookup               author_1_createdAt_-1
```

No query reports a `COLLSCAN`, and none reports a blocking `SORT` stage.

## Aggregations

### Scenario 1: users grouped by interest

`GET /api/users/grouped-by-interests`, in
[`src/modules/users/user.service.ts`](src/modules/users/user.service.ts).

The task allows exactly one `aggregate()` call and no other method, so the
pagination total comes from a `$facet` inside the same pipeline rather than a
second `countDocuments()`.

```
$match   -> only users that have interests, or one named interest
$unwind  -> one document per user per interest
$match   -> (only when ?interest= is set) keep just that interest
$group   -> by interest, counting users and collecting them
$sort    -> biggest group first
$facet   -> the page, and the number of groups, side by side
$project -> flatten the facet into { groups, totalGroups }
```

Two details worth pointing out:

The opening `$match` uses `{ interests: { $type: 'string' } }` rather than
`{ interests: { $ne: [] } }`. Both keep users who actually have an interest, but
`$type` produces index bounds, so the stage runs as an index scan on
`interests_1`; `$ne` would force a collection scan. This matters because only
the stages before the first blocking stage can use an index, and `$unwind`
followed by `$group` is where that boundary falls.

The second `$match` after `$unwind` exists because filtering by one interest is
not the same as filtering by one user. `{ interests: 'chess' }` selects users who
like chess, but those users like other things too, and `$unwind` has just split
those out into their own documents. Without the second filter, asking for chess
also returns a cooking group and a reading group.

### Scenario 2: a user's posts through `$lookup`

`GET /api/posts/user/:userId`, in
[`src/modules/posts/post.service.ts`](src/modules/posts/post.service.ts).

```
$match   -> the one user, by _id
$lookup  -> posts where author = that _id
              sub pipeline: $facet -> the page of posts, and the total
$unwind  -> $facet always emits one document, so flatten it
$project -> { author, posts, total }
```

The pipeline starts from `users` rather than `posts` so the response can carry
the author's name and email without a second round trip. The join is an equality
match on `posts.author`, the leading field of `{ author: 1, createdAt: -1 }`, and
because `createdAt` is the second field of that same index the posts for one
author come off it already ordered newest first, which is the order the page
walks. `explain()` reports `"indexesUsed": ["author_1_createdAt_-1"]` and
`"collectionScans": 0` for the `$lookup` stage.

## Layout

```
src/
  config/       env parsing, database connection and index sync
  middlewares/  authenticate, authorize, validate, error handler
  models/       user, note, post schemas and their indexes
  modules/      auth, users, notes, posts (routes -> controller -> service)
  routes/       mounts the modules under /api
  scripts/      seed and explain
  utils/        ApiError, async handler, pagination, jwt
```

Routes only wire things up, controllers handle HTTP, and services hold the
database work, which keeps the queries and pipelines in one place.
