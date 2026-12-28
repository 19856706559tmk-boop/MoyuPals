// MoyuPals · Pixel Companion derivative, modified 2026-12-25. GPL-3.0-only.
// SPDX-License-Identifier: GPL-3.0-only
// MoyuPals, 2026-12-25: desktop variants, selection and activity.
using System;
using System.Globalization;
using System.Collections.Generic;
using System.Threading;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using System.Windows;
using System.Windows.Automation;
using System.Text;

internal static class EntryPoint
{
    // UI Automation and Electron must agree on physical pixels on mixed-DPI monitors.
    // Set awareness before the automation class initializes its static conditions.
    [DllImport("user32.dll")]
    private static extern bool SetProcessDpiAwarenessContext(IntPtr context);

    [MTAThread]
    private static void Main(string[] args)
    {
        try { SetProcessDpiAwarenessContext(new IntPtr(-4)); }
        catch (EntryPointNotFoundException) { /* Earlier Windows 10 releases */ }
        ComposerBounds.Run(args);
    }
}

internal static class ComposerBounds
{
    private sealed class Anchor
    {
        internal AutomationElement Edit, Composer, Footer, Transcript, ChangeButton;
        internal string Mode = "unknown";
        internal DateTime NextSearch;
    }

    private static readonly Regex ChangedFiles = new Regex(
        @"\b\d+\s+files?\s+(?:changed|modified)\b|[0-9０-９]+\s*(?:个|個)?\s*(?:文件|檔案)\s*(?:已)?(?:更改|変更|变更|變更|修改)",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    private static readonly string[] ChangeLabels = {
        "View changed files", "View changes", "查看已更改的文件", "查看已更改文件",
        "查看变更的文件", "查看更改", "查看变更", "查看變更", "檢視變更"
    };
    private static readonly Condition IsButton = new PropertyCondition(
        AutomationElement.ControlTypeProperty, ControlType.Button);
    private static readonly Condition NamedChangeButton = new AndCondition(IsButton, Named(ChangeLabels));
    private static readonly Condition OnScreen = new PropertyCondition(AutomationElement.IsOffscreenProperty, false);
    private static readonly Condition VisibleEdit = new AndCondition(OnScreen,
        new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Edit));
    private static readonly Condition VisibleMenu = new AndCondition(OnScreen,
        new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Menu));
    private static readonly Condition VisibleImage = new AndCondition(OnScreen,
        new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Image));
    private static readonly Condition VisibleImagePreview = new AndCondition(
        OnScreen,
        new OrCondition(
            new AndCondition(
                Named("Image preview", "图片预览", "图像预览", "圖片預覽", "圖像預覽", "影像預覽"),
                new OrCondition(
                    new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Pane),
                    new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Group),
                    new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Window))),
            new AndCondition(IsButton, Named("Close image preview", "关闭图片预览", "关闭图像预览", "關閉圖片預覽", "關閉圖像預覽", "關閉影像預覽"))));

    // Keep accessibility calls off the overlay's UI thread.
    internal static void Run(string[] args)
    {
        if (args.Length == 2 && args[0] == "--selection") {
            CopySelection(new IntPtr(long.Parse(args[1], CultureInfo.InvariantCulture)));
            return;
        }
        if (Array.IndexOf(args,"--shared") >= 0) {
            Serve();
            return;
        }
        bool presenceOnly=Array.IndexOf(args,"--presence-only")>=0;
        var reader=new WindowReader();
        string line;
        while ((line=Console.ReadLine())!=null) {
            long id;
            if (!long.TryParse(line,NumberStyles.Integer,CultureInfo.InvariantCulture,out id)) {
                Console.WriteLine("null");
                continue;
            }
            if (reader.Handle!=id) reader=new WindowReader { Handle=id };
            Console.WriteLine(reader.Read(presenceOnly));
        }
    }

    // One managed runtime for every client. Each window retains its own
    // automation objects on its own MTA thread so a slow client cannot
    // hold up the other windows or share their state.
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string className, string title);
    // Only ask Explorer for the rectangles of desktop icons. Do not request
    // names, paths or images, and never invoke a shell action.
    private static string DesktopRects()
    {
        IntPtr root = IntPtr.Zero;
        for (int i=0; i<4096; i++) {
            root = FindWindowEx(IntPtr.Zero, root, null, null);
            if (root == IntPtr.Zero) break;
            IntPtr view = FindWindowEx(root, IntPtr.Zero, "SHELLDLL_DefView", null);
            if (view == IntPtr.Zero) continue;
            IntPtr list = FindWindowEx(view, IntPtr.Zero, "SysListView32", null);
            if (list == IntPtr.Zero) continue;
            var desktop = AutomationElement.FromHandle(list);
            var cache = new CacheRequest();
            cache.Add(AutomationElement.BoundingRectangleProperty);
            cache.AutomationElementMode = AutomationElementMode.None;
            var result = new List<string>();
            using (cache.Activate()) {
                var icons = desktop.FindAll(TreeScope.Children, new PropertyCondition(
                    AutomationElement.ControlTypeProperty, ControlType.ListItem));
                foreach (AutomationElement item in icons) {
                    Rect r = item.Cached.BoundingRectangle;
                    if (!r.IsEmpty && r.Width>0 && r.Height>0) result.Add(Serialize(r));
                    if (result.Count>=512) break;
                }
            }
            return "["+String.Join(",",result)+"]";
        }
        return "[]";
    }
    private static int readingIcons;
    private static void Serve()
    {
        var readers=new Dictionary<long,WindowReader>();
        string line;
        while ((line=Console.ReadLine())!=null) {
            if (line=="icons") {
                if (Interlocked.Exchange(ref readingIcons,1)==0) ThreadPool.QueueUserWorkItem(delegate {
                    string value="[]";
                    try { value=DesktopRects(); }
                    catch (Exception) { }
                    Interlocked.Exchange(ref readingIcons,0);
                    try { Console.WriteLine("icons "+value); }
                    catch (System.IO.IOException) { }
                });
                continue;
            }
            var pair=line.Split(' ');
            long channel,handle;
            if (pair.Length!=2 || !long.TryParse(pair[0],out channel) ||
                !long.TryParse(pair[1],out handle) || channel<=0) continue;
            WindowReader reader;
            if (readers.TryGetValue(channel,out reader) && reader.Handle!=handle) {
                readers.Remove(channel);
                reader.End();
                reader=null;
            }
            if (handle<=0) continue;
            if (reader==null) {
                reader=new WindowReader { Handle=handle };
                readers[channel]=reader;
                reader.Start(channel);
            }
            reader.Request();
        }
        foreach(var reader in readers.Values) reader.End();
    }

    private sealed class WindowReader {
        public long Handle;
        private Anchor anchor;
        private bool? imagePreview;
        private bool composerWasVisible;
        private Rect previewImage=Rect.Empty;
        private DateTime nextPreviewProbe=DateTime.MinValue, nextComposerProbe=DateTime.MinValue;
        private AutoResetEvent wake;
        private volatile bool stopping;
        internal void Request() {wake.Set();}
        internal void End() {stopping=true;wake.Set();}
        internal void Start(long channel) {
            wake=new AutoResetEvent(false);
            var thread=new Thread(new ThreadStart(delegate {
                try {
                    while (wake.WaitOne() && !stopping) {
                        string value;
                        try { value=Read(false); }
                        catch (ElementNotAvailableException) { value="null"; }
                        catch (COMException) { value="null"; }
                        catch (InvalidOperationException) { value="null"; }
                        if (!stopping) Console.WriteLine(channel.ToString(CultureInfo.InvariantCulture)+" "+value);
                    }
                } catch (System.IO.IOException) { Environment.Exit(0); }
                finally {wake.Dispose();}
            }));
            thread.IsBackground=true;
            thread.SetApartmentState(ApartmentState.MTA);
            thread.Start();
        }
        internal string Read(bool presenceOnly) {
            var window=new IntPtr(Handle);
            var now = DateTime.UtcNow;
            if (imagePreview == true || now >= nextPreviewProbe)
            {
                imagePreview = ReadImagePreview(window, !presenceOnly, out previewImage);
                nextPreviewProbe = now.AddMilliseconds(420);
            }
            if (imagePreview == true)
            {
                return Preview(previewImage);
            }

            var rect = ReadComposerBounds(anchor);
            bool? hasComposer = !rect.IsEmpty ? (bool?)true : null;
            AutomationElement root = null;
            // Verify cached elements still belong to the active page after navigation.
            if (rect.IsEmpty || now >= nextComposerProbe)
            {
                rect = Rect.Empty;
                hasComposer = null;
                nextComposerProbe = now.AddMilliseconds(800);
                try
                {
                    root = AutomationElement.FromHandle(window);
                    anchor = FindComposer(root);
                    rect = ReadComposerBounds(anchor);
                    if (anchor == null) hasComposer = false;
                    else if (!rect.IsEmpty) hasComposer = true;
                }
                catch (ElementNotAvailableException) { anchor = null; }
                catch (COMException) { anchor = null; }
                catch (ArgumentException) { anchor = null; }
            }

            // Inspect the preview after the disappearing composer refreshes the accessibility tree.
            if (hasComposer == false && composerWasVisible)
            {
                imagePreview = ReadImagePreview(window, !presenceOnly, out previewImage);
                nextPreviewProbe = now.AddMilliseconds(80);
                if (imagePreview == true)
                {
                    return Preview(previewImage);
                }
                // Context menus can hide their document siblings from UI Automation while still painting them.
                if (HasVisibleMenu(root)) hasComposer = null;
            }
            if (hasComposer.HasValue) composerWasVisible = hasComposer.Value;

            var blocked = presenceOnly || rect.IsEmpty ? Rect.Empty : ReadChangeButton(anchor, rect);
            var preview = imagePreview.HasValue ? "false" : "null";
            var visible = hasComposer.HasValue ? (hasComposer.Value ? "true" : "false") : "null";
            string mode = "unknown", busy = "null";
            if (anchor != null) {
                try {
                    mode = anchor.Mode;
                    if (anchor.Composer != null) {
                        var stop = anchor.Composer.FindFirst(TreeScope.Descendants, StopButton);
                        busy = stop == null ? "false" : "true";
                    }
                } catch (ElementNotAvailableException) {} catch (COMException) {}
            }
            return "[" + Serialize(rect) + "," + Serialize(blocked) + "," + preview + "," + visible + ",\"" + mode + "\"," + busy + "]";
        }
    }

    private static string Preview(Rect image)
    {
        return "[null,null," + (image.IsEmpty ? "[]" : Serialize(image)) + ",null]";
    }

    private static Condition Named(params string[] labels)
    {
        return new OrCondition(Array.ConvertAll(labels, label => (Condition)new PropertyCondition(
            AutomationElement.NameProperty, label, PropertyConditionFlags.IgnoreCase)));
    }

    private static bool HasVisibleMenu(AutomationElement root)
    {
        if (root == null) return false;
        try { return !ReadBounds(root.FindFirst(TreeScope.Descendants, VisibleMenu)).IsEmpty; }
        catch (ElementNotAvailableException) { return false; }
        catch (COMException) { return false; }
    }

    private static bool? ReadImagePreview(IntPtr window, bool measure, out Rect image)
    {
        image = Rect.Empty;
        try
        {
            var root = AutomationElement.FromHandle(window);
            var marker = root.FindFirst(TreeScope.Descendants, VisibleImagePreview);
            if (marker == null) return false;
            if (!measure) return true;
            if (marker.Current.ControlType != ControlType.Button)
            {
                image = LargestImage(marker);
                return true;
            }

            // Some previews expose a custom dialog title, but keep a named close button.
            for (var scope = TreeWalker.ControlViewWalker.GetParent(marker); scope != null;
                scope = TreeWalker.ControlViewWalker.GetParent(scope))
            {
                var kind = scope.Current.ControlType;
                if (scope.Equals(root) || kind == ControlType.Document) break;
                var candidate = LargestImage(scope);
                if (Area(candidate) > Area(image)) image = candidate;
                if (kind == ControlType.Window) break;
            }
            return true;
        }
        catch (ElementNotAvailableException) { return null; }
        catch (COMException) { return null; }
        catch (ArgumentException) { return null; }
    }

    private static Rect LargestImage(AutomationElement scope)
    {
        var viewport = ReadBounds(scope);
        var largest = Rect.Empty;
        var cache = new CacheRequest();
        cache.Add(AutomationElement.BoundingRectangleProperty);
        using (cache.Activate())
        {
            foreach (AutomationElement element in scope.FindAll(TreeScope.Descendants, VisibleImage))
            {
                var rect = Rect.Intersect(element.Cached.BoundingRectangle, viewport);
                if (Area(rect) > Area(largest)) largest = rect;
            }
        }
        return largest;
    }

    private static double Area(Rect rect)
    {
        return rect.IsEmpty ? 0 : rect.Width * rect.Height;
    }

    private static string Serialize(Rect rect)
    {
        return rect.IsEmpty ? "null" : string.Format(CultureInfo.InvariantCulture,
            "[{0},{1},{2},{3}]", rect.X, rect.Y, rect.Width, rect.Height);
    }

    private static Anchor FindComposer(AutomationElement root)
    {
        var edits = root.FindAll(TreeScope.Descendants, VisibleEdit);
        foreach (AutomationElement edit in edits)
        {
            if (ReadBounds(edit).IsEmpty) continue;
            var info = edit.Current;
            var className = info.ClassName ?? string.Empty;
            if (className.IndexOf("ProseMirror", StringComparison.OrdinalIgnoreCase) < 0
                && info.AutomationId != "prompt-textarea" && !IsChatLabel(info.Name)) continue;

            var found = new Anchor { Edit = edit };
            var parent = edit;
            for (int i = 0; i < 10; i++)
            {
                parent = TreeWalker.RawViewWalker.GetParent(parent);
                if (parent == null) break;
                var parentClass = parent.Current.ClassName ?? string.Empty;
                if (found.Composer == null && parentClass.StartsWith("ComposerLayoutBody", StringComparison.Ordinal)
                    && !ReadBounds(parent).IsEmpty) found.Composer = parent;
                if (parentClass.StartsWith("footer-", StringComparison.Ordinal)) found.Footer = parent;
                if (parentClass.Contains("thread-scroll-container"))
                {
                    found.Transcript = parent;
                    break;
                }
            }
            if (found.Composer == null && (info.AutomationId == "prompt-textarea" || IsChatLabel(info.Name)
                || className.IndexOf("ProseMirror", StringComparison.OrdinalIgnoreCase) >= 0)) {
                // Plain ChatGPT and Claude may place Stop next to the editor.
                // Run this additional search only if the known layout is absent.
                found.Composer = edit;
                parent = edit;
                for (int i = 0; i < 6; i++) {
                    parent = TreeWalker.RawViewWalker.GetParent(parent);
                    if (parent == null || parent.Equals(root)) break;
                    var bounds = ReadBounds(parent);
                    if (!bounds.IsEmpty && bounds.Height <= info.BoundingRectangle.Height + 240 &&
                        bounds.Width >= info.BoundingRectangle.Width &&
                        parent.FindFirst(TreeScope.Descendants, ComposerButtons) != null) {
                        found.Composer = parent;
                        break;
                    }
                }
            }
            // The unified app also labels a Codex editor "使用 ChatGPT 工作".
            // Only the agent's composer has the permission switcher.
            if (found.Composer != null && found.Composer != edit &&
                found.Composer.FindFirst(TreeScope.Descendants, CodexControl) != null) {
                found.Mode = "codex";
            } else if (info.AutomationId == "prompt-textarea" ||
                Regex.IsMatch(info.Name ?? "", @"ChatGPT|Ask anything|问点什么|询问任何问题", RegexOptions.IgnoreCase)) {
                found.Mode = "chatgpt";
            }
            if (found.Composer != null) return found;
        }
        return null;
    }

    private static Rect ReadComposerBounds(Anchor anchor)
    {
        if (anchor == null) return Rect.Empty;
        try { return anchor.Edit.Current.IsOffscreen ? Rect.Empty : ReadBounds(anchor.Composer); }
        catch (ElementNotAvailableException) { return Rect.Empty; }
        catch (COMException) { return Rect.Empty; }
    }

    private static Rect ReadChangeButton(Anchor anchor, Rect composer)
    {
        var previous = ReadBounds(anchor.ChangeButton);
        if (NearComposer(previous, composer)) return previous;
        if (DateTime.UtcNow < anchor.NextSearch) return Rect.Empty;
        anchor.NextSearch = DateTime.UtcNow.AddMilliseconds(300);
        anchor.ChangeButton = null;

        var cache = new CacheRequest();
        cache.Add(AutomationElement.BoundingRectangleProperty);
        cache.Add(AutomationElement.NameProperty);
        cache.Add(AutomationElement.ClassNameProperty);
        using (cache.Activate())
        {
            var rect = FindChangeButton(anchor.Footer, IsButton, composer, anchor);
            if (!rect.IsEmpty) return rect;
            return FindChangeButton(anchor.Transcript, NamedChangeButton, composer, anchor);
        }
    }

    private static Rect FindChangeButton(AutomationElement scope, Condition condition, Rect composer, Anchor anchor)
    {
        if (scope == null) return Rect.Empty;
        try
        {
            foreach (AutomationElement button in scope.FindAll(TreeScope.Descendants, condition))
            {
                var info = button.Cached;
                var rect = info.BoundingRectangle;
                if (!NearComposer(rect, composer)) continue;
                var name = info.Name ?? string.Empty;
                var style = info.ClassName ?? string.Empty;
                if (!ChangedFiles.IsMatch(name) && Array.IndexOf(ChangeLabels, name) < 0
                    && !style.Contains("turn-diff-header")) continue;
                anchor.ChangeButton = button;
                return rect;
            }
        }
        catch (ElementNotAvailableException) {}
        catch (COMException) {}
        return Rect.Empty;
    }

    private static bool NearComposer(Rect rect, Rect composer)
    {
        return !rect.IsEmpty && rect.Width > 0 && rect.Height > 0 && rect.Bottom > composer.Top - 144
            && rect.Top < composer.Top + 4 && rect.Right > composer.Left && rect.Left < composer.Right;
    }

    private static bool IsChatLabel(string name)
    {
        return name == "Ask anything" || name == "Message ChatGPT" ||
            name == "询问任何问题" || name == "问点什么" || name == "给 ChatGPT 发消息" ||
            name == "和 Codex 一起工作" || name == "Work with Codex" || name == "使用 ChatGPT 工作" || name == "Work with ChatGPT" ||
            name == "Reply to Claude..." || name == "Reply to Claude" || name == "回复 Claude" || name == "Message Claude";
    }

    private static readonly Condition StopButton = new AndCondition(IsButton, OnScreen,
        Named("停止", "停止生成", "Stop", "Stop generating", "Stop streaming", "停止回复", "Stop response", "Stop generating response", "停止响应"));
    private static readonly Condition ComposerButtons = new OrCondition(StopButton,
        new AndCondition(IsButton, OnScreen, Named("发送", "发送消息", "Send", "Send prompt", "Send message", "听写", "Dictate")));
    private static readonly Condition CodexControl = new AndCondition(IsButton, OnScreen,
        Named("更改权限", "Change permissions", "默认权限", "完全访问权限", "自定义权限", "Default permissions", "Full access", "Custom permissions", "审批模式"));

    // Explicit user action only. Return just the selection, never the document.
    private static void CopySelection(IntPtr window)
    {
        try {
            var root = AutomationElement.FromHandle(window);
            var docs = root.FindAll(TreeScope.Descendants, new AndCondition(OnScreen,
                new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Document)));
            foreach (AutomationElement element in docs) {
                object raw;
                if (!element.TryGetCurrentPattern(TextPattern.Pattern, out raw)) continue;
                var selection = ((TextPattern)raw).GetSelection();
                foreach (var range in selection) {
                    string text = range.GetText(4000).Trim();
                    if (text.Length > 0) {
                        Console.WriteLine(Convert.ToBase64String(Encoding.UTF8.GetBytes(text)));
                        return;
                    }
                }
            }
        } catch (ElementNotAvailableException) {} catch (COMException) {} catch (InvalidOperationException) {}
    }

    private static Rect ReadBounds(AutomationElement element)
    {
        if (element == null) return Rect.Empty;
        try
        {
            var rect = element.Current.BoundingRectangle;
            return rect.Width > 0 && rect.Height > 0 ? rect : Rect.Empty;
        }
        catch (ElementNotAvailableException) { return Rect.Empty; }
        catch (COMException) { return Rect.Empty; }
    }
}
