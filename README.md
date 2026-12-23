# Julbordet

Who brings what on Christmas Eve. One shared list that every guest fills in
from their own phone: write up what is needed, tap "Jag tar den" on something
nobody has taken, or add what you are bringing yourself.

Built the same way as Skafferiet (`note-keeper`): a Progressive Web App that
syncs through Firestore in real time and keeps working offline. The difference
is access. There is **no sign-in**: a table lives at a link with a long random
id, and whoever has the link is in. The first visit asks for a name, kept on
that phone; names already on the table are offered as chips, so someone
pencilled in by another guest taps their own name and finds their rows.

- **Behövs**: rows nobody has taken, each with a "Jag tar den" button.
- **Per person**: what each guest brings, your own section first.
- The ⋮ on a row hands it to someone else (for the relative without the app),
  hands it back, renames or removes it. Taking, handing back and removing all
  have Undo.
- The compose bar adds either something you bring ("Jag tar med") or something
  needed ("Behövs"); the choice sticks, so a host can type the whole wish list
  in one go.
- ⋯ → "Dela länken" opens the phone's share sheet with the table's link.
- ⋯ → "Tidigare julbord" lists the other tables opened in this browser,
  latest first. The list is stored there only (on iOS the installed app and
  Safari keep one each); nobody can look up a table they
  have not had the link to.
- Installed to the home screen, the app reopens the last table it was at.

The interface is in Swedish; code, comments and these docs stay in English.

## Stack

- [Preact](https://preactjs.com/) + TypeScript, built with Vite
- Cloud Firestore with offline persistence, no Authentication
- `vite-plugin-pwa` for the manifest and service worker
- Firebase Hosting, deployed by GitHub Actions on every push to `main`

## Develop

```sh
npm install
npm run dev        # http://localhost:5173, demo mode until Firebase is configured
npm test           # unit tests (vitest)
npm run build      # type-check and production build into dist/
npm run smoke      # drives the built app in demo mode (Playwright), saves screenshots
npm run icons      # regenerate PNG icons from public/icon.svg
```

Demo mode stores data in the browser only. Force it on a configured build
with `?demo` in the URL.

## One-time setup

1. Create a Firebase project at <https://console.firebase.google.com>.
2. **Firestore Database**: create a database in production mode.
3. **Project settings → Your apps → Add web app**: copy the config object into
   `src/firebase-config.ts`.
4. Add `.firebaserc` naming the project:
   `{ "projects": { "default": "<project id>" } }`.
5. Publish the rules: `npx firebase-tools deploy --only firestore:rules`
   (or paste `firestore.rules` under **Firestore Database → Rules**).
6. **Hosting → Get started**: click through the wizard.
7. **Project settings → Service accounts → Generate new private key**, and
   store the whole JSON file as the repository secret
   `FIREBASE_SERVICE_ACCOUNT` (Settings → Secrets and variables → Actions).
   Delete the downloaded file. Until the secret exists the workflow builds
   and tests but skips the deploy.

## Data model and access

```
tables/{tableId}             name, createdAt
tables/{tableId}/items/{id}  name, by, createdAt
```

`by` is the name of whoever brings the item, empty while nobody does. Items
are separate documents and each edit writes one field, so two guests never
overwrite each other's rows; two people taking the same row at the same moment
is last-write-wins.

`tableId` is 24 random characters (about 124 bits) and is the whole of the
access control: `firestore.rules` lets anyone get a table and its items by id,
lets nobody list tables, and checks the shape and size of every write. That is
the right strength for a potluck list and nothing more: anyone with the link
can change or remove anything, and anyone at all can create a new table. Do
not put anything private in one. The page sends no referrer, so the link does
not leak to other sites.
