const assert = require("node:assert/strict");
const test = require("node:test");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { runInNewContext } = require("node:vm");
const { loadRuntime } = require("./load-runtime.cjs");

class HTMLElement {
    closest(Selector) {
        return Selector.split(", ").includes("." + this.className) ? this : null;
    }
}

class KeyboardEvent {
    key = "Escape";
    target = new HTMLElement();
    preventDefault() {
        this.defaultPrevented = true;
    }
    stopPropagation() {
        this.stopped = true;
    }
}

/** Exercises the window capture handler and the locator input separately. */
function fixture() {
    const tp = loadRuntime("tp-UI.js");
    tp.WebForm = class {};
    tp.Ui.RegisterType = () => {};
    const File = resolve(__dirname, "../TripousJS.Assets/js-src/tp-WebDesk/130-web-data-form.js");
    runInNewContext(readFileSync(File, "utf8"), { tp, KeyboardEvent, HTMLElement });
    const Event = new KeyboardEvent();
    Event.target.className = tp.Classes.LocatorBox;
    const Box = Object.create(tp.LocatorBox.prototype);
    Box.fDropDownBox = {
        IsOpen: false,
        Close() {
            this.IsOpen = false;
        }
    };
    Box.ReferenceContextMenu = { Menu: { Visible: false } };
    tp.GetComponent = Element => Element === Event.target ? Box : null;
    const Form = {
        ShouldIgnoreWindowShortcut: () => false,
        IsButtonExecutable: Command => Command === "Cancel",
        CancelAsync: async () => { Form.Cancelled = true; },
        HandleWindowKeyDown: tp.WebDataForm.prototype.HandleWindowKeyDown
    };
    return { tp, Box, Form, Event };
}

test("closed locator leaves Escape to the form", async () => {
    const { Box, Form, Event } = fixture();
    Box.HandleInputKeyDown(Event);
    assert.ok(!Event.stopped);
    assert.ok(!Event.defaultPrevented);
    await Form.HandleWindowKeyDown(Event);
    assert.ok(Event.defaultPrevented);
    assert.ok(Form.Cancelled);
});

test("first Escape closes the dropdown, next Escape cancels the form", async () => {
    const { Box, Form, Event } = fixture();
    Box.fDropDownBox.IsOpen = true;
    await Form.HandleWindowKeyDown(Event);
    assert.ok(!Event.stopped);
    Box.HandleInputKeyDown(Event);
    assert.ok(!Box.fDropDownBox.IsOpen);
    assert.ok(Event.stopped);
    assert.ok(!Form.Cancelled);
    await Form.HandleWindowKeyDown(Object.assign(new KeyboardEvent(), { target: Event.target }));
    assert.ok(Form.Cancelled);
});

test("Escape belongs to the reference menu or popup while active", async () => {
    const { tp, Box, Form, Event } = fixture();
    Box.ReferenceContextMenu.Menu.Visible = true;
    await Form.HandleWindowKeyDown(Event);
    assert.ok(!Event.stopped);
    Box.ReferenceContextMenu.Menu.Visible = false;
    for (const Name of [tp.Classes.ContextMenu, tp.Classes.LocatorBoxDropDown]) {
        Event.target.className = Name;
        await Form.HandleWindowKeyDown(Event);
        assert.ok(!Event.stopped);
    }
    assert.ok(!Form.Cancelled);
});
