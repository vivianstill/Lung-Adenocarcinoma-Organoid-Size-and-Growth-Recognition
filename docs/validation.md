# 合成圆对照与复现

[首页](../README.md) · [逐对象数据](synthetic.csv) · [测量定义](methods.md)

## 读图

![三种方法相对连续圆标称直径的误差](errors.svg)

每个点表示一个对象在一个时点的读数，纵坐标为实测直径减去标称直径。负值表示偏小。部分点重合。单位均为 µm。

| 方法 | 成功匹配的对象时点数 | 平均绝对误差 | 平均有符号误差 | 最大绝对误差 |
|---|---:|---:|---:|---:|
| ImageJ 1.54p · Otsu + Analyze Particles | 70/70 | 0.363 | −0.197 | 0.823 |
| 微序 · 独立外缘 | 70/70 | 0.543 | −0.539 | 1.477 |
| 微序 · StarDist | 70/70 | 4.552 | −4.552 | 9.324 |

[生成器](../examples/generate.py)绘制 10 个带纹理的暗圆，背景较亮。图像为 480 × 420 px，2 µm/px。令 `d = 0…6`，每个圆平移 `(d, −floor(d/2))` 像素，半径增加 `0.5d` 像素。参考值为栅格化前的连续圆直径 `4(r₀ + 0.5d)` µm。按已知圆心匹配每帧的检测，最大允许中心距离小于 6 px，并检查每个圆每帧只有一条对应记录。

前景与背景的灰度范围没有交集，阈值分割在这里有明显优势。ImageJ 恢复了每个离散圆的像素面积，连续半径与像素面积换算之间仍有栅格化差异。StarDist 对这组人造纹理的读数整体偏小。合成图未涵盖真实类器官、出芽、遮挡、焦面变化、低对比或目标融合，不能据此排列真实实验中的准确率。70 次观测对应 10 个圆。ImageJ 这一步只测量逐帧尺寸，没有运行追踪算法。

## 复现

在仓库根目录执行命令。构建和导出复算只用 Python 标准库。示例 PNG 已随源码提供，可以运行 `python examples/generate.py` 重新生成。

```sh
python build.py
npm install --no-save --no-package-lock playwright@1.62.1
node tests/smoke.cjs test-output
python tests/check_exports.py test-output
```

浏览器测试默认调用本机 Edge。可设置 `WEIXU_BROWSER` 为 Chrome 或 Edge 可执行文件的完整路径。测试使用隔离的离线浏览器上下文，写入 `outer.zip`、`star.zip` 和 `preview.png`。运行后两个 ZIP 各约 17 MB，请预留磁盘空间。

**ImageJ 对照**需要 JDK 17 和 [ImageJ 1.54p 的 ij.jar](https://repo.maven.apache.org/maven2/net/imagej/ij/1.54p/ij-1.54p.jar)。将 jar 存为仓库根目录的 `ij.jar`，SHA-256 为 `2e1a09961dfb41cee66ddc821b2577a41a072566ce45a49bae69267099741e20`。以下重定向适用于 PowerShell 7 或 Bash。

```sh
java "-Djava.awt.headless=true" -cp ij.jar tests/ImageJBaseline.java examples > test-output/imagej.csv
python tests/check_exports.py test-output --imagej test-output/imagej.csv
python tests/plot_errors.py test-output/comparison.csv test-output/errors.svg
java "-Djava.awt.headless=true" -cp ij.jar tests/ImageJBaseline.java examples --fill-holes > test-output/filled.csv
python tests/check_exports.py test-output --imagej test-output/filled.csv
java "-Djava.awt.headless=true" -cp ij.jar tests/ImageJBaseline.java examples --subtract-background > test-output/corrected.csv
python tests/check_exports.py test-output --imagej test-output/corrected.csv
```

[Java 代码](../tests/ImageJBaseline.java)逐帧调用 ImageJ 全局 Otsu，选择暗前景。随后使用 [Analyze Particles](https://imagej.net/ij/docs/menus/analyze.html)，最小面积 100 px²，圆度 0–1，未做分水岭、填孔或边缘排除。按测得的面积计算等效圆直径。其他阈值、[分水岭设置](https://imagej.net/ij/docs/menus/process.html)或手描流程可能改变结果。

实心圆在上述三种 ImageJ 设置下得到的质心和面积相同。[明腔与照明不均的测试](rings.md)进一步说明这些选项在其他场景中的影响。

## 这次核验覆盖了什么

在 Windows 上用 Node 24.24.0、Playwright 1.62.1、Edge 149.0.4022.80 和 Chrome 159.0.8154.108 运行顶部七图模块。两种浏览器均通过以下检查。

- 拦截张数不足、不同文件名的重复内容、缺标定、物理宽高不符和逆序时间。反向选择文件后核对自动排序。
- 断网运行两种算法，检查控制台、页面异常和网络请求。分别得到 10 条可导出轨迹。没有捕获 HTTP、HTTPS 或 WebSocket 请求。
- 检查两个 ZIP 的 CRC，核对全轨迹与入选记录、输入文件指纹、轮廓数据、裁图和曲线数量。按半径和像素数复算直径，核对相对值、相邻变化和 24 小时换算。D4 至 D5 特意设为 48 小时，其余相邻间隔为 24 小时。
- 两浏览器的两组直径及轮廓 JSON 一致。外缘结果有一项 24 小时折算值在浮点末位不同，差值小于 10⁻¹² 个百分点。压缩文件本身的字节不要求一致。

本次未对下方拼接、整套 TIFF 与 PPTX 导入、人工修订和所有导出组合做完整回归。外部模型参数的校验见[第三方说明](../THIRD_PARTY.md)。
