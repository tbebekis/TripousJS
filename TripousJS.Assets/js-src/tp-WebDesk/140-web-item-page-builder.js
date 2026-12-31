/** Edits one part of the Activity detail's shared timestamp. */
tp.WebDetailDatePartColumn = class extends tp.GridColumn {
    // ● constructor
    /**
     * Creates a Date or Time column backed by the same data column.
     * @param {tp.Grid} Grid The owner grid.
     * @param {tp.DataColumn} Column The source field.
     * @param {boolean} IsTime Whether to show the time portion.
     * @param {boolean} Split Whether both parts have their own columns.
     */
    constructor(Grid, Column, IsTime, Split) {
        super(Grid, Column);
        /** @type {string} The name of the underlying date-time field. */
        this.SourceName = Column.Name;
        /** @type {boolean} Whether this column displays the time portion. */
        this.IsTime = IsTime;
        /** @type {boolean} Whether this column shares its field with another column. */
        this.Split = Split;
        this.fName = IsTime && Split ? Column.Name + "_Time" : Column.Name;
        if (Split) {
            this.Text = IsTime ? "Time" : "Date";
        }
    }
    // ● properties
    /** @returns {string} Returns this display column's name. */
    get Name() {
        return this.fName;
    }
    // ● public
    /**
     * Binds the display column to the source date-time field.
     * @returns {void}
     */
    Bind() {
        this.fDataColumn = this.Grid.IsDataBound ? this.Grid.DataSource.Table.FindColumn(this.SourceName) : null;
    }
    /**
     * Formats this column's part of the date-time.
     * @param {*} Value The date-time value.
     * @returns {string} The formatted part.
     */
    Format(Value) {
        const Parts = tp.WebDetailDatePartColumn.MatchDateTime(Value);
        return Parts?.[this.IsTime ? 2 : 1] ?? "";
    }
    /**
     * Validates the edited date or time.
     * @param {string} Text The editor text.
     * @returns {string|null} The validated part.
     */
    Parse(Text) {
        Text = Text.trim();
        if (Text === "") {
            return null;
        }
        if (this.IsTime) {
            if (!/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(Text)) {
                throw new Error("Enter a time in HH:mm or HH:mm:ss format.");
            }
        } else {
            if (!/^\d{4}-\d{2}-\d{2}$/.test(Text) || Text.startsWith("0000")) {
                throw new Error("Enter a date in yyyy-MM-dd format.");
            }
            const DateValue = new Date(Text + "T00:00:00Z");
            if (!Number.isFinite(DateValue.getTime()) || DateValue.toISOString().slice(0, 10) !== Text) {
                throw new Error("Enter a valid calendar date.");
            }
        }
        return Text;
    }
    /**
     * Writes the edited part back to the row's single date-time value.
     * @param {tp.DataRow} Row The row being edited.
     * @param {string|null} Value The parsed date or time.
     * @returns {void}
     */
    SetValue(Row, Value) {
        let Timestamp = null;
        if (Value !== null) {
            const Parts = this.Split ? tp.WebDetailDatePartColumn.MatchDateTime(this.GetValue(Row)) : null;
            const DateText = this.IsTime ? (Parts?.[1] ?? "2000-01-01") : Value;
            const TimeText = this.IsTime
                ? (Value.length === 5 ? Value + ":00" : Value)
                : (Parts?.[2] ?? "00:00") + (Parts?.[3] ?? ":00");
            Timestamp = DateText + "T" + TimeText + (Parts?.[4] ?? "");
        }
        super.SetValue(Row, Timestamp);

        // The grid's data-change handler refreshes the Date column by source name.
        // A Date edit can also clear or initialize the Time cell.
        if (this.Split && !this.IsTime) {
            const TimeColumn = this.Grid.ColumnByName(this.SourceName + "_Time");
            const Cell = this.Grid.CellElementOf(Row, TimeColumn);
            if (Cell) {
                TimeColumn.Render(Cell, Row);
            }
        }
    }

    // ● static public
    /**
     * Splits a serialized date-time without converting its wall clock to the browser time zone.
     * @param {string|Date|null} Value The stored date-time.
     * @returns {RegExpMatchArray|null}
     */
    static MatchDateTime(Value) {
        const Text = Value instanceof Date && Number.isFinite(Value.getTime()) ? Value.toISOString() : Value;
        return typeof Text === "string"
            ? Text.match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2})(:\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/)
            : null;
    }
};

// ● web date display box
/**
 * Displays a read-only date using the bound field's format and its original offset.
 */
tp.WebDateDisplayBox = class extends tp.TextBox {
    /**
     * Formats the bound date without shifting it to the browser's time zone.
     * @param {*} Value The bound value.
     * @returns {string|null} The display text.
     */
    DataValueToDataProperty(Value) {
        const Parts = tp.WebDetailDatePartColumn.MatchDateTime(Value);
        const Format = this.DataColumn?.DisplayFormat;
        if (!this.ReadOnly || !Parts || tp.IsBlank(Format)) {
            return super.DataValueToDataProperty(Value);
        }

        const Offset = Parts[4] ?? "Z";
        let OffsetMinutes = 0;
        if (Offset !== "Z") {
            const Sign = Offset.startsWith("-") ? -1 : 1;
            OffsetMinutes = Sign * (Number(Offset.slice(1, 3)) * 60 + Number(Offset.slice(4, 6)));
        }
        const DateValue = new Date(Parts[1] + "T" + (Parts[2] ?? "00:00") + (Parts[3] ?? ":00") + Offset);
        if (!tp.IsValidDate(DateValue)) {
            return super.DataValueToDataProperty(Value);
        }
        return tp.FormatDateTime(DateValue, Format, OffsetMinutes);
    }
};
tp.Ui.RegisterType("WebDateDisplayBox", tp.WebDateDisplayBox);

// ● web item page builder
/**
 * Builds the first generated WebDesk item page surface from a data module item table.
 *
 * This builder handles scalar fields, server-rendered one-to-one detail fields and generated detail grid branches.
 * Custom editors and save workflow are added by later WebDesk steps.
 */
tp.WebItemPageBuilder = class {
    // ● constructor
    /**
     * Creates a WebDesk item page builder.
     * @param {tp.WebDataForm} Form The owner data form.
     */
    constructor(Form) {
        /**
         * The owner data form.
         * @type {tp.WebDataForm|null}
         */
        this.Form = Form instanceof tp.WebDataForm ? Form : null;
        /**
         * The item table data source.
         * @type {tp.DataSource|null}
         */
        this.DataSource = null;
        /**
         * Created detail data sources.
         * @type {tp.DataSource[]}
         */
        this.DetailSources = [];
        /**
         * Created data sources keyed by table name.
         * @type {object}
         */
        this.SourceByTable = {};
        /**
         * Created lookup list data sources keyed by lookup source name.
         * @type {object}
         */
        this.ListSourceByName = {};
        /**
         * Created detail grids.
         * @type {tp.Grid[]}
         */
        this.DetailGrids = [];
        /**
         * Tracks whether a grid had rows when its columns last fitted.
         * @type {WeakMap<tp.Grid, boolean>}
         */
        this.FittedDetailGrids = new WeakMap();
        /**
         * The root tab control.
         * @type {tp.TabControl|null}
         */
        this.RootTabControl = null;
        /**
         * The detail tab control.
         * @type {tp.TabControl|null}
         */
        this.DetailTabControl = null;
        /**
         * Created field controls.
         * @type {tp.Control[]}
         */
        this.Controls = [];
        /**
         * Created reference context menus.
         * @type {tp.ReferenceContextMenu[]}
         */
        this.ReferenceMenus = [];
        /**
         * The visual column count used for field groups.
         * @type {number}
         */
        this.ColumnCount = 3;
        /**
         * Maximum controls placed in a visual column before continuing to the next column.
         * @type {number}
         */
        this.MaxControlsPerColumn = 8;
        /**
         * The visual field column width in pixels.
         * @type {number}
         */
        this.ColumnWidth = 360;
        /**
         * Observes item page width changes for responsive field column layout.
         * @type {ResizeObserver|null}
         */
        this.ColumnResizeObserver = null;
    }

    // ● static public
    /**
     * Normalizes a visual column count.
     * @param {number} ColumnCount The requested column count.
     * @returns {number} Returns a value between 1 and 3.
     */
    static NormalizeColumnCount(ColumnCount) {
        ColumnCount = tp.ToInt(ColumnCount);
        if (ColumnCount < 1)
            return 1;
        if (ColumnCount > 3)
            return 3;
        return ColumnCount;
    }
    // ● protected
    /**
     * Clears previously generated content.
     * @returns {void}
     */
    Clear() {
        this.DisposeColumnResizeObserver();
        this.DisposeReferenceMenus();
        this.Controls = [];
        this.DetailSources = [];
        this.SourceByTable = {};
        this.ListSourceByName = {};
        this.DetailGrids = [];
        this.RootTabControl = null;
        this.DetailTabControl = null;
        this.DataSource = null;
        if (this.IsServerRenderedItemPage() !== true && this.Form && this.Form.ItemPage instanceof HTMLElement)
            tp.RemoveChildren(this.Form.ItemPage);
    }
    /**
     * Releases the responsive column resize observer.
     * @returns {void}
     */
    DisposeColumnResizeObserver() {
        if (this.ColumnResizeObserver && tp.IsFunction(this.ColumnResizeObserver.disconnect))
            this.ColumnResizeObserver.disconnect();
        this.ColumnResizeObserver = null;
    }
    /**
     * Releases created reference context menus.
     * @returns {void}
     */
    DisposeReferenceMenus() {
        var Index;
        for (Index = 0; Index < this.ReferenceMenus.length; Index++) {
            if (this.ReferenceMenus[Index] instanceof tp.ReferenceContextMenu)
                this.ReferenceMenus[Index].Dispose();
        }
        this.ReferenceMenus = [];
    }
    /**
     * Returns the current item page width.
     * @returns {number} Returns the current item page width in pixels.
     */
    GetItemPageWidth() {
        var Element = this.Form ? this.Form.ItemPage : null;
        var Width;
        if (Element instanceof HTMLElement) {
            Width = Element.clientWidth || Element.getBoundingClientRect().width || 0;
            if (Width > 0)
                return Width;
        }
        return window.innerWidth || document.documentElement.clientWidth || 1024;
    }
    /**
     * Updates the preferred field column count and width from the current item page size.
     * @returns {void}
     */
    UpdatePreferredColumnLayout() {
        this.ColumnCount = 3;
        this.ColumnWidth = 320;
    }
    /**
     * Returns the visual column count that fits in a column root.
     * @param {HTMLElement} Root The column root element.
     * @returns {number} Returns the fitted column count.
     */
    GetFittedColumnCount(Root) {
        var RequestedCount = tp.WebItemPageBuilder.NormalizeColumnCount(this.ColumnCount);
        var ColumnWidth = 320;
        var Gap = 16;
        var Width;
        var Count;
        if (!(Root instanceof HTMLElement))
            return RequestedCount;
        Width = Root.clientWidth || Root.getBoundingClientRect().width || 0;
        Width -= 12;
        if (Width <= 0)
            return RequestedCount;
        Count = Math.floor((Width + Gap) / (ColumnWidth + Gap));
        Count = Math.max(1, Math.min(RequestedCount, Count));
        return Count;
    }
    /**
     * Applies responsive field column layout to a column root.
     * @param {HTMLElement} Root The column root element.
     * @returns {void}
     */
    ApplyResponsiveColumnRootLayout(Root) {
        var ColumnCount = this.GetFittedColumnCount(Root);
        if (!(Root instanceof HTMLElement))
            return;
        Root.style.gridTemplateColumns = "repeat(" + ColumnCount + ", minmax(0, 1fr))";
        Root.style.justifyContent = "stretch";
        this.EnsureColumnRootColumnCount(Root, ColumnCount);
    }
    /**
     * Returns the direct visual columns of a column root.
     * @param {HTMLElement} Root The column root element.
     * @returns {HTMLElement[]} Returns the visual column elements.
     */
    GetVisualColumns(Root) {
        var Result = [];
        var Index;
        var Element;
        if (!(Root instanceof HTMLElement))
            return Result;
        for (Index = 0; Index < Root.children.length; Index++) {
            Element = Root.children[Index];
            if (Element instanceof HTMLElement && tp.HasClass(Element, "tp-WebItemPage-VisualColumn"))
                Result.push(Element);
        }
        return Result;
    }
    /**
     * Returns all field rows contained in a column root.
     * @param {HTMLElement} Root The column root element.
     * @returns {HTMLElement[]} Returns the field rows.
     */
    GetColumnRootFieldRows(Root) {
        var Result = [];
        var VisualColumns = this.GetVisualColumns(Root);
        var Index;
        var ChildIndex;
        var Element;
        if (!(Root instanceof HTMLElement))
            return Result;
        if (VisualColumns.length === 0)
            return Array.from(Root.querySelectorAll("[data-wdf-role='field-row']"));
        for (Index = 0; Index < VisualColumns.length; Index++) {
            for (ChildIndex = 0; ChildIndex < VisualColumns[Index].children.length; ChildIndex++) {
                Element = VisualColumns[Index].children[ChildIndex];
                if (Element instanceof HTMLElement)
                    Result.push(Element);
            }
        }
        return Result;
    }
    /**
     * Rebuilds a column root using a specified visual column count.
     * @param {HTMLElement} Root The column root element.
     * @param {HTMLElement[]} FieldRows The field row elements.
     * @param {number} ColumnCount The visual column count.
     * @returns {void}
     */
    RebuildColumnRootColumns(Root, FieldRows, ColumnCount) {
        var RowsPerColumn;
        var Index;
        var ColumnIndex;
        var Column;
        var Columns = [];
        if (!(Root instanceof HTMLElement))
            return;
        ColumnCount = tp.WebItemPageBuilder.NormalizeColumnCount(ColumnCount);
        RowsPerColumn = Math.max(1, Math.ceil(FieldRows.length / ColumnCount));
        tp.RemoveChildren(Root);
        for (Index = 0; Index < ColumnCount; Index++) {
            Column = this.CreateVisualColumn(Root);
            Columns.push(Column);
        }
        for (Index = 0; Index < FieldRows.length; Index++) {
            ColumnIndex = Math.floor(Index / RowsPerColumn);
            if (ColumnIndex >= ColumnCount)
                ColumnIndex = ColumnCount - 1;
            Columns[ColumnIndex].appendChild(FieldRows[Index]);
        }
    }
    /**
     * Ensures a column root has the requested visual column count.
     * @param {HTMLElement} Root The column root element.
     * @param {number} ColumnCount The visual column count.
     * @returns {void}
     */
    EnsureColumnRootColumnCount(Root, ColumnCount) {
        var VisualColumns = this.GetVisualColumns(Root);
        var FieldRows;
        if (!(Root instanceof HTMLElement))
            return;
        ColumnCount = tp.WebItemPageBuilder.NormalizeColumnCount(ColumnCount);
        if (VisualColumns.length === ColumnCount)
            return;
        FieldRows = this.GetColumnRootFieldRows(Root);
        if (VisualColumns.length === 0 && FieldRows.length === 0)
            return;
        this.RebuildColumnRootColumns(Root, FieldRows, ColumnCount);
    }
    /**
     * Applies responsive field column layout to all item page column roots.
     * @returns {void}
     */
    ApplyResponsiveColumnLayout() {
        var Scope = this.IsServerRenderedItemPage() === true ? this.GetServerItemPageRoot() : this.Form ? this.Form.ItemPage : null;
        var List;
        var Index;
        if (!(Scope instanceof HTMLElement))
            return;
        this.UpdatePreferredColumnLayout();
        List = Scope.querySelectorAll(".tp-WebItemPage-ColumnRoot");
        for (Index = 0; Index < List.length; Index++)
            this.ApplyResponsiveColumnRootLayout(List[Index]);
    }
    /**
     * Initializes responsive field column layout.
     * @returns {void}
     */
    InitializeResponsiveColumnLayout() {
        var Scope = this.IsServerRenderedItemPage() === true ? this.GetServerItemPageRoot() : this.Form ? this.Form.ItemPage : null;
        this.ApplyResponsiveColumnLayout();
        if (!(Scope instanceof HTMLElement) || !tp.IsFunction(window.ResizeObserver))
            return;
        this.ColumnResizeObserver = new ResizeObserver(() => this.ApplyResponsiveColumnLayout());
        this.ColumnResizeObserver.observe(Scope);
    }
    /**
     * Returns the server-rendered item page root.
     * @returns {HTMLElement|null} Returns the item page root or null.
     */
    GetServerItemPageRoot() {
        if (!this.Form || !(this.Form.ItemPage instanceof HTMLElement))
            return null;
        return this.Form.ItemPage.querySelector("[data-wdf-server-item-page='true']");
    }
    /**
     * Returns true when the item page is server-rendered.
     * @returns {boolean} Returns true for a server-rendered item page.
     */
    IsServerRenderedItemPage() {
        return this.GetServerItemPageRoot() instanceof HTMLElement;
    }
    /**
     * Returns true when a column should be rendered as a scalar item field.
     * @param {tp.DataColumn} Column The data column.
     * @param {tp.DataTable} Table The item table.
     * @returns {boolean} Returns true when the column should be rendered.
     */
    CanRenderColumn(Column, Table) {
        if (!(Column instanceof tp.DataColumn) || !(Table instanceof tp.DataTable))
            return false;
        if (!Column.IsBindable || Column.IsNoInsertOrUpdate || Column.IsExtraField)
            return false;
        if (tp.IsSameText(Column.Name, Table.KeyField))
            return false;
        if (!tp.IsBlank(Table.MasterTableName) && tp.IsSameText(Column.Name, Table.DetailField))
            return false;
        if (Column.IsForeignKeyField && !Column.IsLocator)
            return false;
        const IsTextMemo = Column.DataType === tp.DataType.TextBlob && (Column.IsMemo || Column.IsLargeMemo);
        if (Column.IsImage || (Column.IsBlob && !IsTextMemo))
            return false;
        if (Column.IsLocator)
            return true;

        // Scalar locator inputs already display these mapped values.
        return !Table.Locators?.Items.some(Locator => {
            const Reference = Table.FindColumn(Locator.MapPlan?.ReferenceField || "");
            if (!Reference?.IsLocator || !this.CanRenderColumn(Reference, Table)) {
                return false;
            }
            const Inputs = Locator.GetInputFields(false);
            return Locator.MapPlan.Items.some(Item =>
                tp.IsSameText(Item.TargetField, Column.Name)
                && Inputs.some(Name => tp.IsSameText(Name, Item.SourceField)));
        });
    }
    /**
     * Returns true when the field is eligible for a detail grid column.
     * @param {tp.DataColumn} Column The data column.
     * @param {tp.DataTable} Table The item table.
     * @returns {boolean} True for eligible fields.
     */
    IsDetailGridField(Column, Table) {
        if (!(Column instanceof tp.DataColumn) || !(Table instanceof tp.DataTable))
            return false;
        if (!Column.IsBindable)
            return false;
        if (!tp.IsBlank(Table.MasterTableName) && tp.IsSameText(Column.Name, Table.DetailField))
            return false;
        return !Column.IsMemo && !Column.IsLargeMemo && !Column.IsImage;
    }
    /**
     * Returns true when a column should be rendered inside a detail grid.
     * @param {tp.DataColumn} Column The data column.
     * @param {tp.DataTable} Table The item table.
     * @returns {boolean} True for visible detail fields.
     */
    CanRenderDetailGridColumn(Column, Table) {
        if (!this.IsDetailGridField(Column, Table)) {
            return false;
        }
        if (!Column.IsLocator) {
            return true;
        }

        // The grid attaches the locator to visible mapped search columns.
        return !Table.Locators?.Items.some(Locator => {
            if (!tp.IsSameText(Locator.MapPlan?.ReferenceField, Column.Name)) {
                return false;
            }
            let SearchFields = Locator.GetSearchFields(true);
            if (SearchFields.length === 0) {
                SearchFields = Locator.GetSearchFields(false);
            }
            return Locator.MapPlan.Items.some(Item => {
                if (tp.IsSameText(Item.TargetField, Column.Name)
                    || !SearchFields.some(Name => tp.IsSameText(Name, Item.SourceField))) {
                    return false;
                }
                const Target = Table.FindColumn(Item.TargetField);
                return this.IsDetailGridField(Target, Table) && !Target.IsLocator;
            });
        });
    }
    /**
     * Returns the display group name for a column.
     * @param {tp.DataColumn} Column The data column.
     * @returns {string} Returns the group name.
     */
    GetColumnGroup(Column) {
        return Column instanceof tp.DataColumn && !tp.IsBlank(Column.Group) ? Column.Group : "General";
    }
    /**
     * Returns the display title for a field column.
     * @param {tp.DataColumn} Column The data column.
     * @returns {string} Returns the display title.
     */
    GetColumnTitle(Column) {
        var Result = Column instanceof tp.DataColumn ? Column.DisplayTitle : "";
        if (Column instanceof tp.DataColumn
            && (Column.IsLookup || Column.IsLocator)
            && tp.EndsWith(Result, " Id", true)) {
            Result = Result.substring(0, Result.length - 3);
        }
        return Result;
    }
    /**
     * Splits group columns into visual columns.
     * @param {tp.DataColumn[]} Columns The group columns.
     * @returns {tp.DataColumn[][]} Returns visual columns.
     */
    SplitColumns(Columns) {
        var VisualColumnCount = tp.WebItemPageBuilder.NormalizeColumnCount(this.ColumnCount);
        var RowsPerColumn = Math.max(1, Math.ceil(Columns.length / VisualColumnCount));
        var Result = [];
        var Index;
        var ColumnIndex;
        for (Index = 0; Index < VisualColumnCount; Index++)
            Result.push([]);
        for (Index = 0; Index < Columns.length; Index++) {
            ColumnIndex = Math.floor(Index / RowsPerColumn);
            if (ColumnIndex >= VisualColumnCount)
                ColumnIndex = VisualColumnCount - 1;
            Result[ColumnIndex].push(Columns[Index]);
        }
        return Result;
    }
    /**
     * Returns a control type name for a column.
     * @param {tp.DataColumn} Column The data column.
     * @returns {string} Returns a registered control type name.
     */
    GetControlTypeName(Column) {
        if (Column.IsLocator)
            return "LocatorBox";
        if (Column.IsLookup)
            return "ComboBox";
        if (Column.IsBoolean)
            return "CheckBox";
        if (Column.IsMemo || Column.IsLargeMemo)
            return "Memo";
        if (Column.ColumnType === tp.DataColumnType.Date)
            return "HtmlDateBox";
        if (Column.IsNumeric)
            return "NumberBox";
        return "TextBox";
    }
    /**
     * Creates create params for a field control.
     * @param {tp.DataColumn} Column The data column.
     * @returns {object} Returns control create params.
     */
    CreateControlParams(Column) {
        var Table = Column.Table;
        var Result = {
            TypeName: this.GetControlTypeName(Column),
            DataField: Column.Name,
            DataSource: this.DataSource,
            Required: Column.IsRequired,
            ReadOnly: this.IsReadOnlyColumn(Column),
            TableName: Table ? Table.Name : ""
        };
        if (Result.ReadOnly && !tp.IsBlank(Column.DisplayFormat)
            && (Column.DataType === tp.DataType.Date || Column.DataType === tp.DataType.DateTime)
            && (Result.TypeName === "TextBox" || Result.TypeName === "HtmlDateBox")) {
            Result.TypeName = "WebDateDisplayBox";
        }
        if (Column.MaxLength > 0)
            Result.MaxLength = Column.MaxLength;
        if (Column.Decimals >= 0)
            Result.Decimals = Column.Decimals;
        if (Column.IsLocator) {
            // Binding can query the locator as soon as the control receives a data source.
            Result.DataSource = null;
            Result.LocatorName = Column.Locator;
            Result.ModuleName = this.Form ? this.Form.ModuleName : "";
            Result.ReferenceField = Column.Name;
            Result.TargetRow = this.Form && this.Form.Module ? this.Form.Module.Row : null;
        }
        if (Column.IsLookup) {
            Result.ListOnly = true;
            Result.ListSourceName = Column.LookupSource;
            Result.ListValueField = "Id";
            Result.ListDisplayField = "Name";
        }
        return Result;
    }
    /**
     * Returns true when a column should be read-only.
     * @param {tp.DataColumn} Column The data column.
     * @returns {boolean} Returns true when read-only.
     */
    IsReadOnlyColumn(Column) {
        if (!this.Form || this.Form.IsReadOnly === true)
            return true;
        if (Column.IsReadOnly || Column.IsReadOnlyUI)
            return true;
        if (this.Form.FormState === tp.WebDataFormState.Edit && Column.IsReadOnlyEdit)
            return true;
        return false;
    }
    /**
     * Returns true when detail grid rows can be changed.
     * @returns {boolean} Returns true when detail grids are editable.
     */
    IsDetailGridEditable() {
        return this.Form
            && this.Form.IsReadOnly !== true
            && (this.Form.FormState === tp.WebDataFormState.Insert || this.Form.FormState === tp.WebDataFormState.Edit);
    }
    /**
     * Creates the accordion that hosts top field groups.
     * @param {HTMLElement} Parent The parent element.
     * @returns {tp.Accordion} Returns the accordion.
     */
    CreateAccordion(Parent) {
        var Element = Parent.ownerDocument.createElement("div");
        var Result = new tp.Accordion({
            ElementOrSelector: Element
        });
        Result.AllowMultiExpand = true;
        Parent.appendChild(Element);
        return Result;
    }
    /**
     * Creates a field group inside an accordion and returns its content element.
     * @param {tp.Accordion} Accordion The accordion.
     * @param {string} Title The group title.
     * @param {boolean} Expanded True to expand the group.
     * @returns {HTMLElement|null} Returns the content element.
     */
    CreateAccordionGroup(Accordion, Title, Expanded) {
        var Index = Accordion.Count;
        var Item = Accordion.AddItem(tp.EncodeHtml(Title));
        var TitleElement;
        if (Item instanceof HTMLElement) {
            TitleElement = Accordion.TitleElementOf(Item);
            if (TitleElement instanceof HTMLElement)
                TitleElement.style.fontSize = "0.9em";
            Accordion.Expand(Expanded === true, Index);
            return Accordion.ContentElementOf(Item);
        }
        return null;
    }
    /**
     * Creates a root element that contains visual field columns.
     * @param {HTMLElement} Parent The parent element.
     * @returns {HTMLElement} Returns the created root element.
     */
    CreateColumnRoot(Parent) {
        var Result = Parent.ownerDocument.createElement("div");
        tp.AddClass(Result, "tp-WebItemPage-ColumnRoot");
        Result.style.display = "grid";
        Result.style.boxSizing = "border-box";
        Result.style.width = "100%";
        Result.style.columnGap = "16px";
        Result.style.rowGap = "6px";
        Result.style.alignItems = "start";
        Result.style.justifyContent = "start";
        Result.style.padding = "8px 6px 6px 6px";
        Parent.appendChild(Result);
        this.ApplyResponsiveColumnRootLayout(Result);
        return Result;
    }
    /**
     * Creates a visual field column.
     * @param {HTMLElement} Parent The parent element.
     * @returns {HTMLElement} Returns the created column element.
     */
    CreateVisualColumn(Parent) {
        var Result = Parent.ownerDocument.createElement("div");
        tp.AddClass(Result, "tp-WebItemPage-VisualColumn");
        Result.style.display = "grid";
        Result.style.gridAutoRows = "max-content";
        Result.style.rowGap = "6px";
        Result.style.minWidth = "0";
        Parent.appendChild(Result);
        return Result;
    }
    /**
     * Applies the desktop column sizing rule to a server-rendered column root.
     * @param {HTMLElement} Root The column root element.
     * @returns {void}
     */
    ApplyColumnRootLayout(Root) {
        if (!(Root instanceof HTMLElement))
            return;
        this.ApplyResponsiveColumnRootLayout(Root);
    }
    /**
     * Creates a field row.
     * @param {HTMLElement} Parent The parent element.
     * @param {tp.DataColumn} Column The data column.
     * @returns {tp.Component|null} Returns the created row.
     */
    CreateFieldRow(Parent, Column) {
        var Params = {
            Parent: Parent,
            Text: this.GetColumnTitle(Column),
            Control: this.CreateControlParams(Column)
        };
        var Row = Column.IsBoolean ? new tp.CheckBoxRow(Params) : new tp.CtrlRow(Params);
        if (Row.Handle instanceof HTMLElement)
            Row.Handle.setAttribute("data-wdf-role", "field-row");
        if (Row.Control instanceof tp.Control) {
            Row.Control.ToolTip = Column.DisplayToolTip;
            this.ApplyReferenceContextMenu(Row.Control);
            this.ApplyComboBoxListSource(Row.Control);
            if (Row.Control instanceof tp.LocatorBox) {
                Row.Control.DataSource = this.DataSource;
            }
            this.Controls.push(Row.Control);
        }
        return Row;
    }
    /**
     * Adds a collapsed accordion item with a full-width editor for a large memo.
     * @param {tp.Accordion} Accordion The item-page accordion.
     * @param {tp.DataColumn} Column The large memo column.
     * @returns {void}
     */
    CreateLargeMemoGroup(Accordion, Column) {
        const Title = this.GetColumnTitle(Column);
        const Content = this.CreateAccordionGroup(Accordion, Title, false);
        if (!(Content instanceof HTMLElement)) {
            return;
        }

        const Memo = new tp.Memo({
            ...this.CreateControlParams(Column),
            Id: tp.SafeId("LargeMemo"),
            Parent: Content,
        });
        Memo.ToolTip = Column.DisplayToolTip;
        Memo.Handle.classList.add("tp-WebItemPage-LargeMemo");
        Memo.Handle.setAttribute("aria-label", Title);
        this.Controls.push(Memo);
    }
    /**
     * Applies desktop-like row layout to generated field rows.
     * @returns {void}
     */
    ApplyFieldRowLayout() {
        this.Controls.forEach(function (Control) {
            var Row = tp.Ui.GetCtrlRow(Control.Handle);
            if (Row instanceof HTMLElement) {
                if (Control instanceof tp.CheckBox) {
                    Control.Handle.style.gridTemplateColumns = "auto auto minmax(0, 1fr)";
                } else {
                    Row.style.gridTemplateColumns = "28fr 70fr 2fr";
                }
            }
        });
    }
    /**
     * Builds scalar field groups for a table.
     * @param {HTMLElement} Parent The parent element.
     * @param {tp.DataTable} Table The data table.
     * @param {tp.DataSource} DataSource The data source.
     * @returns {void}
     */
    BuildFieldGroups(Parent, Table, DataSource) {
        var Groups = {};
        var GroupNames = [];
        const LargeMemos = [];
        var Index;
        var Column;
        var GroupName;
        var Accordion;
        var GroupContent;
        var VisualColumns;
        var ColumnRoot;
        var ColumnElement;
        var ColumnParent;
        var VisualColumnIndex;
        if (!(Parent instanceof HTMLElement) || !(Table instanceof tp.DataTable) || !(DataSource instanceof tp.DataSource))
            return;
        this.DataSource = DataSource;
        for (Index = 0; Index < Table.Columns.length; Index++) {
            Column = Table.Columns[Index];
            if (!this.CanRenderColumn(Column, Table))
                continue;
            if (Column.IsLargeMemo) {
                LargeMemos.push(Column);
                continue;
            }
            GroupName = this.GetColumnGroup(Column);
            if (!Groups[GroupName]) {
                Groups[GroupName] = [];
                GroupNames.push(GroupName);
            }
            Groups[GroupName].push(Column);
        }
        Accordion = this.CreateAccordion(Parent);
        for (Index = 0; Index < GroupNames.length; Index++) {
            GroupName = GroupNames[Index];
            GroupContent = this.CreateAccordionGroup(Accordion, tp._L(GroupName), tp.IsSameText(GroupName, "General"));
            if (!(GroupContent instanceof HTMLElement))
                continue;
            ColumnRoot = this.CreateColumnRoot(GroupContent);
            VisualColumns = this.SplitColumns(Groups[GroupName]);
            for (VisualColumnIndex = 0; VisualColumnIndex < VisualColumns.length; VisualColumnIndex++) {
                ColumnElement = this.CreateVisualColumn(ColumnRoot);
                ColumnParent = ColumnElement;
                VisualColumns[VisualColumnIndex].forEach((Item) => this.CreateFieldRow(ColumnParent, Item));
            }
        }
        for (const Memo of LargeMemos) {
            this.CreateLargeMemoGroup(Accordion, Memo);
        }
        this.ApplyFieldRowLayout();
    }
    /**
     * Returns the first-level detail tables of a parent table.
     * @param {tp.DataTable} ParentTable The parent table.
     * @returns {tp.DataTable[]} Returns the detail tables.
     */
    GetChildDetailTables(ParentTable) {
        var DataSet;
        var Result = [];
        var Index;
        var Table;
        var Name;
        if (!(ParentTable instanceof tp.DataTable) || !(ParentTable.DataSet instanceof tp.DataSet))
            return Result;
        DataSet = ParentTable.DataSet;
        if (tp.IsArray(ParentTable.Details) && ParentTable.Details.length > 0) {
            for (Index = 0; Index < ParentTable.Details.length; Index++) {
                Name = ParentTable.Details[Index];
                Table = DataSet.FindTable(Name);
                if (Table instanceof tp.DataTable && tp.IsSameText(Table.MasterTableName, ParentTable.Name))
                    Result.push(Table);
            }
        } else {
            for (Index = 0; Index < DataSet.Tables.length; Index++) {
                Table = DataSet.Tables[Index];
                if (Table instanceof tp.DataTable && tp.IsSameText(Table.MasterTableName, ParentTable.Name))
                    Result.push(Table);
            }
        }
        return Result;
    }
    /**
     * Returns a title for a detail table tab.
     * @param {tp.DataTable} Table The detail table.
     * @returns {string} Returns the tab title.
     */
    GetTableTitle(Table) {
        var Source;
        if (!(Table instanceof tp.DataTable))
            return "";
        Source = Table.DisplayTitle || Table.Title || Table.Caption || Table.Name;
        return tp._L(Table.TitleKey || Source, tp.IsBlank(Source) ? Table.Name : tp.SplitOnUpperCase(String(Source)));
    }
    /**
     * Creates the root tab control for the generated item page.
     * @param {HTMLElement} Parent The parent element.
     * @returns {tp.TabControl} Returns the tab control.
     */
    CreateRootTabControl(Parent) {
        var Element = Parent.ownerDocument.createElement("div");
        var Result = new tp.TabControl({
            ElementOrSelector: Element
        });
        Element.style.boxSizing = "border-box";
        Element.style.width = "100%";
        Element.style.height = "100%";
        Element.style.minHeight = "0";
        Parent.appendChild(Element);
        return Result;
    }
    /**
     * Creates a tab control.
     * @param {HTMLElement} Parent The parent element.
     * @returns {tp.TabControl} Returns the tab control.
     */
    CreateTabControl(Parent) {
        var Element = Parent.ownerDocument.createElement("div");
        var Result = new tp.TabControl({
            ElementOrSelector: Element
        });
        Element.style.boxSizing = "border-box";
        Element.style.width = "100%";
        Element.style.height = "min(64vh, 720px)";
        Element.style.minHeight = "360px";
        Element.style.marginTop = "8px";
        Parent.appendChild(Element);
        return Result;
    }
    /**
     * Creates a detail grid page.
     * @param {HTMLElement} Parent The parent element.
     * @param {tp.DataTable} DetailTable The detail table.
     * @param {tp.DataSource} MasterSource The master data source.
     * @returns {tp.Grid|null} Returns the detail grid.
     */
    CreateDetailGrid(Parent, DetailTable, MasterSource) {
        var Element;
        var Source;
        var Grid;
        if (!(Parent instanceof HTMLElement) || !(DetailTable instanceof tp.DataTable) || !(MasterSource instanceof tp.DataSource))
            return null;
        Element = Parent.ownerDocument.createElement("div");
        Element.style.height = "100%";
        Element.style.minHeight = "260px";
        Element.style.overflow = "hidden";
        Parent.appendChild(Element);
        Source = new tp.DataSource(DetailTable);
        Source.MasterKeyField = DetailTable.MasterField;
        Source.DetailKeyField = DetailTable.DetailField;
        Source.MasterSource = MasterSource;
        Grid = new tp.Grid({
            ElementOrSelector: Element,
            AutoGenerateColumns: false,
            ToolBarVisible: false,
            GroupsVisible: false,
            FilterVisible: false,
            FooterVisible: false
        });
        this.CreateDetailGridColumns(Grid, DetailTable);
        Grid.DataSource = Source;
        this.ConfigureDetailGrid(Grid);
        this.ApplyDetailGridReferenceMenus(Grid);
        this.DetailSources.push(Source);
        this.DetailGrids.push(Grid);
        return Grid;
    }
    /**
     * Returns or creates a data source for a table name.
     * @param {string} TableName The table name.
     * @returns {tp.DataSource|null} Returns the data source or null.
     */
    GetServerDataSource(TableName) {
        var Table;
        var MasterSource;
        var Source;
        if (!(this.Form && this.Form.Module instanceof tp.DataModule) || tp.IsBlank(TableName))
            return null;
        if (this.SourceByTable[TableName] instanceof tp.DataSource)
            return this.SourceByTable[TableName];
        Table = this.Form.Module.FindTable(TableName);
        if (!(Table instanceof tp.DataTable))
            return null;
        if (Table === this.Form.Module.tblItem) {
            Source = this.DataSource;
        } else {
            MasterSource = this.GetServerDataSource(Table.MasterTableName);
            if (!(MasterSource instanceof tp.DataSource))
                return null;
            Source = new tp.DataSource(Table);
            Source.MasterKeyField = Table.MasterField;
            Source.DetailKeyField = Table.DetailField;
            Source.MasterSource = MasterSource;
            this.DetailSources.push(Source);
        }
        this.SourceByTable[TableName] = Source;
        return Source;
    }
    /**
     * Returns or creates a lookup list data source by name.
     * @param {string} SourceName The lookup source name.
     * @returns {tp.DataSource|null} Returns the lookup source or null.
     */
    GetServerListSource(SourceName) {
        var Table;
        var Source;
        if (!(this.Form && this.Form.Module instanceof tp.DataModule) || tp.IsBlank(SourceName))
            return null;
        if (this.ListSourceByName[SourceName] instanceof tp.DataSource)
            return this.ListSourceByName[SourceName];
        Table = this.Form.Module.FindTable(SourceName);
        if (!(Table instanceof tp.DataTable))
            return null;
        Source = new tp.DataSource(Table);
        this.ListSourceByName[SourceName] = Source;
        return Source;
    }
    /**
     * Returns all lookup source names used by module tables.
     * @returns {string[]} Returns lookup source names.
     */
    GetLookupSourceNames() {
        var Result = [];
        var DataSet;
        var TableIndex;
        var ColumnIndex;
        var Table;
        var Column;
        if (!(this.Form && this.Form.Module instanceof tp.DataModule && this.Form.Module.DataSet instanceof tp.DataSet))
            return Result;
        DataSet = this.Form.Module.DataSet;
        for (TableIndex = 0; TableIndex < DataSet.Tables.length; TableIndex++) {
            Table = DataSet.Tables[TableIndex];
            if (!(Table instanceof tp.DataTable))
                continue;
            for (ColumnIndex = 0; ColumnIndex < Table.Columns.length; ColumnIndex++) {
                Column = Table.Columns[ColumnIndex];
                if (Column instanceof tp.DataColumn
                    && !tp.IsBlank(Column.LookupSource)
                    && Result.indexOf(Column.LookupSource) < 0) {
                    Result.push(Column.LookupSource);
                }
            }
        }
        return Result;
    }
    /**
     * Ensures a lookup source table is loaded into the current module data set.
     * @param {string} SourceName The lookup source name.
     * @returns {Promise<void>} Returns a Promise.
     */
    async EnsureLookupSourceAsync(SourceName) {
        var Packet;
        var Table;
        var DataSet;
        if (!(this.Form && this.Form.Module instanceof tp.DataModule && this.Form.Module.DataSet instanceof tp.DataSet) || tp.IsBlank(SourceName))
            return;
        DataSet = this.Form.Module.DataSet;
        Table = DataSet.FindTable(SourceName);
        if (Table instanceof tp.DataTable && Table.RowCount > 0)
            return;
        Packet = await tp.AjaxRequest.Execute("Lookup.GetList", { LookupName: SourceName });
        if (!(Packet && tp.IsObject(Packet.Table)))
            return;
        Table = DataSet.FindTable(SourceName);
        if (Table instanceof tp.DataTable)
            Table.Assign(Packet.Table);
        else
            DataSet.AddTable(Packet.Table);
    }
    /**
     * Loads all lookup source tables required by the item page.
     * @returns {Promise<void>} Returns a Promise.
     */
    async PreloadLookupSourcesAsync() {
        var Names = this.GetLookupSourceNames();
        var Index;
        for (Index = 0; Index < Names.length; Index++)
            await this.EnsureLookupSourceAsync(Names[Index]);
    }
    /**
     * Applies lookup list binding to a combo box.
     * @param {tp.ComboBox} ComboBox The combo box.
     * @returns {void}
     */
    ApplyComboBoxListSource(ComboBox) {
        var ListSource;
        if (!(ComboBox instanceof tp.ComboBox) || tp.IsBlank(ComboBox.ListSourceName))
            return;
        ListSource = this.GetServerListSource(ComboBox.ListSourceName);
        if (ListSource instanceof tp.DataSource)
            ComboBox.ListSource = ListSource;
    }
    /**
     * Attaches a reference context menu to a locator box.
     * @param {tp.Control} Control The candidate control.
     * @returns {void}
     */
    ApplyReferenceContextMenu(Control) {
        var Menu;
        if (!(Control instanceof tp.LocatorBox))
            return;
        Menu = new tp.ReferenceContextMenu({
            Host: this,
            LocatorBox: Control
        });
        Control.ReferenceContextMenu = Menu;
        this.ReferenceMenus.push(Menu);
    }
    /**
     * Attaches reference context menus to locator grid columns.
     * @param {tp.Grid} Grid The grid.
     * @returns {void}
     */
    ApplyDetailGridReferenceMenus(Grid) {
        if (!(Grid instanceof tp.Grid)) {
            return;
        }

        const Table = Grid.DataSource?.Table;
        for (const Column of Grid.Columns) {
            if (!(Column instanceof tp.GridColumn) || !Column.IsLocator || Column.ReadOnly) {
                continue;
            }

            Column.LocatorModuleName = Column.LocatorModuleName || this.Form?.ModuleName || "";
            Column.LocatorTableName = Column.LocatorTableName || Table?.Name || "";
            if (Column.LocatorFields.length === 0) {
                const Locator = Table?.Locators?.Items.find(Item =>
                    tp.IsSameText(Item.MapPlan?.ReferenceField, Column.LocatorReferenceField));
                if (Locator) {
                    const Fields = Locator.GetInputFields(true);
                    Column.LocatorFields = Fields;
                    if (Column.LocatorSearchFields.length === 0) {
                        Column.LocatorSearchFields = Fields;
                    }
                }
            }

            const Menu = new tp.ReferenceContextMenu({ Host: this });
            Column.ReferenceContextMenu = Menu;
            this.ReferenceMenus.push(Menu);
        }
    }
    /**
     * Creates a detail grid column for a data column.
     * @param {tp.Grid} Grid The detail grid.
     * @param {tp.DataColumn} Column The data column.
     * @returns {tp.GridColumn|null} Returns the created grid column or null.
     */
    AddDetailGridColumn(Grid, Column) {
        var ListSource;
        if (!(Grid instanceof tp.Grid) || !(Column instanceof tp.DataColumn))
            return null;
        const Mode = Column.DateTimeDisplayMode;
        const Split = Mode === tp.DateTimeDisplayMode.SeparateDateAndTime;
        if (Split || Mode === tp.DateTimeDisplayMode.DateOnly || Mode === tp.DateTimeDisplayMode.TimeOnly) {
            const DatePart = new tp.WebDetailDatePartColumn(Grid, Column, Mode === tp.DateTimeDisplayMode.TimeOnly, Split);
            DatePart.ReadOnly = Column.IsReadOnlyUI;
            Grid.Columns.push(DatePart);
            if (Split) {
                const TimePart = new tp.WebDetailDatePartColumn(Grid, Column, true, Split);
                TimePart.ReadOnly = DatePart.ReadOnly;
                Grid.Columns.push(TimePart);
            }
            return DatePart;
        }
        if (Column.IsLookup) {
            ListSource = this.GetServerListSource(Column.LookupSource);
            if (ListSource instanceof tp.DataSource)
                return Grid.AddLookUpColumn(Column.Name, Column.DisplayTitle, "Id", "Name", ListSource);
        }
        return Grid.AddColumn(Column.Name, Column.DisplayTitle);
    }
    /**
     * Creates columns for a detail grid.
     * @param {tp.Grid} Grid The detail grid.
     * @param {tp.DataTable|null|undefined} Table The optional detail table.
     * @returns {void}
     */
    CreateDetailGridColumns(Grid, Table) {
        var Index;
        var Column;
        if (!(Grid instanceof tp.Grid))
            return;
        Table = Table instanceof tp.DataTable ? Table : Grid.DataSource instanceof tp.DataSource ? Grid.DataSource.Table : null;
        if (!(Table instanceof tp.DataTable))
            return;
        Grid.ClearColumns();
        for (Index = 0; Index < Table.Columns.length; Index++) {
            Column = Table.Columns[Index];
            if (this.CanRenderDetailGridColumn(Column, Table))
                this.AddDetailGridColumn(Grid, Column);
        }
    }
    /**
     * Configures a detail grid for the current form state.
     * @param {tp.Grid} Grid The detail grid.
     * @returns {void}
     */
    ConfigureDetailGrid(Grid) {
        var Editable = this.IsDetailGridEditable();
        if (!(Grid instanceof tp.Grid))
            return;
        Grid.ReadOnly = !Editable;
        Grid.AllowUserToAddRows = Editable;
        Grid.AllowUserToDeleteRows = Editable;
        Grid.ToolBarVisible = Editable;
        Grid.ButtonInsertVisible = Editable;
        Grid.ButtonDeleteVisible = Editable;
        Grid.ButtonEditVisible = false;
        Grid.ButtonFindVisible = false;
        if (Grid.fWebItemPageToolBarListener)
            Grid.Off("ToolBarButtonClick", Grid.fWebItemPageToolBarListener);
        Grid.fWebItemPageToolBarListener = Grid.On("ToolBarButtonClick", (Args) => this.HandleDetailGridToolBarButtonClick(Grid, Args));
        if (Grid.fWebItemPageKeyDownHandler)
            Grid.Handle.removeEventListener("keydown", Grid.fWebItemPageKeyDownHandler, false);
        Grid.fWebItemPageKeyDownHandler = (e) => this.HandleDetailGridKeyDown(Grid, e);
        Grid.Handle.addEventListener("keydown", Grid.fWebItemPageKeyDownHandler, false);
    }
    /**
     * Returns true when a detail grid add or delete command can execute.
     * @param {tp.Grid} Grid The detail grid.
     * @param {string} Command The command name.
     * @returns {boolean} Returns true when the command can execute.
     */
    CanExecuteDetailGridCommand(Grid, Command) {
        if (!(Grid instanceof tp.Grid) || !(Grid.DataSource instanceof tp.DataSource))
            return false;
        if (this.IsDetailGridEditable() !== true || Grid.ReadOnly || Grid.Enabled !== true)
            return false;
        if (Command === "GridRowInsert")
            return Grid.AllowUserToAddRows === true;
        if (Command === "GridRowDelete")
            return Grid.AllowUserToDeleteRows === true && Grid.FocusedRow instanceof tp.DataRow;
        return false;
    }
    /**
     * Adds a row to a detail grid and assigns the current master key to it.
     * @param {tp.Grid} Grid The detail grid.
     * @returns {tp.DataRow|null} Returns the created row.
     */
    AddDetailGridRow(Grid) {
        var Source;
        var Table;
        var Row;
        var MasterSource;
        var MasterRow;
        var MasterValue;
        if (!this.CanExecuteDetailGridCommand(Grid, "GridRowInsert"))
            return null;
        Source = Grid.DataSource;
        Table = Source.Table;
        MasterSource = Source.MasterSource;
        if (MasterSource instanceof tp.DataSource && MasterSource.Current instanceof tp.DataRow) {
            MasterRow = MasterSource.Current;
            MasterValue = MasterRow.Get(Source.MasterKeyField);
            if (!tp.IsEmpty(MasterValue)) {
                Row = Table.NewRow();
                Row.SetByName(Source.DetailKeyField, MasterValue);
                Row = Table.AddRow(Row);
                Source.Update();
                Source.Current = Row;
                Grid.SetFocusedRow(Row);
                return Row;
            }
        }
        Row = Grid.InsertEmptyRow();
        Source.Update();
        return Row;
    }
    /**
     * Executes a detail grid row insert.
     * @param {tp.Grid} Grid The detail grid.
     * @returns {tp.DataRow|null} Returns the created row.
     */
    ExecuteDetailGridInsert(Grid) {
        var Row;
        if (!this.CanExecuteDetailGridCommand(Grid, "GridRowInsert"))
            return null;
        Row = this.AddDetailGridRow(Grid);
        if (!(Row instanceof tp.DataRow) && Grid instanceof tp.Grid && !Grid.ReadOnly && Grid.Enabled && Grid.AllowUserToAddRows)
            Row = Grid.InsertEmptyRow();
        return Row;
    }
    /**
     * Handles detail grid toolbar commands.
     * @param {tp.Grid} Grid The detail grid.
     * @param {tp.ToolBarItemClickEventArgs} Args The event arguments.
     * @returns {void}
     */
    HandleDetailGridToolBarButtonClick(Grid, Args) {
        var Row;
        if (!(Grid instanceof tp.Grid) || !Args)
            return;
        if (Args.Command === "GridRowInsert") {
            Row = this.ExecuteDetailGridInsert(Grid);
            Args.Handled = Row instanceof tp.DataRow || this.IsDetailGridEditable() !== true;
        } else if (Args.Command === "GridRowDelete") {
            if (this.CanExecuteDetailGridCommand(Grid, "GridRowDelete") === true)
                Args.Handled = false;
            else
                Args.Handled = true;
        }
    }
    /**
     * Handles detail grid keyboard commands.
     * @param {tp.Grid} Grid The detail grid.
     * @param {KeyboardEvent} e The keyboard event.
     * @returns {void}
     */
    HandleDetailGridKeyDown(Grid, e) {
        if (!(e instanceof KeyboardEvent) || e.ctrlKey !== true)
            return;
        if (tp.IsKey(e, tp.Keys.Insert)) {
            if (this.CanExecuteDetailGridCommand(Grid, "GridRowInsert") === true) {
                tp.CancelEvent(e);
                this.ExecuteDetailGridInsert(Grid);
            }
        } else if (tp.IsKey(e, tp.Keys.Delete)) {
            if (this.CanExecuteDetailGridCommand(Grid, "GridRowDelete") === true) {
                tp.CancelEvent(e);
                Grid.DeleteFocusedRow();
            }
        }
    }
    /**
     * Initializes a server-rendered component only once.
     * @param {HTMLElement} Element The component element.
     * @param {Function} ComponentClass The component class.
     * @returns {tp.Component|null} Returns the component.
     */
    EnsureServerComponent(Element, ComponentClass) {
        var Component;
        if (!(Element instanceof HTMLElement) || !tp.IsFunction(ComponentClass))
            return null;
        Component = tp.GetComponent(Element);
        if (!(Component instanceof ComponentClass))
            Component = new ComponentClass({ ElementOrSelector: Element });
        return Component;
    }
    /**
     * Applies the standard field row layout to a single control.
     * @param {tp.Control} Control The field control.
     * @returns {void}
     */
    ApplyControlRowLayout(Control) {
        var Row;
        if (!(Control instanceof tp.Control))
            return;
        Row = tp.Ui.GetCtrlRow(Control.Handle);
        if (Row instanceof HTMLElement) {
            if (Control instanceof tp.CheckBox)
                Control.Handle.style.gridTemplateColumns = "auto auto minmax(0, 1fr)";
            else
                Row.style.gridTemplateColumns = "28fr 70fr 2fr";
        }
    }
    /**
     * Reflows server-rendered field groups using the desktop column split rule.
     * @returns {void}
     */
    ArrangeServerFieldGroups() {
        var Root = this.GetServerItemPageRoot();
        var List;
        var Index;
        if (!(Root instanceof HTMLElement))
            return;
        List = Root.querySelectorAll(".tp-WebItemPage-ColumnRoot");
        for (Index = 0; Index < List.length; Index++)
            this.ArrangeServerColumnRoot(List[Index]);
    }
    /**
     * Reflows a server-rendered column root using the desktop column split rule.
     * @param {HTMLElement} Root The column root element.
     * @returns {void}
     */
    ArrangeServerColumnRoot(Root) {
        var FieldRows;
        var ColumnCount;
        if (!(Root instanceof HTMLElement))
            return;
        FieldRows = Array.from(Root.querySelectorAll("[data-wdf-role='field-row']"));
        this.ApplyColumnRootLayout(Root);
        ColumnCount = this.GetFittedColumnCount(Root);
        this.RebuildColumnRootColumns(Root, FieldRows, ColumnCount);
    }
    /**
     * Initializes a server-rendered field row.
     * @param {HTMLElement} Element The row element.
     * @returns {void}
     */
    InitializeServerFieldRow(Element) {
        var Row;
        var Control;
        var TableName;
        var Source;
        if (!(Element instanceof HTMLElement))
            return;
        Row = tp.HasClass(Element, tp.Classes.CheckBoxRow)
            ? this.EnsureServerComponent(Element, tp.CheckBoxRow)
            : this.EnsureServerComponent(Element, tp.CtrlRow);
        Control = Row && Row.Control instanceof tp.Control ? Row.Control : null;
        if (!(Control instanceof tp.Control))
            return;
        TableName = Element.getAttribute("data-wdf-table") || "";
        Source = this.GetServerDataSource(TableName);
        if (Source instanceof tp.DataSource)
            Control.DataSource = Source;
        Control.ReadOnly = this.IsReadOnlyColumn(Control.DataColumn);
        if (Control instanceof tp.LocatorBox) {
            Control.ModuleName = this.Form ? this.Form.ModuleName : "";
            Control.TargetRow = this.Form && this.Form.Module ? this.Form.Module.Row : null;
            this.ApplyReferenceContextMenu(Control);
        }
        this.ApplyComboBoxListSource(Control);
        this.Controls.push(Control);
        this.ApplyControlRowLayout(Control);
    }
    /**
     * Initializes a server-rendered detail grid.
     * @param {HTMLElement} Element The grid element.
     * @returns {void}
     */
    InitializeServerDetailGrid(Element) {
        var TableName;
        var Source;
        var Grid;
        if (!(Element instanceof HTMLElement))
            return;
        TableName = Element.getAttribute("data-wdf-table") || "";
        Source = this.GetServerDataSource(TableName);
        if (!(Source instanceof tp.DataSource))
            return;
        Grid = tp.GetComponent(Element);
        if (!(Grid instanceof tp.Grid)) {
            Grid = new tp.Grid({
                ElementOrSelector: Element,
                AutoGenerateColumns: false,
                ToolBarVisible: false,
                GroupsVisible: false,
                FilterVisible: false,
                FooterVisible: false
            });
        } else {
            Grid.AutoGenerateColumns = false;
        }
        this.CreateDetailGridColumns(Grid, Source.Table);
        Grid.DataSource = Source;
        this.ConfigureDetailGrid(Grid);
        this.ApplyDetailGridReferenceMenus(Grid);
        this.DetailGrids.push(Grid);
    }
    /**
     * Initializes server-rendered item page markup and binds it to data sources.
     * @returns {void}
     */
    InitializeServerRenderedItemPage() {
        var Root = this.GetServerItemPageRoot();
        var List;
        var Index;
        var Accordion;
        var ItemList;
        if (!(Root instanceof HTMLElement))
            return;
        List = Root.querySelectorAll("[data-wdf-role='root-tabs'], [data-wdf-role='detail-tabs']");
        for (Index = 0; Index < List.length; Index++) {
            this.EnsureServerComponent(List[Index], tp.TabControl);
            if (tp.HasClass(List[Index], "tp-WebItemPage-RootTabs"))
                this.RootTabControl = tp.GetComponent(List[Index]);
            else if (!this.DetailTabControl)
                this.DetailTabControl = tp.GetComponent(List[Index]);
        }
        List = Root.querySelectorAll("[data-wdf-role='field-groups']");
        for (Index = 0; Index < List.length; Index++) {
            Accordion = this.EnsureServerComponent(List[Index], tp.Accordion);
            if (Accordion instanceof tp.Accordion) {
                Accordion.AllowMultiExpand = true;
                ItemList = Accordion.GetElementList();
                ItemList.forEach(function (Item, ItemIndex) {
                    Accordion.Expand(Item.getAttribute("data-wdf-expanded") === "true", ItemIndex);
                });
            }
        }
        List = Root.querySelectorAll("[data-wdf-role='detail-splitter']");
        for (Index = 0; Index < List.length; Index++) {
            if (!(tp.GetComponent(List[Index]) instanceof tp.Splitter)) {
                var Splitter = new tp.Splitter(List[Index]);
                Splitter.IsHorizontal = true;
                Splitter.Panel1MinSize = 180;
                Splitter.Panel2MinSize = 160;
            }
        }
        List = Root.querySelectorAll("[data-wdf-role='field-row']");
        for (Index = 0; Index < List.length; Index++)
            this.InitializeServerFieldRow(List[Index]);
        this.ArrangeServerFieldGroups();
        List = Root.querySelectorAll("[data-wdf-role='detail-grid']");
        for (Index = 0; Index < List.length; Index++)
            this.InitializeServerDetailGrid(List[Index]);
        this.RefreshDetailGridLayout();
    }
    /**
     * Creates a branch container for a detail and its child details.
     * @param {HTMLElement} Parent The parent element.
     * @param {boolean} ApplyMinimumHeight True to apply the larger branch minimum height.
     * @returns {HTMLElement} Returns the branch container.
     */
    CreateDetailBranchContainer(Parent, ApplyMinimumHeight) {
        var Result = Parent.ownerDocument.createElement("div");
        Result.style.boxSizing = "border-box";
        Result.style.display = "flex";
        Result.style.flexDirection = "column";
        Result.style.width = "100%";
        Result.style.height = "100%";
        Result.style.minHeight = ApplyMinimumHeight === true ? "560px" : "0";
        Result.style.minWidth = "0";
        Result.style.overflow = "hidden";
        Parent.appendChild(Result);
        return Result;
    }
    /**
     * Creates a flex panel used by a detail branch.
     * @param {HTMLElement} Parent The parent element.
     * @param {number} MinHeight The minimum panel height.
     * @returns {HTMLElement} Returns the created panel.
     */
    CreateDetailBranchPanel(Parent, MinHeight) {
        var Result = Parent.ownerDocument.createElement("div");
        Result.style.boxSizing = "border-box";
        Result.style.flex = "1 1 0";
        Result.style.minHeight = tp.px(MinHeight);
        Result.style.minWidth = "0";
        Result.style.overflow = "hidden";
        Parent.appendChild(Result);
        return Result;
    }
    /**
     * Creates a horizontal splitter for a detail branch.
     * @param {HTMLElement} Parent The parent element.
     * @returns {tp.Splitter} Returns the splitter.
     */
    CreateDetailSplitter(Parent) {
        var Element = Parent.ownerDocument.createElement("div");
        var Result;
        Element.style.flex = "0 0 5px";
        Element.style.backgroundColor = "#cccccc";
        Parent.appendChild(Element);
        Result = new tp.Splitter(Element);
        Result.IsHorizontal = true;
        Result.Panel1MinSize = 180;
        Result.Panel2MinSize = 160;
        return Result;
    }
    /**
     * Creates a panel for a single child detail branch.
     * @param {HTMLElement} Parent The parent element.
     * @param {tp.DataTable} DetailTable The child detail table.
     * @param {tp.DataSource} MasterSource The master data source.
     * @returns {void}
     */
    CreateSingleChildDetail(Parent, DetailTable, MasterSource) {
        var Header;
        var Content;
        if (!(Parent instanceof HTMLElement) || !(DetailTable instanceof tp.DataTable) || !(MasterSource instanceof tp.DataSource))
            return;
        Parent.style.display = "flex";
        Parent.style.flexDirection = "column";
        Header = Parent.ownerDocument.createElement("div");
        Header.textContent = this.GetTableTitle(DetailTable);
        Header.style.flex = "0 0 auto";
        Header.style.fontWeight = "600";
        Header.style.fontSize = "0.9em";
        Header.style.margin = "0 0 4px 0";
        Parent.appendChild(Header);
        Content = Parent.ownerDocument.createElement("div");
        Content.style.flex = "1 1 0";
        Content.style.minHeight = "0";
        Content.style.overflow = "hidden";
        Parent.appendChild(Content);
        this.BuildDetailBranch(Content, DetailTable, MasterSource, false);
    }
    /**
     * Creates child detail tabs.
     * @param {HTMLElement} Parent The parent element.
     * @param {tp.DataTable[]} Details The child detail tables.
     * @param {tp.DataSource} MasterSource The master data source.
     * @returns {void}
     */
    CreateChildDetailTabs(Parent, Details, MasterSource) {
        var TabControl;
        var DetailPage;
        var Index;
        if (!(Parent instanceof HTMLElement) || !tp.IsArray(Details) || !(MasterSource instanceof tp.DataSource))
            return;
        TabControl = this.CreateTabControl(Parent);
        TabControl.Handle.style.height = "100%";
        TabControl.Handle.style.minHeight = "0";
        TabControl.Handle.style.marginTop = "0";
        TabControl.On("SelectedIndexChanged", this.RefreshDetailGridLayout, this);
        for (Index = 0; Index < Details.length; Index++) {
            DetailPage = TabControl.AddPage(tp.EncodeHtml(this.GetTableTitle(Details[Index])));
            if (DetailPage instanceof tp.TabPage)
                this.BuildDetailBranch(DetailPage.Handle, Details[Index], MasterSource, false);
        }
        TabControl.SelectedIndex = 0;
    }
    /**
     * Builds a detail branch recursively.
     * @param {HTMLElement} Parent The parent element.
     * @param {tp.DataTable} DetailTable The detail table.
     * @param {tp.DataSource} MasterSource The master data source.
     * @param {boolean} ApplyMinimumHeight True to apply the larger branch minimum height.
     * @returns {void}
     */
    BuildDetailBranch(Parent, DetailTable, MasterSource, ApplyMinimumHeight) {
        var Children = this.GetChildDetailTables(DetailTable);
        var Branch;
        var ParentPanel;
        var ChildPanel;
        var Grid;
        var DetailSource;
        if (!(Parent instanceof HTMLElement) || !(DetailTable instanceof tp.DataTable) || !(MasterSource instanceof tp.DataSource))
            return;
        if (Children.length === 0) {
            this.CreateDetailGrid(Parent, DetailTable, MasterSource);
            return;
        }
        Branch = this.CreateDetailBranchContainer(Parent, ApplyMinimumHeight !== false);
        ParentPanel = this.CreateDetailBranchPanel(Branch, 260);
        Grid = this.CreateDetailGrid(ParentPanel, DetailTable, MasterSource);
        DetailSource = Grid instanceof tp.Grid ? Grid.DataSource : null;
        this.CreateDetailSplitter(Branch);
        ChildPanel = this.CreateDetailBranchPanel(Branch, 280);
        if (DetailSource instanceof tp.DataSource) {
            if (Children.length === 1)
                this.CreateSingleChildDetail(ChildPanel, Children[0], DetailSource);
            else
                this.CreateChildDetailTabs(ChildPanel, Children, DetailSource);
        }
    }
    /**
     * Builds detail grid tabs under a parent table.
     * @param {HTMLElement} Parent The parent element.
     * @param {tp.DataTable} ParentTable The parent table.
     * @param {tp.DataSource} ParentSource The parent data source.
     * @returns {void}
     */
    BuildDetailTabs(Parent, ParentTable, ParentSource) {
        var Details = this.GetChildDetailTables(ParentTable);
        var TabControl;
        var DetailPage;
        var Index;
        if (!(Parent instanceof HTMLElement) || !(ParentTable instanceof tp.DataTable) || !(ParentSource instanceof tp.DataSource) || Details.length === 0)
            return;
        TabControl = this.CreateTabControl(Parent);
        this.DetailTabControl = TabControl;
        TabControl.On("SelectedIndexChanged", this.RefreshDetailGridLayout, this);
        for (Index = 0; Index < Details.length; Index++) {
            DetailPage = TabControl.AddPage(tp.EncodeHtml(this.GetTableTitle(Details[Index])));
            if (DetailPage instanceof tp.TabPage)
                this.BuildDetailBranch(DetailPage.Handle, Details[Index], ParentSource, true);
        }
        TabControl.SelectedIndex = 0;
        this.RefreshDetailGridLayout();
    }
    /**
     * Lays out visible detail grids and fits their columns when first shown.
     * @returns {void}
     */
    RefreshDetailGridLayout() {
        requestAnimationFrame(() => {
            for (const Grid of this.DetailGrids) {
                if (!(Grid instanceof tp.Grid) || Grid.IsDisposed || Grid.Editor || !Grid.Handle?.getClientRects().length) {
                    continue;
                }

                Grid.RefreshLayout();
                const HasRows = (Grid.DataSource?.Rows.length ?? 0) > 0;
                if (this.FittedDetailGrids.get(Grid) === HasRows) {
                    continue;
                }

                Grid.BestFitColumns();
                for (const Column of Grid.Columns) {
                    if (Column instanceof tp.WebDetailDatePartColumn) {
                        Column.SetWidth(Math.max(Column.Width, Column.IsTime ? 64 : 104));
                    } else if (Column.IsLocator && Column.Width < 80) {
                        Column.SetWidth(80);
                    }
                }
                Grid.RefreshLayout();
                this.FittedDetailGrids.set(Grid, HasRows);
            }
        });
    }
    /**
     * Builds the top table page content.
     * @param {tp.DataTable} TopTable The top item table.
     * @param {HTMLElement} Parent The parent element.
     * @returns {void}
     */
    BuildTopTablePageLayout(TopTable, Parent) {
        this.BuildFieldGroups(Parent, TopTable, this.DataSource);
        this.BuildDetailTabs(Parent, TopTable, this.DataSource);
    }
    /**
     * Builds a single-page layout for the top table.
     * @param {tp.DataTable} TopTable The top item table.
     * @returns {void}
     */
    BuildSinglePageLayout(TopTable) {
        this.BuildTopTablePageLayout(TopTable, this.Form.ItemPage);
    }
    /**
     * Builds a tabbed layout for a top table with details.
     * @param {tp.DataTable} TopTable The top item table.
     * @returns {void}
     */
    BuildTabbedTopLayout(TopTable) {
        var TopPage;
        this.RootTabControl = this.CreateRootTabControl(this.Form.ItemPage);
        this.RootTabControl.On("SelectedIndexChanged", this.RefreshDetailGridLayout, this);
        TopPage = this.RootTabControl.AddPage(tp.EncodeHtml(this.GetTableTitle(TopTable)));
        if (TopPage instanceof tp.TabPage)
            this.BuildTopTablePageLayout(TopTable, TopPage.Handle);
        this.RootTabControl.SelectedIndex = 0;
    }

    // ● public
    /**
     * Builds the generated item page.
     * @returns {void}
     */
    async BuildAsync() {
        var Table;
        var Details;
        this.Clear();
        if (!this.Form || !(this.Form.ItemPage instanceof HTMLElement) || !(this.Form.Module instanceof tp.DataModule))
            return;
        this.UpdatePreferredColumnLayout();
        Table = this.Form.Module.tblItem;
        if (!(Table instanceof tp.DataTable))
            return;
        this.DataSource = new tp.DataSource(Table);
        this.SourceByTable[Table.Name] = this.DataSource;
        await this.PreloadLookupSourcesAsync();
        if (this.IsServerRenderedItemPage() === true) {
            this.InitializeServerRenderedItemPage();
            this.InitializeResponsiveColumnLayout();
            return;
        }
        Details = this.GetChildDetailTables(Table);
        if (Details.length > 0)
            this.BuildTabbedTopLayout(Table);
        else
            this.BuildSinglePageLayout(Table);
        this.InitializeResponsiveColumnLayout();
    }
};

// ● prototype
/**
 * Gets the Tripous class name.
 * @type {string}
 */
tp.WebItemPageBuilder.prototype.tpClass = "tp.WebItemPageBuilder";
/**
 * The owner data form.
 * @type {tp.WebDataForm|null}
 */
tp.WebItemPageBuilder.prototype.Form = null;
/**
 * The item table data source.
 * @type {tp.DataSource|null}
 */
tp.WebItemPageBuilder.prototype.DataSource = null;
/**
 * Created detail data sources.
 * @type {tp.DataSource[]|null}
 */
tp.WebItemPageBuilder.prototype.DetailSources = null;
/**
 * Created data sources keyed by table name.
 * @type {object|null}
 */
tp.WebItemPageBuilder.prototype.SourceByTable = null;
/**
 * Created lookup list data sources keyed by lookup source name.
 * @type {object|null}
 */
tp.WebItemPageBuilder.prototype.ListSourceByName = null;
/**
 * Created detail grids.
 * @type {tp.Grid[]|null}
 */
tp.WebItemPageBuilder.prototype.DetailGrids = null;
/**
 * The root tab control.
 * @type {tp.TabControl|null}
 */
tp.WebItemPageBuilder.prototype.RootTabControl = null;
/**
 * The detail tab control.
 * @type {tp.TabControl|null}
 */
tp.WebItemPageBuilder.prototype.DetailTabControl = null;
/**
 * Created field controls.
 * @type {tp.Control[]|null}
 */
tp.WebItemPageBuilder.prototype.Controls = null;
/**
 * Created reference context menus.
 * @type {tp.ReferenceContextMenu[]|null}
 */
tp.WebItemPageBuilder.prototype.ReferenceMenus = null;
/**
 * The visual column count used for field groups.
 * @type {number}
 */
tp.WebItemPageBuilder.prototype.ColumnCount = 2;
/**
 * Maximum controls placed in a visual column before continuing to the next column.
 * @type {number}
 */
tp.WebItemPageBuilder.prototype.MaxControlsPerColumn = 8;
/**
 * The visual field column width in pixels.
 * @type {number}
 */
tp.WebItemPageBuilder.prototype.ColumnWidth = 420;
/**
 * Observes item page width changes for responsive field column layout.
 * @type {ResizeObserver|null}
 */
tp.WebItemPageBuilder.prototype.ColumnResizeObserver = null;
