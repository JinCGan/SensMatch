# 第一人称游戏的水平灵敏度与视野

适用于 PC 鼠标、常规未缩放视角，资料核对日期为 2026 年 12 月 14 日。数值取自公开设置说明和社区测量，尚未在本机游戏中实测。换算前请检查游戏是否启用了鼠标加速、单独的角色设置或自定义输入倍率。

| 游戏 | 水平系数 k | 菜单灵敏度参考范围 | 建议取值间隔 | 视野设置 | 16:9 实际水平视野 |
| --- | ---: | --- | ---: | --- | --- |
| CS2 | 0.022 | 0.10–8 | 0.01 | 固定，4:3 水平 90° | 106.26° |
| 无畏契约 | 0.07 | 0.01–10 | 0.001 | 固定，16:9 水平 103° | 103° |
| Apex 英雄 | 0.022 | 0.2–20 | 0.1，部分版本可手填 0.01 | 70–110，优先偶数 | 菜单 110 时约 123.27° |
| 守望先锋 / OW2 | 0.0066 | 0.01–100 | 0.01 | 16:9 水平 80–103 | 80°–103° |
| 彩虹六号 围攻 / Siege X | 0.005729578 | 1–100 | 1 | 垂直 60–90 | 垂直 90° 时约 121.28° |
| 使命召唤 战区、黑色行动 6 | 0.0066 | 0.01–99 | 0.01 | 16:9 水平 60–120 | 60°–120° |

系数 `k` 表示灵敏度为 1 时，鼠标每次计数使视角转过的度数。表内游戏可用 `每圈厘米数 = 360 × 2.54 / (DPI × k × 菜单灵敏度)` 复算。以 800 DPI 为例，CS2 的 1.25 是 41.56 cm/圈，无畏契约取 0.393 后是 41.55 cm/圈。两者水平视野仍有约 3.26° 的差异，视野较窄的一方会显得移动更快。[Benchchecked 的公式和四款游戏的系数](https://benchchecked.com/guides/convert-sensitivity-between-games/)与 [CSRated 的换算表](https://csrated.com/tools/sensitivity-converter/)可用于复核。

表中间隔供填写菜单时取整，实际可保存的精度以客户端为准。除 Apex 外，可调视野建议先按整数填写。宽高比按实际渲染游戏场景的区域计算，排除黑边。部分游戏会裁切或拉伸画面，非 16:9 时请用相同地点的截图对照。

三角洲行动的视野会影响系数，详见下文。绝地求生第一人称与第三人称共用常规灵敏度，详见[绝地求生的指数换算](TPS.md)。

## CS2

按默认 `m_yaw = 0.022` 和[菜单滑条范围](https://steamcommunity.com/sharedfiles/filedetails/?id=3046217806)计算。使用[开发者控制台](https://cs2.mgame.gg/guides/sensitivity-guide)可输入更细的数值，最低可达 0.0001。世界视角保持约 73.74° 的垂直视野，4:3 拉伸到宽屏时，游戏仍渲染 90° 水平视野。调节 `viewmodel_fov` 不会改变场景视野。[CS2 画幅与视角对照](https://fpstools.net/cs2/resolution)

## 无畏契约 VALORANT

使用常规鼠标灵敏度，按[三位小数](https://aimfinder.pro/guides/valorant-sensitivity-guide)取整。[社区换算器](https://www.mouse-sensitivity.com/n/valorant-to-apex-legends/)给出的下限为 0.01。采用[游戏总监说明的 16:9 水平 103°](https://www.esportstales.com/valorant/how-to-increase-fps-video-settings)，对应垂直视野约 70.53°。[Riot 建议使用 16:9](https://support.riotgames.com/ms-my/valorant/support-tools/supported-resolutions-in-valorant)。非标准拉伸方式的视角报告有差异，不能只凭显示器宽高比推断有效视野。

## Apex 英雄

填写[鼠标和键盘菜单的基础灵敏度及视频菜单中的视野](https://help.ea.com/zh/articles/apex-legends/best-settings-pc/)。[灵敏度范围](https://www.mouse-sensitivity.com/n/apex-legends/)和[两位小数输入](https://steamdb.com/en/tools/sens-converter/apex-legends)来自社区。部分版本重启后[菜单仅显示一位小数](https://www.mouse-sensitivity.com/updates/updates/apex-legends-r377/?tab=comments)，也有玩家报告[视野奇数会跳到偶数](https://forums.ea.com/discussions/apex-legends-technical-issues-en/fov-odd-number-bug/5205205)。以重新打开设置后的数值和实测转身距离为准。

按[社区换算公式](https://github.com/laborlaboratory-ops/apex-sens-calibrator/blob/main/docs/CALCULATION.md)估算，`4:3 水平角 ≈ 70 × [1 + (菜单值 − 70) × 0.01375]`。菜单 104 对应约 102.725°，菜单 110 对应约 108.5°，还须换算到实际画幅。[Keymap 的视野对照](https://keymap.io/fov-converter/)也采用 110 对应 108.5° 的口径。角色技能引起的视角变化另计。

## 守望先锋 Overwatch

检查是否有英雄专属设置，照抄界面数字，例如显示 5% 就填 5。按[社区汇总的精度、范围和系数](https://clip.dor.gg/en/blog/overwatch-2-sensitivity-range)及[第一人称视野范围](https://dotesports.com/overwatch/news/how-to-change-fov-overwatch-2)计算。关于超宽屏是裁切上下还是增加左右画面，社区资料与 [Keymap](https://keymap.io/fov-converter/) 的推算存在分歧，建议优先在 16:9 下对照。

## 彩虹六号 围攻 Siege X

填写水平灵敏度。按[育碧官方说明](https://www.ubisoft.com/en-us/game/rainbow-six/siege/news-updates/6kY6b5JByBY3P6vQWWinla/fov-and-input-sensitivity)，默认 `MouseSensitivityMultiplierUnit` 为 0.02，水平、垂直两个滑条可独立调整。默认倍率下的[水平系数](https://convertsens.com/r6)约为 0.005729578。若已修改倍率，实际系数随之同比例变化。[Siege X 设置资料](https://github.com/saphid/loadout/blob/main/docs/games/rainbow-six-siege.md)将菜单视野记作垂直角。

## 使命召唤 战区、黑色行动 6

取键鼠菜单的基础灵敏度。[灵敏度系数及适用版本](https://sensbridge.com/games/call-of-duty-sensitivity/)和[菜单精度](https://steamdb.com/en/tools/sens-converter/call-of-duty)均采用社区数据。[战区 2.0](https://www.mouse-sensitivity.com/n/call-of-duty-modern-warfare-iii-2023-modern-warfare-ii-2022-warzone-2-0/)和[黑色行动 6](https://www.mouse-sensitivity.com/n/call-of-duty-black-ops-6-to-the-finals/)菜单参考范围为 0.01–99。[视野](https://fovcalculatorpro.com/games/call-of-duty-fov/)按 16:9 水平角计算。其他版本及第三人称模式请单独核对。

## 三角洲行动 Delta Force

先确认水平灵敏度倍率为 1.00、默认视野为 90，再以基础鼠标灵敏度计算。[Steam Dashboard](https://steamdb.com/en/tools/sens-converter/delta-force)采用每单位 0.01° 和 0.01 的灵敏度间隔，[另一种社区口径](https://clip.dor.gg/zh-CN/blog/delta-force-sensitivity-range)使用 0.022°。以 800 DPI、基础灵敏度 3.00 为例，前者预测 38.10 cm/圈，后者为 17.32 cm/圈。用远处地标实测即可区分。[视野资料](https://github.com/LZJ-1212/DeltaAimTrainer/blob/main/docs/delta-force-research.md)采用 16:9 水平 60–120。

[SensConverterPro 的对照记录](https://sensconverterpro.com/mouse-sensitivity-converter/delta-force/)给出基础灵敏度 0.1–50、水平倍率 0.1–6、显示器距离系数（MDC）0–5 的参考范围。0.01 是视野 90、水平倍率 1 时的基准系数。调到视野 110 和 MDC 1.33 后，每次计数对应的转角约为原先的 1.28 倍，视野 120 和 MDC 0 则约为 1.73 倍。

应用以[屏幕距离的几何关系](参数依据.md)估算倍率 `atan(c × tan(F/2) × 9/16) / atan(c × 9/16)`，其中 `F` 为 16:9 水平视野，`c` 为游戏内 MDC。若 `c = 0`，取极限 `tan(F/2)`。代入上述两组设置约为 1.274 和 1.732。缺少官方公式及更多采样验证。若改变游戏视野或倍率，请按最终设置重新测量转身距离。
