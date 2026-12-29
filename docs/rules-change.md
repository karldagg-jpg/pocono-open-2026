# Proposed rules change: let golfers send an index update

**Status: proposed, not applied.** The rules live in the PVGC repo
(`~/PVGC-2026/firestore.rules`) because both apps share one Firebase project.
Nothing here has been deployed, and the PVGC repo hasn't been edited.

## Why it's needed

The organizer tools add three new fields to a weekend:

| Field | Who writes it | Allowed by today's `golferUpdate()`? |
|---|---|---|
| `indexRequests.<playerId>` | **a golfer**, from the Home screen | **No.** Golfers may only change `rounds`, `games`, `sixies`, `thursday`, `courses` |
| `buyInPaid.<playerId>` | organizer only | No, which is what we want |
| `tripInfo`, `startDate` | organizer only | No, which is what we want |
| `players` (approving an index) | organizer only | No, which is what we want |

`poconoOrganizer()` may write anything, so the organizer screens work as they are.
The one problem: once the rules are switched on, a golfer pressing **Send** on
"Your handicap index" would be refused. The app catches the error and shows
"Couldn't send", but the request wouldn't be saved.

Golfers still **can't** mark anyone paid, edit the trip info or change an index
themselves. None of those fields is on the golfer list, and this change only adds
`indexRequests`.

## The change

In `match /weekends/{docId}`, in `golferUpdate()`, add `'indexRequests'` to the
list and check it:

```diff
     function golferUpdate() {
       let before = resource.data;
       let after = request.resource.data;
       let changed = after.diff(before).affectedKeys();
-      return changed.hasOnly(['rounds', 'games', 'sixies', 'thursday', 'courses'])
+      return changed.hasOnly(['rounds', 'games', 'sixies', 'thursday', 'courses', 'indexRequests'])
         && (!('rounds' in changed) || roundsOk(before.get('rounds', {}), after.get('rounds', {})))
         && (!('games' in changed) || gamesOk(before.get('games', {}), after.get('games', {})))
-        && (!('courses' in changed) || onlyAdded(before.get('courses', {}), after.get('courses', {})));
+        && (!('courses' in changed) || onlyAdded(before.get('courses', {}), after.get('courses', {})))
+        && (!('indexRequests' in changed) || indexRequestOk(before, after));
     }
+
+    // A golfer may send in (or take back) one index update at a time, and only
+    // before the weekend's indexes lock: no round may have a handicap lock yet.
+    // The value is a handicap index: -10 (a +10) to 54. The organizer approves
+    // it in the app; nothing here changes anybody's actual index.
+    function indexRequestOk(before, after) {
+      let b = before.get('indexRequests', {});
+      let a = after.get('indexRequests', {});
+      let keys = a.diff(b).affectedKeys();
+      return keys.size() == 1
+        && a.diff(b).removedKeys().size() == 0
+        && requestOk(a[keys.toList()[0]])
+        && noRoundLocked(before.get('rounds', {}));
+    }
+
+    function requestOk(r) {
+      return r == null
+        || (r is map
+            && r.keys().hasOnly(['value', 'at'])
+            && r.value is number && r.value >= -10 && r.value <= 54
+            && r.at is int);
+    }
+
+    function noRoundLocked(rs) {
+      return unlocked(rs, '1') && unlocked(rs, '2') && unlocked(rs, '3')
+        && unlocked(rs, '4') && unlocked(rs, '5') && unlocked(rs, '6');
+    }
+
+    function unlocked(rs, r) {
+      return !(r in rs) || rs[r].get('hcpLock', null) == null;
+    }
```

The app writes exactly this shape: `{ "indexRequests.<id>": { value: 9.8, at: <ms> } }`
to send one, and `{ "indexRequests.<id>": null }` to take it back
(`src/lib/indexRequests.js`). `at` is `Date.now()`, which is an integer.

## Things it doesn't stop (accepted, worth knowing)

- **Anyone with the link can send an update for any player.** Golfers aren't
  signed in by name, so the rules can't tell who is who. The organizer approves
  every request, so a prank one gets dismissed.
- **The rules don't check the player id exists.** `players` is a list, and rules
  can't search a list of maps. The organizer screen leaves out requests for
  unknown players and has a **Clear** button for them.
- Like the existing rules, this only knows rounds `'1'` to `'6'`.

## Before deploying

The rules have never been run in the emulator: there's no Java on this Mac. If
you install Java (`brew install openjdk`), you can test them with
`firebase emulators:start --only firestore` from `~/PVGC-2026`. Then try a golfer
sending an index (should work), marking someone paid (should be refused) and
editing `tripInfo` (should be refused).
