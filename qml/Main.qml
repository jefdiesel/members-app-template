// My Club: a members-only screen behind a private proof that the person holds a Logos Pioneers
// NFT. The members gate (qml/gate/, the SDK: don't edit it) finds the wallet, asks it for the
// proof, follows it, and checks the proof with this app's own chain reads before letting anyone
// in. This file shows each step. What you change:
//   qml/config.mjs                  the app's settings (names, purpose, pass length, practice)
//   qml/members/MembersOnly.qml     what members see
//
// The screens, by gate.state:
//   checking                                     "Looking for your wallet…"
//   no_wallet, needs_prover, wrong_network,
//   unsupported                                  what to do, and Check again
//   ready                                        the purpose and the Prove button
//   asking, proving                              the step and the time; Stop while the wallet waits
//   failed                                       plain words and Try again
//   valid (a pass held)                          the result card, MembersOnly, Check again, Forget pass
//
// Every button shows something at once and ends in a plain result.
// Plain JavaScript for Qt's engine: var, no arrow functions, no optional chaining, no spread.

import QtQuick
import QtQuick.Layouts
import Logos.Theme
import "config.mjs" as Config
import "gate/network.mjs" as Net
import "gate/stub.mjs" as Practice
import "gate/words.mjs" as Words
import "gate"
import "kit"
import "members"

Item {
    id: root
    objectName: "membersApp.root"
    property Look look: Look {}
    readonly property color waitTone: Theme.isDark ? "#F5A524" : "#A15C00"

    // The line under the buttons: what came of the last thing pressed.
    property string note: ""
    property string noteKind: "plain"        // plain, good, problem
    property bool checkingPass: false
    property bool stopping: false
    // Which detail was copied last ("gate", "slot", "tx"): its button says Copied for a moment.
    property string copied: ""

    readonly property string walletLabel: Net.WALLETS[0].label
    readonly property string collectionName: Net.NETWORK.collectionName
    readonly property bool holding: gate.pass !== null && gate.pass !== undefined
    readonly property bool waiting: gate.state === "asking" || gate.state === "proving"
    readonly property bool canAsk: !holding && (gate.state === "ready" || gate.state === "needs_prover" || gate.state === "failed")
    readonly property bool walletProblem: !holding && (gate.state === "no_wallet" || gate.state === "needs_prover"
        || gate.state === "wrong_network" || gate.state === "unsupported")

    MembersGate {
        id: gate
        objectName: "membersApp.gate"
        app: Config.APP_ID
        collection: Config.COLLECTION
        purpose: Config.PURPOSE
        ttl: Config.TTL
        remember: true
        practice: Config.PRACTICE
        practiceAs: Config.PRACTICE_AS
        onStateChanged: if (gate.state !== "asking") root.stopping = false
        onEnded: function(code, words) { root.say("", "plain") }
    }

    function say(text, kind) {
        note = text
        noteKind = kind || "plain"
    }

    function kindOf(s) {
        if (s === "valid" || s === "ready") return "good"
        if (s === "checking" || s === "asking" || s === "proving" || s === "needs_prover") return "wait"
        if (s === "failed" || s === "no_wallet" || s === "wrong_network" || s === "unsupported") return "problem"
        return "plain"
    }

    function clock(seconds) {
        var s = Math.max(0, Math.floor(seconds))
        var r = s % 60
        return String(Math.floor(s / 60)) + ":" + (r < 10 ? "0" : "") + String(r)
    }

    function hidden(pass) {
        var list = pass && pass.hides ? pass.hides : []
        var out = []
        for (var i = 0; i < list.length; i++) {
            var t = String(list[i])
            out.push(i === 0 ? t : t.charAt(0).toLowerCase() + t.substr(1))
        }
        return out.join(", ")
    }

    /// Look for the wallet again.
    function checkWallet() {
        say("", "plain")
        gate.check()
    }

    /// Ask the wallet for a proof. The gate shows "Waiting for you in Logos Pioneers…" at once.
    function ask() {
        say("", "plain")
        if (!gate.prove()) say("A request is already open, or you're already in.", "problem")
    }

    /// Withdraw a request the person hasn't approved yet.
    function stop() {
        if (stopping) return
        stopping = true
        say("", "plain")
        if (!gate.cancel()) {
            stopping = false
            say("It can't be stopped now: " + walletLabel + " has started on it.", "problem")
            return
        }
        stopTimer.restart()
    }

    /// Check the pass held against the chain again.
    function checkPass() {
        if (!holding || checkingPass) return
        checkingPass = true
        say("", "plain")
        gate.verify(gate.pass, function(r) {
            root.checkingPass = false
            // The result card already says until when; the note only says the check passed.
            if (r.valid) root.say("Checked on chain: still valid.", "good")
            else root.say(r.words, "problem")
        })
    }

    /// Put `text` on the clipboard; `which` names the detail, so its button says Copied.
    function copyDetail(which, text) {
        clipHelper.text = String(text || "")
        clipHelper.selectAll()
        clipHelper.copy()
        clipHelper.text = ""
        copied = which
        copiedTimer.restart()
    }

    /// Drop the pass: the app asks again.
    function forget() {
        gate.forget()
        say("Pass forgotten. Prove again to come back in.", "plain")
    }

    /// Practice mode only: walk another path (qml/gate/stub.mjs).
    function practicePath(name) {
        gate.practiceAs = name
        say("Practice path: " + (Practice.ABOUT[name] || name), "plain")
        gate.check()
    }

    Timer {
        id: stopTimer
        interval: 10000
        onTriggered: if (root.stopping) {
            root.stopping = false
            root.say(root.walletLabel + " didn't stop it. Look there before asking again.", "problem")
        }
    }

    // The gate needs this app's backend for its saved pass and its chain reads: look again
    // once Basecamp says the backend is running.
    Connections {
        target: typeof logos !== "undefined" ? logos : null
        ignoreUnknownSignals: true
        function onViewModuleReadyChanged(moduleName, isReady) {
            if (moduleName === Config.APP_ID && isReady && !root.holding && !root.waiting) gate.check()
        }
    }

    Component.onCompleted: gate.check()

    // ── Parts ───────────────────────────────────────────────────────────────────────────

    // Inline parts don't see this file's ids, so each holds its own Look.
    component Body: Text {
        property Look look: Look {}
        textFormat: Text.PlainText
        Layout.fillWidth: true
        color: look.dim
        font.family: look.sans
        font.pixelSize: look.px(15)
        lineHeight: 1.2
        wrapMode: Text.Wrap
    }

    component Status: RowLayout {
        id: status
        property Look look: Look {}
        property string text: ""
        property string kind: "plain"
        readonly property color tone: kind === "good" ? look.good : kind === "problem" ? look.alarm
            : kind === "wait" ? (Theme.isDark ? "#F5A524" : "#A15C00") : look.ink
        Layout.fillWidth: true
        spacing: 8
        visible: text !== ""
        Text {
            textFormat: Text.PlainText
            Layout.alignment: Qt.AlignTop
            text: status.kind === "good" ? "✓" : status.kind === "problem" ? "✕" : status.kind === "wait" ? "◷" : ""
            visible: text !== ""
            color: status.tone
            font.family: look.sans
            font.pixelSize: look.px(16)
            font.weight: Font.DemiBold
        }
        Text {
            textFormat: Text.PlainText
            objectName: status.objectName + ".text"
            Layout.fillWidth: true
            text: status.text
            color: status.tone
            font.family: look.sans
            font.pixelSize: look.px(16)
            font.weight: status.kind === "plain" ? Font.Medium : Font.DemiBold
            lineHeight: 1.25
            wrapMode: Text.Wrap
        }
    }

    // One line of the pass's details: a label, the id, and Copy (no link).
    component Detail: RowLayout {
        id: detail
        property Look look: Look {}
        property string key: ""
        property string which: ""
        property string value: ""
        Layout.fillWidth: true
        spacing: 12
        visible: value !== ""
        Text {
            textFormat: Text.PlainText
            text: detail.key
            color: look.dim
            font.family: look.sans
            font.pixelSize: look.px(14)
            Layout.preferredWidth: look.px(48)
        }
        Text {
            textFormat: Text.PlainText
            objectName: "membersApp.detail." + detail.which
            // All of it when it fits, else its start and end (Copy gives all of it).
            text: detail.value
            color: look.ink
            font.family: look.mono
            font.pixelSize: look.px(13)
            elide: Text.ElideMiddle
            Layout.fillWidth: true
        }
        Action {
            objectName: "membersApp.copy." + detail.which
            look: detail.look
            label: root.copied === detail.which ? "Copied" : "Copy"
            onPressed: root.copyDetail(detail.which, detail.value)
        }
    }

    component Card: Rectangle {
        property Look look: Look {}
        default property alias content: cardColumn.data
        Layout.fillWidth: true
        implicitHeight: cardColumn.implicitHeight + 40
        radius: 8
        color: look.card
        border.width: 1
        border.color: look.line
        ColumnLayout {
            id: cardColumn
            x: 20
            y: 20
            width: parent.width - 40
            spacing: 12
        }
    }

    // ── Screen ──────────────────────────────────────────────────────────────────────────

    Rectangle { anchors.fill: parent; color: look.slate }

    // The clipboard, for the Copy buttons (a TextEdit can copy; nothing shows it).
    TextEdit { id: clipHelper; visible: false; textFormat: TextEdit.PlainText }
    Timer { id: copiedTimer; interval: 2000; onTriggered: root.copied = "" }

    Flickable {
        anchors.fill: parent
        contentHeight: page.implicitHeight + 2 * look.edge
        clip: true

        ColumnLayout {
            id: page
            x: look.edge
            y: look.edge
            width: Math.min(look.pageWidth, root.width - 2 * look.edge)
            spacing: 20

            PageHeader {
                look: root.look
                title: Config.DISPLAY_NAME
                sentence: "Members only. Prove you hold a " + root.collectionName + " NFT to come in: this app never learns which one."
                network: Net.NETWORK.label
            }

            // Practice mode: nothing here is real.
            Rectangle {
                objectName: "membersApp.practiceBanner"
                visible: gate.practice
                Layout.fillWidth: true
                implicitHeight: practiceColumn.implicitHeight + 28
                radius: 8
                color: look.raised
                border.width: 1
                border.color: root.waitTone
                ColumnLayout {
                    id: practiceColumn
                    x: 14
                    y: 14
                    width: parent.width - 28
                    spacing: 8
                    Text {
                        textFormat: Text.PlainText
                        text: "Practice: no real proof"
                        color: root.waitTone
                        font.family: look.sans
                        font.pixelSize: look.px(16)
                        font.weight: Font.DemiBold
                    }
                    Body { text: "Path: " + (Practice.ABOUT[gate.practiceAs] || gate.practiceAs) }
                    Flow {
                        Layout.fillWidth: true
                        spacing: 6
                        Repeater {
                            model: Config.PRACTICE_PATHS
                            delegate: Rectangle {
                                objectName: "membersApp.practice." + modelData
                                readonly property bool chosen: gate.practiceAs === modelData
                                implicitWidth: chipText.implicitWidth + 18
                                implicitHeight: look.px(28)
                                radius: 6
                                color: chosen ? look.card : (chipArea.containsMouse ? look.hover : "transparent")
                                border.width: 1
                                border.color: chosen ? look.brass : look.line
                                Text {
                                    id: chipText
                                    textFormat: Text.PlainText
                                    anchors.centerIn: parent
                                    text: modelData.split("_").join(" ")
                                    color: look.ink
                                    font.family: look.sans
                                    font.pixelSize: look.px(14)
                                    font.weight: parent.chosen ? Font.DemiBold : Font.Normal
                                }
                                MouseArea {
                                    id: chipArea
                                    anchors.fill: parent
                                    hoverEnabled: true
                                    cursorShape: Qt.PointingHandCursor
                                    onClicked: root.practicePath(modelData)
                                }
                            }
                        }
                    }
                }
            }

            // Where the gate stands, in one plain sentence. Once in, the result card says it.
            Status {
                objectName: "membersApp.status"
                text: gate.state === "valid" ? "" : gate.words
                kind: root.kindOf(gate.state)
            }

            // The wallet isn't ready: what to do.
            Card {
                objectName: "membersApp.walletCard"
                visible: root.walletProblem || gate.state === "checking"
                Body {
                    visible: gate.state === "no_wallet"
                    text: "1. In Basecamp, open Package Manager, then Manage Repositories.\n2. Paste this package list and press Add:"
                }
                TextEdit {
                    visible: gate.state === "no_wallet"
                    Layout.fillWidth: true
                    textFormat: TextEdit.PlainText
                    readOnly: true
                    selectByMouse: true
                    wrapMode: TextEdit.WrapAnywhere
                    text: Config.WALLET_PACKAGE_LIST
                    color: look.ink
                    selectionColor: look.brass
                    font.family: look.mono
                    font.pixelSize: look.px(13)
                }
                Body {
                    visible: gate.state === "no_wallet"
                    text: "3. In Applications, install " + root.walletLabel + ", open it and claim your Pioneer.\n4. Close this app's tab, then open this app again."
                }
                Body {
                    visible: gate.state === "unsupported" || gate.state === "wrong_network"
                    text: "In Applications, open " + root.walletLabel + " and install its newest version. Then close this app's tab and open this app again."
                }
                Body {
                    // Basecamp 0.4.2 answers a call to a missing module only when the call times
                    // out. The gate asks every wallet once, all at once: 30 s in all.
                    visible: gate.state === "checking"
                    text: "If no wallet is installed, this takes about 30 seconds."
                }
                Action {
                    objectName: "membersApp.checkWallet"
                    look: root.look
                    label: "Check again"
                    busyLabel: "Checking…"
                    working: gate.state === "checking"
                    onPressed: root.checkWallet()
                }
            }

            // Ready: ask for the proof.
            Card {
                objectName: "membersApp.askCard"
                visible: root.canAsk
                Body { text: "Why this app asks: " + Config.PURPOSE + "." }
                Action {
                    objectName: "membersApp.prove"
                    look: root.look
                    strong: true
                    label: gate.state === "failed" ? "Try again" : "Prove I hold a " + root.collectionName + " NFT"
                    busyLabel: "Asking…"
                    working: root.waiting
                    onPressed: root.ask()
                }
                Body {
                    text: gate.practice ? "Practice: the pretend wallet answers in about 5 seconds."
                        : "Your wallet asks you first. Proving takes about 8 minutes on this computer."
                }
            }

            // Asking or proving: the step, the time, and Stop while the wallet still waits.
            Card {
                objectName: "membersApp.waitCard"
                visible: root.waiting
                Body {
                    objectName: "membersApp.elapsed"
                    visible: gate.state === "proving" && gate.elapsed > 0
                    text: "Time so far: " + root.clock(gate.elapsed)
                }
                Body { text: "Keep Basecamp open while " + root.walletLabel + " works." }
                Action {
                    objectName: "membersApp.stop"
                    look: root.look
                    visible: gate.state === "asking"
                    label: "Stop"
                    busyLabel: "Stopping…"
                    working: root.stopping
                    onPressed: root.stop()
                }
            }

            // In: the result, then the members' part.
            Card {
                objectName: "membersApp.result"
                visible: root.holding
                Text {
                    textFormat: Text.PlainText
                    text: "✓ Valid" + (root.holding && gate.pass.practice ? " (practice)" : "")
                    color: look.good
                    font.family: look.sans
                    font.pixelSize: look.px(20)
                    font.weight: Font.DemiBold
                }
                Body {
                    color: look.ink
                    font.pixelSize: look.px(17)
                    text: root.holding ? gate.pass.proves + "." : ""
                }
                Body { text: root.holding ? "Until " + Words.until(gate.pass.validUntil) + "." : "" }
                Body { text: root.holding ? "Not shown to this app: " + root.hidden(gate.pass) + "." : "" }
                // Where the pass is on chain, for anyone who wants to look it up themselves.
                Text {
                    textFormat: Text.PlainText
                    text: "Details"
                    color: look.dim
                    font.family: look.sans
                    font.pixelSize: look.px(14)
                    font.weight: Font.DemiBold
                }
                Detail {
                    look: root.look
                    key: "Gate"
                    which: "gate"
                    value: root.holding && gate.pass.proof ? String(gate.pass.proof.gate || "") : ""
                }
                Detail {
                    look: root.look
                    key: "Slot"
                    which: "slot"
                    value: root.holding && gate.pass.proof ? String(gate.pass.proof.slot || "") : ""
                }
                Detail {
                    look: root.look
                    key: "Tx"
                    which: "tx"
                    value: root.holding ? String(gate.pass.txHash || "") : ""
                }
                // Wraps in a narrow window (390 px), so the card never grows past its edge.
                Flow {
                    Layout.fillWidth: true
                    spacing: 10
                    Action {
                        objectName: "membersApp.checkPass"
                        look: root.look
                        label: "Check again"
                        busyLabel: "Checking…"
                        working: root.checkingPass
                        onPressed: root.checkPass()
                    }
                    Action {
                        objectName: "membersApp.forget"
                        look: root.look
                        label: "Forget pass"
                        enabledNow: !root.checkingPass
                        onPressed: root.forget()
                    }
                }
            }

            // What came of the last thing pressed.
            Status {
                objectName: "membersApp.note"
                text: root.note
                kind: root.noteKind
            }

            Loader {
                id: membersLoader
                Layout.fillWidth: true
                active: root.holding
                sourceComponent: Component {
                    MembersOnly {
                        width: membersLoader.width
                        look: root.look
                        pass: gate.pass
                        appId: Config.APP_ID
                    }
                }
            }
        }
    }
}
