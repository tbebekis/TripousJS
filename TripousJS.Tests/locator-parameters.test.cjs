const assert = require("node:assert/strict");
const test = require("node:test");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { runInNewContext } = require("node:vm");
const { loadRuntime } = require("./load-runtime.cjs");

/**
 * Loads the locator editor and menu with no DOM or HTTP dependency.
 * @returns {object} The test runtime and editor.
 */
function createEditor() {
    const tp = loadRuntime();
    tp.Control = class {};
    tp.Ui = { RegisterType() {} };
    for (const Name of ["tp-UI/232-locator-box.js", "tp-WebDesk/135-reference-context-menu.js"]) {
        const File = resolve(__dirname, "../TripousJS.Assets/js-src", Name);
        runInNewContext(readFileSync(File, "utf8"), { tp });
    }
    const Box = Object.create(tp.LocatorBox.prototype);
    Object.assign(Box, {
        ModuleName: "Activity",
        TableName: "Activity",
        ReferenceField: "ContactId",
        LocatorName: "Contact",
        IsMultiRow: true,
        Info: new tp.LocatorInfo({
            Locator: {
                Name: "Contact",
                Parameters: [{ Name: "Owner", DataType: "String", SourceField: "CustomerId" }]
            }
        }),
        fInputs: [{ dataset: { field: "FirstName" }, value: "Maria?" }],
        fSearchToken: 0,
        Result: null,
        CloseDropDown() {},
        NotifyResultIssue() {}
    });
    return { tp, Box };
}

test("locator search and grid key reload send only current declared values", async () => {
    const { tp, Box } = createEditor();
    const Table = new tp.DataTable({
        Name: "Activity",
        Columns: [{ Name: "CustomerId", DataType: tp.DataType.String }],
        Rows: [{ State: tp.DataRowState.Unchanged, Data: ["C-2"] }]
    });
    const Sent = [];
    tp.AjaxRequest.Execute = async (Operation, Params) => {
        assert.equal(Operation, "Locator.Execute");
        Sent.push(JSON.parse(JSON.stringify(Params)));
        return { Status: "NoResult" };
    };
    Box.DataSource = { Current: { CustomerId: "C-1", ConnectionName: "local", Notes: "private" } };
    await Box.SearchAsync(Box.fInputs[0], false);
    assert.deepEqual(Sent[0].Parameters, { Owner: "C-1" });
    assert.equal(Sent[0].SearchTerm, "Maria");
    assert.doesNotMatch(JSON.stringify(Sent[0]), /private|ConnectionName/);

    Box.TargetRow = Table.Rows[0];
    await Box.SearchAsync(null, true);
    assert.deepEqual(Sent[1].Parameters, { Owner: "C-2" });
    Box.TargetRow.Set("CustomerId", "C-3");
    const Menu = Object.create(tp.ReferenceContextMenu.prototype);
    Menu.LocatorBox = Box;
    await Menu.SetReferenceValueAsync("Contact-3");
    assert.equal(Sent[2].KeyValue, "Contact-3");
    assert.deepEqual(Sent[2].Parameters, { Owner: "C-3" });
    Box.TargetRow.Set("CustomerId", null);
    assert.equal(Box.CreateRequest(null).Parameters.Owner, null);
});

test("locator rejects nested inputs and preserves unparameterized requests", () => {
    const { tp, Box } = createEditor();
    Box.TargetRow = { CustomerId: { Id: 2 } };
    assert.throws(() => Box.CreateRequest(null));
    Box.Info = new tp.LocatorInfo({ Locator: { Name: "Contact" } });
    assert.equal(Object.hasOwn(Box.CreateRequest(null), "Parameters"), false);
});

test("locator ignores results if the customer changes during search or key reload", async () => {
    const { tp, Box } = createEditor();
    Box.TargetRow = { CustomerId: "C-1" };
    tp.AjaxRequest.Execute = async () => {
        Box.TargetRow.CustomerId += "x";
        return {
            Status: "SingleResult", Count: 1,
            Table: {
                Name: "Contact",
                Columns: [{ Name: "Id", DataType: tp.DataType.String }],
                Rows: [{ State: tp.DataRowState.Unchanged, Data: ["Contact-1"] }]
            }
        };
    };
    Box.OnLocated = () => assert.fail("stale selection");
    await Box.SearchAsync(Box.fInputs[0], false);
    assert.equal(Box.Result, null);
    const Menu = Object.create(tp.ReferenceContextMenu.prototype);
    Menu.LocatorBox = Box;
    await Menu.SetReferenceValueAsync("Contact-1");
});

test("locator discards a popup choice after the source field changes", async () => {
    const { tp, Box } = createEditor();
    Box.TargetRow = { CustomerId: "C-1" };
    tp.AjaxRequest.Execute = async () => ({
        Status: "SingleResult", Count: 1,
        Table: {
            Name: "Contact",
            Columns: [{ Name: "Id", DataType: tp.DataType.String }],
            Rows: [{ State: tp.DataRowState.Unchanged, Data: ["Contact-1"] }]
        }
    });
    let Selected = 0;
    Box.RenderDropDown = () => {};
    Box.OpenDropDown = () => {};
    Box.OnLocated = () => {
        Selected++;
    };
    await Box.SearchAsync(Box.fInputs[0], true);
    Box.fSelectedIndex = 0;
    Box.TargetRow.CustomerId = "C-2";
    Box.SelectCurrentRow();
    assert.equal(Selected, 0);
    await Box.SearchAsync(Box.fInputs[0], true);
    Box.SelectCurrentRow();
    assert.equal(Selected, 1);
});
