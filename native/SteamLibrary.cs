using System;
using System.IO;
using System.Linq;
using System.Collections.Generic;
using System.Text;
using System.Text.RegularExpressions;
using System.Net;
using System.Web.Script.Serialization;
using Microsoft.Win32;

internal sealed class SteamEntry
{
    public int appid;
    public string name;
    public int[] tagids = new int[0];
    internal string kind, iconHash, clientHash;
    public string artwork {get;set;}
}

internal static class SteamLibrary
{
    // Read only the client inventory and store tags. Never enumerate userdata,
    // login files, play times, or the contents of the installed games.
    static readonly Regex Pair = new Regex(@"""(?<key>\w+)""\s*""(?<value>(?:\\.|[^""\\])*)""",
        RegexOptions.CultureInvariant,TimeSpan.FromSeconds(1));
    static IEnumerable<KeyValuePair<string,string>> Fields(string file)
    {
        var info = new FileInfo(file);
        if (!info.Exists || info.Length>4*1024*1024 || (info.Attributes & FileAttributes.ReparsePoint)!=0)
            yield break;
        foreach (Match m in Pair.Matches(File.ReadAllText(file,Encoding.UTF8)))
            yield return new KeyValuePair<string,string>(m.Groups["key"].Value.ToLowerInvariant(),
                m.Groups["value"].Value.Replace(@"\\",@"\").Replace("\\\"","\""));
    }
    internal static string Root()
    {
        foreach (string path in new [] {
            Registry.GetValue(@"HKEY_CURRENT_USER\Software\Valve\Steam","SteamPath",null) as string,
            Registry.GetValue(@"HKEY_LOCAL_MACHINE\SOFTWARE\WOW6432Node\Valve\Steam","InstallPath",null) as string,
            Registry.GetValue(@"HKEY_LOCAL_MACHINE\SOFTWARE\Valve\Steam","InstallPath",null) as string,
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),"Steam") })
            if (LocalPath(path) && Directory.Exists(Path.Combine(path,"steamapps"))) return path;
        return null;
    }
    static bool LocalPath(string value)
    {
        if (String.IsNullOrEmpty(value) || !Regex.IsMatch(value,@"^[a-zA-Z]:[\\/]")) return false;
        try {
            var drive = new DriveInfo(value.Substring(0,1));
            return drive.DriveType==DriveType.Fixed || drive.DriveType==DriveType.Removable;
        } catch { return false; }
    }
    internal static List<SteamEntry> Installed(string root,out int scanned,out int skipped)
    {
        if (String.IsNullOrEmpty(root)) throw new InvalidOperationException("未找到 Steam 安装目录，可使用文件导入或账号同步。");
        var paths=new HashSet<string>(StringComparer.OrdinalIgnoreCase){Path.GetFullPath(root).TrimEnd('\\')};
        skipped=0; scanned=0;
        foreach(string folder in new[]{"steamapps","config"})
        {
            try {
                foreach(var kv in Fields(Path.Combine(root,folder,"libraryfolders.vdf")))
                    if ((kv.Key=="path" || Regex.IsMatch(kv.Key,@"^\d+$")) && LocalPath(kv.Value))
                        paths.Add(Path.GetFullPath(kv.Value).TrimEnd('\\'));
                if(paths.Count>1)break;
            } catch { skipped++; }
        }
        var entries=new Dictionary<int,SteamEntry>();
        foreach(string path in paths)
        {
            string[] manifests;
            try {
                manifests=Directory.GetFiles(Path.Combine(path,"steamapps"),"appmanifest_*.acf");
                scanned++;
            } catch {skipped++;continue;}
            foreach(string file in manifests)
            {
                try {
                    int appId,flags;
                    var fields=Fields(file).Where(p=>p.Key=="appid" || p.Key=="name" || p.Key=="stateflags")
                        .GroupBy(p=>p.Key).ToDictionary(g=>g.Key,g=>g.First().Value);
                    if (!Int32.TryParse(fields["appid"],out appId) || appId<=0 ||
                        !String.Equals(Path.GetFileName(file),"appmanifest_"+appId+".acf",StringComparison.OrdinalIgnoreCase) ||
                        String.IsNullOrWhiteSpace(fields["name"])) {skipped++;continue;}
                    if (fields.ContainsKey("stateflags") && Int32.TryParse(fields["stateflags"],out flags) &&
                        (flags&4)==0)continue;
                    entries[appId]=new SteamEntry{appid=appId,name=fields["name"].Substring(0,Math.Min(160,fields["name"].Length))};
                } catch {skipped++;}
            }
        }
        if(scanned==0)throw new InvalidOperationException("没有可读的 Steam 库，请确认磁盘已连接。");
        ApplyTags(root,entries);
        Artwork(root,entries.Values);
        return entries.Values.Where(x=>x.kind==null || x.kind=="game" || x.kind=="demo" || x.kind=="beta").ToList();
    }

    // v40/v41 binary KeyValues, skip records outside the requested inventory.
    // A changed or incomplete cache is optional; preserve the manifest list.
    internal static void ApplyTags(string root,Dictionary<int,SteamEntry> entries)
    {
        if (root==null || entries.Count==0) return;
        try {
            using(var file=new FileStream(Path.Combine(root,"appcache","appinfo.vdf"),FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete))
            using(var reader=new BinaryReader(new BufferedStream(file,65536)))
            {
                var stream=reader.BaseStream;
                uint version=reader.ReadUInt32();
                if(version!=0x07564429 && version!=0x07564428)return;
                reader.ReadUInt32();
                string[] keys=null;
                long end=file.Length;
                if(version==0x07564429)
                {
                    end=reader.ReadInt64();
                    if(end<16 || end>file.Length-4 || file.Length-end>32*1024*1024)return;
                    stream.Position=end;
                    int count=reader.ReadInt32();
                    if(count<1 || count>500000)return;
                    keys=new string[count];
                    for(int i=0;i<count;i++)keys[i]=ReadString(reader,file.Length);
                    stream.Position=16;
                }
                while(stream.Position+8<=end)
                {
                    int app=reader.ReadInt32();
                    if(app==0)break;
                    uint size=reader.ReadUInt32();
                    long next=stream.Position+size;
                    if(size<60 || next>end)break;
                    SteamEntry entry;
                    if(entries.TryGetValue(app,out entry) && size<16*1024*1024)
                    {
                        stream.Position+=60;
                        try {
                            var tags=new List<int>();
                            ReadNode(reader,next,keys,entry,tags,"",0);
                            entry.tagids=tags.Distinct().ToArray();
                        } catch (InvalidDataException) {entry.kind=null;}
                    }
                    stream.Position=next;
                }
            }
        } catch(IOException){} catch(UnauthorizedAccessException){} catch(InvalidDataException){}
    }
    static string ReadString(BinaryReader reader,long limit)
    {
        var buf=new List<byte>();
        for(int i=0;i<65536 && reader.BaseStream.Position<limit;i++)
        {
            byte b=reader.ReadByte();
            if(b==0)return Encoding.UTF8.GetString(buf.ToArray());
            buf.Add(b);
        }
        throw new InvalidDataException();
    }
    static void ReadNode(BinaryReader r,long end,string[] keys,SteamEntry entry,List<int> tags,string parent,int depth)
    {
        if(depth>24)throw new InvalidDataException();
        while(r.BaseStream.Position<end)
        {
            int type=r.ReadByte();
            if(type==8 || type==11)return;
            string key;
            if(keys==null)key=ReadString(r,end);
            else {
                int idx=r.ReadInt32();
                if(idx<0 || idx>=keys.Length)throw new InvalidDataException();
                key=keys[idx];
            }
            if(type==0)
            {
                ReadNode(r,end,keys,entry,tags,key,depth+1);
                if(key=="common")return; // No depot, launch or install data is needed.
                continue;
            }
            int tag=0;
            if(type==1)
            {
                string value=ReadString(r,end);
                if(parent=="common" && key=="type")entry.kind=value.ToLowerInvariant();
                if(parent=="common" && key=="icon")entry.iconHash=value;
                if(parent=="common" && key=="clienticon")entry.clientHash=value;
                if(parent=="store_tags")Int32.TryParse(value,out tag);
            }
            else if(type==2)tag=r.ReadInt32();
            else if(type==7 || type==10)r.BaseStream.Position+=8;
            else if(type==3 || type==4 || type==6)r.BaseStream.Position+=4;
            else throw new InvalidDataException();
            if(parent=="store_tags" && tag>0 && tags.Count<50)tags.Add(tag);
        }
        throw new InvalidDataException();
    }

    // Use only Steam's local content-addressed icons. The hashes and paths
    // never leave the launcher. Keep payloads bounded even for large accounts.
    static string CachedIcon(string directory,string hash,string ext,ref int remaining)
    {
        if (remaining<100 || hash==null || !Regex.IsMatch(hash,@"\A[0-9a-fA-F]{40}\z")) return null;
        try {
            var f=new FileInfo(Path.Combine(directory,hash+ext));
            if(!f.Exists || (f.Attributes & FileAttributes.ReparsePoint)!=0 || f.Length<16 ||
               f.Length>Math.Min(remaining,320*1024)) return null;
            byte[] data=File.ReadAllBytes(f.FullName);
            if(data.Length<16) return null;
            bool jpg=ext==".jpg";
            if(jpg ? (data[0]!=255 || data[1]!=216 || data[2]!=255) :
                (data[0]!=0 || data[1]!=0 || data[2]!=1 || data[3]!=0)) return null;
            remaining-=data.Length;
            return "data:image/"+(jpg?"jpeg":"x-icon")+";base64,"+Convert.ToBase64String(data);
        } catch (IOException) { return null; } catch (UnauthorizedAccessException) { return null; }
    }
    static void Artwork(string root,IEnumerable<SteamEntry> games)
    {
        if(String.IsNullOrEmpty(root))return;
        int remaining=4*1024*1024;
        foreach(var g in games.OrderByDescending(i=>i.tagids.Contains(1663) || i.tagids.Contains(3814))) {
            if(remaining<100)break;
            g.artwork=CachedIcon(Path.Combine(root,"appcache","librarycache",g.appid.ToString()),g.iconHash,".jpg",ref remaining)
                ?? CachedIcon(Path.Combine(root,"steam","games"),g.clientHash,".ico",ref remaining);
        }
    }

    // The key is sent only as a header to api.steampowered.com, never as a URL parameter.
    static string Get(string resource,string key)
    {
        var q=(HttpWebRequest)WebRequest.Create("https://api.steampowered.com/"+resource);
        q.AllowAutoRedirect=false;
        q.Timeout=18000;
        q.ReadWriteTimeout=18000;
        q.UserAgent="SensMatch/1.1";
        if(key!=null)q.Headers["x-webapi-key"]=key;
        using(var response=(HttpWebResponse)q.GetResponse())
        using(var s=response.GetResponseStream())
        using(var output=new MemoryStream())
        {
            if(response.StatusCode!=HttpStatusCode.OK)throw new WebException();
            byte[] buf=new byte[16384];
            int n;
            while((n=s.Read(buf,0,buf.Length))>0) {
                if(output.Length+n>12*1024*1024)throw new InvalidDataException();
                output.Write(buf,0,n);
            }
            return Encoding.UTF8.GetString(output.ToArray());
        }
    }
    sealed class SteamResult { public SteamResponse response {get;set;} }
    sealed class SteamResponse {
        public string steamid {get;set;}
        public int success {get;set;}
        public SteamEntry[] games {get;set;}
        public SteamEntry[] store_items {get;set;}
    }
    internal static List<SteamEntry> ParseOwned(string json)
    {
        var result=new JavaScriptSerializer{MaxJsonLength=12*1024*1024}.Deserialize<SteamResult>(json);
        if(result==null || result.response==null || result.response.games==null)
            throw new InvalidOperationException("Steam 未返回游戏列表，请检查 SteamID、资料可见性和密钥所属账号。");
        return result.response.games.Where(g=>g!=null && g.appid>0 && !String.IsNullOrWhiteSpace(g.name))
            .GroupBy(g=>g.appid).Select(g=>new SteamEntry{appid=g.Key,name=g.First().name}).ToList();
    }
    internal static string ParseVanity(string json)
    {
        var reply=new JavaScriptSerializer{MaxJsonLength=16384}.Deserialize<SteamResult>(json);
        if (reply==null || reply.response==null || reply.response.success!=1 ||
            !SteamAccount.ValidId(reply.response.steamid))
            throw new InvalidOperationException("此个人主页没有对应的 SteamID，请检查链接或从账户明细复制。");
        return reply.response.steamid;
    }
    internal static string ResolveVanity(string slug,string key)
    {
        if (!Regex.IsMatch(slug??"", @"\A[a-zA-Z0-9_-]{1,64}\z") || !SteamAccount.ValidKey(key))
            throw new InvalidOperationException("请填写有效的 Steam 自定义主页链接和 Web API Key。");
        return ParseVanity(Get("ISteamUser/ResolveVanityURL/v1/?url_type=1&vanityurl="+Uri.EscapeDataString(slug),key));
    }
    internal static List<SteamEntry> Owned(string id,string key)
    {
        if(!SteamAccount.ValidId(id) || !SteamAccount.ValidKey(key))
            throw new InvalidOperationException("需要 17 位 SteamID64 和 32 位个人 Web API Key。");
        var games=ParseOwned(Get("IPlayerService/GetOwnedGames/v1/?steamid="+id+"&include_appinfo=1&include_played_free_games=1&format=json",key));
        var root=Root();
        ApplyTags(root,games.ToDictionary(g=>g.appid));
        Artwork(root,games);
        return games;
    }
    internal static List<SteamEntry> Catalog(int[] ids)
    {
        if(ids==null || ids.Length==0 || ids.Length>40 || ids.Any(i=>i<=0))throw new ArgumentException();
        var js=new JavaScriptSerializer{MaxJsonLength=12*1024*1024};
        var args=new {ids=ids.Select(i=>new{appid=i}).ToArray(),context=new{language="english",country_code="US"},data_request=new{include_tag_count=20}};
        var result=js.Deserialize<SteamResult>(Get("IStoreBrowseService/GetItems/v1/?input_json="+Uri.EscapeDataString(js.Serialize(args)),null));
        return result.response.store_items.Where(g=>g!=null && ids.Contains(g.appid) && g.tagids!=null && g.tagids.Length>0).ToList();
    }
}
