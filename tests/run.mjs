#!/usr/bin/env node
// SPDX-License-Identifier: MIT OR Apache-2.0
// The template's tests (Node 18 or later, no packages):   node tests/run.mjs
//
// 1. Settings: metadata.json, qml/config.mjs and the backend's names agree (APP_ID must equal
//    the metadata "name", or every proof fails), and PRACTICE is off.
// 2. The SDK in qml/gate/ is unchanged (tests/gate-source.json), and every QML/JS file is Qt-safe.
// 3. The backend (src/) sends reads only to the pinned endpoint, only the three a check needs.
// 4. The members gate, wired the way qml/Main.qml wires it, accepts the gate repo's off-chain
//    vectors through a backend that answers as src/backend.cpp does, and walks the practice paths.
// 5. rename.sh renames everything that carries the app's name, and refuses bad names.
// 6. No tracked text carries local paths, private addresses or keys.
//
// Set PRACTICE_OK=1 to run them while trying practice mode (PRACTICE = true); never in a release.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import * as Config from '../qml/config.mjs';
import * as Gate from '../qml/gate/gate.mjs';
import * as Stub from '../qml/gate/stub.mjs';
import * as Verify from '../qml/gate/verify.mjs';
import { NETWORK, COLLECTIONS } from '../qml/gate/network.mjs';
import { lintAll, lintSource } from './qt-lint.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const META = JSON.parse(read('metadata.json'));
const KNOWN_MODULES = ['names', 'names_ui', 'logos_pioneers', 'logos_pioneers_core', 'faucet_ui'];

/** The builder's PascalCase of a module name (logos-view-generator toPascalCase). */
export function pascal(name) {
  return String(name).split(/[^A-Za-z0-9]+/).filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join('') || 'Module';
}

function codePoints(s) { return Array.from(s).length; }

// ── 1. Settings ─────────────────────────────────────────────────────────────────────────

test('APP_ID in qml/config.mjs equals "name" in metadata.json (the wallet binds every proof to it)', () => {
  assert.equal(Config.APP_ID, META.name,
    'APP_ID differs from metadata.json "name": every proof would fail BINDING_MISMATCH. Rename with ./rename.sh, never by hand.');
});

test('DISPLAY_NAME in qml/config.mjs equals "display_name" in metadata.json', () => {
  assert.equal(Config.DISPLAY_NAME, META.display_name);
});

test('PRACTICE is false (a release must never ship practice mode)', () => {
  if (process.env.PRACTICE_OK === '1' && Config.PRACTICE === true) {
    console.log('# PRACTICE is on (PRACTICE_OK=1): fine while trying it out; turn it off before you release');
    return;
  }
  assert.equal(Config.PRACTICE, false,
    'qml/config.mjs has PRACTICE = true: the app would show a pretend wallet. Set it to false before you commit or release.');
});

test('metadata.json: a ui_qml app with a backend, both wallets optional, the launch intent declared', () => {
  assert.match(META.name, /^[a-z][a-z0-9_]{2,39}$/);
  assert.ok(!KNOWN_MODULES.includes(META.name), `${META.name} is another module's name`);
  assert.ok(typeof META.display_name === 'string' && META.display_name.trim() !== '');
  assert.equal(META.type, 'ui_qml');
  assert.equal(META.interface, 'universal');
  assert.equal(META.main, `${META.name}_plugin`, 'main must be <name>_plugin: without it the backend is not built');
  assert.equal(META.view, 'qml/Main.qml');
  assert.ok(existsSync(join(ROOT, META.view)));
  assert.equal(readFileSync(join(ROOT, META.icon)).subarray(1, 4).toString(), 'PNG');
  assert.equal(META.codegen.rep, 'src/backend.rep');
  assert.equal(META.codegen.backend_header, 'backend.h');
  assert.ok(existsSync(join(ROOT, 'src', META.codegen.backend_header)));
  assert.deepEqual(META.dependencies, [], 'no wallet is required: the app opens without one');
  assert.deepEqual([...META.optional_dependencies].sort(), ['logos_pioneers_core', 'names']);
  for (const dep of META.optional_dependencies) {
    const file = META.dependency_overrides[dep] && META.dependency_overrides[dep].file;
    assert.ok(file, `dependency_overrides.${dep} names its .lidl file`);
    const lidl = read(file);
    assert.match(lidl, new RegExp(`^module ${dep} \\{`), `${file} describes ${dep}`);
    assert.doesNotMatch(lidl, /\/\//, `${file}: the lidl parser takes no comments`);
    for (const m of ['get_config', 'request_membership_proof', 'membership_proof_status', 'cancel_membership_proof']) {
      assert.match(lidl, new RegExp(`method ${m}\\(`), `${file} lists ${m}`);
    }
  }
  assert.ok(META.uses.some((u) => u.intent === 'basecamp.apps.launch'), 'uses basecamp.apps.launch (to bring the wallet forward)');
});

test('qml/config.mjs: the collection, purpose, pass length and practice paths are usable', () => {
  assert.equal(Config.COLLECTION, NETWORK.collection, 'version 1 proves only Logos Pioneers');
  assert.ok(COLLECTIONS[Config.COLLECTION]);
  assert.equal(typeof Config.PURPOSE, 'string');
  assert.ok(Config.PURPOSE.trim() !== '' && codePoints(Config.PURPOSE) <= 120, 'PURPOSE is 1 to 120 characters');
  assert.doesNotMatch(Config.PURPOSE, /[\u0000-\u001f\u007f-\u009f]/);
  assert.ok(Object.prototype.hasOwnProperty.call(Gate.TTLS, Config.TTL), 'TTL is "1h", "6h" or "24h"');
  assert.ok(Gate.SCENARIOS.includes(Config.PRACTICE_AS));
  for (const p of Config.PRACTICE_PATHS) assert.ok(Gate.SCENARIOS.includes(p), `practice path ${p}`);
  assert.match(Config.WALLET_PACKAGE_LIST, /^https:\/\/[^\s"]+\/logos-repo\.json$/);
});

test('the backend\'s names follow the app name (the .rep name is registered for every app at once)', () => {
  const P = pascal(META.name);
  const rep = read('src/backend.rep');
  const first = rep.match(/class[ \t]+([A-Za-z_][A-Za-z0-9_]*)/);
  assert.ok(first, 'the .rep declares a class');
  assert.equal(first[1], P, 'the first "class" word in src/backend.rep (comments too) is the app name in PascalCase');
  const slots = [...rep.matchAll(/SLOT\((.*)\)\s*$/gm)].map((m) => m[1].trim());
  assert.deepEqual(slots, [
    'QString rpc(QString method, QString paramsJson)',
    'QString nonce()',
    'QString keep(QString key, QString value)',
    'QString recall(QString key)',
  ]);
  const h = read('src/backend.h');
  assert.match(h, new RegExp(`class ${P}Backend : public ${P}SimpleSource,`));
  assert.match(h, /#include "rep_backend_source\.h"/);
  const cpp = read('src/backend.cpp');
  for (const s of ['rpc', 'nonce', 'keep', 'recall']) assert.match(cpp, new RegExp(`QString ${P}Backend::${s}\\(`));
});

// ── 2. The SDK copy, and Qt-safe JavaScript ─────────────────────────────────────────────

test('qml/gate/ is the SDK exactly as recorded in tests/gate-source.json', () => {
  const rec = JSON.parse(read('tests/gate-source.json'));
  const files = readdirSync(join(ROOT, 'qml/gate')).sort();
  assert.deepEqual(files, Object.keys(rec.files).sort(), 'qml/gate/ holds exactly the SDK\'s files');
  for (const [f, sum] of Object.entries(rec.files)) {
    const got = createHash('sha256').update(readFileSync(join(ROOT, 'qml/gate', f))).digest('hex');
    assert.equal(got, sum, `qml/gate/${f} was changed: don't edit the SDK (take a new copy and update tests/gate-source.json)`);
  }
  assert.equal(read('qml/gate/VERSION').trim(), rec.version);
  assert.equal(Gate.VERSION, rec.version);
  assert.match(rec.commit, /^[0-9a-f]{40}$/);
});

test('Qt-safety lint: every .mjs and .qml file under qml/ is clean', () => {
  const { files, problems } = lintAll();
  assert.ok(files.length >= 15, `lint covered ${files.length} files`);
  assert.ok(files.includes('Main.qml') && files.includes('members/MembersOnly.qml') && files.includes('config.mjs'));
  assert.deepEqual(problems.map((p) => `${p.file}:${p.line}: ${p.words}`), []);
});

test('Qt-safety lint catches what breaks Basecamp, and ignores it in comments and strings', () => {
  const broken = { 'a?.b': 'optional-chaining', 'a ?? b': 'nullish', 'f(x => x)': 'arrow', 'f(...xs)': 'spread',
    'var n = 0n': 'bigint', 'p.catch(f)': 'reserved-after-dot', 'xs.sort()': 'sort', 'Math.random()': 'math-random' };
  for (const [code, rule] of Object.entries(broken)) {
    assert.ok(lintSource('x.mjs', code).some((p) => p.rule === rule), `${code} -> ${rule}`);
  }
  assert.deepEqual(lintSource('x.mjs', '// a?.b, x => y, ...\nvar s = "a ?? b ... 0n"'), []);
});

// ── 3. The backend's network rules ──────────────────────────────────────────────────────

test('src/backend.cpp reads only from the pinned endpoint in qml/gate/network.mjs, over HTTPS', () => {
  const cpp = read('src/backend.cpp');
  const pinned = cpp.match(/kRpcEndpoint = "([^"]+)"/);
  assert.ok(pinned, 'kRpcEndpoint is set');
  assert.equal(pinned[1], NETWORK.rpc, 'the backend endpoint equals NETWORK.rpc');
  assert.match(pinned[1], /^https:\/\//);
  const urls = [...read('src/backend.cpp').matchAll(/"(https?:\/\/[^"]*)"/g)].map((m) => m[1]);
  assert.deepEqual(urls, [NETWORK.rpc], 'no other address in the backend');
  assert.match(cpp, /QUrl\(QString::fromLatin1\(kRpcEndpoint\)\)/, 'requests go to kRpcEndpoint, never to a URL from QML');
  assert.match(cpp, /ManualRedirectPolicy/, 'redirects are not followed');
  assert.match(cpp, /QRandomGenerator::system\(\)/, 'the nonce comes from the system\'s secure random source');
  assert.doesNotMatch(cpp, /QSettings|Math\.random|qrand\(|std::rand/);
});

/** The params src/backend.cpp accepts for each read (a copy of its paramsProblem). */
function backendRefuses(method, params) {
  const id = (v) => typeof v === 'string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(v);
  if (!Array.isArray(params)) return 'params must be a JSON list';
  if (method === 'getAccountView') {
    const p = params[0];
    return params.length === 1 && p && typeof p === 'object' && Object.keys(p).length === 2
      && id(p.account_id) && id(p.program_account_id) ? '' : 'getAccountView takes one {account_id, program_account_id}';
  }
  if (method === 'getLastBlockId') return params.length === 0 ? '' : 'getLastBlockId takes no params';
  if (method === 'getBlock') {
    return params.length === 1 && Number.isSafeInteger(params[0]) && params[0] >= 0 ? '' : 'getBlock takes one block id';
  }
  return 'only getAccountView, getLastBlockId and getBlock are sent';
}

test('the backend\'s allowlist (copied above) matches src/backend.cpp\'s', () => {
  const cpp = read('src/backend.cpp');
  const methods = [...cpp.matchAll(/method == QLatin1String\("(\w+)"\)/g)].map((m) => m[1]);
  assert.deepEqual(methods, ['getAccountView', 'getLastBlockId', 'getBlock']);
  assert.match(cpp, /\^\[1-9A-HJ-NP-Za-km-z\]\{32,44\}\$/);
  assert.equal(backendRefuses('getTransaction', []), 'only getAccountView, getLastBlockId and getBlock are sent');
  assert.equal(backendRefuses('getBlock', ['x']), 'getBlock takes one block id');
});

// ── 4. The gate, as qml/Main.qml wires it ───────────────────────────────────────────────

/** A virtual clock: later(f, ms) queues f; run() takes jobs in time order. */
function clock(start = 1767000000000) {
  let t = start;
  let seq = 0;
  const q = [];
  return {
    now: () => t,
    later: (f, ms) => { q.push({ at: t + Math.max(0, Number(ms) || 0), seq: seq++, f }); },
    run(until, limitMs = 15 * 60 * 1000) {
      const end = t + limitMs;
      for (;;) {
        if (until && until()) return true;
        if (!q.length) break;
        let k = 0;
        for (let j = 1; j < q.length; j++) if (q[j].at < q[k].at || (q[j].at === q[k].at && q[j].seq < q[k].seq)) k = j;
        if (q[k].at > end) break;
        const job = q.splice(k, 1)[0];
        t = Math.max(t, job.at);
        job.f();
      }
      return until ? until() : true;
    },
  };
}

/**
 * Basecamp's bridge and this app's backend, as the gate sees them in Basecamp: the backend is
 * a replica whose slots answer text (here at once), and every rpc is checked against the
 * backend's allowlist and answered from `chain`.
 */
function realHost(app, chain, c) {
  const log = { reads: [], refused: [], kept: {}, calls: [] };
  const backend = {
    rpc(method, paramsJson) {
      assert.equal(typeof method, 'string');
      assert.equal(typeof paramsJson, 'string', 'every argument to the backend is text');
      const params = JSON.parse(paramsJson);
      const no = backendRefuses(method, params);
      log.reads.push(method);
      if (no) { log.refused.push(`${method}: ${no}`); return JSON.stringify({ error: no }); }
      return JSON.stringify(chain(method, params));
    },
    nonce() { return createHash('sha256').update(String(c.now()) + Math.random()).digest('hex'); },
    keep(key, value) { if (value === '') delete log.kept[key]; else log.kept[key] = value; return '{"ok":true}'; },
    recall(key) { return log.kept[key] || ''; },
  };
  const bridge = {
    module: (name) => (name === app ? backend : null),
    isViewModuleReady: (name) => name === app,
    // Basecamp 0.4.2 answers a call to a module that isn't installed only when the call times out,
    // with this text (seen in a real run).
    callModuleAsync: (module, method, args, cb, ms) => {
      log.calls.push({ module, method });
      c.later(() => cb(JSON.stringify({ error: 'timeout', method, module })), ms || 30000);
    },
  };
  return { backend, bridge, log };
}

function blockB64(blockId, timestampMs) {
  const b = Buffer.alloc(89);
  b.writeBigUInt64LE(BigInt(blockId), 0);
  b.writeBigUInt64LE(BigInt(timestampMs), 72);
  return b.toString('base64');
}

const VECTORS = JSON.parse(read('tests/vectors/offchain.json'));

test('the gate accepts both off-chain vectors through the backend, and only for their own app, purpose and nonce', () => {
  assert.equal(VECTORS.offchain.length, 2);
  for (const d of VECTORS.offchain) {
    const c = clock(1763500200000 + 5000);
    const gateB58 = Verify.b58encode(Verify.unhex(d.gate));
    const slot = '51'.repeat(32);
    const pda = Verify.b58encode(Verify.slotPda(Verify.unhex(d.gate), Verify.unhex(slot)));
    const nb = 1763500200000;
    const fact = Array.from(Verify.encodeFact({ binding: Verify.unhex(d.binding), notBefore: nb, expiresAt: nb + 3600000 }));
    const chain = (method, params) => {
      if (method === 'getAccountView') {
        const states = params[0].account_id === pda && params[0].program_account_id === gateB58 ? { [gateB58]: fact } : {};
        return { result: { nonce: 0, data: { actor_states: states } } };
      }
      if (method === 'getLastBlockId') return { result: 31089 };
      return { result: blockB64(31089, c.now()) };
    };
    const app = Buffer.from(d.caller_identity, 'hex').toString('utf8');
    const network = { ...NETWORK, zoneId: d.zone_id, gate: gateB58,
      nftProgram: Verify.b58encode(Verify.unhex(d.nft_program)), collection: Verify.b58encode(Verify.unhex(d.collection)) };
    const pass = { proof: { v: 1, app, collection: network.collection, gate: gateB58, slot,
      purpose: Buffer.from(d.purpose, 'hex').toString('utf8'), nonce: d.app_nonce, practice: false } };

    const check = (asApp, p) => {
      const host = realHost(asApp, chain, c);
      const g = Gate.create({ app: asApp, network, collection: network.collection, bridge: host.bridge, later: c.later, now: c.now });
      let out = null;
      g.verify(p, (r) => { out = r; });
      c.run(() => out !== null);
      assert.deepEqual(host.log.refused, [], 'the backend refused nothing the gate sent');
      return { out, reads: host.log.reads };
    };
    const ok = check(app, pass);
    assert.equal(ok.out.code, 'OK', d.name);
    assert.equal(ok.out.valid, true);
    assert.equal(ok.out.validUntil, nb + 3600000, 'the end time comes from the chain');
    assert.deepEqual(ok.reads, ['getAccountView', 'getLastBlockId', 'getBlock'], 'exactly the three reads');
    // A pass made for another app never checks out here.
    assert.equal(check('someone_else_ui', { proof: { ...pass.proof, app: 'someone_else_ui' } }).out.code, 'REPLACED',
      'the chain holds a binding for another app');
    assert.equal(check('someone_else_ui', pass).out.code, 'BINDING_MISMATCH', 'a pass saved for another app');
    assert.equal(check(app, { proof: { ...pass.proof, purpose: pass.proof.purpose + '!' } }).out.code, 'REPLACED');
    assert.equal(check(app, { proof: { ...pass.proof, nonce: 'ab'.repeat(32) } }).out.code, 'REPLACED');
  }
});

test('a backend that can\'t reach the network gives RPC_UNAVAILABLE, never a pass', () => {
  const c = clock();
  const host = realHost(META.name, () => ({ error: 'the network didn\'t answer within 20 seconds' }), c);
  const g = Gate.create({ app: META.name, bridge: host.bridge, later: c.later, now: c.now });
  let out = null;
  g.verify({ proof: { v: 1, app: META.name, collection: Config.COLLECTION, gate: NETWORK.gate, slot: '11'.repeat(32),
    purpose: Config.PURPOSE, nonce: '22'.repeat(32), practice: false } }, (r) => { out = r; });
  c.run(() => out !== null);
  assert.equal(out.code, 'RPC_UNAVAILABLE');
  assert.equal(out.valid, false);
});

test('with no wallet installed, the check ends in "No wallet found" after one timeout (30 s), each wallet asked once', () => {
  const c = clock();
  const host = realHost(META.name, () => ({ result: null }), c);
  const g = Gate.create({ app: META.name, bridge: host.bridge, later: c.later, now: c.now });
  const t0 = c.now();
  let done = false;
  g.check(() => { done = true; });
  c.run(() => done, 20 * 60 * 1000);
  assert.equal(g.state, 'no_wallet');
  const seconds = (c.now() - t0) / 1000;
  // Basecamp 0.4.2 gives a missing module's call only its timeout. With SDK 0.1.0 as first
  // vendored this took 6 min 50 s in a real run (get_config asked again on every timeout,
  // one wallet after the other); now every wallet is asked once, all at once.
  console.log(`# no wallet: "No wallet found" after ${seconds} s`);
  assert.equal(seconds, Gate.PROBE_MS / 1000, `one timeout (took ${seconds} s)`);
  assert.equal(seconds, 30);
  assert.deepEqual(host.log.calls.map((x) => x.method), ['get_config', 'get_config'], 'each wallet asked once');
});

/** A gate set up as qml/Main.qml sets it up, in practice mode on `path`. */
function practiceGate(path, extra = {}) {
  const c = extra.clock || clock();
  const ev = { passed: [], failed: [], ended: [] };
  const g = Gate.create({
    app: Config.APP_ID, collection: Config.COLLECTION, purpose: Config.PURPOSE, ttl: Config.TTL, remember: true,
    practice: path, later: c.later, now: c.now,
    onPassed: (p) => ev.passed.push(p), onFailed: (e) => ev.failed.push(e), onEnded: (e) => ev.ended.push(e),
  });
  return { g, c, ev };
}

function checked(g, c) {
  let done = false;
  g.check(() => { done = true; });
  c.run(() => done);
}

test('practice "approve": ready, asking, proving, then valid, with a practice pass that ends on time', () => {
  const { g, c, ev } = practiceGate('approve');
  checked(g, c);
  assert.equal(g.state, 'ready');
  assert.equal(g.words, 'Logos Pioneers Wallet found. Ready.');
  const seen = [];
  assert.equal(g.prove(), true);
  assert.equal(g.state, 'asking', 'Prove shows "Waiting for you in Logos Pioneers…" at once');
  assert.equal(g.words, 'Waiting for you in Logos Pioneers…');
  c.run(() => { if (!seen.includes(g.state)) seen.push(g.state); return g.state === 'valid' || g.state === 'failed'; }, 60000);
  assert.deepEqual(seen, ['asking', 'proving', 'valid']);
  assert.equal(ev.passed.length, 1);
  const pass = ev.passed[0];
  assert.equal(pass.practice, true);
  assert.equal(pass.proves, 'You hold an NFT of Logos Pioneers');
  assert.deepEqual(pass.hides, ['Which NFT', 'Which account holds it', 'Your balances']);
  assert.equal(pass.validUntil - pass.validFrom, Gate.TTLS[Config.TTL]);
  assert.match(g.words, /^Valid\. You hold an NFT of Logos Pioneers\. Until /);
  c.run(() => g.pass === null, Gate.TTLS[Config.TTL] + 60000);
  assert.equal(ev.ended[0].code, 'EXPIRED');
});

test('practice "reject": failed, in plain words, then Try again works', () => {
  const { g, c, ev } = practiceGate('reject');
  checked(g, c);
  g.prove();
  c.run(() => g.state === 'failed', 60000);
  assert.equal(ev.failed[0].code, 'REJECTED');
  assert.equal(g.words, 'You said no in Logos Pioneers. Nothing was proved.');
  assert.equal(g.prove(), true, 'Try again asks again');
  assert.equal(g.state, 'asking');
});

test('practice "wait": Stop withdraws the request', () => {
  const { g, c, ev } = practiceGate('wait');
  checked(g, c);
  g.prove();
  c.run(() => g.stage === 'awaiting-approval' && g.state === 'asking' && c.now() > 1767000002000, 60000);
  let withdrawn = null;
  g.cancel((w) => { withdrawn = w; });
  c.run(() => withdrawn !== null, 60000);
  assert.equal(withdrawn, true);
  assert.equal(g.state, 'failed');
  assert.equal(ev.failed[0].code, 'CANCELLED');
  assert.equal(g.words, 'You stopped the request. Nothing was proved.');
});

test('Forget pass drops the pass and its saved copy; a kept pass comes back when the app opens', () => {
  const c = clock();
  const stub = Stub.create({ scenario: 'approve', app: Config.APP_ID, later: c.later, now: c.now });
  const opts = { app: Config.APP_ID, purpose: Config.PURPOSE, ttl: Config.TTL, remember: true,
    bridge: stub.bridge, backend: stub.backend, later: c.later, now: c.now };
  const g = Gate.create(opts);
  checked(g, c);
  g.prove();
  c.run(() => g.state === 'valid', 60000);
  assert.equal(Object.keys(stub.kept).length, 1, 'the pass is kept');
  const again = Gate.create(opts);
  checked(again, c);
  c.run(() => again.state === 'valid', 60000);
  assert.equal(again.state, 'valid', 'reopening shows the kept pass, checked again on the chain');
  again.forget();
  assert.equal(again.pass, null);
  assert.equal(again.state, 'ready');
  c.run(() => Object.keys(stub.kept).length === 0, 1000);
  assert.deepEqual(stub.kept, {}, 'the saved copy is gone');
});

test('the wallet check: no wallet, today\'s wallet (too old), and a missing prover each say what to do', () => {
  const expect = {
    no_wallet: ['no_wallet', 'No wallet found. Install Logos Pioneers from Basecamp\'s package list, then open this app again.'],
    old_wallet: ['unsupported', 'Update Logos Pioneers: this version can\'t prove membership for other apps yet.'],
    prover_missing: ['needs_prover', 'Your wallet needs its proving tools (one download). Open Logos Pioneers to install them.'],
    wrong_network: ['wrong_network', 'Your wallet is on another network than this app. Update Logos Pioneers and this app, then try again.'],
  };
  for (const [path, [state, words]] of Object.entries(expect)) {
    const { g, c } = practiceGate(path);
    checked(g, c);
    assert.equal(g.state, state, path);
    assert.equal(g.words, words, path);
  }
});

test('qml/Main.qml handles every state the gate can be in, and asks the gate for everything', () => {
  const main = read('qml/Main.qml');
  for (const s of Gate.STATES) assert.match(main, new RegExp(`"${s}"`), `Main.qml mentions state ${s}`);
  for (const call of ['gate.check()', 'gate.prove()', 'gate.cancel()', 'gate.verify(', 'gate.forget()']) {
    assert.ok(main.includes(call), `Main.qml uses ${call}`);
  }
  for (const k of ['app: Config.APP_ID', 'collection: Config.COLLECTION', 'purpose: Config.PURPOSE', 'ttl: Config.TTL', 'practice: Config.PRACTICE']) {
    assert.ok(main.includes(k), `MembersGate gets ${k}`);
  }
  assert.ok(!/logos\.callModule/.test(main), 'only the gate talks to the wallet');
});

test('qml/Main.qml says until when once, and lists the pass details with Copy and no link', () => {
  const main = read('qml/Main.qml');
  // The result card says until when; the status line and the check's note don't repeat it.
  assert.equal(main.split('Words.until(').length - 1, 1, 'one "Until" line');
  assert.match(main, /text: gate\.state === "valid" \? "" : gate\.words/);
  assert.ok(!/Still valid\. Until/.test(main));
  for (const [key, value] of [['Gate', 'gate.pass.proof.gate'], ['Slot', 'gate.pass.proof.slot'], ['Tx', 'gate.pass.txHash']]) {
    assert.ok(main.includes(`key: "${key}"`) && main.includes(value), `Details shows ${key}`);
  }
  assert.ok(main.includes('clipHelper.copy()'), 'Copy puts the full value on the clipboard');
  assert.ok(!/openUrlExternally|Link \{/.test(main), 'no link to open');
});

// ── 5. rename.sh ────────────────────────────────────────────────────────────────────────

function copyRepo() {
  const dir = mkdtempSync(join(tmpdir(), 'members-app-'));
  cpSync(ROOT, dir, { recursive: true, filter: (src) => !/[\\/](\.git|node_modules|result[^\\/]*)$/.test(src) });
  return dir;
}

const renameTests = process.env.MEMBERS_SKIP_RENAME_TEST === '1' ? test.skip : test;

renameTests('rename.sh renames the app everywhere its name lives, and the renamed copy passes these tests', () => {
  const dir = copyRepo();
  try {
    const out = execFileSync('bash', ['rename.sh', 'alice_club_ui', 'Alice Club', '--no-test'], { cwd: dir, encoding: 'utf8' });
    assert.match(out, /Renamed/);
    const meta = JSON.parse(readFileSync(join(dir, 'metadata.json'), 'utf8'));
    assert.equal(meta.name, 'alice_club_ui');
    assert.equal(meta.display_name, 'Alice Club');
    assert.equal(meta.main, 'alice_club_ui_plugin');
    assert.match(meta.description, /^Alice Club: /);
    const config = readFileSync(join(dir, 'qml/config.mjs'), 'utf8');
    assert.match(config, /export var APP_ID = "alice_club_ui"/);
    assert.match(config, /export var DISPLAY_NAME = "Alice Club"/);
    assert.match(readFileSync(join(dir, 'src/backend.rep'), 'utf8'), /^class AliceClubUi$/m);
    assert.match(readFileSync(join(dir, 'src/backend.h'), 'utf8'), /class AliceClubUiBackend : public AliceClubUiSimpleSource,/);
    assert.doesNotMatch(readFileSync(join(dir, 'src/backend.cpp'), 'utf8'), /MyClubUi/);
    for (const doc of ['README.md', 'AGENTS.md']) {
      if (existsSync(join(dir, doc))) assert.match(readFileSync(join(dir, doc), 'utf8').split('\n')[0], /Alice Club/, `${doc} title`);
    }
    const r = spawnSync(process.execPath, ['tests/run.mjs'], { cwd: dir, encoding: 'utf8',
      env: { ...process.env, MEMBERS_SKIP_RENAME_TEST: '1' } });
    assert.equal(r.status, 0, `the renamed copy's tests:\n${r.stdout}\n${r.stderr}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

renameTests('rename.sh refuses bad names and leaves everything as it was', () => {
  const dir = copyRepo();
  try {
    const before = readFileSync(join(dir, 'metadata.json'), 'utf8');
    const bad = [['My_Club', 'My Club'], ['ab', 'Ab'], ['names', 'Names'], ['logos_pioneers_core', 'X'],
      ['a'.repeat(41), 'Long'], ['9club', 'Nine'], ['club-ui', 'Club'], ['good_name', ''], ['good_name', 'Say "hi"'],
      ['good_name', 'x'.repeat(41)], ['new', 'New'], ['delete', 'Delete'], ['int', 'Int']];
    for (const [name, display] of bad) {
      const r = spawnSync('bash', ['rename.sh', name, display, '--no-test'], { cwd: dir, encoding: 'utf8' });
      assert.notEqual(r.status, 0, `${name} / ${display} is refused`);
      assert.ok(r.stderr.trim() !== '', 'with a reason');
    }
    assert.equal(readFileSync(join(dir, 'metadata.json'), 'utf8'), before);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ── 6. Nothing private in the repo ──────────────────────────────────────────────────────

test('no tracked text has local paths, private addresses or keys', () => {
  const skip = /^(flake\.lock|qml\/gate\/|tests\/vectors\/|.*\.png$)/;
  const files = [];
  const walk = (d, rel) => {
    for (const f of readdirSync(d)) {
      if (['.git', 'node_modules'].includes(f) || f.startsWith('result')) continue;
      const p = join(d, f);
      const r = rel ? `${rel}/${f}` : f;
      if (statSync(p).isDirectory()) walk(p, r);
      else if (!skip.test(r)) files.push(r);
    }
  };
  walk(ROOT, '');
  const bad = [
    /\/Users\/[a-z]/i, /\/home\/[a-z]/, /\b192\.168\.\d/, /\b10\.\d+\.\d+\.\d+\b/,
    /\b100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d+\.\d+\b/, new RegExp('BEGIN [A-Z ]*PRIV' + 'ATE KEY'), new RegExp('\\bmnem' + 'onic\\b', 'i'), new RegExp('wallet' + '\\.pass'),
  ];
  for (const f of files) {
    const text = read(f);
    for (const re of bad) assert.doesNotMatch(text, re, `${f} matches ${re}`);
  }
  assert.ok(files.length > 20);
});
