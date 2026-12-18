# Windows desktop-only smoke test. Run from PowerShell 7 with Edge or Chrome.
# Opens and closes two new SensMatch windows in the current Windows session.
param([string] $Exe = (Join-Path $PSScriptRoot '..\SensMatch.exe'))
$ErrorActionPreference='Stop'
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
using System.Text;
using System.Diagnostics;
using System.Collections.Generic;
public static class SensMeasure {
    public delegate bool EnumProc(IntPtr w,IntPtr data);
    [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc cb, IntPtr data);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h,StringBuilder b,int n);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr w);
    [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr w);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr w);
    [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr w);
    [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr ctx);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr w,out RECT r);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr w,out int pid);
    [DllImport("user32.dll")] static extern bool PostMessage(IntPtr w,uint msg,IntPtr a,IntPtr b);
    [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr w,out RECT r);
    struct RECT {public int x,y,r,b;}
    public static List<long> Read(bool info) {
        var prev=SetThreadDpiAwarenessContext(new IntPtr(-4));
        var ids=new List<long>();
        EnumWindows((w,d)=>{
            if(!IsWindowVisible(w))return true;
            var title=new StringBuilder(500);
            GetWindowText(w,title,500);
            if(!title.ToString().Contains("SensMatch · 跨游戏鼠标灵敏度换算")) return true;
            int pid;GetWindowThreadProcessId(w,out pid);
            string name=Process.GetProcessById(pid).ProcessName;
            if(name!="msedge" && name!="chrome")return true;
            ids.Add(w.ToInt64());
            RECT r,c;GetWindowRect(w,out r);GetClientRect(w,out c);
            if(info) Console.WriteLine("{0}: {1}, outer {2}x{3}, client {4}x{5}, DPI {6}, pos {7},{8}, maximized {9}, minimized {10}", w,name,r.r-r.x,r.b-r.y,c.r,c.b,GetDpiForWindow(w),r.x,r.y,IsZoomed(w),IsIconic(w));
            return true;
        },IntPtr.Zero);
        SetThreadDpiAwarenessContext(prev);
        return ids;
    }
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr w,IntPtr after,int x,int y,int width,int height,uint flags);
    public static void GrowTestWindow(long id){
        if(!Read(false).Contains(id))throw new Exception("Missing test window");
        var prev=SetThreadDpiAwarenessContext(new IntPtr(-4));
        try {
            var w=new IntPtr(id); RECT r; GetWindowRect(w,out r);
            SetWindowPos(w,IntPtr.Zero,0,0,r.r-r.x,r.b-r.y+100,0x16);
        } finally { SetThreadDpiAwarenessContext(prev); }
    }
    public static void CloseProbe(long id){if(Read(false).Contains(id))PostMessage(new IntPtr(id),16,IntPtr.Zero,IntPtr.Zero);}
}
"@
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
$exePath=(Resolve-Path -LiteralPath $Exe).Path
$opened=@()
try {
    # The program under test is the interactive app. Launch it like Explorer.
    # A hidden launch can instead create a minimized Chromium window.
    foreach($attempt in 1,2) {
        $before=@([SensMeasure]::Read($false))
        Start-Process -FilePath $exePath -WindowStyle Normal
        Start-Sleep -Milliseconds 2800
        $added=@([SensMeasure]::Read($true) | Where-Object {$_ -notin $before})
        if($added.Count -ne 1){throw 'Cannot uniquely identify new browser window'}
        $opened+=$added[0]
        $wnd=[System.Windows.Automation.AutomationElement]::FromHandle([IntPtr]$added[0])
        $cond=[System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::NameProperty,'换算原理')
        for($i=0;$i -lt 15;$i++){
            $footer=$wnd.FindFirst([System.Windows.Automation.TreeScope]::Descendants,$cond)
            if($footer -and !$footer.Current.BoundingRectangle.IsEmpty -and !$footer.Current.IsOffscreen){break}
            Start-Sleep -Milliseconds 200
        }
        if(!$footer){throw 'Application footer not found'}
        Write-Output "Footer offscreen: $($footer.Current.IsOffscreen), bounds: $($footer.Current.BoundingRectangle)"
        $bounds=$wnd.Current.BoundingRectangle
        $gap=$bounds.Bottom-$footer.Current.BoundingRectangle.Bottom
        Write-Output "Launch $attempt footer gap (physical pixels, with frame): $gap"
        if($footer.Current.IsOffscreen -or $bounds.IsEmpty -or $gap -lt 0 -or $gap -gt $bounds.Height*0.05){throw 'Unexpected space below application footer'}
        if($attempt -eq 1) {
            $first=$wnd
            [SensMeasure]::GrowTestWindow($added[0])
            Start-Sleep -Milliseconds 450
            $custom=$first.Current.BoundingRectangle
            if($custom.Height -le $bounds.Height){throw 'Test requires room to grow the window'}
        } elseif($first.Current.BoundingRectangle -ne $custom) {throw 'New launch resized existing window'}
    }
    Write-Output 'PASS native app sizing, second launch and separation from an already open window'
} finally {
    foreach($id in $opened){[SensMeasure]::CloseProbe($id)}
}
