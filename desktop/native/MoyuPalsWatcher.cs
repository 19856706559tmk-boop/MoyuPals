// MoyuPals · one non-interactive Windows launcher for the whole team.
// Derived from CryingCamel's FollowCodex.cs. Modified 2026-12-26. GPL-3.0-only.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Threading;

internal static class MoyuPalsWatcher
{
    private static bool HasWindow(string processName)
    {
        bool found = false;
        foreach (var process in Process.GetProcessesByName(processName))
        {
            using (process)
            {
                try
                {
                    if (process.MainWindowHandle != IntPtr.Zero) found = true;
                }
                catch (InvalidOperationException) {}
                catch (System.ComponentModel.Win32Exception) {}
            }
        }
        return found;
    }

    private static bool HasHost(HashSet<string> flags)
    {
        return (flags.Contains("--openai") && (HasWindow("ChatGPT") || HasWindow("Codex")))
            || (flags.Contains("--antigravity") && HasWindow("Antigravity"))
            || (flags.Contains("--claude") && HasWindow("Claude"));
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
            string dir = Directory.GetParent(AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\')).FullName;
            var request = new ProcessStartInfo(Path.Combine(dir,"node_modules","electron","dist","electron.exe"),
                "\"" + dir + "\" --managed " + string.Join(" ",flags))
            {
                WorkingDirectory = dir, UseShellExecute = false, CreateNoWindow = true
            };
            while (true)
            {
                if (HasHost(flags))
                {
                    try
                    {
                        using (var overlay = Process.Start(request))
                        {
                            if (overlay != null) overlay.WaitForExit();
                        }
                    }
                    catch (System.ComponentModel.Win32Exception) { return; }
                }
                Thread.Sleep(2200);
            }
        }
    }
}
