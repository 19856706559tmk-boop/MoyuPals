// MoyuPals · Pixel Companion derivative, modified 2026-12-25. GPL-3.0-only.
// SPDX-License-Identifier: GPL-3.0-only
using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Threading;

internal static class FollowCodex
{
    private static bool IsClientWindow(Process process, bool claude)
    {
        try
        {
            if (process.MainWindowHandle == IntPtr.Zero) return false;
            string image = process.MainModule.FileName;
            string executable = Path.GetFileName(image);
            if (claude) return executable.Equals("Claude.exe", StringComparison.OrdinalIgnoreCase) &&
                (image.IndexOf(@"\Claude\", StringComparison.OrdinalIgnoreCase) >= 0 ||
                 image.IndexOf(@"\AnthropicClaude\", StringComparison.OrdinalIgnoreCase) >= 0 ||
                 image.IndexOf(@"\WindowsApps\Anthropic", StringComparison.OrdinalIgnoreCase) >= 0 ||
                 image.IndexOf(@"\WindowsApps\Claude", StringComparison.OrdinalIgnoreCase) >= 0);
            if (!executable.Equals("ChatGPT.exe", StringComparison.OrdinalIgnoreCase) &&
                !executable.Equals("Codex.exe", StringComparison.OrdinalIgnoreCase)) return false;
            if (image.IndexOf(@"\WindowsApps\OpenAI.Codex_", StringComparison.OrdinalIgnoreCase) >= 0 ||
                image.IndexOf(@"\WindowsApps\OpenAI.ChatGPT_", StringComparison.OrdinalIgnoreCase) >= 0) return true;
            string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string name = Path.GetFileNameWithoutExtension(image);
            return image.Equals(Path.Combine(local, "Programs", name, executable), StringComparison.OrdinalIgnoreCase);
        }
        catch (InvalidOperationException) { return false; }
        catch (System.ComponentModel.Win32Exception) { return false; }
    }

    private static IntPtr FindClientWindow(bool claude)
    {
        var clients = claude ? Process.GetProcessesByName("Claude") :
            Process.GetProcessesByName("ChatGPT").Concat(Process.GetProcessesByName("Codex")).ToArray();
        try {
            var client = clients.FirstOrDefault(p => IsClientWindow(p, claude));
            return client == null ? IntPtr.Zero : client.MainWindowHandle;
        }
        finally { foreach (var client in clients) client.Dispose(); }
    }

    private static void Main(string[] args)
    {
        bool claude = args.Contains("--claude");
        using (var single = new Mutex(false, @"Local\MoyuPalsDesktopWatcher" + (claude ? "Claude" : "OpenAI")))
        {
            try { if (!single.WaitOne(TimeSpan.FromSeconds(8))) return; }
            catch (AbandonedMutexException) {}
            var directory = Directory.GetParent(AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\')).FullName;
            var renderer = Path.Combine(directory, "node_modules", "electron", "dist", "electron.exe");
            var request = new ProcessStartInfo(renderer, "\"" + directory + "\" --managed")
            {
                WorkingDirectory = directory,
                UseShellExecute = false,
                CreateNoWindow = true,
            };
            Process companion = null;
            DateTime nextLaunch = DateTime.MinValue;
            try
            {
                while (true)
                {
                    var clientWindow = FindClientWindow(claude);
                    if (clientWindow != IntPtr.Zero && DateTime.UtcNow >= nextLaunch)
                    {
                        if (companion == null || companion.HasExited)
                        {
                            if (companion != null) companion.Dispose();
                            request.Arguments = "\"" + directory + "\" --managed " + (claude ? "--claude " : "") + "--host-window=" +
                                clientWindow.ToInt64().ToString(System.Globalization.CultureInfo.InvariantCulture);
                            nextLaunch = DateTime.UtcNow.AddSeconds(5);
                            try { companion = Process.Start(request); }
                            catch (System.ComponentModel.Win32Exception) { return; }
                        }
                    }
                    else if (companion != null && companion.HasExited)
                    {
                        // The overlay quits on host close, after cancelling its own helpers.
                        companion.Dispose();
                        companion = null;
                    }
                    Thread.Sleep(companion == null ? 2400 : 3500);
                }
            }
            finally
            {
                if (companion != null) companion.Dispose();
            }
        }
    }
}
