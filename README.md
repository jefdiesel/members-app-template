# My Club: a members-only Logos Basecamp app

A starter app for Logos Basecamp. It asks the Logos Pioneers wallet for a private proof that the
person holds a Logos Pioneers NFT, checks that proof itself on the LEZ testnet, and only then opens
its members-only screen. The app never learns which NFT, which account holds it, or any balance.

Make it yours in one command (`./rename.sh`), replace one file (`qml/members/MembersOnly.qml`), build,
and install it in Basecamp. An AI agent can do it for you step by step: point it at
[AGENTS.md](AGENTS.md).

**Status (testnet only).** The app, its backend and the proof checks work today. The wallet side,
Logos Pioneers proving membership *for other apps*, is not released yet: until it is, the app finds
today's Logos Pioneers and says "Update Logos Pioneers: this version can't prove membership for
other apps yet." Practice mode (below) walks the whole flow with a pretend wallet in the meantime.

## What it does

1. **Looks for a wallet.** It ends in one of: "Logos Pioneers Wallet found. Ready.", "No wallet
   found" (with the steps to install one), "needs its proving tools", "on another network", or
   "Update Logos Pioneers".
2. **Asks.** It shows why it asks (your `PURPOSE`) and the button "Prove I hold a Logos Pioneers
   NFT". Logos Pioneers then asks the person, and proves on their computer (about 8 minutes).
3. **Waits.** It shows the stage and the time so far, with **Stop** while the wallet still waits for
   the person.
4. **Checks the proof itself** with three reads of the testnet, through its own backend, and opens
   the members-only screen: "Valid", what it proves, what it doesn't show, and when the pass ends.
   **Check again** and **Forget pass** are there too. The pass is kept on this computer, so
   reopening the app doesn't need a new proof until it ends (1 h by default).
5. **Fails in plain words**, with **Try again**.

## Try it

You need Nix with flakes, and Basecamp 0.4.2 on a Mac with Apple silicon or on Linux x86_64.

```sh
nix build .#lgx-portable --accept-flake-config
```

`result/` then holds one `.lgx` for this machine. In Basecamp open **Package Manager**, press
**Install Local Package**, choose that file and confirm. "My Club" appears in the sidebar.

**Practice mode.** Set `PRACTICE = true` in `qml/config.mjs`, build and install again. A banner
says "Practice: no real proof", chips pick what the pretend wallet does (approve, reject, wait,
not a member, no wallet, …), and "Valid (practice)" arrives within about 10 seconds. Set it back to
`false` before you commit: a test refuses `PRACTICE = true` (`PRACTICE_OK=1 node tests/run.mjs`
while you try it).

## Make it yours

```sh
./rename.sh my_club_ui "My Club"
```

Use your own module name (3 to 40 characters: lower-case letters, digits and `_`, starting with a
letter) and the name people see. It changes `metadata.json`, `qml/config.mjs`, the backend's names
in `src/` and the titles of these two files, then runs the tests. Rename before your first release:
the wallet binds every proof to the module name.

Then:

- `qml/members/MembersOnly.qml` is the members-only part: replace it with your own. It gets
  `pass` (what was proved and until when) and can keep text on this computer through the backend.
- `qml/config.mjs` holds the purpose shown to the person (`PURPOSE`, at most 120 characters) and
  the pass length (`TTL`: `"1h"`, `"6h"` or `"24h"`).
- `src/icons/icon.png` is the icon (256×256 PNG).

## Tests

```sh
node tests/run.mjs
```

Node 18 or later, no packages. They check that `APP_ID` equals the metadata `name` (otherwise every
proof fails), that `PRACTICE` is off, that `qml/gate/` is the SDK unchanged, that every QML and JS
file runs in Basecamp's Qt JavaScript engine, that the backend only sends the three reads to the
pinned address, the gate end to end with the gate's own test vectors and the practice paths, and
`rename.sh`. CI (`.github/workflows/build.yml`) runs them and builds the Linux package.

## What's inside

```
metadata.json        the module: name, type ui_qml, backend, both wallets as optional dependencies
flake.nix flake.lock the build (logos-module-builder, pinned), with the Logos binary cache
CMakeLists.txt       the backend's build
rename.sh            give the app its own name
lidl/                the wallet calls this app uses, for the optional dependencies
src/backend.rep      the backend's four calls: rpc, nonce, keep, recall (all text)
src/backend.cpp      HTTPS to the pinned testnet address only, three read methods, a secure nonce,
                     a small store on this computer
qml/Main.qml         wallet check, ask, waiting, result, members only
qml/config.mjs       the app's settings
qml/members/         the part you replace
qml/gate/            the members gate SDK 0.2.0: don't edit (tests/gate-source.json says where it came from)
qml/kit/             buttons, fields and colours shared with the Logos Pioneers app
tests/               node tests/run.mjs, the Qt-safety lint, test vectors
```

**Why a backend?** Inside Basecamp an app's QML can't reach the network or keep files. The
backend (`src/`) does three things for the gate: it sends the three chain reads a check needs, only
to `https://testnet.lez.logos.co`; it makes the 32-byte random nonce for each request; and it keeps
the pass (and your notes) in a small file for this app only.

**Basecamp 0.4.2 notes.** It logs two DEPRECATED lines for this app: the backend runs in ui-host
(a later Basecamp moves it into a core module with `"backend": "module"`), and the QML calls the
wallet directly. Both work in 0.4.2. When there's no wallet at all, "Looking for your wallet…"
lasts about 30 seconds before "No wallet found", because Basecamp answers a call to a missing
module only when it times out.

## Licence

MIT or Apache-2.0, at your choice: [LICENSE-MIT](LICENSE-MIT), [LICENSE-APACHE](LICENSE-APACHE).
`qml/gate/` and `qml/kit/` come from the LP-0001 gate repo, under the same two licences.
