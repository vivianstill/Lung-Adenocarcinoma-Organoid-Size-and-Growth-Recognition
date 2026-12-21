# Contributing to Weixu

欢迎用中文或英文提交问题和改进。请先用 [七张合成图](examples/) 复现问题，并注明浏览器版本、软件版本、测量方式、标定、预期结果和实际现象。涉及目标识别时请分别说明定位、轮廓或筛选哪一步出现偏差。

请勿在公开 issue、提交、截图或日志中附上未获准公开的实验图、样本标识、采集时间、文件路径或导出包。导出的 ZIP 会含输入文件名、校验值、坐标、原图局部像素及填写的拍摄时间。

1. Build with `python build.py`. Keep generated distributions and local exports outside version control.
2. Run the [offline browser test and export checks](docs/validation.md). Report the commands, environment and any checks you could not run.
3. Explain changes to measurement definitions and distinguish them from display-only changes. Include a small synthetic regression case. Document model provenance and licensing if adding any external assets.

Please use the repository's private security reporting channel if available for sensitive issues. Avoid posting private datasets or unpublished vulnerabilities in public threads.
