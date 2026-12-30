# Alienware Command Center for macOS

由**白云**开发和维护的 Alienware AW610M 鼠标中文控制工具。支持 USB 有线连接和原装 2.4 GHz 无线接收器。应用直接与鼠标通信，无需安装 Windows 版 AWCC。这是第三方项目，非 Dell 官方产品。

## 功能

- 单独调整外星人徽标和灯条的颜色、亮度与灯效，保存和导入本机预设。
- 设置五档 DPI、回报率和抬升高度，编辑七个实体按键的绑定和十个板载宏槽。
- 测试按键、滚轮、移动轨迹和回报率，在菜单栏查看连接状态、电量和 DPI。

连接、刷新和唤醒时只读取设备。灯光、按键、宏和 DPI 分别保存并回读。操作步骤可在应用的「使用帮助」中查看。

## 从源码构建

最低部署目标为 macOS 11。登录启动需要 macOS 13 或更高版本。构建需要稳定版 Rust 和包含 Swift、macOS SDK 的 Xcode 命令行工具。

在仓库根目录运行以下命令。

```sh
cd AWCC
./scripts/build-macos.sh
```

脚本按本机架构构建，在 `AWCC/dist/` 生成 `Alienware Command Center.app` 和 ZIP 压缩包。应用使用本机临时签名，未经 Apple 公证。

## 许可与素材

程序代码采用 [MIT 许可证](LICENSE)。Inter 字体采用 [SIL Open Font License 1.1](AWCC/macos/assets/inter-OFL.txt)。Dell 和 Alienware 的图片、标识及衍生图形不在代码许可范围内，详见[素材来源与核验记录](AWCC/macos/ASSETS.md)。
