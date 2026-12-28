// MoyuPals · one non-interactive Windows launcher for the whole team.
// Derived from CryingCamel's FollowCodex.cs. Modified 2026-12-26. GPL-3.0-only.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Threading;
using System.Runtime.InteropServices;
using System.Text;

internal static class MoyuPalsWatcher
{
    // Only the explicit menu action stops the launcher. Closing a client or
    // an unexpected overlay exit keeps the normal automatic recovery path.
    private const int UserExitCode = 42;
    // Look only at top-level visible windows. Process.GetProcessesByName
    // took a full process snapshot up to four times per idle poll.
    private delegate bool Inspect(IntPtr h, IntPtr data);
    [DllImport("user32.dll")] private static extern bool EnumWindows(Inspect callback,IntPtr data);
    [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] private static extern IntPtr GetWindow(IntPtr h,uint cmd);
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr h,out uint id);
    [DllImport("kernel32.dll")] private static extern IntPtr OpenProcess(uint rights,bool inherit,uint pid);
    [DllImport("kernel32.dll")] private static extern bool CloseHandle(IntPtr h);
    [DllImport("kernel32.dll",CharSet=CharSet.Unicode)]
    private static extern bool QueryFullProcessImageName(IntPtr h,uint flags,StringBuilder path,ref int size);
    private static readonly StringBuilder image = new StringBuilder(1024);
    private static readonly HashSet<uint> checkedHosts = new HashSet<uint>();
    private static readonly HashSet<string> names = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

    private static bool HasHost()
    {
        bool found = false;
        checkedHosts.Clear();
        EnumWindows(delegate(IntPtr h,IntPtr data) {
            if (!IsWindowVisible(h) || GetWindow(h,4)!=IntPtr.Zero) return true;
            uint pid;
            GetWindowThreadProcessId(h,out pid);
            if (!checkedHosts.Add(pid)) return true;
            IntPtr proc=OpenProcess(0x1000,false,pid);
            if (proc==IntPtr.Zero) return true;
            try {
                int size=image.Capacity;
                image.Length=0;
                if (QueryFullProcessImageName(proc,0,image,ref size))
                    found=names.Contains(Path.GetFileName(image.ToString()));
                return !found;
            } finally { CloseHandle(proc); }
        }, IntPtr.Zero);
        return found;
    }

    private static void Main(string[] args)
    {
        using (var single = new Mutex(false, @"Local\MoyuPalsDesktopWatcherShared"))
        {
            try { if (!single.WaitOne(0)) return; }
            catch (AbandonedMutexException) {}
            var flags = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (var name in args)
                if (name == "--openai" || name == "--antigravity" || name == "--claude") flags.Add(name);
            if (flags.Count == 0) return;
            if (flags.Contains("--openai")) { names.Add("ChatGPT.exe"); names.Add("Codex.exe"); }
            if (flags.Contains("--antigravity")) names.Add("Antigravity.exe");
            if (flags.Contains("--claude")) names.Add("Claude.exe");
            string dir = Directory.GetParent(AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\')).FullName;
            var request = new ProcessStartInfo(Path.Combine(dir,"node_modules","electron","dist","electron.exe"),
                "\"" + dir + "\" --managed " + string.Join(" ",flags))
            {
                WorkingDirectory = dir, UseShellExecute = false, CreateNoWindow = true
            };
            while (true)
            {
                if (HasHost())
                {
                    try
                    {
                        using (var overlay = Process.Start(request))
                        {
                            if (overlay != null) {
                                overlay.WaitForExit();
                                if (overlay.ExitCode == UserExitCode) return;
                            }
                        }
                    }
                    catch (System.ComponentModel.Win32Exception) { return; }
                }
                Thread.Sleep(2200);
            }
        }
    }
}
