// ● reference menu action type
/**
 * Defines standard actions of a WebDesk reference context menu.
 * @enum {string}
 */
tp.ReferenceMenuActionType = {
    ShowList: "ShowList",
    Reload: "Reload",
    View: "View",
    Edit: "Edit",
    Add: "Add",
    Clear: "Clear"
};
Object.freeze(tp.ReferenceMenuActionType);

// ● reference context menu
/**
 * Common context menu for controls that edit reference values.
 */
tp.ReferenceContextMenu = class extends tp.Object {
    // ● constructor
    /**
     * Creates a reference context menu.
     * @param {object|null|undefined} Params Optional parameters.
     */
    constructor(Params) {
        super();
        Params = Params || {};
        /**
         * The command host.
         * @type {*}
         */
        this.Host = Params.Host || null;
        /**
         * The locator control served by this menu.
         * @type {tp.LocatorBox|null}
         */
        this.LocatorBox = Params.LocatorBox instanceof tp.LocatorBox ? Params.LocatorBox : null;
        /**
         * The actual context menu.
         * @type {tp.ContextMenu}
         */
        this.Menu = new tp.ContextMenu();
        this.mnuShowList = this.Menu.AddMenuItem("Show List", tp.ReferenceMenuActionType.ShowList);
        this.mnuReload = this.Menu.AddMenuItem("Reload", tp.ReferenceMenuActionType.Reload);
        /**
         * Menu item that opens the current record for viewing.
         * @type {tp.MenuItem}
         */
        this.mnuView = this.Menu.AddMenuItem("View", tp.ReferenceMenuActionType.View);
        this.mnuEdit = this.Menu.AddMenuItem("Edit", tp.ReferenceMenuActionType.Edit);
        this.mnuAdd = this.Menu.AddMenuItem("Add", tp.ReferenceMenuActionType.Add);
        this.mnuClear = this.Menu.AddMenuItem("Clear", tp.ReferenceMenuActionType.Clear);
        this.Menu.On("ItemClick", this.HandleItemClick, this);
    }

    // ● protected
    /**
     * Returns the reference form name.
     * @returns {string} Returns the reference web form name.
     */
    GetFormName() {
        var Locator = this.GetLocatorDef();
        return Locator instanceof tp.LocatorDef ? Locator.WebForm || Locator.Form || "" : "";
    }
    /**
     * Returns the locator definition.
     * @returns {tp.LocatorDef|null} Returns the locator definition or null.
     */
    GetLocatorDef() {
        return this.LocatorBox instanceof tp.LocatorBox
            && this.LocatorBox.Info instanceof tp.LocatorInfo
            && this.LocatorBox.Info.Locator instanceof tp.LocatorDef
            ? this.LocatorBox.Info.Locator
            : null;
    }
    /**
     * Returns the selected reference row id.
     * @returns {*} Returns the selected row id or null.
     */
    GetRowId() {
        var Row = this.LocatorBox instanceof tp.LocatorBox ? this.LocatorBox.GetTargetRow() : null;
        var FieldName = this.LocatorBox instanceof tp.LocatorBox ? this.LocatorBox.ReferenceField || this.LocatorBox.DataField : "";
        if (Row instanceof tp.DataRow)
            return Row.Get(FieldName, null);
        return Row && !tp.IsBlank(FieldName) && FieldName in Row ? Row[FieldName] : null;
    }
    /**
     * Creates a command context.
     * @param {string} ActionType The action type.
     * @returns {object} Returns the command context.
     */
    CreateContext(ActionType) {
        return {
            ActionType: ActionType,
            Menu: this,
            LocatorBox: this.LocatorBox,
            FormName: this.GetFormName(),
            RowId: ActionType === tp.ReferenceMenuActionType.Edit || ActionType === tp.ReferenceMenuActionType.View ? this.GetRowId() : null,
            Caller: this.LocatorBox instanceof tp.LocatorBox ? this.LocatorBox.fButton || this.LocatorBox.Handle : null,
            Result: null
        };
    }
    /**
     * Checks whether the locator offers the requested menu action.
     * @param {string} ActionType The action type.
     * @returns {boolean} True if the locator offers the action.
     */
    IsActionAllowed(ActionType) {
        const Actions = this.GetLocatorDef()?.AllowedActions ?? tp.LocatorActions.All;
        switch (ActionType) {
            case tp.ReferenceMenuActionType.ShowList:
                return (Actions & tp.LocatorActions.ShowList) !== 0;
            case tp.ReferenceMenuActionType.View:
                return (Actions & tp.LocatorActions.View) !== 0;
            case tp.ReferenceMenuActionType.Add:
                return (Actions & tp.LocatorActions.Add) !== 0;
            case tp.ReferenceMenuActionType.Edit:
            case tp.ReferenceMenuActionType.Clear:
                return (Actions & tp.LocatorActions.Edit) !== 0;
            default:
                return false;
        }
    }
    /**
     * Returns true when this menu can open.
     * @returns {boolean} Returns true when the menu can open.
     */
    CanOpen() {
        if (!(this.LocatorBox instanceof tp.LocatorBox))
            return false;
        if (this.LocatorBox.ReadOnly === true || this.GetLocatorDef()?.AllowedActions === tp.LocatorActions.None)
            return false;
        return !this.Host || !tp.IsFunction(this.Host.CanOpenRefContextMenu) || this.Host.CanOpenRefContextMenu(this) === true;
    }
    /**
     * Returns true when an action can execute.
     * @param {string} ActionType The action type.
     * @returns {boolean} Returns true when the action can execute.
     */
    CanExecute(ActionType) {
        var Context;
        if (this.CanOpen() !== true || !this.IsActionAllowed(ActionType))
            return false;
        Context = this.CreateContext(ActionType);
        if (this.Host && tp.IsFunction(this.Host.CanExecuteReferenceMenu))
            return this.Host.CanExecuteReferenceMenu(Context) === true;
        if (ActionType === tp.ReferenceMenuActionType.ShowList)
            return !tp.IsBlank(Context.FormName) && tp.IsFunction(tp.ReferenceContextMenu.ShowDataFormModalAsync);
        if (ActionType === tp.ReferenceMenuActionType.Edit || ActionType === tp.ReferenceMenuActionType.View)
            return !tp.IsBlank(Context.FormName) && !tp.IsEmpty(Context.RowId) && tp.IsFunction(tp.ReferenceContextMenu.ShowDataFormModalAsync);
        if (ActionType === tp.ReferenceMenuActionType.Add)
            return !tp.IsBlank(Context.FormName) && tp.IsFunction(tp.ReferenceContextMenu.ShowDataFormModalAsync);
        if (ActionType === tp.ReferenceMenuActionType.Clear)
            return this.LocatorBox instanceof tp.LocatorBox && this.LocatorBox.ReadOnly !== true;
        return false;
    }
    /**
     * Enables or disables menu items.
     * @returns {void}
     */
    EnableMenuItems() {
        const Items = [
            [this.mnuShowList, tp.ReferenceMenuActionType.ShowList],
            [this.mnuReload, tp.ReferenceMenuActionType.Reload],
            [this.mnuView, tp.ReferenceMenuActionType.View],
            [this.mnuEdit, tp.ReferenceMenuActionType.Edit],
            [this.mnuAdd, tp.ReferenceMenuActionType.Add],
            [this.mnuClear, tp.ReferenceMenuActionType.Clear]
        ];
        for (const [Item, Action] of Items) {
            Item.Visible = this.IsActionAllowed(Action);
            Item.Enabled = Item.Visible && this.CanExecute(Action);
        }
    }
    /**
     * Shows the reference list.
     * @param {object} Context The command context.
     * @returns {Promise<void>} Returns a Promise.
     */
    async ExecuteShowList(Context) {
        var Dialog = await tp.ReferenceContextMenu.ShowDataFormModalAsync(Context.FormName, {
            InitialAction: "List",
            LocatorAllowedActions: this.GetLocatorDef()?.AllowedActions ?? tp.LocatorActions.All
        });
        if (Dialog && Dialog.DialogResult === tp.DialogResult.OK)
            await this.SetReferenceValueAsync(Dialog.ResultData);
    }
    /**
     * Opens the selected record for viewing.
     * @param {object} Context The command context.
     * @returns {Promise<void>} A promise that completes when the form closes.
     */
    async ExecuteView(Context) {
        await tp.ReferenceContextMenu.ShowDataFormModalAsync(Context.FormName, {
            InitialAction: "Edit",
            InitialKeyValue: Context.RowId,
            ForceReadOnly: true
        });
    }
    /**
     * Edits the selected reference item.
     * @param {object} Context The command context.
     * @returns {Promise<void>} Returns a Promise.
     */
    async ExecuteEdit(Context) {
        var Dialog = await tp.ReferenceContextMenu.ShowDataFormModalAsync(Context.FormName, {
            InitialAction: "Edit",
            InitialKeyValue: Context.RowId,
            LocatorAllowedActions: this.GetLocatorDef()?.AllowedActions ?? tp.LocatorActions.All
        });
        if (Dialog && Dialog.DialogResult === tp.DialogResult.OK)
            await this.SetReferenceValueAsync(Context.RowId);
    }
    /**
     * Adds a new reference item.
     * @param {object} Context The command context.
     * @returns {Promise<void>} Returns a Promise.
     */
    async ExecuteAdd(Context) {
        var Dialog = await tp.ReferenceContextMenu.ShowDataFormModalAsync(Context.FormName, {
            InitialAction: "Insert",
            LocatorAllowedActions: this.GetLocatorDef()?.AllowedActions ?? tp.LocatorActions.All
        });
        if (Dialog && Dialog.DialogResult === tp.DialogResult.OK)
            await this.SetReferenceValueAsync(Dialog.ResultData);
    }
    /**
     * Clears the reference value.
     * @returns {void}
     */
    ExecuteClear() {
        if (this.LocatorBox instanceof tp.LocatorBox)
            this.LocatorBox.Clear();
    }
    /**
     * Sets the locator reference value and refreshes display fields.
     * @param {*} Value The reference id.
     * @returns {Promise<void>} Returns a Promise.
     */
    async SetReferenceValueAsync(Value) {
        var Request;
        var Result;
        var TargetRow;
        if (!(this.LocatorBox instanceof tp.LocatorBox))
            return;
        if (tp.IsEmpty(Value)) {
            this.LocatorBox.Clear();
            return;
        }
        const Box = this.LocatorBox;
        TargetRow = Box.GetTargetRow();
        await Box.EnsureInfoAsync();
        if (Box !== this.LocatorBox || TargetRow !== Box.GetTargetRow()) {
            return;
        }
        Request = Box.CreateRequest(null);
        Request.KeyValue = Value;
        Request.IsMultiRow = false;
        Result = await tp.Locator.ExecuteAsync(Request);
        if (Box !== this.LocatorBox || !Box.MatchesRequest(Request, TargetRow)) {
            return;
        }
        if (Result instanceof tp.LocatorResult && Result.FirstRow instanceof tp.DataRow) {
            Result.Apply(TargetRow);
            this.LocatorBox.SetInputValuesFromRow(Result.FirstRow);
            this.LocatorBox.OnLocated(Result, Result.FirstRow, TargetRow);
        }
    }
    /**
     * Handles context menu item click.
     * @param {tp.MenuEventArgs} Args The event arguments.
     * @returns {void}
     */
    async HandleItemClick(Args) {
        var Command = Args ? Args.Command : "";
        var Context = this.CreateContext(Command);
        try {
            if (!this.CanExecute(Command))
                return;
            if (this.Host && tp.IsFunction(this.Host.ExecuteReferenceMenu)) {
                await this.Host.ExecuteReferenceMenu(Context);
                return;
            }
            if (Command === tp.ReferenceMenuActionType.ShowList)
                await this.ExecuteShowList(Context);
            else if (Command === tp.ReferenceMenuActionType.View)
                await this.ExecuteView(Context);
            else if (Command === tp.ReferenceMenuActionType.Edit)
                await this.ExecuteEdit(Context);
            else if (Command === tp.ReferenceMenuActionType.Add)
                await this.ExecuteAdd(Context);
            else if (Command === tp.ReferenceMenuActionType.Clear)
                this.ExecuteClear();
        } catch (e) {
            if (tp.ErrorNote)
                tp.ErrorNote(tp.ExceptionText(e));
            if (tp.LogBox)
                tp.LogBox.AppendLine("Reference menu command failed: " + tp.ExceptionText(e));
        }
    }

    // ● public
    /**
     * Opens the menu.
     * @param {MouseEvent|null|undefined} e The source mouse event.
     * @returns {Promise<boolean>} Returns true when the menu opened.
     */
    async OpenAsync(e) {
        var Rect;
        if (this.LocatorBox instanceof tp.LocatorBox)
            await this.LocatorBox.EnsureInfoAsync();
        if (this.CanOpen() !== true)
            return false;
        this.EnableMenuItems();
        Rect = this.LocatorBox.fButton instanceof HTMLElement ? this.LocatorBox.fButton.getBoundingClientRect() : null;
        if (Rect)
            this.Menu.ShowAt(Rect.left, Rect.bottom + 1);
        else if (e instanceof MouseEvent)
            this.Menu.Show(e);
        return true;
    }
    /**
     * Disposes this instance.
     * @returns {void}
     */
    Dispose() {
        if (this.Menu instanceof tp.ContextMenu) {
            this.Menu.Off("ItemClick", this.HandleItemClick, this);
            this.Menu.Dispose();
        }
        if (this.LocatorBox instanceof tp.LocatorBox && this.LocatorBox.ReferenceContextMenu === this)
            this.LocatorBox.ReferenceContextMenu = null;
        this.Menu = null;
        this.Host = null;
        this.LocatorBox = null;
    }
};

// ● prototype
/**
 * Gets the Tripous class name.
 * @type {string}
 */
tp.ReferenceContextMenu.prototype.tpClass = "tp.ReferenceContextMenu";
// ● modal web forms
/**
 * Opens a registered WebDesk form in a modal window.
 * @param {string} Name The registered web form name.
 * @param {object} [Options] Options passed to the form context.
 * @param {string} [HostClass] Optional styling for the form container.
 * @returns {Promise<object>} The dialog result and the selected or saved record key when available.
 */
tp.ShowWebFormModalAsync = async function (Name, Options, HostClass = "") {
    const Packet = await tp.AjaxRequest.Execute("App.GetWebForm", { WebFormName: Name });
    const Form = Packet.Form;
    const Host = document.createElement("div");
    Host.className = HostClass;
    Host.innerHTML = Form.Html;
    let Component;
    let Context;
    let Resolve;
    const Closed = new Promise(Result => { Resolve = Result; });
    const Dialog = new tp.ContentWindow({
        Text: tp.EncodeHtml(tp._L(Form.TitleKey || Form.Title, Form.Title || Form.Name)),
        Width: Math.min(1100, document.documentElement.clientWidth - 24),
        Height: Math.min(700, document.documentElement.clientHeight - 24),
        Content: Host,
        ShowFooter: false,
        CloseFunc: function () {
            Resolve({
                DialogResult: Component?.ModalResult || tp.DialogResult.Cancel,
                ResultData: Context?.ResultData,
            });
            Component?.Dispose();
            Host.remove();
        },
    });
    try {
        Context = new tp.WebFormContext({
            FormId: Form.Name,
            ClassName: Form.JsFormClassType,
            DisplayMode: tp.WebFormDisplayMode.Dialog,
            ParentControl: Dialog,
            Title: tp._L(Form.TitleKey || Form.Title, Form.Title || Form.Name),
            WebFormDef: Form,
            Packet: Packet,
            Options: Options,
            JavaScriptFiles: Form.JavaScriptFiles || [],
            CssFiles: Form.CssFiles || [],
        });
        Component = await Context.CreateForm(Host.firstElementChild);
        Component.On("CloseRequested", () => Dialog.Close());
        Dialog.ShowModal();
        Component.LoadData();
    } catch (Error) {
        Dialog.Close();
        throw Error;
    }

    return Closed;
};

/**
 * Opens a locator target for Show List, Edit, or Add.
 * @param {string} Name The registered locator target form.
 * @param {object} Options The initial action and edit key, where applicable.
 * @returns {Promise<object>} The modal result and selected key.
 */
tp.ShowLocatorFormModalAsync = function (Name, Options) {
    return tp.ShowWebFormModalAsync(Name, Options, tp.Classes.WebDeskLocatorForm);
};

/**
 * Opens the modal form requested by a locator menu command. Applications may replace this callback.
 * @type {Function|null}
 */
tp.ReferenceContextMenu.ShowDataFormModalAsync = tp.ShowLocatorFormModalAsync;
