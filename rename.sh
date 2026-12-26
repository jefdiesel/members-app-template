#!/usr/bin/env bash
# SPDX-License-Identifier: MIT OR Apache-2.0
# Give this app its own name, then run the tests:
#
#     ./rename.sh my_club_ui "My Club"
#
# The first argument is the module name (3 to 40 characters: a lower-case letter, then
# lower-case letters, digits or _). The second is the name people see (1 to 40 characters).
# It changes every place the name lives: metadata.json (name, display_name, description, main),
# qml/config.mjs (APP_ID, DISPLAY_NAME), the backend's names in src/ (the name in PascalCase,
# which Basecamp registers for every app at once), and the titles of README.md and AGENTS.md.
#
# Rename before your first release. The wallet binds every proof to the module name, so a later
# rename makes saved passes, and any Registry or LNS records, point at the old name.
#
# --no-test skips the tests at the end (tests/run.mjs uses it on a copy of the repo).

set -euo pipefail
cd "$(dirname "$0")"

if [ $# -lt 2 ] || [ $# -gt 3 ] || { [ $# -eq 3 ] && [ "$3" != "--no-test" ]; }; then
  echo 'Usage: ./rename.sh <module_name> "<Display Name>"    for example: ./rename.sh my_club_ui "My Club"' >&2
  exit 2
fi
if ! command -v node >/dev/null 2>&1; then
  echo "rename.sh needs Node.js 18 or later: install it, then check that \`node --version\` answers." >&2
  exit 1
fi

RENAME_NAME="$1" RENAME_DISPLAY="$2" node --input-type=module - <<'EOF'
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const name = process.env.RENAME_NAME;
const display = process.env.RENAME_DISPLAY.trim();
const known = ['names', 'names_ui', 'logos_pioneers', 'logos_pioneers_core', 'faucet_ui', 'members_door_ui'];
function refuse(why) { console.error(`Not renamed: ${why}`); process.exit(1); }

if (!/^[a-z][a-z0-9_]{2,39}$/.test(name)) {
  refuse(`"${name}" isn't a module name. Use 3 to 40 characters: a lower-case letter first, then lower-case letters, digits or _ (for example my_club_ui).`);
}
if (known.includes(name)) refuse(`"${name}" is another module's name. Pick one of your own.`);
// The builder turns the name into C++ identifiers without escaping them.
const cpp = ('alignas alignof and and_eq asm auto bitand bitor bool break case catch char char8_t char16_t char32_t class '
  + 'compl concept const consteval constexpr constinit const_cast continue co_await co_return co_yield decltype default '
  + 'delete do double dynamic_cast else enum explicit export extern false float for friend goto if inline int long '
  + 'mutable namespace new noexcept not not_eq nullptr operator or or_eq private protected public register '
  + 'reinterpret_cast requires return short signed sizeof static static_assert static_cast struct switch template this '
  + 'thread_local throw true try typedef typeid typename union unsigned using virtual void volatile wchar_t while xor xor_eq').split(' ');
if (cpp.includes(name)) refuse(`"${name}" is a C++ keyword, which breaks the build. Pick another name.`);
if (display === '' || Array.from(display).length > 40) refuse('the display name is 1 to 40 characters.');
if (/[\u0000-\u001f\u007f-\u009f"\\`]/.test(display)) refuse('the display name can\'t have quotes, backslashes, backticks or control characters.');

// The builder's PascalCase (logos-view-generator): split on anything not a letter or digit.
const pascal = (n) => n.split(/[^A-Za-z0-9]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join('');

const meta = JSON.parse(readFileSync('metadata.json', 'utf8'));
const oldName = meta.name;
const oldDisplay = meta.display_name;
const oldPascal = pascal(oldName);
const newPascal = pascal(name);
if (oldName === name && oldDisplay === display) { console.log(`Already named ${name} ("${display}"): nothing to change.`); process.exit(0); }

// Read everything first, so a problem leaves every file as it was.
const files = {};
const edit = (path, change) => {
  const before = files[path] !== undefined ? files[path] : readFileSync(path, 'utf8');
  const after = change(before);
  files[path] = after;
};
const swap = (text, from, to, what) => {
  if (!text.includes(from)) refuse(`couldn't find ${what}. Was it changed by hand?`);
  return text.split(from).join(to);
};

// metadata.json: keep its layout, change the four fields.
edit('metadata.json', (t) => {
  t = swap(t, `"name": ${JSON.stringify(oldName)}`, `"name": ${JSON.stringify(name)}`, 'metadata.json "name"');
  t = swap(t, `"display_name": ${JSON.stringify(oldDisplay)}`, `"display_name": ${JSON.stringify(display)}`, 'metadata.json "display_name"');
  t = swap(t, `"main": ${JSON.stringify(oldName + '_plugin')}`, `"main": ${JSON.stringify(name + '_plugin')}`, 'metadata.json "main"');
  if (meta.description.startsWith(oldDisplay + ':')) {
    t = swap(t, `"description": ${JSON.stringify(meta.description)}`,
      `"description": ${JSON.stringify(display + meta.description.slice(oldDisplay.length))}`, 'metadata.json "description"');
  }
  return t;
});
edit('qml/config.mjs', (t) => {
  t = swap(t, `export var APP_ID = ${JSON.stringify(oldName)}`, `export var APP_ID = ${JSON.stringify(name)}`, 'APP_ID in qml/config.mjs');
  return swap(t, `export var DISPLAY_NAME = ${JSON.stringify(oldDisplay)}`, `export var DISPLAY_NAME = ${JSON.stringify(display)}`, 'DISPLAY_NAME in qml/config.mjs');
});
// The backend: the .rep name and the classes made from it (MyClubUi, MyClubUiBackend, MyClubUiSimpleSource).
const ident = new RegExp(`\\b${oldPascal}(?=Backend\\b|SimpleSource\\b|\\b)`, 'g');
for (const path of ['src/backend.rep', 'src/backend.h', 'src/backend.cpp']) {
  edit(path, (t) => {
    if (path !== 'src/backend.cpp' && !ident.test(t)) refuse(`couldn't find ${oldPascal} in ${path}. Was it changed by hand?`);
    ident.lastIndex = 0;
    return t.replace(ident, newPascal);
  });
}
// The titles of README.md and AGENTS.md (their first line).
for (const path of ['README.md', 'AGENTS.md']) {
  if (!existsSync(path)) continue;
  edit(path, (t) => {
    const lines = t.split('\n');
    if (lines[0].includes(oldDisplay)) lines[0] = lines[0].split(oldDisplay).join(display);
    return lines.join('\n');
  });
}

for (const [path, text] of Object.entries(files)) writeFileSync(path, text);
console.log(`Renamed ${oldName} ("${oldDisplay}") to ${name} ("${display}").`);
EOF

if [ "${3:-}" != "--no-test" ]; then
  echo "Running the tests…"
  if node tests/run.mjs; then
    echo "Renamed, and the tests pass. Commit it: git commit -am \"Rename to $1\""
  else
    echo "Renamed, but some tests fail: read the failures above." >&2
    exit 1
  fi
fi
