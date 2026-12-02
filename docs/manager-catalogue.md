# Shared manager catalogue

Manager mode can add a bilingual item, hide/restore a temporarily unavailable
entry, and permanently remove an entry after a second confirmation. The old
red/green controls and the `wineStock` listener/writes are no longer used.
Existing Firebase stock records are not deleted or automatically migrated.
Site enable/disable and remote-lock settings remain separate and continue to
use Firebase.

## One-time Firebase setup

The code does not grant itself permission to change your Firebase project.
Complete these steps in the existing **tin-lung-heen-wine-stock** project:

1. In Authentication, enable **Email/Password** and add the deployed
   hostname (`tlhwineteam.github.io`) to authorised domains. Create three
   users: `benson@tin-lung-heen-wine-stock.firebaseapp.com`,
   `marco@tin-lung-heen-wine-stock.firebaseapp.com`, and
   `jin@tin-lung-heen-wine-stock.firebaseapp.com`. These are login identifiers,
   not mailboxes. Set a different strong password per account in Firebase;
   never put passwords or short PINs in GitHub or the database. Distribute
   passwords privately; resets for these aliases are administered in Firebase.
2. Back up the current database rules. Review and apply
   [`firebase-catalogue.rules.json`](firebase-catalogue.rules.json). The supplied
   rules allow public catalogue reads, restrict writes to the manager allowlist,
   require an immutable authenticated audit record with every catalogue change,
   keep legacy shared avatar assignments private,
   preserve the existing read-only remote-lock and site-enabled settings and
   read-only `test` node, and disable old stock access. If the database has additional applications or
   existing administrative write requirements, merge them deliberately.
   **Do not leave a public `.write: true` on an ancestor:** child rules cannot
   revoke an ancestor's permission.
   **The updated rules are required, not optional.** Deploy them together with
   this app version before relying on audit history.
   Old app versions cannot make unlogged edits under the new rules; reload
   existing manager tabs. The app does not deploy rules or migrate the database
   itself. Existing catalogue records without history remain readable and
   accept their next correctly audited update; no destructive reset or
   fabricated history/backfill is needed.
3. Upload matching `index.html`, `js/app.js`, `js/catalogue.js`,
   `css/style.css`, `css/manager-terminal.css`, `js/guest-layout.js`, `js/guest-theme.js`,
   `css/guest-themes.css`, `images/guest-christmas.svg`, and
   `images/guest-lunar-new-year.svg`. Keep the script order and matching asset
   query versions.
   Existing open tabs need to reload this version before they can receive
   catalogue updates. This is an update bundle, not a full-site replacement;
   retain existing images, fonts, logos, and other assets.
4. In Realtime Database, add each of those three UIDs from **Authentication →
   Users** to `catalogueManagers/<UID>` with the Boolean value `true`, not the
   string `"true"`. Self-registration alone never grants access. Remove
   retired Google account UIDs from the allowlist after verifying the new
   accounts, or keep them only if they are still separately authorised.
5. On the HTTPS site, select the lock button and sign in with a manager name
   (case-insensitive) and its Firebase password. Check that the top right shows
   the signed-in name and the toolbar
   says **Live Firebase catalogue**. Open a second device in customer mode,
   add a test entry, hide it, restore it, then delete it. Confirm each update
   appears on the second connected device without a reload.
   Open **Change history** while signed in and verify all four actions,
   identities and times. Publish a test theme and layout and confirm the same
   history identifies who published each change. Anonymous customers must
   not be able to read history or legacy avatar assignments.

Manager Mode requires a Firebase sign-in and the server-side allowlist. When
the welcome screen reaches 100%, select **Enter** to open Manager Mode or
**Cancel** to sign out without entering. Click the name at the top right to
lock and sign out. Reloading the tab or reaching
eight hours requires another sign-in. Customers do not sign in.

## Guest themes

Open **Change theme** in Manager Mode and choose **Default**, **Christmas**,
or **Chinese New Year**. **Preview guest view** opens a new tab in guest mode,
without changing the current live theme. The preview tab is always in guest mode.
Christmas snow drifts briefly inside the page header without an on-screen
control. It is hidden when the device requests reduced motion.

In Manager Mode, select the **Master Wine List** heading to open the analysis
of the live guest catalogue. Guests see a non-interactive heading.

To switch the theme across guest devices, sign in with an authorised manager
account and select **Publish to guests**. Publishing requires the `settings`
and `wineCatalogue/auditV1` updates in the supplied rules file. Merge those
changes without replacing unrelated permissions. No database entry is
required to start: an unset value uses **Default**. Connected guests receive
changes without reloading; returning offline devices use their last known
theme. Choose and publish **Default** to end a seasonal theme. There is no
automatic calendar switch. Manager Mode and the PDF are not rethemed.

## Guest wine list structure

Open **Edit wine list structure** in Manager Mode. Use the up/down arrows to
reorder categories and **Hide** to remove a category page from guest view.
Use **Restore** to bring it back in its previous position, or **Restore
original layout** to reset all categories to their original order and
visibility. Changes only take effect when an authorised manager selects
**Publish to guests**. At least one category must stay visible.

The published order applies to the guest sidebar, bottom page strip, and
swipe navigation. Hidden categories are also excluded from guest search and
the Manager Mode analysis of the guest list. Wines listed separately in another visible category
remain visible there. All categories stay available for staff editing; no
wine records, PDF, or `wines.js` export are changed by hiding a page.

To enable audited publishing, merge the `settings` and `wineCatalogue/auditV1` updates from
[`firebase-catalogue.rules.json`](firebase-catalogue.rules.json) into the live
Realtime Database **Rules** without replacing unrelated permissions. No data
entry is needed. Connected guest devices receive published changes
automatically; returning offline devices use their last known layout. If
another manager publishes while the editor is open, load the live layout
before making further edits.

## Service workflow

- **Add item:** choose an existing category and section, then enter vintage or
  identifier, English and Traditional Chinese names, and price. An optional
  glass price creates separate glass/bottle prices; otherwise only the amount
  is displayed. An optional size supports nonstandard formats. The Wine of the
  Month layout has one featured slot; delete its previous entry before adding
  a replacement.
- **Manage item > Hide temporarily:** removes that entry from customer browsing,
  search, and the active selection count. Managers still see it with a hidden
  label and can restore it. This applies to the selected listing; an independent
  listing of the same wine in another category is managed separately.
- **Manage item > Delete permanently:** requires a separate confirmation.
  The entry disappears from both manager and customer catalogues and subsequent
  exports. Firebase retains the underlying source/addition and a deletion
  marker to prevent it reappearing after reload; this is catalogue removal,
  not an irreversible database purge.
- **Change history / 更新紀錄:** authorised signed-in managers can inspect
  added, hidden, restored and deleted listings. Each entry retains its
  item/vintage/bilingual names/prices, category and section snapshot, the
  authenticated Firebase UID, and the name/email in that account's signed
  Firebase ID token at the time of the change. Theme and layout publications
  record the previous and new values in the same private history. The name
  shown for the three manager accounts is derived from the verified login.
  Existing history is not rewritten.

If **Change history** shows `PERMISSION_DENIED`, Firebase refused the private
read; it does not mean the history is empty or erased. Confirm the manager
account is authorised. If that account can open the dialog but still gets
the error, ask the administrator to verify that the live database has the
current `wineCatalogue/auditV1` read rule and that the signed-in UID is
allowlisted. Reload history after correcting access.

The app waits for the server to acknowledge a save before closing the form.
Permission/network errors are shown, not reported as successful saves. Edits
are disabled when offline, disconnected, still loading, or unauthorised.
An in-flight save interrupted by connectivity loss may remain pending until
Firebase reconnects: keep the page open and wait for confirmation. Connected
clients receive updates via Firebase's value listener; offline clients catch up
after reconnecting. This is not a guarantee of zero network latency.

Browser storage is only a cache for offline reading. Shared edits live under
`wineCatalogue/v1`, so clearing one device's cache does not delete the shared
catalogue. Each item change uses a separate SHA-256-keyed record; atomic
multi-location updates prevent different entries edited on different devices
from replacing one another. Previously exported additions are deduplicated by
their persistent identifiers when the updated source is published.

## Audit storage and access

The public listener still reads only `wineCatalogue/v1`. Audit records live at
the **private sibling** `wineCatalogue/auditV1/<push ID>` and are never included
in public catalogue downloads, exports or the browser's offline catalogue
cache. Opening the history dialog starts a separate manager-only query:
`orderByChild('at').limitToLast(100)`. The rules require this ordering and a
positive limit no greater than 100, with an `at` index.

The dialog is a **live recent window**, not all history and not paginated
access to older records. It shows the latest 100 records by server timestamp,
newest first; equal timestamps are ordered by record key. As new records
arrive, older records can leave this window but remain stored in Firebase.
Times are displayed in the viewing device's time zone with the zone shown.
An empty history does not mean the catalogue was never changed: events before
this feature was deployed were not recorded. Loading, permission/read errors,
offline access and the empty state have explicit messages. Close, sign-out,
manager lock and permission loss detach the private listener and clear its
in-memory displayed records; history is not persisted to localStorage.

Each change and its audit are one atomic multi-location Firebase update at
`wineCatalogue`: item records point to a fresh `auditId`, the audit points
back to its target record/key and action, and `v1/lastAuditId`/`updatedAt`
point to that update. Shared theme and layout publications commit the setting,
its audit pointer, and the private history record in one Firebase update. The
rules reject the write if the prior value changed since the editor loaded it.
Timestamps use Firebase server time.
The rules reject missing/mismatched/reused audit IDs, actor UID/name/email
forgery, changes to deleted markers, physical marker removal, and editing or
deleting existing audit records. A rejected audit rejects the entire save;
the app waits for server acknowledgement before reporting success.

Rules match new-addition item snapshots to their new item. Base wine
descriptions are bundled in `data/wines.js`, not authoritative server records,
so the server cannot independently attest those descriptive snapshots or
recompute the client's SHA-256 listing key. For existing entries the app
captures their selected snapshot, and rules enforce the mutation key/action
coupling. These logs are append-only for normal clients, **not** a
cryptographically tamper-proof compliance ledger: Firebase administrators
and Admin SDK credentials can bypass rules, change source files, or delete
database records. Preserve administrative access controls and database backups.
There is no automatic history pruning or expiry.

## Manager presentation

The manager console uses the terminal palette, including the sign-in dialog
and short welcome animation. The name button locks the console. Firebase
Authentication and the allowlist govern catalogue editing and private history.

The former cyberpunk UI, Ice Dragon, Cosmic Wheel, and Cyber Wolf are preserved
in the separate `TLH-cyberpunk-manager-restore.zip`, kept outside the repository.
The old scripts, artwork, and font are not part of the launch site. Follow
`RESTORE.md` inside the ZIP for a standalone offline preview. To bring the
theme back to a newer site, port the old presentation code on a test branch
instead of overwriting newer app files.
Existing local avatar choices and Firebase records are left untouched.

## PDFs and backups

Live web changes do **not** rewrite an existing PDF or GitHub file.

1. While online with a loaded catalogue, choose **Export wines.js**.
2. Save the download as repository `data/wines.js`.
3. From the project root, run `make -f tools/Makefile pdf-update`, then publish
   `data/wines.js` and the regenerated `TLH-Master-Wine-List.pdf`.

The export preserves hidden items as `catalogueHidden: true` so they can be
restored. The PDF loader excludes those items. Deleted items are omitted.
Publishing an exported source does not add a second copy of shared additions.
If the featured wine is hidden/deleted, the PDF retains the welcome cover and
omits Wine of the Month from the overview rather than promoting an unrelated wine.

Keep periodic downloaded exports and Firebase backups. Do not clear the shared
`wineCatalogue/v1` node as a stock reset: it holds additions and deletion
markers, not just temporary availability.

## Development checks

Run `python3 -m unittest discover -s tools -p 'test_*.py'` and
`make -f tools/Makefile pdf-update` from the project root.
Serve the repository locally (for example `python3 -m http.server 8766`) and
open `tools/test_manager_catalogue.html` in a browser to exercise two isolated
clients, concurrent edits, permissions, cache failures, and export/deduplication
without writing to the restaurant's database. It also runs bounded history/
listener-cleanup checks, avatar transaction contention/switching checks, and
`test_catalogue_audit_rules.js`, which evaluates the supplied rule expressions
against deterministic before/after snapshots. This last helper is **not the
Firebase Rules Emulator** and does not prove deployment/compilation semantics.
Check the rules in the Firebase Rules Emulator or console before deployment,
including denied unlogged writes, UID/name/email spoofing, log overwrite/delete,
unbounded/anonymous history reads, duplicate avatar ownership and takeover.

Open `tools/test_manager_catalogue_ui.html` for the isolated full app UI suite.
It removes the production Firebase SDK scripts and uses only mock data, covering
bilingual history loading/empty/error states, safe escaping, manager lock,
and launch console rendering without the archived animations.
Browser UI checks are also available
in `tools/test_manager_catalogue_ui.js`; load the script in the app preview and
await `runCatalogueUITests()`. They use a mock database and restore app state.

These are deterministic client tests, not a substitute for deploying the
Firebase rules and checking two real signed-in/anonymous devices.
