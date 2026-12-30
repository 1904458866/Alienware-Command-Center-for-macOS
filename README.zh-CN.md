<p align="center">
  <img src="AWCC/macos/AlienHead.png" width="68" alt="">
</p>
<h1 align="center">Alienware Command Center for macOS</h1>
<p align="center">
  <a href="README.md">English</a> &nbsp;·&nbsp; <strong>简体中文</strong>
</p>
<p align="center">
  在 Mac 上管理 Alienware 鼠标。调整 DPI、绑定按键、预览灯光，确认后再保存到鼠标。
</p>
<p align="center">
  <a href="#设备支持">设备支持</a> &nbsp;·&nbsp; <a href="#构建与安装">构建与安装</a> &nbsp;·&nbsp; <a href="#首次连接">首次连接</a>
</p>

![AW610M 主页，显示当前 DPI、回报率、电量与板载宏槽占用](docs/screenshots/home-zh.png)

主页按当前连接的鼠标显示型号、固件和板载设置。关闭窗口后，仍可在菜单栏查看 DPI 和电量。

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

## 构建与安装

需要 macOS 11 或更高版本、稳定版 Rust，以及包含 Swift 和 macOS SDK 的 Xcode 命令行工具。登录时自动启动需要 macOS 13 或更高版本。

在仓库根目录运行以下命令。

```sh
cd AWCC
./scripts/build-macos.sh
```

将 `AWCC/dist/Alienware Command Center.app` 移到「应用程序」并打开。脚本同时生成适用于构建机架构的 ZIP 压缩包。本机构建使用临时签名，未经 Apple 公证。

## 首次连接

1. 使用 USB 线连接鼠标，或插入原装 2.4 GHz 接收器并唤醒鼠标。连接多个型号时，可在设备栏切换。
2. 打开 **偏好设置 → 界面语言**，选择「跟随 macOS」「English」或「简体中文」。默认跟随系统，中文系统使用简体中文，其他系统使用英文。
3. 按页面分别编辑。连接、唤醒和刷新只读取设备，载入预设只更新编辑区。按 **⌘S** 保存当前页并回读核对。
4. 输入测试没有数据时，请检查 **系统设置 → 隐私与安全性 → 输入监控**。若设备被占用，请先退出其他鼠标控制工具。

预设和可选的 30 天电量记录按型号保存在这台 Mac 上。关闭窗口后应用继续运行，按 **⌘Q** 停止监测并退出。

## 项目与许可

由 **白云** 开发和维护。本项目独立于 Dell，非官方产品。

程序代码采用 [MIT 许可证](LICENSE)。Inter 字体采用 [SIL Open Font License 1.1](AWCC/macos/assets/inter-OFL.txt)。Dell 和 Alienware 的图片、商标及衍生图形归各自权利人所有，不在代码许可范围内。详见[素材来源与核验记录](AWCC/macos/ASSETS.md)。
