using System;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;

// The offline page keeps its stable file URL. The launcher only exposes these
// operations on IPv4 loopback, using a new capability for each window.
internal sealed class LocalBridge : IDisposable
{
    sealed class Request
    {
        public string token {get;set;}
        public string action {get;set;}
        public string game {get;set;}
        public int? appid {get;set;}
        public int[] ids {get;set;}
        public string steamid {get;set;}
        public string key {get;set;}
        public string platform {get;set;}
        public string slug {get;set;}
        public int viewportWidth {get;set;}
        public int viewportHeight {get;set;}
        public int contentHeight {get;set;}
        public double scale {get;set;}
        public bool remember {get;set;}
    }
    internal WindowFit Sizing {get;set;}
    readonly SteamAccount account;
    readonly string token;
    readonly string host;
    readonly HttpListener server;
    readonly CodexQuery codex = new CodexQuery();
    readonly UTF8Encoding utf8 = new UTF8Encoding(false);
    long expiry;
    int syncing;
    internal string Fragment {get; private set;}

    LocalBridge(HttpListener listener, int port, SteamAccount profile)
    {
        account = profile ?? new SteamAccount();
        var bytes = new byte[32];
        using (var rng = RandomNumberGenerator.Create()) rng.GetBytes(bytes);
        token = BitConverter.ToString(bytes).Replace("-","").ToLowerInvariant();
        host = "127.0.0.1:" + port;
        server = listener;
        Fragment = "#sm=" + port + "." + token;
        Renew(90);
    }
    internal static LocalBridge Start(SteamAccount profile = null)
    {
        if (!HttpListener.IsSupported) return null;
        ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
        for (int i=0; i<4; i++) {
            var server = new HttpListener();
            try {
                var probe = new TcpListener(IPAddress.Loopback,0);
                int port;
                try { probe.Start(); port = ((IPEndPoint)probe.LocalEndpoint).Port; }
                finally { probe.Stop(); }
                server.Prefixes.Add("http://127.0.0.1:" + port + "/sensmatch/");
                server.Start();
                return new LocalBridge(server,port,profile);
            } catch (HttpListenerException) { server.Close(); }
              catch (SocketException) { server.Close(); }
        }
        return null; // Keep all offline functions available.
    }
    void Renew(int seconds)
    {
        Interlocked.Exchange(ref expiry, DateTime.UtcNow.AddSeconds(seconds).Ticks);
    }
    internal void Run()
    {
        using (var timer = new Timer(_ => {
            if (DateTime.UtcNow.Ticks > Interlocked.Read(ref expiry)) {
                try { server.Stop(); } catch (ObjectDisposedException) { }
            }
        }, null, 1000, 1000))
        {
            try {
                while (server.IsListening) {
                    var context = server.GetContext();
                    ThreadPool.QueueUserWorkItem(_ => Handle(context));
                }
            } catch (HttpListenerException) { }
              catch (ObjectDisposedException) { }
        }
    }
    public void Dispose()
    {
        codex.Cancel();
        server.Close();
    }
    object Dispatch(Request input)
    {
        switch(input.action) {
            case "accountStatus": return account.Status();
            case "activeId": return new {steamid=SteamAccount.ActiveId()};
            case "ping": return new {available=true,windowTag=Sizing==null?null:Sizing.Tag};
            case "fitWindow":
                return Sizing!=null && Sizing.Apply(input.viewportWidth,input.viewportHeight,input.contentHeight,input.scale);
            case "close": Renew(6); return null;
            case "lookup": return codex.Lookup(input.game,input.appid);
            case "cancel": codex.Cancel(); return null;
        }
        if (Interlocked.CompareExchange(ref syncing,1,0)!=0)
            throw new InvalidOperationException("Steam 正在读取，请稍后重试。");
        try {
            switch(input.action) {
                case "openClient": return PlatformClients.Open(input.platform);
                case "platformGames": return PlatformClients.Installed(input.platform);
                case "installed":
                    int scanned, skipped;
                    var games=SteamLibrary.Installed(SteamLibrary.Root(),out scanned,out skipped);
                    return new {games=games,scanned=scanned,skipped=skipped};
                case "resolveId": return new {steamid=SteamLibrary.ResolveVanity(input.slug,input.key)};
                case "owned": return account.Sync(input.steamid,input.key,input.remember,false);
                case "savedOwned": return account.Sync(null,null,false,true);
                case "forgetAccount": return account.Forget();
                case "catalog": return new {games=SteamLibrary.Catalog(input.ids)};
                default: throw new ArgumentException();
            }
        } finally { Interlocked.Exchange(ref syncing,0); }
    }
    void Handle(HttpListenerContext context)
    {
        var q = context.Request;
        var r = context.Response;
        try
        {
            r.StatusCode=403;
            if (!IPAddress.IsLoopback(q.RemoteEndPoint.Address) || q.Headers["Host"]!=host ||
                q.RawUrl!="/sensmatch/" || q.Headers["Origin"]!="null" ||
                q.HttpMethod!="POST" || q.ContentLength64<=0 || q.ContentLength64>8192 ||
                (q.ContentType??"").Split(';')[0]!="text/plain") return;
            var js=new JavaScriptSerializer { MaxJsonLength=12000000, RecursionLimit=8 };
            Request input;
            using (var reader=new StreamReader(q.InputStream,utf8))
                input=js.Deserialize<Request>(reader.ReadToEnd());
            if(input==null || input.token!=token) return;
            Renew(360);
            object result;
            try { result=new {ok=true,data=Dispatch(input)}; }
            catch (WebException) { result=new {ok=false,error="Steam 请求失败，请检查网络、资料可见性和 API Key，或稍后重试。"}; }
            catch (InvalidOperationException e) { result=new {ok=false,error=e.Message}; }
            catch { result=new {ok=false,error="无法读取数据，请检查 Steam 库或更新 SensMatch 后重试。"}; }
            byte[] body=utf8.GetBytes(js.Serialize(result));
            r.StatusCode=200;
            r.Headers["Access-Control-Allow-Origin"]="null";
            r.Headers["Cache-Control"]="no-store";
            r.Headers["X-Content-Type-Options"]="nosniff";
            r.ContentType="application/json; charset=utf-8";
            r.ContentLength64=body.Length;
            r.OutputStream.Write(body,0,body.Length);
        }
        catch { /* Malformed or disconnected requests have no side effects. */ }
        finally { try { r.Close(); } catch { } }
    }
}
