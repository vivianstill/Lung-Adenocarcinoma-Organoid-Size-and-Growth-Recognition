# 近圆形类器官的外径与环壁面积

[返回首页](../README.md) · [原理与分级](methods.md) · [七时点数据](rings.csv) · [实心圆基线](validation.md)

以同一外径、不同内部亮度做受控实验。圆环是几何测试图，不代表真实组织。实验只回答外径定义、空腔处理和背景变化会怎样影响读数。

## 一个直观的例子

设外半径为 `R`，腔半径为 `r`。外径是 `2R`，只计环壁的面积等效圆直径是 `2√(R² − r²)`。当 `r/R = 0.55`，环壁等效径约为外径的 83.5%。同一个外径可以对应不同的环壁面积。若研究目标是环壁本身，就应保留并明确报告环壁面积。

![合成圆环的四种实测结果](ring.svg)

图中使用均匀背景组的 D1、第 5 个圆。该圆外径 100 µm，腔径 55 µm。每像素 2 µm，理想圆落在像素网格上后存在离散化差异。两块蓝色区域由生成器的像素范围重建，分别核对 ImageJ 输出的 1348 和 1941 px²。绿色圆使用导出的圆心和半径。棕色多边形来自 StarDist 预测，等效径采用实际分配的 1447 个像素。

| 针对的问题 | ImageJ 常用做法 | 微序的设计与限制 |
|---|---|---|
| 闭合的明腔 | 先定义面积是否包含腔，检查 [Include Holes](https://imagej.net/ij/docs/menus/analyze.html) 对结果的影响 | 外缘拟合在预估半径附近找由暗到亮的变化，避免把亮腔面积直接从外径中扣掉 |
| 光照不均 | 校正背景或采用局部阈值。滚动球半径要与目标尺度相适应 | 局部对比副本辅助定位，原图逐方向寻找外缘。低对比、透明壁或无清晰梯度时会失效 |
| 偏离圆形、出芽或相接 | 手绘 ROI、配置分水岭并检查误拆 | 拟合圆会忽略局部形态。优先看分割多边形和手描，预先约定突起是否计入 |
| 多时点同体核对 | 可用 ROI Manager、宏和 [TrackMate](https://imagej.net/plugins/trackmate/) 组织流程 | 一次处理七张图，分别显示定位和轮廓证据。严格递增仅作筛选选项，波动轨迹应保留 |

## 测试设计

- `solid` 为实心暗圆。`lumen` 将中心半径 55% 的区域改成与背景相同的纹理。`gradient` 在后者上加从左到右 −55 到 +55 灰度级的线性照明梯度，裁剪到 8 位范围。三组圆心、半径和采样间距完全相同。
- 两个微序分支使用相同的默认七图设置，500 µm 裁图、2 µm/px、优先导出 10 条。分别运行，核对两法的追踪中心，按每帧拟合半径或分配像素数复算直径。
- ImageJ 1.54p 先用全图 Otsu 分割暗前景，再用 Analyze Particles，面积 ≥100 px²，圆度 0–1。比较不包含空腔、开启 Include Holes、以及先用 [Subtract Background](https://imagej.net/ij/developer/api/ij/ij/plugin/filter/BackgroundSubtracter.html) 再开启 Include Holes 三种设置。背景校正用 80 px 滚动球，浅背景，开启 3×3 预平滑，关闭滑动抛物面和角点修正。三种设置均未做分水岭。
- 评估时用已知圆心寻找最近的检测。位置间距须小于 6 px。梯度图中大块背景的质心有时恰好在某一圆心附近，因此在看到这一情况后加入仅供评估的尺寸检查，要求直径在标称值 0.5 到 2 倍以内。此规则用于拒绝明显错误匹配，不参与算法推理。微序的全部读数也落在此范围。每个预期位置每帧最多一条对应记录。
- 统计实心圆与明腔组时各方法均得到 70 条对应读数。梯度组中前两种 ImageJ 设置各返回 50 条检测，其中 28 条对应已知目标，22 条未匹配，另有 42 个目标时点缺失。校正背景并包含腔后，70 条全部匹配。仅对匹配记录计算绝对误差，空值不计成 0。
- 这几组图没有相邻粘连、遮挡、光晕或真实细胞纹理。没有比较所有 ImageJ/Fiji 插件，也没有统计人工操作耗时。不同方法对近球形真实类器官的适用性需要独立标注验证。

## 复现

先按[实心圆测试](validation.md)准备 Python、Node、Playwright、Edge、JDK 17 和 `ij.jar`。以下命令在仓库根目录用 PowerShell 7 运行。

```powershell
python build.py
foreach ($scene in @('lumen', 'gradient')) {
    $dir = "test-output/$scene"
    python examples/generate.py --scene $scene --output "$dir/png"
    node tests/smoke.cjs $dir "$dir/png"
    java '-Djava.awt.headless=true' -cp ij.jar tests/ImageJBaseline.java "$dir/png" > "$dir/imagej.csv"
    java '-Djava.awt.headless=true' -cp ij.jar tests/ImageJBaseline.java "$dir/png" --fill-holes > "$dir/filled.csv"
    java '-Djava.awt.headless=true' -cp ij.jar tests/ImageJBaseline.java "$dir/png" --subtract-background > "$dir/corrected.csv"
}
python tests/compare_shapes.py test-output
python tests/plot_ring.py test-output/lumen test-output/ring.svg
```

`test-output/rings.csv` 按场景、时点和圆编号列出标称直径与各方法匹配结果。原始检测及未匹配的大块背景仍可在各场景的 ImageJ CSV 中检查。
