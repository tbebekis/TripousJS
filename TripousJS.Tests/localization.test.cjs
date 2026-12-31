const assert = require("node:assert/strict");
const test = require("node:test");
const { loadRuntime } = require("./load-runtime.cjs");

test("column titles follow page resources without changing packet data", () => {
    const tp = loadRuntime("tp-Data.js");
    const Column = new tp.DataColumn({ Name: "CustomerId", TitleKey: "CustomerName", Title: "Customer" });
    const Greek = new tp.Language("Greek", "el", "el-GR");
    Greek.AddStringList({ customername: "Πελάτης", Customer: "Other" });
    tp.Languages.Current = Greek;
    assert.equal(Column.DisplayTitle, "Πελάτης");
    assert.equal(Column.Name, "CustomerId");
    assert.equal(Column.Title, "Customer");
    tp.Languages.Current = new tp.Language("English", "en", "en-US");
    assert.equal(Column.DisplayTitle, "Customer");
});

test("translated WebDesk commands keep command IDs and shortcuts", () => {
    const tp = loadRuntime("tp-Data.js", "tp-UI.js", "tp-Grid.js", "tp-WebDesk.js");
    tp.Languages.Current = new tp.Language("Greek", "el", "el-GR");
    tp.Languages.Current.AddStringList({ "Refresh List": "Ανανέωση" });
    const Form = {
        Buttons: {},
        ToolBar: { AddButton: (Text, Command, Click, Hint) => ({ Text, Command, Hint }) },
        GetToolBarImageUrl: Name => Name
    };
    tp.WebDataForm.prototype.AddToolBarButton.call(Form, "RefreshList", "Refresh List (Ctrl+F5)", "refresh.png");
    assert.deepEqual(Form.Buttons.RefreshList, {
        Text: "Ανανέωση", Command: "RefreshList", Hint: "Ανανέωση (Ctrl+F5)"
    });
});

test("grid table columns retain their field names and render translated captions", () => {
    const tp = loadRuntime("tp-Data.js", "tp-UI.js", "tp-Grid.js");
    const Table = new tp.DataTable("People");
    Table.AddColumn("Name", tp.DataType.String);
    Table.AddColumn("StartDate", tp.DataType.String);
    tp.Languages.Current = new tp.Language("Greek", "el", "el-GR");
    tp.Languages.Current.AddStringList({ Name: "Όνομα" });
    const Captions = {};
    const Grid = { AddColumn(Name, Caption) { Captions[Name] = Caption; } };
    tp.Grid.prototype.AddTableColumns.call(Grid, Table);
    assert.deepEqual(Captions, { Name: "Όνομα", StartDate: "Start Date" });
});
