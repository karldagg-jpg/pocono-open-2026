# Switching on organizer sign-in

Organizer sign-in is built but **off**. While `ORGANIZERS` in
`src/lib/organizers.js` is empty, the app uses the admin PIN, as it always has.
Once there's an email on the list, the PIN is gone. Setting up a weekend then
needs an organizer signed in by an emailed link. Scoring, the board and signing
cards stay open to everyone.

Do the steps in this order. Steps 1–5 are safe on their own. Step 6 is the one
that locks things down.

## 1. Choose the organizer email(s)

Use the address you'll sign in with on your phone. You can add more than one.

## 2. Turn on email-link sign-in in Firebase

Firebase console → project **pvgc-league** → **Authentication** → **Sign-in method**:

- **Email/Password** must be enabled, with **Email link (passwordless sign-in)**
  switched on. The app sends a link and never asks for a password.
- Leave **Anonymous** enabled. Every golfer is signed in anonymously, and that's
  how they score.

## 3. Allow the app's web address

Authentication → **Settings** → **Authorized domains** → **Add domain**:

    karldagg-jpg.github.io

The sign-in link brings you back to `https://karldagg-jpg.github.io/pocono-open-2026/`.
Without this domain the app shows "This web address isn't allowed to sign in yet".

## 4. Put the email in the app and publish it

In `src/lib/organizers.js`:

```js
export const ORGANIZERS = ["you@example.com"];
```

Commit and push to `main`. GitHub Pages rebuilds the site on its own
(`.github/workflows/main.yml`).

Then check it on your phone. Open the app, go to **Players**, and you should see
**Organizer sign-in**. Send yourself the link. On an iPhone home-screen app, copy
the link from the email and paste it into the box; tapping it opens Safari instead.
Once you're signed in, the header shows **Organizer · Sign out**.

Do this before step 6. If the rules went live first, the published app would
still be using the PIN, and setup changes would be refused with no way to sign in.

## 5. Put the same email in the database rules

In `~/PVGC-2026/firestore.rules`, in `function poconoOrganizer()`, replace
`'REPLACE_WITH_ORGANIZER_EMAIL'` with your address, **in lower case**. The rule
lower-cases the signed-in email before it compares:

```
request.auth.token.email.lower() in ['you@example.com']
```

If golfers should be able to send in their own index from Home, also make the
change in `docs/rules-change.md`. Without it, their **Send** is refused once the
rules are live.

Keep the two lists the same. The app hides what the rules refuse.

## 6. Deploy the rules

From `~/PVGC-2026`:

```sh
npm install -g firebase-tools     # once, if `firebase` isn't installed
firebase login                    # opens a browser; sign in with the Google account that owns pvgc-league
firebase deploy --only firestore:rules --project pvgc-league
```

There's no `.firebaserc` in that repo, which is why `--project pvgc-league` is
given. This file holds the rules for **both** apps. Note that the PVGC block in
it also stops anonymous sessions, so `scripts/recover-mackenzie.cjs` in that repo
(it signs in anonymously) will stop working.

The rules haven't been run in the emulator, because there's no Java on this Mac.
To test first, install Java and run `firebase emulators:start --only firestore`.

## 7. After it's on

- Scripts that change setup (`finalize-weekend`, `restore-weekend`, and
  `relock-weekend --write`) need you signed in. Run them with
  `POCONO_EMAIL=you@example.com`. They email a link; paste it into the terminal.
- **Pocono 2026 is not marked archived right now.** A dry run on 2026-12-29 of
  `node scripts/relock-weekend.mjs pocono-2026` said so. To make it read-only
  again, run:

  ```sh
  POCONO_EMAIL=you@example.com node scripts/relock-weekend.mjs pocono-2026 --write
  ```

  It changes only `weekends/_index` → `pocono-2026.archived`, then reads it back.
  You can also tap **Archive** in the header as an organizer.

## To switch it off again

Empty the list in `organizers.js` and publish. The app goes back to the PIN.
The rules would still refuse golfers' setup changes, so also deploy rules with
the old weekends block, or with your email kept in `poconoOrganizer()` so you can
still sign in.
