using System;
using System.Linq;
using System.IO;
using System.Text;
using System.Collections.Generic;
using System.Web.Script.Serialization;

internal static class NativeChecks
{
    static void Check(bool condition,string what) { if(!condition)throw new Exception(what); Console.WriteLine("PASS "+what); }
    static void Library()
    {
        string root=Path.Combine(Path.GetTempPath(),"SensMatchTest-"+Guid.NewGuid().ToString("N"));
        string apps=Directory.CreateDirectory(Path.Combine(root,"steamapps")).FullName;
        string second=Directory.CreateDirectory(Path.Combine(root,"More Games","steamapps")).FullName;
        try {
            var epicFolder=Directory.CreateDirectory(Path.Combine(root,"Epic")).FullName;
            var eaFolder=Directory.CreateDirectory(Path.Combine(root,"EA")).FullName;
            Directory.CreateDirectory(Path.Combine(eaFolder,"Battlefield V","__Installer"));
            Directory.CreateDirectory(Path.Combine(eaFolder,"Not a game"));
            var names=new HashSet<string>();
            PlatformClients.EaFolder(eaFolder,names);
            Check(names.SetEquals(new[]{"Battlefield V"}),"EA installation marker");
            var serializer=new JavaScriptSerializer();
            var main=new {DisplayName="Fortnite",AppName="FN",InstallLocation=epicFolder};
            File.WriteAllText(Path.Combine(epicFolder,"game.item"),serializer.Serialize(main));
            File.WriteAllText(Path.Combine(epicFolder,"dlc.item"),serializer.Serialize(new {DisplayName="DLC",AppName="pack",MainGameAppName="FN",InstallLocation=epicFolder}));
            File.WriteAllText(Path.Combine(epicFolder,"bad.item"),"broken");
            string dat=Path.Combine(root,"LauncherInstalled.dat");
            File.WriteAllText(dat,serializer.Serialize(new {InstallationList=new[]{main}}));
            Check(PlatformClients.EpicGames(epicFolder,dat).SequenceEqual(new[]{"Fortnite"}),"Epic manifests, DLC, malformed file and duplicate");
            string manifest="\"AppState\" {\n\"appid\" \"440\"\n\"name\" \"Team Fortress 2\"\n\"StateFlags\" \"4\"\n}";
            File.WriteAllText(Path.Combine(apps,"libraryfolders.vdf"),"\"libraryfolders\" { \"1\" { \"path\" \""+Directory.GetParent(second).FullName.Replace(@"\",@"\\")+"\" } }");
            File.WriteAllText(Path.Combine(apps,"appmanifest_440.acf"),manifest);
            File.WriteAllText(Path.Combine(second,"appmanifest_440.acf"),manifest);
            File.WriteAllText(Path.Combine(second,"appmanifest_730.acf"),manifest.Replace("440","730").Replace("Team Fortress 2","反恐精英 2"));
            File.WriteAllText(Path.Combine(second,"appmanifest_999.acf"),"invalid");
            File.WriteAllText(Path.Combine(second,"appmanifest_301.acf"),manifest.Replace("440","301").Replace("\"4\"","\"1\""));
            Directory.CreateDirectory(Path.Combine(root,"appcache"));
            File.WriteAllText(Path.Combine(root,"appcache","appinfo.vdf"),"bad cache");
            int scanned,skipped;
            var games=SteamLibrary.Installed(root,out scanned,out skipped);
            Check(scanned==2 && skipped==1 && games.Count==2 && games.Any(g=>g.appid==730 && g.name=="反恐精英 2"),"multilib, malformed manifest, uninstalled, Unicode, duplicate, bad cache");
            var owned=SteamLibrary.ParseOwned("{\"response\":{\"games\":[{\"appid\":440,\"name\":\"Team Fortress 2\",\"playtime_forever\":55},{\"appid\":440,\"name\":\"Dupe\"}]}}");
            Check(owned.Count==1 && !new JavaScriptSerializer().Serialize(owned).Contains("playtime"),"GetOwnedGames data minimization");
            bool rejected=false;
            try { SteamLibrary.ParseOwned("{\"response\":{}}"); } catch(InvalidOperationException){rejected=true;}
            Check(rejected,"private library error");
        } finally { Directory.Delete(root,true); }
    }
    static List<SteamEntry> SampleGames(string id,string key)
    {
        if (key==new string('b',32)) throw new InvalidOperationException("模拟 Steam 拒绝密钥。");
        if (key==new string('c',32)) return new List<SteamEntry>();
        return new List<SteamEntry> {new SteamEntry {appid=440,name="Team Fortress 2",tagids=new int[]{1663}}};
    }
    static void Account()
    {
        string root=Path.Combine(Path.GetTempPath(),"SensMatchCredentials-"+Guid.NewGuid().ToString("N"));
        string path=Path.Combine(root,"steam-account.dat");
        var js=new JavaScriptSerializer();
        string first=SteamAccount.PlayerId(1), second=SteamAccount.PlayerId(4567);
        string key=new string('a',32);
        Check(first=="76561197960265729" && SteamAccount.ValidId(SteamAccount.PlayerId(UInt32.MaxValue)) &&
            !SteamAccount.ValidId("76561197960265728") && !SteamAccount.ValidId("11111111111111111") &&
            !SteamAccount.ValidKey(new string('g',32)), "Steam player ID conversion, bounds and key format");
        Check(SteamLibrary.ParseVanity("{\"response\":{\"success\":1,\"steamid\":\""+first+"\"}}")==first,"vanity resolution");
        bool bad=false;
        try { SteamLibrary.ParseVanity("{\"response\":{\"success\":42}}"); } catch(InvalidOperationException){bad=true;}
        Check(bad,"missing vanity name rejected");
        try {
            var store=new SteamAccount(path,SampleGames);
            store.Sync(first,key,false,false);
            Check(!File.Exists(path),"one-time sync leaves no file");
            string reply=js.Serialize(store.Sync(first,key,true,false));
            byte[] encrypted=File.ReadAllBytes(path);
            string bytes=Encoding.ASCII.GetString(encrypted);
            Check(!bytes.Contains(key) && !bytes.Contains(first) && !reply.Contains(first) && !reply.Contains(key) &&
                reply.Contains(first.Substring(13)) && !reply.Contains("steamid"),"DPAPI on disk, masked metadata only in replies");
            var next=new SteamAccount(path,(id,k)=>{
                if (id!=first || k!=key) throw new Exception("wrong saved account");
                return SampleGames(id,k);
            });
            next.Sync(null,null,false,true);
            Check(true,"new instance reuses saved pair with no browser input");
            foreach(char c in new[]{'b','c'}) {
                bad=false;
                try { store.Sync(second,new string(c,32),true,false); } catch(InvalidOperationException) { bad=true; }
                Check(bad && encrypted.SequenceEqual(File.ReadAllBytes(path)),"failed or empty sync preserves saved account");
            }
            store.Sync(second,key,false,false);
            Check(encrypted.SequenceEqual(File.ReadAllBytes(path)),"temporary login leaves previous account unchanged");
            store.Sync(second,new string('d',32),true,false);
            Check(js.Serialize(next.Status()).Contains(second.Substring(13)) && Directory.GetFiles(root).Length==1,
                "successful replacement is atomic");
            File.WriteAllText(path,"broken");
            Check(js.Serialize(next.Status()).Contains("unreadable"),"damaged store is recoverable");
            next.Forget();
            Check(!File.Exists(path) && js.Serialize(store.Status()).Contains("empty"),"forget persisted credentials");
            File.WriteAllText(path,"unwritable directory fixture");
            var blocked=new SteamAccount(Path.Combine(path,"blocked"),SampleGames);
            Check(js.Serialize(blocked.Sync(first,key,true,false)).Contains("\"saveFailed\":true"),"save failure reported, no cleartext fallback");
        } finally {
            if (File.Exists(path)) File.Delete(path);
            if (Directory.Exists(root)) Directory.Delete(root);
        }
    }
    public static void Main(string[] args)
    {
        // Only the test binary exposes the fragment over its private stdout pipe.
        if(args.Contains("--bridge")) {
            string root=Path.Combine(Path.GetTempPath(),"SensMatchBridge-"+Guid.NewGuid().ToString("N"));
            string path=Path.Combine(root,"steam-account.dat");
            try {
                using(var bridge=LocalBridge.Start(new SteamAccount(path,SampleGames))) {
                    if(bridge==null) throw new Exception("No loopback listener");
                    Console.WriteLine(bridge.Fragment);
                    Console.Out.Flush();
                    bridge.Run();
                }
            } finally {
                if (File.Exists(path)) File.Delete(path);
                if (Directory.Exists(root)) Directory.Delete(root);
            }
            return;
        }
        Library();
        Account();
        Check(CodexQuery.SearchCompleted("{\"type\":\"item.completed\",\"item\":{\"type\":\"web_search\"}}") &&
              !CodexQuery.SearchCompleted("{\"type\":\"item.started\",\"item\":{\"type\":\"web_search\"}}") &&
              !CodexQuery.SearchCompleted("{\"type\":\"item.completed\",\"item\":{\"type\":\"agent_message\",\"text\":\"web_search\"}}"),"Codex completed search event required");
        if(args.Contains("--codex")) {
            var item=(Dictionary<string,object>)new CodexQuery().Lookup("Team Fortress 2",440);
            Check((int)item["appid"]==440 && (string)item["game"]=="Team Fortress 2" && item.ContainsKey("model"),"Codex live search, schema, game identity");
            Console.WriteLine("Model={0}, yaw={1}, axis={2}, fov={3}",item["model"],item["yaw"],item["axis"],item["fov"]);
        }
        if(args.Contains("--local")) {
            foreach(var provider in new[]{"epic","ea"}) {
                var data=PlatformClients.Installed(provider);
                Console.WriteLine("Local {0} installation count={1}",provider,((string[])data.GetType().GetProperty("names").GetValue(data,null)).Length);
            }
            int scanned,skipped;
            var games=SteamLibrary.Installed(SteamLibrary.Root(),out scanned,out skipped);
            Console.WriteLine("Cached icons={0}, FPS/TPS with icons={1}",games.Count(g=>g.artwork!=null),games.Count(g=>g.artwork!=null && (g.tagids.Contains(1663)||g.tagids.Contains(3814))));
            Console.WriteLine("Local folders={0}, apps={1}, skipped={2}, tagged={3}, FPS/TPS={4}",scanned,games.Count,skipped,games.Count(g=>g.tagids.Length>0),games.Count(g=>g.tagids.Contains(1663)||g.tagids.Contains(3814)));
        }
        if(args.Contains("--store")) {
            var games=SteamLibrary.Catalog(new[]{440,553850});
            Check(games.Any(g=>g.appid==440 && g.tagids.Contains(1663)) && games.Any(g=>g.appid==553850 && g.tagids.Contains(3814)),"Steam tag lookup on public fixture IDs");
        }
    }
}
