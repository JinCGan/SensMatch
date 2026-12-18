using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.Win32;

// One account per Windows user. Never include credentials in bridge replies.
internal sealed class SteamAccount
{
    const ulong PlayerBase = 76561197960265728UL;
    static readonly byte[] Purpose = Encoding.ASCII.GetBytes("SensMatch.SteamAccount.v1");
    readonly string path;
    readonly Func<string,string,List<SteamEntry>> owned;

    internal SteamAccount() : this(Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "SensMatch","steam-account.dat"), SteamLibrary.Owned) { }

    internal SteamAccount(string file, Func<string,string,List<SteamEntry>> fetch)
    {
        path = file;
        owned = fetch;
    }

    internal static string PlayerId(uint account)
    {
        if (account == 0) throw new InvalidOperationException("请先登录 Steam 客户端。");
        return (PlayerBase + account).ToString(CultureInfo.InvariantCulture);
    }
    internal static bool ValidId(string id)
    {
        ulong n;
        return id != null && id.Length == 17 &&
            UInt64.TryParse(id,NumberStyles.None,CultureInfo.InvariantCulture,out n) &&
            n > PlayerBase && n <= PlayerBase + UInt32.MaxValue;
    }
    internal static bool ValidKey(string key)
    {
        return key != null && Regex.IsMatch(key,@"\A[0-9a-fA-F]{32}\z");
    }
    // Called only after the user presses the detection button. Avoid stale
    // registry data from previous logins and do not enumerate login files.
    internal static string ActiveId()
    {
        try {
            using (var active = Registry.CurrentUser.OpenSubKey(@"Software\Valve\Steam\ActiveProcess",false)) {
                if (active != null) {
                    var value = active.GetValue("ActiveUser");
                    var pid = active.GetValue("pid");
                    if (value is int && (int)value != 0 && pid is int && (int)pid > 0) {
                        using (var process = Process.GetProcessById((int)pid))
                            if (String.Equals(process.ProcessName,"steam",StringComparison.OrdinalIgnoreCase))
                                return PlayerId(unchecked((uint)(int)value));
                    }
                }
            }
        } catch { /* An unavailable client is optional. */ }
        throw new InvalidOperationException("未检测到已登录的 Steam 客户端。请启动 Steam 并登录，或按向导复制 ID。");
    }

    sealed class Credentials
    {
        internal string Id, Key;
        internal Credentials(string id,string key)
        {
            if (!ValidId(id) || !ValidKey(key))
                throw new InvalidOperationException("请检查 17 位 SteamID64 和 32 位个人 Web API Key。");
            Id=id;
            Key=key;
        }
    }
    Credentials Read()
    {
        try {
            var file = new FileInfo(path);
            if (!file.Exists || file.Length<1 || file.Length>8192 ||
                (file.Attributes & FileAttributes.ReparsePoint)!=0) throw new InvalidDataException();
            var clear = ProtectedData.Unprotect(File.ReadAllBytes(path),Purpose,DataProtectionScope.CurrentUser);
            try {
                if (clear.Length!=49) throw new InvalidDataException();
                return new Credentials(Encoding.ASCII.GetString(clear,0,17),Encoding.ASCII.GetString(clear,17,32));
            } finally { Array.Clear(clear,0,clear.Length); }
        } catch {
            throw new InvalidOperationException("无法读取已保存的 Steam 凭据，请在当前 Windows 用户下重新添加。");
        }
    }
    bool Save(Credentials data)
    {
        string temp = path+"."+Guid.NewGuid().ToString("N")+".tmp";
        try {
            var clear = new byte[49];
            byte[] encrypted;
            try {
                Encoding.ASCII.GetBytes(data.Id,0,17,clear,0);
                Encoding.ASCII.GetBytes(data.Key,0,32,clear,17);
                encrypted=ProtectedData.Protect(clear,Purpose,DataProtectionScope.CurrentUser);
            } finally { Array.Clear(clear,0,clear.Length); }
            Directory.CreateDirectory(Path.GetDirectoryName(path));
            using(var file=new FileStream(temp,FileMode.CreateNew,FileAccess.Write,FileShare.None)) {
                file.Write(encrypted,0,encrypted.Length);
                file.Flush(true);
            }
            if (File.Exists(path)) File.Replace(temp,path,null);
            else File.Move(temp,path);
            return true;
        } catch { return false; }
        finally { try { if(File.Exists(temp)) File.Delete(temp); } catch { } }
    }
    internal object Status()
    {
        if (!File.Exists(path)) return new {state="empty"};
        try { return new {state="saved",ending=Read().Id.Substring(13)}; }
        catch (InvalidOperationException) { return new {state="unreadable"}; }
    }
    internal object Forget()
    {
        try { File.Delete(path); }
        catch { throw new InvalidOperationException("删除失败，请检查本机文件权限后重试。"); }
        return Status();
    }
    internal object Sync(string id,string key,bool remember,bool reuse)
    {
        Credentials data = reuse ? Read() : new Credentials(id,key);
        var games = owned(data.Id,data.Key);
        if (games==null || games.Count==0)
            throw new InvalidOperationException("Steam 未返回可用游戏。请检查账号和资料可见性，已有凭据未更改。");
        // Only replace a working account after a successful library fetch.
        bool failed = !reuse && remember && !Save(data);
        return new {games=games,account=Status(),saveFailed=failed};
    }
}
