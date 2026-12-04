using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading.Tasks;
using System.Windows.Automation;

public static class KvStudioUi
{
    private delegate bool WindowCallback(IntPtr window, IntPtr state);

    [DllImport("user32.dll")]
    private static extern bool EnumWindows(WindowCallback callback, IntPtr state);

    [DllImport("user32.dll")]
    private static extern bool EnumChildWindows(IntPtr parent, WindowCallback callback, IntPtr state);

    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(IntPtr window, out uint processId);

    [DllImport("user32.dll")]
    private static extern bool IsWindowVisible(IntPtr window);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetWindowText(IntPtr window, StringBuilder text, int length);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetClassName(IntPtr window, StringBuilder text, int length);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern IntPtr SendMessageTimeout(IntPtr window, uint message, IntPtr length,
        StringBuilder text, uint flags, uint timeout, out IntPtr result);

    [DllImport("user32.dll", CharSet = CharSet.Unicode, EntryPoint = "SendMessageTimeoutW")]
    private static extern IntPtr SendStringMessage(IntPtr window, uint message, IntPtr index,
        string text, uint flags, uint timeout, out IntPtr result);

    [DllImport("user32.dll", EntryPoint = "SendMessageTimeoutW")]
    private static extern IntPtr SendControlMessage(IntPtr window, uint message, IntPtr index,
        IntPtr value, uint flags, uint timeout, out IntPtr result);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool PostMessage(IntPtr window, uint message, IntPtr wParam, IntPtr lParam);

    [DllImport("user32.dll")]
    private static extern IntPtr GetDlgItem(IntPtr dialog, int id);

    private static bool BelongsTo(IntPtr window, int processId)
    {
        uint owner;
        return GetWindowThreadProcessId(window, out owner) != 0 && owner == processId;
    }

    private static string Caption(IntPtr window)
    {
        var text = new StringBuilder(256);
        GetWindowText(window, text, text.Capacity);
        return text.ToString();
    }

    private static string ControlText(IntPtr window)
    {
        return ReadText(window, 512).Trim();
    }

    private static string ReadText(IntPtr window, int capacity)
    {
        var text = new StringBuilder(capacity);
        IntPtr result;
        SendMessageTimeout(window, 0x000D, (IntPtr)text.Capacity, text, 2, 500, out result); // WM_GETTEXT
        return text.ToString();
    }

    private static IntPtr DialogControl(IntPtr dialog, int processId, string title, int id, string className)
    {
        var control = GetDlgItem(dialog, id);
        var actualClass = new StringBuilder(80);
        GetClassName(control, actualClass, actualClass.Capacity);
        if (!BelongsTo(dialog, processId) || Caption(dialog) != title ||
            !BelongsTo(control, processId) || actualClass.ToString() != className)
            throw new InvalidOperationException("Unexpected control in KV STUDIO dialog " + title);
        return control;
    }

    private static void SetEditText(IntPtr edit, string text)
    {
        IntPtr result;
        if (SendStringMessage(edit, 0x000C, IntPtr.Zero, text, 2, 1500, out result) == IntPtr.Zero || // WM_SETTEXT
            result == IntPtr.Zero || ReadText(edit, text.Length + 2) != text)
            throw new InvalidOperationException("KV STUDIO did not accept the complete text");
    }

    public static IntPtr FindWindow(int processId, string title)
    {
        var matches = new List<IntPtr>();
        EnumWindows((window, state) => {
            if (BelongsTo(window, processId) && IsWindowVisible(window) && Caption(window) == title)
                matches.Add(window);
            return true;
        }, IntPtr.Zero);
        if (matches.Count > 1) throw new InvalidOperationException("Ambiguous KV STUDIO window " + title);
        return matches.Count == 1 ? matches[0] : IntPtr.Zero;
    }

    public static string[] ReadDialog(IntPtr dialog, int processId, string title)
    {
        if (!BelongsTo(dialog, processId) || Caption(dialog) != title)
            throw new InvalidOperationException("Unexpected KV STUDIO dialog");
        var text = new List<string>();
        EnumChildWindows(dialog, (window, state) => {
            if (BelongsTo(window, processId)) text.Add(ControlText(window));
            return true;
        }, IntPtr.Zero);
        return text.ToArray();
    }

    public static void AcceptDialog(IntPtr dialog, int processId, string title)
    {
        ClickDialogButton(dialog, processId, title, 1, "OK"); // IDOK
    }

    public static void ClickDialogButton(IntPtr dialog, int processId, string title, int id, string label)
    {
        var button = DialogControl(dialog, processId, title, id, "Button");
        if (ControlText(button) != label || !PostMessage(button, 0x00F5, IntPtr.Zero, IntPtr.Zero)) // BM_CLICK
            throw new InvalidOperationException("Could not acknowledge " + title);
    }

    public static void CreateBlankProject(IntPtr dialog, int processId, string name, string folder)
    {
        const string title = "New project";
        var nameEdit = DialogControl(dialog, processId, title, 1000, "Edit");
        var folderEdit = DialogControl(dialog, processId, title, 1001, "Edit");
        var model = DialogControl(dialog, processId, title, 1002, "ComboBox");
        if (ControlText(nameEdit).Length != 0) throw new InvalidOperationException("New project name already populated");
        if (ControlText(model) != "KV-8000")
        {
            IntPtr index, selected;
            if (SendStringMessage(model, 0x0158, (IntPtr)(-1), "KV-8000", 2, 1000, out index) == IntPtr.Zero || // CB_FINDSTRINGEXACT
                index == (IntPtr)(-1) ||
                SendControlMessage(model, 0x014E, index, IntPtr.Zero, 2, 1000, out selected) == IntPtr.Zero || // CB_SETCURSEL
                selected != index || !PostMessage(dialog, 0x0111, (IntPtr)((1 << 16) | 1002), model)) // WM_COMMAND, CBN_SELCHANGE
                throw new InvalidOperationException("Could not select the KV-8000 model");
        }
        SetEditText(nameEdit, name);
        SetEditText(folderEdit, folder);
        if (ControlText(model) != "KV-8000" || ControlText(nameEdit) != name || ControlText(folderEdit) != folder)
            throw new InvalidOperationException("New project settings changed before submission");
        AcceptDialog(dialog, processId, title);
    }

    public static Task OpenListEditor(int processId, string title)
    {
        return Task.Run(() => {
            var root = Editor(processId, title);
            var edit = FindControl(root, processId, "Edit(E)", ControlType.MenuItem);
            var expand = (ExpandCollapsePattern)edit.GetCurrentPattern(ExpandCollapsePattern.Pattern);
            expand.Expand();
            var list = FindControl(root, processId, "Edit list(L)...", ControlType.MenuItem);
            Invoke(list);
        });
    }

    public static void InsertCaptureList(IntPtr dialog, int processId, string instructions)
    {
        const string title = "List edit";
        var editor = DialogControl(dialog, processId, title, 1010, "Edit");
        if (ControlText(editor).Length != 0) throw new InvalidOperationException("Expected an empty List Editor");
        SetEditText(editor, instructions);
        ClickDialogButton(dialog, processId, title, 4, "Insert(&I)");
    }

    public static Task InvokeToolbar(int processId, string title, string name)
    {
        // Convert waits inside the modal dialog. Keep the caller free to verify and dismiss it.
        return Task.Run(() => Invoke(FindControl(Editor(processId, title), processId, name, ControlType.Button)));
    }

    private static AutomationElement FindControl(AutomationElement root, int processId, string name, ControlType type)
    {
        var condition = new AndCondition(
            new PropertyCondition(AutomationElement.NameProperty, name),
            new PropertyCondition(AutomationElement.ControlTypeProperty, type));
        var controls = root.FindAll(TreeScope.Descendants, condition);
        if (controls.Count != 1 || controls[0].Current.ProcessId != processId || !controls[0].Current.IsEnabled)
            throw new InvalidOperationException("KV STUDIO control unavailable: " + name);
        return controls[0];
    }

    private static void Invoke(AutomationElement control)
    {
        var invoke = (InvokePattern)control.GetCurrentPattern(InvokePattern.Pattern);
        invoke.Invoke();
    }

    public static Task<bool> VerifyConversionSummary(int processId, string title)
    {
        return Task.Run(() => Editor(processId, title).FindFirst(TreeScope.Descendants,
            new PropertyCondition(AutomationElement.NameProperty,
                "Conversion result OK (number of errors: 0  number of warnings: 0)")) != null);
    }

    private static AutomationElement Editor(int processId, string title)
    {
        var window = FindWindow(processId, title);
        if (window == IntPtr.Zero) throw new InvalidOperationException("Expected KV STUDIO window " + title);
        var root = AutomationElement.FromHandle(window);
        if (root.Current.ProcessId != processId || root.Current.Name != title)
            throw new InvalidOperationException("The KV STUDIO target changed");
        return root;
    }
}
