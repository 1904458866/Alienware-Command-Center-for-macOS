# Contributing to AWCC for Mac

English · [简体中文](#简体中文)

## Share a device report

Connect your mouse, open the app and check the model, firmware and DPI on the dashboard. You can do this without saving anything to the mouse. [Tell us what worked](https://github.com/1904458866/Alienware-Command-Center-for-macOS/issues/new?template=device-report.md), even if everything looks right. Reports in English or Chinese are welcome.

For other bugs or suggestions, [check existing issues](https://github.com/1904458866/Alienware-Command-Center-for-macOS/issues) and add your findings to a matching report if there is one.

## Send a change

1. [Fork the repository](https://github.com/1904458866/Alienware-Command-Center-for-macOS/fork) and create a branch from `main` for your change.
2. For code changes, [build the app](README.md#build-from-source) and run `cargo test --locked` from `AWCC/`. For interface changes, check both English and Simplified Chinese. For documentation, preview the changed pages and check their links.
3. Push your branch to your fork and [open a pull request](https://github.com/1904458866/Alienware-Command-Center-for-macOS/compare) against this project's `main`. Describe the change, how you checked it and anything you couldn't test. Include a screenshot for a visual change.

白云 (Baiyun) reviews pull requests and merges accepted changes. If you also distribute a modified build, see [Attribution and licensing](README.md#attribution-and-licensing).

## 简体中文

### 分享实机体验

连接鼠标，打开应用，核对主页上的型号、固件和 DPI。无需把设置写入鼠标。即使一切正常，也欢迎[提交实机反馈](https://github.com/1904458866/Alienware-Command-Center-for-macOS/issues/new?template=device-report.md)。中英文都可以。

其他问题或建议可以先[查看现有 Issue](https://github.com/1904458866/Alienware-Command-Center-for-macOS/issues)。如果已经有人反馈过，直接在原帖补充即可。

### 提交改进

1. [Fork 本仓库](https://github.com/1904458866/Alienware-Command-Center-for-macOS/fork)，从 `main` 新建分支，集中处理一项改动。
2. 修改代码后，按[源码构建说明](README.zh-CN.md#从源码构建)打包，并在 `AWCC/` 目录运行 `cargo test --locked`。改动界面时，请检查中英文显示。只改文档时，预览页面并检查相关链接即可。
3. 将分支推送到自己的 Fork，再向本仓库的 `main` [提交 Pull Request](https://github.com/1904458866/Alienware-Command-Center-for-macOS/compare)。说明改了什么、如何验证、哪些情况尚未测试。涉及界面变化时，请附截图。

白云会审核 PR 并合并通过的改动。自行发布修改版时，请保留[原作者署名和许可声明](README.zh-CN.md#二次开发与署名)。
