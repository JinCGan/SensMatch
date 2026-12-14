# 第三人称游戏的水平灵敏度与视野

适用于 PC 鼠标、普通移动视角，资料核对日期为 2026 年 12 月 14 日。以下系数来自社区资料，尚未在本机游戏中实测。每个例子都使用 800 DPI。第三人称相机会随人物旋转而移动，附近物体的屏幕位移还取决于相机位置和物体距离。建议用远处固定地标验证转身距离。

| 游戏与模式 | 输入项 | 16:9 水平视野 | 算例 | 每圈鼠标距离 |
| --- | --- | --- | --- | --- |
| 堡垒之夜 BR | X 轴灵敏度，按百分数填写 | 常态估计 80° | 5.0% | 41.15 cm |
| 绝地求生 TPP | 常规灵敏度 | 80° | 40 | 40.76 cm |
| 绝地求生 FPP | 常规灵敏度 | 可设 80° 至 103° | 50，视野 90° | 22.86 cm |
| 漫威争锋 | 鼠标水平灵敏度 | 常态约 90°，不确定 | 2.00 | 32.66 cm |

下文用 `s` 表示游戏菜单中的灵敏度，`a` 表示每次鼠标计数对应的水平角度。按 `每圈厘米数 = 360 × 2.54 / (DPI × a)` 复算。加速、独立视角倍率、特定角色设置和动态相机都会影响结果。

## 堡垒之夜 Fortnite Battle Royale

在“鼠标和键盘”中看 X 轴灵敏度。若菜单是 5.0%，输入 5.0。用 `a ≈ 0.005555 × s` 估计，菜单按 0.1 个百分点取整。[Steam Dashboard 的换算表](https://steamdb.com/tools/sens-converter/fortnite)与 [KovaaK 社区解释](https://www.reddit.com/r/FPSAimTrainer/comments/dckt8u/)的量纲一致。部分资料对[下限的标注](https://fortnitenerds.com/tools/edpi-sensitivity-calculator/)与[玩家实测反馈](https://www.reddit.com/r/FortNiteBR/comments/1aggwd7/)存在分歧，建议按 1.0% 至 100.0% 保守取值，并以当前菜单为准。

[Epic 的开发说明](https://www.fortnite.com/news/fortnite-competitive-development-update?lang=en-US)记录过默认 80°，[宽高比资料](https://alphares.org/what-is-stretched-resolution-fortnite/)将它解释为 16:9 基准的水平角。当前[官方支持页面](https://www.epicgames.com/help/c-34254770/c-Trending_0/a17762816)列出了视野最小值和最大值两个设置，并说明排位和竞技模式不支持 21:9。这里的 80° 仅供普通视角估算，请保留原有动态视野设置。切换模式或冲刺时，屏幕位移可能不同。

## 绝地求生 PUBG: BATTLEGROUNDS

常规灵敏度按 1 至 100 的整数处理。第三人称用 `F = 80`，第一人称用相机 FOV 菜单值 `F`，通常默认 90°，按 1° 为一档估算。如果两种视角共用常规灵敏度，切换前请记下各自的建议值。[Steam Dashboard](https://steamdb.com/tools/sens-converter/pubg)列出常规灵敏度范围和第三人称视野，[PCGamingWiki](https://www.pcgamingwiki.com/wiki/PUBG)和 [ProSettings](https://prosettings.net/guides/pubg-options/)给出了第一人称视野范围与默认值。[Mouse Sensitivity 社区测量](https://www.mouse-sensitivity.com/updates/updates/pubg-battlegrounds-playerunknowns-battlegrounds-r222/page/34/)采用水平 16:9 作为视野基准。

常规灵敏度每增加 50，角速度约变为原来的十倍。结合 [FPSTools 的指数模型](https://fpstools.net/games/pubg/guides/sensitivity-model)与[实测参考点](https://www.mouse-sensitivity.com/updates/updates/pubg-battlegrounds-playerunknowns-battlegrounds-r222/page/21/)（90°、灵敏度 50 时一圈为 7200 次计数），可得下列估计。

- 正算用 `a ≈ (F / 18000) × 10^(s / 50)`。
- 反算用 `s ≈ 50 × log10(18000 × a / F)`。

视野变更后须重新换算。[另一种社区拟合](https://github.com/Lokx-x/pubg-sensitivity-calculator/blob/main/PUBG_Sensitivity_Calculator_Manual_EN_v1_0.md)使用不同的视野与宽高比修正。非 16:9 时尤其建议实测。若只需修正转身距离，保持 DPI、视野和分辨率不变，量出当前一圈的厘米数，以 `原灵敏度 + 50 × log10(实测距离 / 目标距离)` 估计下一档，并复测。线性比例校准不适用于这里的指数滑杆。

## 漫威争锋 Marvel Rivals

可参考 [PCGamingWiki 的输入范围](https://www.pcgamingwiki.com/wiki/Marvel_Rivals)和 [SensBridge 的测量汇总](https://sensbridge.com/games/marvel-rivals-sensitivity/)，将鼠标水平灵敏度设为 0.01 至 40.00，按 0.01 一档处理，用 `a ≈ 0.0175 × s` 估计。[社区资料](https://clip.dor.gg/zh-CN/blog/marvel-rivals-sensitivity-range)采用水平 90° 作近似。[开发者说明](https://www.marvelrivals.com/news/official/20240430/40185_1152922.html)提及针对角色调整相机和视野，未给出统一的精确角度。建议优先参考转身距离，同一角色下复测。
