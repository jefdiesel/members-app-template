// SPDX-License-Identifier: MIT OR Apache-2.0
// This app's settings. rename.sh sets APP_ID and DISPLAY_NAME (and metadata.json with them);
// change the rest by hand. tests/run.mjs checks every value.
// Plain JavaScript for Qt's engine: var, no arrow functions, no optional chaining, no spread.

/// This app's module name. It must equal "name" in metadata.json: the wallet binds every proof
/// to it, so a different value fails every proof.
export var APP_ID = "my_club_ui"

/// The app's name as people see it. It must equal "display_name" in metadata.json.
export var DISPLAY_NAME = "My Club"

/// The collection a member holds an NFT of. Version 1 proves only Logos Pioneers.
export var COLLECTION = "BbxXG4eshE44L9CyyRfvGp9Cf8RucgEMoaNBWgDJk4mb"

/// Why the app asks, shown on the wallet's approval sheet: 1 to 120 characters.
export var PURPOSE = "Open the members' lounge"

/// How long a pass lasts: "1h", "6h" or "24h".
export var TTL = "1h"

/// Practice mode: a pretend wallet and chain, so the whole flow runs in seconds with no real
/// proof. Never release with true: the tests fail while it is on.
export var PRACTICE = false

/// The practice path to start with (qml/gate/stub.mjs lists them all).
export var PRACTICE_AS = "approve"

/// Where people get the Logos Pioneers wallet: its Basecamp package list.
export var WALLET_PACKAGE_LIST = "https://logos-names.wrapit.workers.dev/basecamp/logos-repo.json"

/// The practice paths offered as buttons while practice mode is on.
export var PRACTICE_PATHS = ["approve", "reject", "wait", "request_expires", "no_wallet", "old_wallet",
    "prover_missing", "not_member", "fee_reserve", "replaced", "ends_soon", "chain_down"]
