<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/alien_head_dark.png">
    <img src="AWCC/macos/AlienHead.png" height="52" alt="">
  </picture>
</p>
<h1 align="center">Alienware Command Center for macOS</h1>
<p align="center">
  <a href="README.md">English</a> &nbsp;·&nbsp; <strong>简体中文</strong>
</p>
<p align="center">
  AWCC for Mac 是一款非官方的外星人鼠标配置工具，支持七款 Alienware 游戏鼠标。<br>
  调整 DPI、重新绑定按键、预览 AlienFX RGB 灯光，还能查看电量变化。
</p>
<p align="center">
  <a href="https://github.com/1904458866/Alienware-Command-Center-for-macOS/releases/download/v2.3.1/AWCC-2.3.1-universal.dmg"><img src="docs/download-zh.png" width="260" alt="下载 macOS 通用版 DMG"></a>
</p>
<p align="center">
  <a href="https://github.com/1904458866/Alienware-Command-Center-for-macOS/releases/latest"><img src="https://img.shields.io/github/v/release/1904458866/Alienware-Command-Center-for-macOS?color=087576" alt="最新版本"></a>
  <a href="https://github.com/1904458866/Alienware-Command-Center-for-macOS/releases"><img src="https://img.shields.io/github/downloads/1904458866/Alienware-Command-Center-for-macOS/total?color=087576" alt="发布附件累计下载次数"></a>
  <img src="https://img.shields.io/badge/macOS-11%2B-087576" alt="macOS 11 或更高版本">
  <img src="https://img.shields.io/badge/Mac-Intel%20%26%20Apple%20silicon-087576" alt="支持 Intel 和 Apple 芯片">
</p>
<p align="center">
  <a href="#设备支持">设备支持</a> &nbsp;·&nbsp; <a href="#下载与安装">安装说明与分架构下载</a> &nbsp;·&nbsp; <a href="#首次连接">首次连接</a> &nbsp;·&nbsp; <a href="#参与维护">参与维护</a>
</p>

![AW610M 主页，显示当前 DPI、回报率、电量与板载宏槽占用](docs/screenshots/home-zh.png)

主页按当前连接的鼠标显示型号、固件和板载设置。关闭窗口后，仍可在菜单栏查看 DPI 和电量。

如果觉得好用，欢迎在 GitHub 给项目点个 **Star**。你也可以[反馈实机体验](https://github.com/1904458866/Alienware-Command-Center-for-macOS/issues/new?template=device-report.md)或[提交改进](CONTRIBUTING.md#提交改进)，一起维护这个项目。

## 界面预览

| AlienFX 灯光 · AW620M | 按键绑定 · AW510M |
| :---: | :---: |
| [![使用色轮分别调整三个灯区](docs/screenshots/lighting-zh.png)](docs/screenshots/lighting-zh.png) | [![在鼠标俯视图上选择十个实体按键](docs/screenshots/bindings-zh.png)](docs/screenshots/bindings-zh.png) |
| **DPI 与回报率 · Pro Mouse** | **输入测试 · AW720M** |
| [![为五档 DPI 分别设置回报率](docs/screenshots/dpi-zh.png)](docs/screenshots/dpi-zh.png) | [![查看按键位置和鼠标输入统计](docs/screenshots/test-zh.png)](docs/screenshots/test-zh.png) |

- **灯光**　从俯视和侧视两个角度预览效果。可以单独调整灯区，也可以把同一项改动应用到所有灯区。
- **按键与宏**　在鼠标图上选中实体按键，绑定预定义功能、媒体控制或板载宏。
- **传感器**　设置 DPI 档位和回报率。支持的型号还可以调整抬升高度、校准鼠标表面。
- **鼠标测试**　一次记录标准五键、滚轮、移动轨迹和回报率。按 **Esc** 可提前结束。

## 设备支持

| 鼠标 | 配置连接方式 | DPI 档数 | 最高 DPI | 按键数 | 灯区 |
| --- | --- | ---: | ---: | ---: | --- |
| AW310M | 2.4 GHz | 3 | 12,000 | 6 | 灯条 |
| AW510M | USB | 5 | 16,000 | 10 | 整机单区 |
| AW610M | USB / 2.4 GHz | 5 | 16,000 | 7 | 徽标、灯条 |
| AW320M | USB | 5 | 19,000 | 6 | 徽标 |
| AW620M | USB / 2.4 GHz | 5 | 26,000 | 7 | 徽标、侧灯、滚轮 |
| AW720M | USB / 2.4 GHz | 5 | 26,000 | 8 | 徽标 |
| Alienware Pro Mouse | USB / 2.4 GHz | 5 | 26,000 | 6 | 无 |

AW720M 通过蓝牙连接时仅支持输入测试，调整板载设置请使用 USB 或接收器。Pro Mouse 提供 40 个宏槽，每档 DPI 可单独设置回报率，有线最高 8,000 Hz，无线最高 4,000 Hz。其余型号各有 10 个宏槽。

**实机验证范围**　已通过 AW610M 接收器只读核对固件、DPI、灯光、电量、按键映射和宏槽。新增六款依据 Dell 官方原包中的设备定义适配。灯光回读和长宏分页等功能仍需在对应硬件上验证。

## 下载与安装

下载 [macOS 通用版 DMG](https://github.com/1904458866/Alienware-Command-Center-for-macOS/releases/download/v2.3.1/AWCC-2.3.1-universal.dmg)，适用于 macOS 11 及以上版本，原生支持 Intel 和 Apple 芯片。打开 DMG，将 **Alienware Command Center** 拖入「应用程序」。升级前请先保存编辑并退出旧版。

[Apple 芯片版 ZIP](https://github.com/1904458866/Alienware-Command-Center-for-macOS/releases/download/v2.3.1/AWCC-2.3.1-arm64.zip) · [Intel 版 ZIP](https://github.com/1904458866/Alienware-Command-Center-for-macOS/releases/download/v2.3.1/AWCC-2.3.1-x86_64.zip) · [SHA-256 校验值](https://github.com/1904458866/Alienware-Command-Center-for-macOS/releases/download/v2.3.1/SHA256SUMS.txt) · [版本说明](https://github.com/1904458866/Alienware-Command-Center-for-macOS/releases/latest)

应用使用本地临时签名，未经 Apple 公证，macOS 可能会阻止首次打开。AWCC 通过 macOS 内置的 HID 接口连接鼠标，无需单独安装外星人鼠标驱动。登录时自动启动需要 macOS 13 或更高版本。

### 从源码构建

安装稳定版 Rust 和包含 Swift、macOS SDK 的 Xcode 命令行工具，然后在仓库根目录运行以下命令。

```sh
cd AWCC
./scripts/build-macos.sh
```

脚本会生成 `AWCC/dist/Alienware Command Center.app` 和适用于构建机架构的 ZIP 压缩包。

## 首次连接

1. 使用 USB 线连接鼠标，或插入原装 2.4 GHz 接收器并唤醒鼠标。连接多个型号时，可在设备栏切换。
2. 打开 **偏好设置 → 界面语言**，选择「跟随 macOS」「English」或「简体中文」。默认跟随系统，中文系统使用简体中文，其他系统使用英文。
3. 按页面分别编辑。连接、唤醒和刷新只读取设备，载入预设只更新编辑区。按 **⌘S** 保存当前页并回读核对。在灯光页，有改动时仅保存变更的灯区。无改动时，点击「同步灯光」可将所选灯区的设置重新写入鼠标。
4. 输入测试没有数据时，请检查 **系统设置 → 隐私与安全性 → 输入监控**。若设备被占用，请先退出其他鼠标控制工具。

预设和可选的 30 天电量记录按型号保存在这台 Mac 上。关闭窗口后应用继续运行，按 **⌘Q** 停止监测并退出。在「偏好设置」中开启「关闭窗口时隐藏程序坞图标」，即可在关闭窗口后只保留菜单栏入口。

## 参与维护

如果你手头有尚待验证的六款鼠标之一，欢迎[提交实机反馈](https://github.com/1904458866/Alienware-Command-Center-for-macOS/issues/new?template=device-report.md)，告诉我们型号、连接方式、macOS 版本和哪些功能可以正常使用。只读检查即可，无需改动鼠标的板载设置。

修复了问题、改进了翻译或适配了新设备？欢迎按[贡献指南](CONTRIBUTING.md#简体中文)向 `main` 提交 [Pull Request](https://github.com/1904458866/Alienware-Command-Center-for-macOS/compare)。我会审核并合并合适的改动，让大家都能用上这些改进。

## 二次开发与署名

由 **白云** 开发和维护。本项目独立于 Dell，非官方产品。

根据 [MIT 许可证](LICENSE)，**二次开发和分发时必须保留原作者署名** `Copyright (c) 2026 白云` 和许可声明。这适用于软件的所有副本或其实质性部分。项目打包脚本已将 `LICENSE` 放入应用包。

发布修改版时，也请在 README 或应用「关于」页面注明原项目。可以直接使用下面这行署名。

> 本项目基于白云开发的 [Alienware Command Center for macOS](https://github.com/1904458866/Alienware-Command-Center-for-macOS) 修改。

Inter 字体采用 [SIL Open Font License 1.1](AWCC/macos/assets/inter-OFL.txt)。Dell 和 Alienware 的图片、商标及衍生图形归各自权利人所有，不在代码许可范围内。详见[素材来源与核验记录](AWCC/macos/ASSETS.md)。
