using System;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Security.Cryptography;
using System.Windows.Forms;

[assembly: AssemblyTitle("SensMatch")]
[assembly: AssemblyDescription("跨游戏鼠标灵敏度与视野换算")]
[assembly: AssemblyProduct("SensMatch")]

internal static class Launcher
{
    private const string Page = "SensMatch.html";

    // Keep the URL stable across updates so the browser can reuse local settings.
    internal static string Extract(string directory)
    {
        Directory.CreateDirectory(directory);
        string path = Path.Combine(directory, Page);
        string url = new Uri(path, UriKind.Absolute).AbsoluteUri;
        string temp = Path.Combine(directory, Guid.NewGuid().ToString("N") + ".tmp");
        using (Stream content = typeof(Launcher).Assembly.GetManifestResourceStream(Page))
        {
            if (content == null || content.Length == 0)
                throw new InvalidDataException("未找到内嵌页面，请重新构建程序。");

            if (File.Exists(path) && new FileInfo(path).Length == content.Length)
            {
                using (var hash = SHA256.Create())
                using (var existing = File.OpenRead(path))
                    if (hash.ComputeHash(existing).SequenceEqual(hash.ComputeHash(content)))
                        return url;
                content.Position = 0;
            }

            try
            {
                using (var output = new FileStream(temp, FileMode.CreateNew, FileAccess.Write))
                    content.CopyTo(output);
                if (File.Exists(path))
                    File.Replace(temp, path, null);
                else
                    File.Move(temp, path);
            }
            finally
            {
                if (File.Exists(temp)) File.Delete(temp);
            }
        }
        return url;
    }

    private static void Open(string url, LocalBridge bridge)
    {
        string[] browsers = {
            @"Microsoft\Edge\Application\msedge.exe",
            @"Google\Chrome\Application\chrome.exe"
        };
        string[] roots = {
            Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),
            Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData)
        };
        foreach (string browser in browsers)
        {
            foreach (string root in roots)
            {
                if (string.IsNullOrEmpty(root)) continue;
                string exe = Path.Combine(root, browser);
                if (!File.Exists(exe)) continue;
                try
                {
                    if (bridge != null) bridge.Sizing = new WindowFit();
                    Process.Start(new ProcessStartInfo(exe,
                        "--app=\"" + url + "\" --window-size=1200,812") { UseShellExecute = false });
                    return;
                }
                catch (Win32Exception) { /* Try the next browser, then the file association. */ }
            }
        }
        if (bridge != null) bridge.Sizing = null;
        Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
    }

    [STAThread]
    private static int Main()
    {
        try
        {
            string root = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            if (string.IsNullOrEmpty(root)) throw new IOException("找不到本地应用数据目录。");
            string url = Extract(Path.Combine(root, "SensMatch"));
            using (var bridge = LocalBridge.Start())
            {
                Open(bridge == null ? url : url + bridge.Fragment, bridge);
                if (bridge != null) bridge.Run();
            }
            return 0;
        }
        catch (Exception e)
        {
            MessageBox.Show("启动失败，可用浏览器直接打开 SensMatch.html。\n\n" + e.Message,
                "SensMatch", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }
}
