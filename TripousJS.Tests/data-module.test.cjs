const assert = require("node:assert/strict");
const test = require("node:test");
const { loadRuntime } = require("./load-runtime.cjs");

function createResponse(tp) {
    return {
        DataModule: {
            QueryNames: ["All"],
            Stocks: [{
                Name: "Countries",
                Columns: [{ Name: "Name", DataType: tp.DataType.String }],
                Rows: [{ State: tp.DataRowState.Unchanged, Data: ["Greece"] }]
            }]
        }
    };
}

test("assigns stock tables, columns and rows from a server response", () => {
    const tp = loadRuntime();
    const module = new tp.DataModule();

    module.AssignDataModulePacket(createResponse(tp));

    assert.equal(module.Stocks.length, 1);
    const table = module.Stocks[0];
    assert.ok(table instanceof tp.DataTable);
    assert.equal(table.Name, "Countries");
    assert.ok(table.Columns[0] instanceof tp.DataColumn);
    assert.ok(table.Rows[0] instanceof tp.DataRow);
    assert.equal(table.Rows[0].toJSON().Data[0], "Greece");
    assert.equal(module.QueryNames[0], "All");
});

test("restores stock tables from a snapshot", () => {
    const tp = loadRuntime();
    const module = new tp.DataModule();
    module.AssignDataModulePacket(createResponse(tp));

    const snapshot = module.CreateSnapshot();
    const restored = new tp.DataModule(snapshot);

    assert.equal(Object.hasOwn(snapshot, "StockNames"), false);
    assert.notEqual(restored.Stocks[0], module.Stocks[0]);
    assert.ok(restored.Stocks[0] instanceof tp.DataTable);
    assert.equal(restored.Stocks[0].Rows[0].toJSON().Data[0], "Greece");
});

test("clears previous stocks when the next response omits Stocks", () => {
    const tp = loadRuntime();
    const module = new tp.DataModule();
    module.AssignDataModulePacket(createResponse(tp));

    module.AssignDataModulePacket({ DataModule: { StockNames: ["Countries"] } });

    assert.equal(module.Stocks.length, 0);
});

function createSevenCustomer(tp) {
    return {
        DataModule: {
            Name: "Customer",
            ItemTableName: "Customer",
            State: tp.DataMode.Edit,
            ListTable: {
                Name: "CustomerList",
                Columns: [{ Name: "Id", DataType: tp.DataType.String }],
                Rows: [{ State: tp.DataRowState.Unchanged, Data: ["C-1"] }]
            },
            Tables: [{
                Name: "Customer",
                Details: ["Contact"],
                Columns: [{ Name: "Id", DataType: tp.DataType.String }],
                Rows: [{ State: tp.DataRowState.Unchanged, Data: ["C-1"] }]
            }, {
                Name: "Contact",
                MasterTableName: "Customer",
                MasterField: "Id",
                DetailField: "CustomerId",
                Columns: ["Id", "CustomerId", "Phone"].map(Name => ({ Name, DataType: tp.DataType.String })),
                Rows: [{ State: tp.DataRowState.Unchanged, Data: ["P-1", "C-1", "100"] }]
            }],
            Stocks: createResponse(tp).DataModule.Stocks
        }
    };
}

test("loads a Seven customer list, item, detail and stocks from a module response", () => {
    const tp = loadRuntime();
    const Module = new tp.DataModule();
    Module.AssignDataModulePacket(createSevenCustomer(tp));

    assert.equal(Module.tblList.Rows[0].Get("Id"), "C-1");
    assert.equal(Module.Id, "C-1");
    const tblContact = Module.FindTable("Contact");
    assert.equal(tblContact.DataSet.FindTable(tblContact.MasterTableName), Module.tblItem);
    assert.equal(tblContact.Rows[0].Get("Phone"), "100");
    assert.equal(Module.Stocks[0].Rows[0].Get("Name"), "Greece");
});

test("commits Seven item tables with ordered column names and row states after restoring a snapshot", async () => {
    const tp = loadRuntime();
    const Module = new tp.DataModule(createSevenCustomer(tp).DataModule);
    Module.CaptureCancelSnapshot();
    Module.Cancel();
    Module.DataSet.AddTable("Lookup");
    Module.FindTable("Contact").Rows[0].Set("Phone", "200");

    let Sent;
    tp.AjaxRequest.Execute = async (Operation, Params) => {
        assert.equal(Operation, "DataModule.Commit");
        Sent = JSON.parse(JSON.stringify(Params));
        return createSevenCustomer(tp);
    };
    await Module.Commit();

    assert.equal(Sent.ModuleName, "Customer");
    assert.equal(Object.hasOwn(Sent.DataModule, "DataSet"), false);
    assert.equal(Object.hasOwn(Sent.DataModule, "ListTable"), false);
    assert.equal(Object.hasOwn(Sent.DataModule, "Stocks"), false);
    assert.deepEqual(Sent.DataModule.Tables.map(Table => Table.Name), ["Customer", "Contact"]);
    assert.deepEqual(Sent.DataModule.Tables[0].Columns, [{ Name: "Id" }]);
    assert.deepEqual(Sent.DataModule.Tables[1].Columns, [{ Name: "Id" }, { Name: "CustomerId" }, { Name: "Phone" }]);
    assert.deepEqual(Sent.DataModule.Tables[1].Rows[0], {
        State: tp.DataRowState.Modified,
        Data: ["P-1", "C-1", "200"]
    });
});

test("includes column names for an empty detail without modifying the full schema", () => {
    const tp = loadRuntime();
    const Source = createSevenCustomer(tp).DataModule;
    Source.Tables[1].Rows = [];
    const Module = new tp.DataModule(Source);
    const Packet = JSON.parse(JSON.stringify(Module.toDataJSON()));

    assert.deepEqual(Packet.Tables[1].Rows, []);
    assert.deepEqual(Packet.Tables[1].Columns, [{ Name: "Id" }, { Name: "CustomerId" }, { Name: "Phone" }]);
    assert.equal(Module.FindTable("Contact").Columns[2].DataType, tp.DataType.String);
});

test("retains the Avalon DataSet contract for legacy module packets", () => {
    const tp = loadRuntime();
    const Flat = createSevenCustomer(tp).DataModule;
    const Module = new tp.DataModule({ Name: Flat.Name, DataSet: { Tables: Flat.Tables } });

    assert.equal(Module.FindTable("Contact").Rows[0].Get("Phone"), "100");
    assert.equal(Module.toDataJSON().DataSet.Tables.length, 2);
    assert.equal(Object.hasOwn(Module.toDataJSON().DataSet.Tables[0], "Columns"), false);
    assert.equal(Object.hasOwn(Module.toDataJSON(), "Tables"), false);
});

test("retains the Seven delete policy and sends the selected version", async () => {
    const tp = loadRuntime();
    const Source = createSevenCustomer(tp).DataModule;
    Source.RowVersionFieldName = "Version";
    Source.RequireRowVersionOnDelete = true;
    const Module = new tp.DataModule(new tp.DataModule(Source).CreateSnapshot());
    assert.equal(Module.RowVersionFieldName, "Version");
    assert.equal(Module.RequireRowVersionOnDelete, true);
    let Sent;
    tp.AjaxRequest.Execute = async (Operation, Params) => {
        assert.equal(Operation, "DataModule.Delete");
        Sent = Params;
        return { Success: true };
    };
    await assert.rejects(Module.Delete("C-1"), /requires/);
    await assert.rejects(Module.Delete("C-1", ""), /empty/);
    assert.equal(Sent, undefined);
    const Version = "cb4038cf-fa5b-4ce2-a484-c4d198a88e49";
    await Module.Delete("C-1", Version);
    assert.equal(Sent.Id, "C-1");
    assert.equal(Sent.ExpectedRowVersion, Version);
    assert.equal(Module.tblList.Rows.length, 0);
});

test("omits a missing optional version from the delete request", async () => {
    const tp = loadRuntime();
    const Module = new tp.DataModule(createSevenCustomer(tp).DataModule);
    let Sent;
    tp.AjaxRequest.Execute = async (Operation, Params) => {
        Sent = Params;
        return { Success: false };
    };
    await Module.Delete("C-1");
    assert.equal(Object.hasOwn(Sent, "ExpectedRowVersion"), false);
    assert.equal(Module.tblList.Rows.length, 1);
});

test("WebDesk captures the selected version before awaiting confirmation", async () => {
    const tp = loadRuntime();
    tp.WebForm = class {};
    tp.Ui = { RegisterType() {} };
    tp.LocatorActions = { Edit: "Edit" };
    const SourceFile = require("node:path").resolve(__dirname, "../TripousJS.Assets/js-src/tp-WebDesk/130-web-data-form.js");
    require("node:vm").runInNewContext(require("node:fs").readFileSync(SourceFile, "utf8"), { tp });
    const Packet = createSevenCustomer(tp).DataModule;
    Packet.RowVersionFieldName = "Version";
    Packet.RequireRowVersionOnDelete = true;
    Packet.ListTable.Columns.push({ Name: "Version", DataType: tp.DataType.String });
    const Version = "cb4038cf-fa5b-4ce2-a484-c4d198a88e49";
    Packet.ListTable.Rows[0].Data.push(Version);
    const Module = new tp.DataModule(Packet);
    const Row = Module.tblList.Rows[0];
    const Form = Object.create(tp.WebDataForm.prototype);
    let Sent;
    let ErrorText;
    Object.assign(Form, {
        Module,
        FormState: tp.WebDataFormState.List,
        ListGrid: { DataSource: { Current: Row } },
        AllowsLocatorAction: () => true,
        GetSelectedListId: () => Row.Get("Id"),
        GetItemLogText: () => "Customer",
        ExecuteWithSpinner: async Action => Action.call(Form),
        UiLog() {},
        ReportSuccess() {},
        SelectListAsync() {},
        EnsureListGridSelectedRow() {},
        ReportError(Text) {
            ErrorText = Text;
        }
    });
    tp.YesNoBoxAsync = async () => {
        Row.Set("Version", "b70a14fb-a51c-4033-ba32-c827925fc9ac");
        return true;
    };
    tp.AjaxRequest.Execute = async (Operation, Params) => {
        Sent = Params;
        return { Success: true };
    };
    await Form.DeleteAsync();
    assert.equal(ErrorText, undefined);
    assert.equal(Sent.Id, "C-1");
    assert.equal(Sent.ExpectedRowVersion, Version);
});

test("detail mapping is explicit across copies, schema replacement and JSON", () => {
    const tp = loadRuntime();
    const table = new tp.DataTable("Detail");
    assert.equal(table.KeyField, "Id");
    assert.equal(table.MasterField, "Id");
    table.KeyField = "OrderId";
    assert.equal(table.DetailField, "");
    assert.equal(table.Clone().DetailField, "");
    assert.equal(table.toJSON().DetailField, "");
    table.DetailField = "OrderId";
    assert.equal(table.Clone().DetailField, "OrderId");
    table.AssignSchema({ Name: "Other", KeyField: "OtherId" });
    assert.equal(table.DetailField, "");
    table.AssignSchema({ DetailFields: ["OrderId"] });
    assert.equal(table.DetailField, "OrderId");
    table.DetailField = " ";
    assert.equal(table.DetailField, "");
    assert.throws(() => { table.DetailField = ["OrderId", "Zone"]; }, /DetailField/);
});

test("binding requires an explicit detail field and leaves invalid links detached", () => {
    const tp = loadRuntime();
    const master = new tp.DataSource(tp.DataTable.CreateFromList([{ Id: 1 }, { Id: 2 }]));
    const child = new tp.DataSource(tp.DataTable.CreateFromList([{ Id: 2, OrderId: 1 }, { Id: 1, OrderId: 2 }]));
    assert.throws(() => { child.MasterSource = master; }, /DetailKeyField/);
    assert.equal(child.MasterSource, null);
    child.DetailKeyField = "Missing";
    assert.throws(() => { child.MasterSource = master; }, /DetailKeyField/);
    child.DetailKeyField = "OrderId";
    child.MasterSource = master;
    assert.equal(child.Count, 1);
    assert.equal(child.Get("Id"), 2);
    assert.throws(() => { child.DetailKeyField = ""; }, /DetailKeyField/);
    assert.equal(child.DetailKeyField, "OrderId");
    master.Position = 1;
    assert.equal(child.Get("Id"), 1);
});
