# My Club: a guide for an AI agent

## 1. Who this is for

You are helping someone build a members-only Logos Basecamp app from this template. Only people who
hold a Logos Pioneers NFT get in, and the app never learns which NFT or which account holds it.

Go one step at a time. For each step, say what to do, then what they should see. Wait until they
see it before the next step. If they see something else, look in section 5.

You don't need to know Logos. Everything you need is in this file and in the files it names.

## 2. Rules

- Never ask for, show or handle passwords, keys, recovery words or wallet files. The person types
  those into Basecamp or Logos Pioneers themselves, never into a chat or a terminal you run.
- Testnet only. Nothing here is worth real money.
- Use only the links in this file.
- Don't edit anything in `qml/gate/`. It is the members gate SDK; a test fails if it changes.
- Change the app's name only with `./rename.sh`. Never edit `APP_ID` or the metadata `name` by hand.
- Commit small and often, one change per commit, with a message that says what changed.
- Write Qt-safe JavaScript in `.qml` and `.mjs` files: no `?.`, no `??`, no arrow functions
  (`=>`), no spread (`...`), no `async`, no generators, no BigInt (`0n`), no `.sort()`. Use
  `function () {}` and plain loops. `node tests/run.mjs` checks this.
- Keep `PRACTICE = false` in `qml/config.mjs` in every commit and every release.

## 3. What they need

- A Mac with Apple silicon and 16 GB of memory, or a Linux x86_64 computer with 16 GB.
- git, and an account on a forge (for example GitHub) for their own repository.
- Node.js 18 or later (`node --version` answers `v18` or higher).
- Nix with flakes (step 4).
- Logos Basecamp 0.4.2.
- For the real proof (steps 9 to 11): Logos Pioneers in Basecamp, with a Pioneer claimed and the
  proving tools installed. The Logos Pioneers guide covers that:
  https://nameswallet.app/pioneers/AGENTS.md

## 4. Steps

**Step 1. Get the template and keep its history.** Don't use a forge's "Use this template" button:
it squashes the history into one commit. Instead, with `<your repository>` an empty repository
they made on their forge:

```sh
git clone https://github.com/jefdiesel/members-app-template.git my-app
cd my-app
git remote rename origin template
git remote add origin <your repository>
```

You should see: a folder `my-app` with `AGENTS.md`, `README.md`, `metadata.json` and `rename.sh`
in it, and `git log --oneline` listing the template's commits.

**Step 2. Give the app its own name.** Pick a module name (3 to 40 characters: lower-case letters,
digits and `_`, starting with a letter, for example `alice_club_ui`) and the name people see.

```sh
./rename.sh alice_club_ui "Alice Club"
```

You should see: `Renamed my_club_ui ("My Club") to alice_club_ui ("Alice Club").`, then the
tests, ending in `fail 0` and "Renamed, and the tests pass."

**Step 3. Commit the rename.**

```sh
git commit -am "Rename to alice_club_ui"
```

You should see: one new commit in `git log --oneline`.

**Step 4. Install Nix.** Skip this if `nix --version` already answers.

```sh
curl -fsSL https://install.determinate.systems/nix | sh -s -- install
```

Then open a new terminal. You should see: `nix --version` answer with a version number.

**Step 5. Build the app.**

```sh
nix build .#lgx-portable --accept-flake-config
```

You should see: no error, and `ls result/` showing one file ending in `.lgx` (for example
`logos-alice_club_ui-module.lgx`). The first build downloads a lot and takes a while; later builds
take about a minute. Nix only sees files git knows about: after adding a new file, run `git add` on
it before building.

**Step 6. Install it in Basecamp.** In Basecamp, open **Package Manager** (the box icon in the
sidebar), press **Install Local Package**, choose the `.lgx` from `result/`, then press **Install**
in the window that asks (it says the package isn't signed: that's expected for your own build).

You should see: the app's orange icon in Basecamp's sidebar.

**Step 7. Open the app.** Click its icon.

You should see: the app's name, "Members only. Prove you hold a Logos Pioneers NFT to come in…",
and "Looking for your wallet…", which ends in one of these:

- "Logos Pioneers Wallet found. Ready." Go on to step 9 (or step 8 first).
- "Update Logos Pioneers: this version can't prove membership for other apps yet." This is what
  today's Logos Pioneers says (about 30 seconds after opening, when Names isn't installed). The
  wallet update that proves membership for other apps isn't released yet: do step 8, then wait for
  it.
- "No wallet found…" (after about 30 seconds). Follow the steps the app shows, then close the app's
  tab and open the app again.
- Anything else: look in section 5.

**Step 8. Try practice mode (optional).** In `qml/config.mjs` set `PRACTICE = true`, then build
again (step 5) and install again (step 6). Open the app.

You should see: an orange box "Practice: no real proof" with chips (approve, reject, wait, …) and
"Logos Pioneers Wallet found. Ready." Press **Prove I hold a Logos Pioneers NFT**. You should see
"Waiting for you in Logos Pioneers…", then "Proving on this computer", then within about 10 seconds
"✓ Valid (practice)" and the members-only screen. Try the other chips too: "reject" ends in "You
said no in Logos Pioneers", "wait" lets you press **Stop**.

Then set `PRACTICE = false` again, build and install again. Don't commit `PRACTICE = true`.

**Step 9. Ask for a real proof.** This needs the Logos Pioneers update (step 7). Press **Prove I
hold a Logos Pioneers NFT**.

You should see: "Waiting for you in Logos Pioneers…" in the app, and Logos Pioneers showing a
request that names the app (its display name and, in brackets, its module name `alice_club_ui`),
what becomes public and what stays private.

**Step 10. Approve it in Logos Pioneers.**

You should see: "Proving on this computer" in the app with the time so far, for about 8 minutes on
a Mac (longer on Linux; not measured yet), then "Sent · waiting for a block". Keep Basecamp open.

**Step 11. Back in the app.**

You should see: "✓ Valid", "You hold an NFT of Logos Pioneers.", "Until hh:mm", a Details list
(gate, slot and transaction, each with Copy), and below it the members-only screen. Close the app's tab and open the app again: it should still say "Valid" without
a new proof.

**Step 12. Make the members-only part yours.** Edit `qml/members/MembersOnly.qml` (and
`PURPOSE` in `qml/config.mjs`: the reason shown to the person, at most 120 characters). Run the
tests, build and install again.

```sh
node tests/run.mjs
```

You should see: `fail 0`, then your own content in the app after a valid proof (or in practice
mode). Commit.

**Step 13. Push to the forge.**

```sh
git push -u origin main
```

You should see: the repository on the forge with the template's commits and theirs. The CI there
runs the tests and builds a Linux package.

**Step 14. Publish (optional).** Fork https://github.com/logos-co/logos-modules-release-base, then
follow its README: edit `logos-repo.json`, run `./scripts/add-module.sh <your repository>`, and run
"Release all modules". People add the raw address of your `logos-repo.json` in Basecamp:
**Package Manager**, **Manage Repositories**, paste it, **Add**.

You should see: the app in Basecamp's **Applications** list from your package list, and it installs
from there.

## 5. When something goes wrong

| What you see | What to do |
|---|---|
| Looking for your wallet… (for half a minute) | Normal when a wallet isn't installed: Basecamp answers only after a 30-second timeout. Wait; it ends in about 30 seconds. |
| No wallet found | Package Manager, Manage Repositories, add `https://logos-names.wrapit.workers.dev/basecamp/logos-repo.json`. Then Applications, Logos Pioneers, Install. Claim a Pioneer in it, then close this app's tab and open it again. |
| Update Logos Pioneers: this version can't prove membership for other apps yet | Install the newest Logos Pioneers from Applications, then close this app's tab and open it again. Until that version is out, use practice mode. |
| Your wallet needs its proving tools | Open Logos Pioneers and press Install proving tools, then press Check again. |
| Your wallet is on another network than this app | Update Logos Pioneers and rebuild this app from the newest template. |
| You said no in Logos Pioneers / You stopped the request | Nothing happened. Press Try again when ready. |
| Nobody approved the request within 10 minutes | Press Try again, then approve in Logos Pioneers sooner. |
| Your wallet has no Logos Pioneers NFT | Claim a Pioneer in Logos Pioneers first. |
| Your wallet doesn't have enough LEZ for the network fee | Get testnet LEZ in Logos Pioneers, then try again. |
| This computer ran out of memory while proving | Close other apps (proving needs about 7.5 GB), then try again. |
| This proof was made for another app or use | `APP_ID` and the metadata `name` differ. Run `node tests/run.mjs`; rename only with `./rename.sh`. |
| Replaced by a newer proof from your wallet | The same NFT was used for another proof since. Ask again. |
| Your pass has ended | Ask again for a new one. |
| Couldn't reach the network to check the pass | Check the internet connection, then Check again. |
| This app is still starting | Wait a moment and try again. If it stays, the backend wasn't built: check `"main"` in `metadata.json` is `<name>_plugin` and rebuild. |
| The build builds for hours, or prints "ignoring the client-specified setting 'trusted-public-keys'" | Nix skipped the Logos binary cache. Build with `--accept-flake-config`. If it still prints that line, add `extra-substituters = https://cache.nix.logos.co/public` and `extra-trusted-public-keys = public:l4HrXgL4nw246+LBh2SOJyhz64BoGegOYLheT/iIAPU=` to `/etc/nix/nix.conf` (this needs an administrator), restart the Nix daemon, and build again. |
| The app opens blank, or Basecamp's log shows "Unexpected token" or "Expected token" for a `.qml` or `.mjs` file | Non-Qt-safe JavaScript (section 2). Run `node tests/run.mjs`: the Qt-safety test names the file and line. |
| A test fails on `PRACTICE` | Set `PRACTICE = false` in `qml/config.mjs`. |
| A test fails on `qml/gate/` | Something changed a gate file. Undo it: `git checkout -- qml/gate`. |
| `rename.sh` says "Not renamed" | Read its reason; pick another name. Nothing was changed. |

## 6. Facts

- Network: Logos LEZ testnet 0.4.1. Reads go to `https://testnet.lez.logos.co`, and only there.
- Zone id: `52a0e23142834d7fd34215a14622015982d3c0b2e5c0252a74addf9bb6671bcb`
- Gate program: `2fKQb6UL9dNxw7Cd9kamsfQiTF6hPgdwWCzV4SaE31je`
- NFT program: `DCRRy1brERFcJyHeUXHi84MLrwBB2gxM53kuT9Wxmw6w`
- Collection: Logos Pioneers, `BbxXG4eshE44L9CyyRfvGp9Cf8RucgEMoaNBWgDJk4mb`. Version 1 proves only
  this collection.
- Logos Pioneers package list: `https://logos-names.wrapit.workers.dev/basecamp/logos-repo.json`
- Proving time: about 8 minutes on a 16 GB Apple-silicon Mac, about 7.5 GB of memory. Linux is
  slower and not measured yet.
- Cost: one proof uses about 5.4M test LEZ (a real one used 5,288,392), and the wallet wants
  9.5M on hand. Logos Pioneers gives a new account a one-time 25M test LEZ grant, enough to claim
  a Pioneer and prove once. More test LEZ for developers is planned, not live yet.
- Pass lengths: up to 1 h, 6 h or 24 h (`TTL` in `qml/config.mjs`). A pass starts at the last
  whole 10 minutes before the person approves, so it can end about 10 minutes sooner at most. The
  pass is kept on this computer until it ends or the person presses Forget pass.
- One live pass per NFT: a newer proof from the same NFT replaces the older pass ("Replaced by a
  newer proof").
- The app learns that the person holds a Logos Pioneers NFT, and nothing else: not which NFT, not
  which account, not any balance.
- Every request names the app by its module name; Basecamp tells the wallet which app called, so an
  app can't pretend to be another.
