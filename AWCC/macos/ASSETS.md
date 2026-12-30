# Alienware 鼠标素材和核验记录

本应用独立于 Dell，代码遵循 MIT 许可。下列 Dell 和 Alienware 素材、标识及其衍生图形的权利归各自权利人所有，不包含在 MIT 许可内。

## 官方版本

2026 年 12 月 29 日从 [Dell 驱动目录](https://downloads.dell.com/catalog/CatalogIndexPC.cab) 的 [Alienware 机型清单](https://downloads.dell.com/FOLDER15382310M/1/Alienware_Notebook_0DFC.cab) 核对了 [6H8TN](https://www.dell.com/support/home/en-us/drivers/driversdetails?driverid=6h8tn)，完整安装包版本为 6.15.59.0。按包内的组件清单获取 R6.15.Y 的 MSI。外设组件和 FX 组件各自的版本为 6.15.57.0。仅解包和静态读取，未运行 Windows 安装程序。

| 文件 | SHA-256 |
| --- | --- |
| [完整包](https://downloads.dell.com/FOLDER15320635M/1/Alienware-Command-Center-6-x-Full-Installer-for_6H8TN_WIN64_6.15.59.0_A00.EXE) | `ebe2d9840977ea4d833805e2c44250ef638775d379a09c2564c025f19d33e768` |
| [AWIOSmartInstaller.msi](https://dellupdater.dell.com/non_du/alienware/AWCC6/R6.15.Y/Packages/AWIOSmartInstaller.msi) | `202a185d123bebb19958279b6ede710a59f5aa1b224443cb4acffe0cf207ba51` |
| [FXCoreInstaller.msi](https://dellupdater.dell.com/non_du/alienware/AWCC6/R6.15.Y/Packages/FXCoreInstaller.msi) | `7b3e1b7b927869284fa56fee499c192a8a44f61c5b9b67358145619d9ae949ee` |
| [CoreInstaller.msi](https://dellupdater.dell.com/non_du/alienware/AWCC6/R6.15.Y/Packages/CoreInstaller.msi) | `fbd652f666f9e3fd64fcce1c4d66b65881d4c8a1cae7fa96802c0e069d233738` |

Windows 安装包中，`CoreInstaller.msi` 的 Shortcut 表将开始菜单项命名为 `Alienware Command Center`，目标为 `[INSTALLDIR]AWCC\AWCC.exe`。可执行文件的 ProductName 与快捷方式同名，FileDescription 为 `AWCC`。macOS 使用相同的显示名和可执行文件简称，保留本地应用标识和版本号。

## 图形和界面

以下目录均位于 `AWIOSmartInstaller.msi` 解包后的 `FX.Mouse`。表内 VID 和 PID 使用十六进制。键位数量按实体按键标注，灯区数量按可单独控制的区域计算。

| 型号 | 原包目录 | VID | USB / 接收器 PID | 按键 | 灯区 | 项目文件 |
| --- | --- | --- | --- | ---: | ---: | --- |
| AW310M | `Tyrion_0x4E9F` | 0461 | — / 4E9F | 6 | 1 | `aw310m.svg` |
| AW510M | `Snow_0x4E9E` | 0461 | 4E9E / — | 10 | 1 | `aw510m.svg` |
| AW610M | `GregorDongle_0x4ec0` | 0461 | 4E9D / 4EC0 | 7 | 2 | `mouse.svg` |
| AW320M | `AW320M_0x302A` | 413C | 302A / — | 6 | 1 | `aw320m.svg` |
| AW620M | `AW620M_0x302D` | 413C | 302E / 302D | 7 | 3 | `aw620m.svg` |
| AW720M | `AW720M_0x3029` | 413C | 3028 / 3029 | 8 | 1 | `aw720m.svg` |
| Alienware Pro Mouse | `ProMouseDongle_0x2120` | 413C | 211F / 2120 | 6 | 0 | `pro.svg` |

- `macos/assets` 中的 31 张设备 PNG 与上述目录 `Assets` 内的原图逐字节一致。AW610M、AW620M、AW720M 和 Pro 根据配色字段显示深灰或白色。原包 Pro 的缩略图与 AW620M 重复，应用直接缩放 Pro 的俯视原图。
- `macos/ui` 中各型号的 SVG 来自对应 `ModelUserControl.xaml` 的俯视图、侧视图、灯效遮罩和按键路径。路径按原画布的位置和尺寸转换，保留实体按钮编号。AW620M 单独控制徽标、侧灯和滚轮，AW610M 单独控制徽标和灯条。两种视角均为平面图层。
- 程序坞图标与菜单栏图标来自同一份 Windows 图标。`CoreInstaller.msi` 内 `awcc.exe` 的 `.rsrc/ICON/1` 与 `alien_logo.ico` 的 PNG 数据逐字节一致。`AlienHead.png` 是该 256 × 256 图像，SHA-256 为 `c5388bd96bc51885379b1e323bcec9f919f3e8225cb2e707afd99e1a299635e7`。`AWCC.icns` 由它按 macOS 所需尺寸缩放生成，菜单栏按模板图标渲染。
- `FX.UI/Views` 下的 MainFXEcoView、PresetEditorView、LightingEffectsView 和 ColorPickerControl 提供尺寸参考。`FX.UI/Assets/PredefinedColorPaletteData.json` 提供 12 个 RGB 颜色。图标、背景、主题和色轮轮廓取自 Core 的 AWCC.Resources，含 Common.xaml、Dark.xaml、Light.xaml、LightDarkThemeControls.xaml、AW_Head_Dark.svg 及 onboard_cover_six / seven。电池和 USB 图标来自设备 XAML。
- 可点击灯区、中英文文案、HEX、屏幕取色、视角切换、设备信息、宏编辑和适配 Mac 窗宽的布局为本项目的实现。界面没有调用 AWCC 服务。

## 驱动核验

- 对照 `FX.Mouse.dll` 6.15.57.0 的 GetDefaultLodValues、SetModelSpecificDefaultValues 和 `GregorDongle_VID_0461_PID_4EC0.dll` 的 settingsEntryProcessorCallBack、SetLODLevel。AW610M 沿用四个毫米选项，驱动发送选中索引乘二。0、2、4、6 分别对应 0.50、1.00、1.50、2.00 mm。显示的是设置值，未对物理离地距离作测量。
- 对照各型号通信插件、`Alienware_Peripherals_Metadata.dll` 和 `FX.Mouse.dll` 核对设备标识、按键、灯效、DPI 档位、回报率和宏容量。AW310M 使用三档，保留另外两个原始字节。AW620M、AW720M 和 Pro 的 DPI 使用小端双字节，单位为 100 DPI。
- Pro 通过 `C0 73` 读取每档回报率，`40 06` 同时写入 DPI 和回报率。USB 最高 8000 Hz，接收器最高 4000 Hz。其他型号按 1 至 4 毫秒的报告周期显示名义频率。实测回报率单独统计。
- USB 和接收器使用厂商定义的 HID 用途页 `FF00`、用途 `0001`。AW720M 蓝牙 PID 为 `8206`，只接入标准鼠标输入测试，禁用板载读写和电量查询。
- AW610M 接收器已实机只读核对设备信息、电量、按键、宏槽和灯光。其余六款基于原包静态分析与模拟测试，尚未在相应硬件上验证。新型号的灯光回读沿用每条 12 字节的记录布局，长宏续页和固件对特定灯效的接受情况仍需实测。读取不完整的宏槽禁止覆盖。

## 鼠标测试

按当前连接的 VID、PID 和可用的 USB 位置匹配标准鼠标接口（用途页 1、用途 2）。通过 IOHID 读取标准五键、X、Y 和滚轮元素，按输入时间戳组合，避免假定所有型号均沿用 AW610M 的 11 字节布局。DPI 只统计控制接口确认的实际档位变化。

## 字体

Inter 18pt Light、Regular、Medium 从 Core 字体目录取得。Copyright (c) 2016 The Inter Project Authors，按 [SIL Open Font License 1.1](https://raw.githubusercontent.com/rsms/inter/master/LICENSE.txt) 使用。随附 `inter-OFL.txt`。汉字使用 macOS 的苹方。
