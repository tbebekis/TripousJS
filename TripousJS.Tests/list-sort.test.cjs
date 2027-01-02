const assert = require("node:assert/strict");
const test = require("node:test");
const { loadRuntime } = require("./load-runtime.cjs");

test("grid data source sorts missing parent labels without changing table rows", () => {
    const tp = loadRuntime();
    const Labels = ["Electronics", null, "Food", null];
    const Table = new tp.DataTable({
        Name: "Category",
        Columns: [{ Name: "Parent__Name", DataType: tp.DataType.String }],
        Rows: Labels.map(Value => ({ State: tp.DataRowState.Unchanged, Data: [Value] }))
    });
    const Source = new tp.DataSource(Table);
    Source.SortOn("Parent__Name", false);
    assert.deepEqual(Array.from(Source.Rows, Row => Row.Get(0)), [null, null, "Electronics", "Food"]);
    Source.SortOn("Parent__Name", true);
    assert.deepEqual(Array.from(Source.Rows, Row => Row.Get(0)), ["Food", "Electronics", null, null]);
    assert.deepEqual(Array.from(Table.Rows, Row => Row.Get(0)), Labels);
});

test("missing values tie on the first column and use the next sort column", () => {
    const tp = loadRuntime();
    const Rows = [{ Name: null, Id: 2 }, { Name: "", Id: 3 }, { Id: 1 }, { Name: "A", Id: 4 }];
    tp.ListSort(Rows, ["Name", "Id"]);
    assert.deepEqual(Rows.map(Row => Row.Id), [1, 2, 3, 4]);
    tp.ListSort(Rows, [{ Prop: "Name", Reverse: true }, { Prop: "Id", Reverse: true }]);
    assert.deepEqual(Rows.map(Row => Row.Id), [4, 3, 2, 1]);
});

test("null sorts separately from zero and negative numbers in a custom sort key", () => {
    const tp = loadRuntime();
    const Rows = [[0], [null], [-2], [3]];
    const Key = { GetValueFunc: Row => Row[0] };
    tp.ListSort(Rows, [Key]);
    assert.deepEqual(Rows, [[null], [-2], [0], [3]]);
    Key.Reverse = true;
    tp.ListSort(Rows, [Key]);
    assert.deepEqual(Rows, [[3], [0], [-2], [null]]);
});
