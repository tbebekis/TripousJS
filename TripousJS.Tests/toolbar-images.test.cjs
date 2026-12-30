const assert = require("node:assert/strict");
const test = require("node:test");
const { loadRuntime } = require("./load-runtime.cjs");

test("toolbar and tree icons keep the application prefix and release both URLs on reuse", () => {
    const tp = loadRuntime("tp-UI.js");
    const Classes = new Set();
    const Properties = new Map();
    const Element = {
        style: {
            setProperty(Name, Value) {
                Properties.set(Name, Value);
            },
            removeProperty(Name) {
                Properties.delete(Name);
            }
        },
        classList: {
            add(Name) {
                Classes.add(Name);
            },
            remove(Name) {
                Classes.delete(Name);
            }
        }
    };

    for (const Prefix of ["", "/app"]) {
        const Root = Prefix + "/images/toolbar/";
        tp.SetToolBarImage(Element, Root + "table.png");
        assert.ok(Classes.has("tp-toolbar-image"));
        assert.equal(Properties.get("--tp-icon-light"), 'url("' + Root + 'table.png")');
        assert.equal(Properties.get("--tp-icon-dark"), 'url("' + Root + 'dark/table.png")');
        tp.SetToolBarImage(Element, "");
        assert.equal(Properties.size, 0);
        assert.equal(Classes.size, 0);
    }

    for (const Url of ["/other.png", "//example.org/images/toolbar/table.png", "/images/toolbar/dark/table.png"]) {
        tp.SetToolBarImage(Element, Url);
        assert.equal(Element.style.backgroundImage, 'url("' + Url + '")');
        assert.equal(Properties.size, 0);
        assert.equal(Classes.size, 0);
    }
});
