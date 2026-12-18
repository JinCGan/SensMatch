# 多平台游戏库与 Codex 参数查询

## Steam 接入方式

| 入口 | 适合的情况 | 联网与刷新 |
| --- | --- | --- |
| 本机安装 | 在同一台 Windows 电脑上玩，Steam 库分布在多块硬盘 | 首次点「扫描本机 Steam 库」，以后打开 EXE 自动离线刷新 |
| Steam 账号 | 想找尚未下载的游戏 | 首次同步需 17 位 SteamID64 和本人的 [Steam Web API Key](https://steamcommunity.com/dev/apikey) |
| 文件导入 | 没安装 Steam、使用独立 HTML，或只导入指定游戏 | 选择一个或多个 `steamapps/appmanifest_*.acf`，或带有游戏名和 AppID 的 GetOwnedGames JSON，本机解析 |

点顶部「游戏库 → Steam」，也可以从「选择目标游戏」进入。成功读取后会替换当前 Steam 列表，保留 Epic 与 EA 的游戏。应用保留已选游戏、手动增减的编号、校准和已存方案。账号与文件来源重新打开时只显示已选游戏，要找其他游戏需重新同步或导入。点「断开」可清除游戏库快照和手动筛选记录，停止自动刷新。已保存的校准与方案继续可用。断开游戏列表不会删除已记住的凭据。

### SteamID 查询向导及免填同步

1. 双击 `SensMatch.exe`，点「游戏库 → Steam → Steam 账号」。已登录 Steam 客户端时，点「读取本机 ID」。此操作只检查 Steam 客户端进程和注册表中的当前活跃编号，在本机换算出 17 位 SteamID64。使用前请核对账号。
2. 也可以展开「SteamID 查询向导」，从 [Steam 账户明细](https://store.steampowered.com/account/) 或 [个人资料](https://help.steampowered.com/zh-cn/faqs/view/2816-BE67-5B69-0FEC) 复制 17 位编号。粘贴 `steamcommunity.com/profiles/…` 时在本机提取编号，`steamcommunity.com/id/…` 网址需要先填写个人密钥，再点「解析自定义网址」或直接同步。程序仅将自定义名称和密钥发送至 Valve 的 [ResolveVanityURL](https://partner.steamgames.com/doc/webapi/ISteamUser#ResolveVanityURL) 接口。
3. 输入本人的 [Steam Web API Key](https://steamcommunity.com/dev/apikey)。默认勾选记住，点击「保存并同步账号游戏」。成功读取非空列表后，Windows 使用 [DPAPI 当前用户模式](https://learn.microsoft.com/en-us/dotnet/api/system.security.cryptography.protecteddata.protect?view=netframework-4.8.1) 加密一组 SteamID 和密钥，保存在 `%LOCALAPPDATA%\SensMatch\steam-account.dat`。程序不设置过期时间。下次点「同步已保存的账号」即可，页面只显示 ID 末四位，保存的密钥不回传网页。
4. 同一 Windows 用户可以复用已存账号。共用电脑请取消勾选，仅本次同步。「更换账号或密钥」在成功同步后才替换，密钥撤销、Windows 用户变更或加密文件损坏时需要重新添加。选择「忘记凭据 → 确认删除凭据」清除本机记录，保留列表及校准。需要撤销密钥时请到 Steam 的密钥页面操作。

## Epic 与 EA

- 选择「游戏库 → Epic Games」或「游戏库 → EA」，点击登录按钮，在 [Epic Games Launcher](https://www.epicgames.com/help/c-34254770/c-33726977/a24499279) 或 [EA app](https://help.ea.com/en/articles/platforms/how-to-use-ea-app/) 内完成登录。账号、验证码和登录状态由相应客户端管理。SensMatch 不接收密码或会话令牌，也不会从客户端读取登录文件。
- 返回本窗口会尝试扫描已安装的游戏。若客户端已经打开，点「扫描已安装游戏」。Epic 读取 `.item` 和 `LauncherInstalled.dat`，EA 检查安装注册表及常见目录的 `__Installer` 标记。安装记录可能跨账号共享，无法证明账号所有权。此版本未接入两平台的云端账号授权，官网入口仅用于登录。空列表不会清除之前的选择。
- 对未安装、位于自定义目录或未识别的游戏，展开「补充未安装或未识别的游戏」，粘贴名称，每行一款。手动添加的名称会保存在浏览器中，请勿粘贴登录信息。单文件 HTML 支持手动添加，本机客户端扫描需要 EXE。
- Steam、Epic 和 EA 独立保存游戏列表。按 Steam AppID、常用别名和规范化标题合并，忽略大小写、商标符号和部分版本后缀。同一款游戏只显示一份目标，列出所有来源，共享校准。PUBG 的 FPP 和 TPP 属于不同镜头模式，仍分别保留。不同语言及特殊版本可能漏配或误配，可通过手动增减和统一名称纠正。断开仅移除对应平台的列表。

## 识别和校准

- 先按 AppID 匹配内置预设，再根据 [FPS 标签 1663](https://steamdb.info/tag/1663/) 和 [第三人称射击标签 3814](https://steamdb.info/tag/3814/) 识别，另含少量离线提示。通用射击或第三人称标签不足以认定为 FPS / TPS。标签由社区提供，可能不完整。在列表中搜索名称或 AppID，手动勾选或排除。取消勾选只移除 Steam 关联，内置预设仍可用。
- 选中的游戏排在目标列表前面。一个 AppID 可能对应多个视角，如 PUBG。相同平台入口可能包含多个版本，使用使命召唤等预设时请核对具体游戏。内置预设保留随包图标，其他游戏在本次扫描或同步后优先显示 Steam 本机缓存的图标，缺图时显示加号。
- 没有已知换算模型的游戏标为「待校准」，不会参与批量计算。选择它，填入当前游戏灵敏度、DPI、旋转角度和实际鼠标行程。填入当前视野和基准，或按提示测量水平视野。菜单范围和步长的初始值限于通用估算，请按游戏中实际可选的档位调整。
- 「保存并应用」会将结果按 AppID 关联到自定义预设。之后也可作为参考游戏。删除自定义游戏前先切换到其他游戏，检查是否有保存的方案仍在使用它。游戏仍在库中时，删除校准会回到「待校准」。

## 用 Codex 查缺失的参数

需要已登录的 Codex CLI，测试使用 Windows 版 `codex.exe` 0.170。程序在本机 Codex 应用的常用安装位置和 PATH 中查找原生可执行文件。如果只有命令脚本，请安装含原生程序的版本。可在终端用 `codex login status` 确认登录状态，或用 `codex login` 登录。参见 [Codex CLI 命令](https://developers.openai.com/codex/cli/reference/) 和 [非交互使用说明](https://developers.openai.com/codex/noninteractive/)。

1. 点目标游戏中的「待校准」，或在「实测校准」中输入游戏名。Steam 项始终以原始游戏名与 AppID 检索。重命名保存时可加上自己的镜头模式。
2. 点「Codex 联网查询」。每次只查一款游戏，可能消耗 Codex 账号额度，等待上限约 150 秒。可取消，或继续填写测量结果。SensMatch 只把游戏名和可用的 AppID 附在固定检索说明中，不传 Steam 密钥、账号、库清单、DPI、个人方案或测量值。不要把私人信息填进要查询的游戏名。模型提供方和搜索服务会处理检索请求。
3. 查看来源和注意事项。偏航系数表示菜单数值为 1 时，每个鼠标计数对应的水平旋转角度。核对平台、游戏版本、普通镜头、倍率和视野基准。默认视野可能与当前设置不同。Codex 可能误解来源，链接可用性与参数正确性都需自行核对。
4. 点「核对后填入未修改的参数」。有测量行程时优先用实测值，已编辑字段保留。缺少可靠范围或步长时不会自动开启视野匹配。可以在「菜单范围与步长」内自行启用。没有来源的组、未知视野基准和超范围值不会用于相应计算。非线性或冲突的结果不提供一键填入。
5. 按当前菜单值复核并保存。在目标卡片的参数说明中可以回看采用过的参考链接。线性模型仅适合转速与灵敏度成正比、偏航系数不随 FOV 改变的模式。遇到指数曲线、动态镜头或加速度，应使用已有专用预设或继续在游戏中逐档验证。

## 数据与故障排查

- EXE 复用原离线页面地址。桌面功能只监听随机的 `127.0.0.1` 端口，每个窗口使用独立会话密钥。关窗后约数秒退出，异常断开时有空闲超时。若本机功能不可用，请重新双击 EXE 并检查浏览器是否允许访问本机网络。无需开放外部端口。
- 本机扫描使用 Windows Steam 安装路径、`libraryfolders.vdf`、安装清单、`appinfo.vdf` 和客户端图标缓存，不读取登录文件或修改游戏。Steam 缓存格式变更、卸载或缺失、移动磁盘断开均可能影响识别。先确认相应目录可用，再重扫。缓存解析参考 [SteamAppInfo](https://github.com/xPaw/SteamAppInfo)。
- 账号同步调用 Valve 的 [GetOwnedGames](https://partner.steamgames.com/doc/webapi/IPlayerService#GetOwnedGames)，密钥仅以 [HTTPS 请求头](https://partner.steamgames.com/doc/webapi_overview/auth) 发给 Steam，勾选记住时仅在本机加密保存。不要输入 Steam 登录密码或把密钥贴到聊天里。返回范围依账号权限与可见性而定。如无数据，请核对 SteamID、API Key 所属账号及可见性，或使用本机扫描。
- 账号同步会分批向 Steam 查询缺少标签的游戏编号。本机扫描和文件导入仅在点击「查询缺失标签」时发起同类请求。每批最多 40 个，每轮最多 1,200 个，可停止或继续。商店标签接口可能变更、限流或遗漏下架游戏；无结果时手动勾选即可。
- Codex 通过独立临时目录、只读沙箱、禁用命令执行与结构化输出运行。程序需要检测到已完成的网页搜索事件，核对游戏名与 AppID，再按组筛选参数。退出后清理临时查询文件。缺少 CLI、登录失效、断网或检索不到资料时，仍可全程离线校准。

## 开发验证

构建页面后，在项目根目录运行以下命令。普通测试使用合成样例。浏览器测试使用独立配置，依赖 Playwright 和 Edge。

```powershell
node --test tests/*.test.js
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tests\native.ps1
python tests/steam_flow.py
```

给 `native.ps1` 添加 `-Local` 读取本机库统计，`-Store` 查询固定公开 AppID 的 Steam 标签，`-Codex` 用固定游戏进行一次真实联网检索。`python tests/steam_flow.py --local` 另测本机扫描、活跃编号检测、临时加密存储、会话校验、刷新和关窗退出，需要先生成 `dist/checks.exe`。模拟的账号响应和 Codex 返回值用于界面测试，不代表个人账号联网验证。
