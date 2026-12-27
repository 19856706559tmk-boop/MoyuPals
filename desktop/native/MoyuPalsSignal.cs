// MoyuPals 2026-12-27 · GPL-3.0-only.
// Antigravity starts/stops its plugin independently of the desktop. One
// named event communicates that lifetime without a second JavaScript VM.
using System;
using System.Threading;

internal static class MoyuPalsSignal
{
    private static void Main(string[] args)
    {
        Guid id;
        if (args.Length != 1 || !Guid.TryParseExact(args[0], "N", out id)) return;
        using (var enabled = new EventWaitHandle(true, EventResetMode.ManualReset,
                   @"Local\MoyuPalsAGY-" + id.ToString("N")))
        {
            Thread.Sleep(Timeout.Infinite);
        }
    }
}
