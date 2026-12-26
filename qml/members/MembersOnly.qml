// What members see: shown only while a pass checks out. This is the part to replace with your
// own. The sample is a welcome note and members' notes, kept on this computer by this app's
// backend (keep and recall in src/backend.cpp).
//
// pass    the members gate's pass: pass.proves, pass.validUntil (Unix ms), pass.practice
// appId   this app's module name (Config.APP_ID), to reach its backend
//
// Plain JavaScript for Qt's engine: var, no arrow functions, no optional chaining, no spread.
import QtQuick
import QtQuick.Layouts
import "../kit"

ColumnLayout {
    id: members
    objectName: "membersApp.members"
    property Look look: Look {}
    property var pass: null
    property string appId: ""
    property var notes: []                       // [{text, at}], newest first
    property bool saving: false
    property string line: ""
    property bool lineBad: false
    readonly property string key: "club/notes/v1"
    readonly property int maxNotes: 50
    readonly property int maxLength: 280
    spacing: 12

    function backend() {
        if (typeof logos === "undefined" || !logos.module || appId === "") return null
        if (logos.isViewModuleReady && !logos.isViewModuleReady(appId)) return null
        return logos.module(appId)
    }

    // One backend call: done(error, text).
    function call(pending, done) {
        logos.watch(pending, function(text) { done(null, String(text)) }, function(e) { done(String(e), null) })
    }

    function load() {
        var b = backend()
        if (!b) return
        call(b.recall(key), function(e, text) {
            if (e) return
            var list = []
            try { list = text ? JSON.parse(text) : [] } catch (x) { list = [] }
            members.notes = Array.isArray(list) ? list : []
        })
    }

    function add() {
        var t = noteField.text.trim()
        if (t === "") { say("Write a note first.", true); return }
        var b = backend()
        if (!b) { say("This app is still starting. Wait a moment, then try again.", true); return }
        saving = true
        say("", false)
        var next = [{ text: t.slice(0, maxLength), at: Date.now() }].concat(notes).slice(0, maxNotes)
        call(b.keep(key, JSON.stringify(next)), function(e, text) {
            members.saving = false
            var r = null
            try { r = JSON.parse(text) } catch (x) { r = null }
            if (e || !r || r.ok !== true) {
                members.say("Couldn't save the note" + (r && r.error ? ": " + r.error : "") + ".", true)
                return
            }
            members.notes = next
            noteField.text = ""
            members.say("Saved.", false)
        })
    }

    function say(text, bad) {
        line = text
        lineBad = bad
    }

    Component.onCompleted: load()

    Connections {
        target: typeof logos !== "undefined" ? logos : null
        ignoreUnknownSignals: true
        function onViewModuleReadyChanged(moduleName, isReady) {
            if (moduleName === members.appId && isReady) members.load()
        }
    }

    Text {
        textFormat: Text.PlainText
        Layout.fillWidth: true
        text: "Welcome in"
        color: look.ink
        font.family: look.sans
        font.pixelSize: look.px(22)
        font.weight: Font.DemiBold
    }
    Text {
        textFormat: Text.PlainText
        Layout.fillWidth: true
        text: "This is the members' lounge. Only someone who proved they hold the NFT gets here, and this app still doesn't know which NFT or which account."
        color: look.dim
        font.family: look.sans
        font.pixelSize: look.px(15)
        lineHeight: 1.2
        wrapMode: Text.Wrap
    }

    Text {
        textFormat: Text.PlainText
        Layout.topMargin: 8
        text: "Members' notes"
        color: look.ink
        font.family: look.sans
        font.pixelSize: look.px(18)
        font.weight: Font.Bold
    }
    Text {
        textFormat: Text.PlainText
        Layout.fillWidth: true
        text: "Kept on this computer only."
        color: look.dim
        font.family: look.sans
        font.pixelSize: look.px(14)
    }
    RowLayout {
        Layout.fillWidth: true
        spacing: 10
        Field {
            id: noteField
            objectName: "membersApp.noteField"
            look: members.look
            Layout.fillWidth: true
            hint: "Write a note for members"
            onAccepted: members.add()
        }
        Action {
            objectName: "membersApp.addNote"
            look: members.look
            label: "Add note"
            busyLabel: "Saving…"
            working: members.saving
            onPressed: members.add()
        }
    }
    Text {
        textFormat: Text.PlainText
        objectName: "membersApp.noteLine"
        visible: members.line !== ""
        Layout.fillWidth: true
        text: members.line
        color: members.lineBad ? look.alarm : look.good
        font.family: look.sans
        font.pixelSize: look.px(16)
        font.weight: Font.DemiBold
        wrapMode: Text.Wrap
    }
    Text {
        textFormat: Text.PlainText
        visible: members.notes.length === 0
        text: "No notes yet."
        color: look.dim
        font.family: look.sans
        font.pixelSize: look.px(15)
    }
    Repeater {
        model: members.notes
        delegate: ColumnLayout {
            Layout.fillWidth: true
            spacing: 2
            Text {
                textFormat: Text.PlainText
                Layout.fillWidth: true
                text: String(modelData.text)
                color: look.ink
                font.family: look.sans
                font.pixelSize: look.px(16)
                wrapMode: Text.Wrap
            }
            Text {
                textFormat: Text.PlainText
                text: Qt.formatDateTime(new Date(Number(modelData.at)), "d MMM hh:mm")
                color: look.dim
                font.family: look.sans
                font.pixelSize: look.px(13)
            }
        }
    }
}
