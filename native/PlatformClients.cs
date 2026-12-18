using System;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using System.Collections.Generic;
using System.Diagnostics;
using System.Web.Script.Serialization;
using Microsoft.Win32;

// Only launcher registration and installation metadata. No account files,
// browser cookies, login tokens, or arbitrary commands from the page.
internal static class PlatformClients
{
    static string EaExe()
    {
        const string path=@"Electronic Arts\EA Desktop\EA Desktop\EADesktop.exe";
        foreach (var root in new[]{Environment.SpecialFolder.ProgramFiles,Environment.SpecialFolder.ProgramFilesX86}) {
            string file=Path.Combine(Environment.GetFolderPath(root),path);
            if (Path.IsPathRooted(file) && File.Exists(file)) return file;
        }
        foreach (var k in new[]{@"SOFTWARE\WOW6432Node\Electronic Arts\EA Desktop",@"SOFTWARE\Electronic Arts\EA Desktop"}) {
            var file=Registry.GetValue(@"HKEY_LOCAL_MACHINE\"+k,"DesktopAppPath",null) as string;
            if (Local(file) && String.Equals(Path.GetFileName(file),"EADesktop.exe",StringComparison.OrdinalIgnoreCase) && File.Exists(file)) return file;
        }
        return null;
    }
    static bool Local(string path)
    {
        return path!=null && Regex.IsMatch(path,@"^[A-Za-z]:[\\/]");
    }
    internal static object Open(string platform)
    {
        try {
            if (platform=="epic") {
                using (var key=Registry.ClassesRoot.OpenSubKey(@"com.epicgames.launcher\shell\open\command")) {
                    if(key==null) throw new IOException();
                }
                Process.Start(new ProcessStartInfo("com.epicgames.launcher://library"){UseShellExecute=true});
            } else if (platform=="ea") {
                var exe=EaExe();
                if(exe==null) throw new IOException();
                Process.Start(new ProcessStartInfo(exe){UseShellExecute=false, WorkingDirectory=Path.GetDirectoryName(exe)});
            } else throw new ArgumentException();
            return new {opened=true};
        } catch {
            throw new InvalidOperationException("无法打开官方客户端。请使用下方官网入口登录，或安装客户端后重试。");
        }
    }
    static void Add(ISet<string> names,string name)
    {
        if(String.IsNullOrWhiteSpace(name) || name.Length>160 || names.Count>=5000) return;
        name=name.Trim();
        if(!Regex.IsMatch(name,@"^(EA app|EA Desktop|EA AntiCheat|Epic Games Launcher|Origin|UE_[\d.]+|Unreal Engine.*)$",RegexOptions.IgnoreCase)) names.Add(name);
    }
    sealed class EpicItem {
        public string DisplayName {get;set;}
        public string InstallLocation {get;set;}
        public string AppName {get;set;}
        public string MainGameAppName {get;set;}
        public bool bIsIncompleteInstall {get;set;}
        public bool bIsApplication {get;set;}
        public string[] AppCategories {get;set;}
    }
    sealed class EpicList { public EpicItem[] InstallationList {get;set;} }
    static T Json<T>(string file) where T:class
    {
        try {
            var f=new FileInfo(file);
            if(!f.Exists || f.Length>4194304 || (f.Attributes&FileAttributes.ReparsePoint)!=0) return null;
            return new JavaScriptSerializer{MaxJsonLength=4194304}.Deserialize<T>(File.ReadAllText(file));
        } catch { return null; }
    }
    internal static string[] EpicGames(string folder,string dat)
    {
        var names=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var seen=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        if(Directory.Exists(folder)) foreach(var file in Directory.EnumerateFiles(folder,"*.item").Take(6000)) {
            var g=Json<EpicItem>(file);
            if(g==null) continue;
            if(!String.IsNullOrEmpty(g.AppName)) seen.Add(g.AppName);
            if(g.bIsIncompleteInstall || (!String.IsNullOrEmpty(g.MainGameAppName) && g.MainGameAppName!=g.AppName)) continue;
            if(g.AppCategories!=null && g.AppCategories.Any(c=>c=="mods" || c=="dlc" || c=="plugins" || c=="engines")) continue;
            if(Local(g.InstallLocation) && Directory.Exists(g.InstallLocation)) Add(names,g.DisplayName);
        }
        var list=Json<EpicList>(dat);
        if(list!=null && list.InstallationList!=null) foreach(var g in list.InstallationList) {
            if(g!=null && !seen.Contains(g.AppName) && Local(g.InstallLocation) && Directory.Exists(g.InstallLocation))
                Add(names,Path.GetFileName(g.InstallLocation.TrimEnd('\\','/')));
        }
        return names.OrderBy(s=>s).ToArray();
    }
    internal static void EaFolder(string root,ISet<string> names)
    {
        try {
            if(!Directory.Exists(root))return;
            foreach(var dir in Directory.EnumerateDirectories(root).Take(3000))
                if(Directory.Exists(Path.Combine(dir,"__Installer"))) Add(names,Path.GetFileName(dir));
        } catch(UnauthorizedAccessException){} catch(IOException){}
    }
    static string[] EaGames()
    {
        var names=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach(var prefix in new[]{@"SOFTWARE\",@"SOFTWARE\WOW6432Node\"})
        foreach(var section in new[]{@"EA Games",@"Electronic Arts\EA Games",@"Microsoft\Windows\CurrentVersion\Uninstall"}) {
            try {
                using(var root=Registry.LocalMachine.OpenSubKey(prefix+section)) {
                    if(root==null) continue;
                    foreach(var sub in root.GetSubKeyNames()) {
                        using(var item=root.OpenSubKey(sub)) {
                            if(item==null)continue;
                            bool uninstall=section.EndsWith("Uninstall");
                            var publisher=item.GetValue("Publisher") as string ?? "";
                            if(uninstall && !Regex.IsMatch(publisher,@"^(Electronic Arts\b|EA$)",RegexOptions.IgnoreCase)) continue;
                            var dir=(item.GetValue("Install Dir") ?? item.GetValue("InstallDir") ?? item.GetValue("InstallLocation")) as string;
                            if(!Local(dir) || !Directory.Exists(dir))continue;
                            if(uninstall && !Directory.Exists(Path.Combine(dir,"__Installer"))) continue;
                            Add(names,item.GetValue("DisplayName") as string ?? (uninstall?null:sub));
                        }
                    }
                }
            } catch(UnauthorizedAccessException){} catch(IOException){}
        }
        foreach(var pf in new[]{Environment.SpecialFolder.ProgramFiles,Environment.SpecialFolder.ProgramFilesX86})
            foreach(var folder in new[]{"EA Games","Origin Games"}) EaFolder(Path.Combine(Environment.GetFolderPath(pf),folder),names);
        return names.OrderBy(s=>s).ToArray();
    }
    internal static object Installed(string platform)
    {
        if(platform=="ea")return new {names=EaGames()};
        if(platform!="epic")throw new ArgumentException();
        var root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData),"Epic");
        var data=Registry.GetValue(@"HKEY_LOCAL_MACHINE\SOFTWARE\Epic Games\EpicGamesLauncher","AppDataPath",null) as string;
        if(!Local(data)) data=Path.Combine(root,@"EpicGamesLauncher\Data");
        return new {names=EpicGames(Path.Combine(data,"Manifests"),Path.Combine(root,@"UnrealEngineLauncher\LauncherInstalled.dat"))};
    }
}
