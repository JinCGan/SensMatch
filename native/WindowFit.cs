using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

// Chromium may restore an old --app placement instead of applying
// --window-size. Only fit the new, uniquely marked window during startup.
internal sealed class WindowFit
{
    [StructLayout(LayoutKind.Sequential)]
    struct Rect { internal int Left, Top, Right, Bottom; }
    [StructLayout(LayoutKind.Sequential)]
    struct MonitorInfo { internal int Size; internal Rect Bounds, Work; internal int Flags; }
    delegate bool Visitor(IntPtr window, IntPtr context);
    [DllImport("user32.dll")] static extern bool EnumWindows(Visitor visit, IntPtr context);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr window);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr window, int command);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out int pid);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr window, StringBuilder text, int length);
    [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr window, out Rect bounds);
    [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr window,int flags);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern bool GetMonitorInfo(IntPtr monitor,ref MonitorInfo info);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr window,IntPtr after,int x,int y,int width,int height,uint flags);

    readonly string tag=Guid.NewGuid().ToString("N").Substring(0,12);
    readonly HashSet<IntPtr> existing=new HashSet<IntPtr>();
    readonly Stopwatch since=Stopwatch.StartNew();
    IntPtr target;
    int calls;

    internal WindowFit()
    {
        EnumWindows((window,unused)=>{existing.Add(window);return true;},IntPtr.Zero);
    }
    internal string Tag {get {return since.ElapsedMilliseconds<15000 && calls==0 ? tag : null;}}
    bool Matches(IntPtr window)
    {
        if(existing.Contains(window) || !IsWindowVisible(window) || IsIconic(window))return false;
        var title=new StringBuilder(512);
        GetWindowText(window,title,title.Capacity);
        if(!title.ToString().Contains("[SM-"+tag+"]"))return false;
        int pid;
        GetWindowThreadProcessId(window,out pid);
        try {
            using (var p=Process.GetProcessById(pid))
                return p.ProcessName=="msedge" || p.ProcessName=="chrome";
        } catch (ArgumentException) {return false;}
    }
    internal bool Apply(int viewportWidth,int viewportHeight,int contentHeight,double scale)
    {
        if(viewportWidth<100 || viewportHeight<100 || viewportWidth>20000 || viewportHeight>20000 ||
           scale<0.4 || scale>8 || Double.IsNaN(scale)) return false;
        lock(existing)
        {
            if(since.ElapsedMilliseconds>15000 || calls>=2)return false;
            bool first=calls++==0;
            if(first) {
                for(int i=0;i<25 && target==IntPtr.Zero;i++) {
                    EnumWindows((w,d)=>{if(!Matches(w))return true;target=w;return false;},IntPtr.Zero);
                    if(target==IntPtr.Zero)Thread.Sleep(40);
                }
            }
            if(target==IntPtr.Zero || !Matches(target))return false;
            IntPtr previous=SetThreadDpiAwarenessContext(new IntPtr(-4)); // PER_MONITOR_AWARE_V2
            try {
                Rect rect;
                if(!GetWindowRect(target,out rect))return false;
                // Measure browser chrome from the same frame as the web viewport.
                int frameX=Math.Max(0,rect.Right-rect.Left-(int)Math.Round(viewportWidth*scale));
                int frameY=Math.Max(0,rect.Bottom-rect.Top-(int)Math.Round(viewportHeight*scale));
                var monitor=new MonitorInfo{Size=Marshal.SizeOf(typeof(MonitorInfo))};
                if(!GetMonitorInfo(MonitorFromWindow(target,2),ref monitor))return false;
                Rect work=monitor.Work;
                if(first && IsZoomed(target)) ShowWindow(target,9); // Restore a remembered maximized placement.
                int height=first?763:Math.Max(665,Math.Min(1050,contentHeight));
                int w=Math.Min(work.Right-work.Left,frameX+(int)Math.Ceiling(1184*scale));
                int h=Math.Min(work.Bottom-work.Top,frameY+(int)Math.Ceiling(height*scale));
                if(!first && Math.Abs(rect.Bottom-rect.Top-h)<=1 && Math.Abs(rect.Right-rect.Left-w)<=1)return true;
                return SetWindowPos(target,IntPtr.Zero,work.Left+(work.Right-work.Left-w)/2,
                    work.Top+(work.Bottom-work.Top-h)/2,w,h,0x14); // preserve focus and z-order
            }
            finally { if(previous!=IntPtr.Zero) SetThreadDpiAwarenessContext(previous); }
        }
    }
}
