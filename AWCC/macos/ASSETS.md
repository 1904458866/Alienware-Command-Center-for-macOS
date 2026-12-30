# AW610M 素材和核验记录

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

- `FX.Mouse/GregorDongle_0x4ec0/Assets` 下的 6 个透明 PNG 原样保存在 `assets`。俯视图为 2000 × 1514，侧视预览为 1324 × 1030，缩略图为 150 × 150。俯视与侧视图均按设备报告的配色切换。
- 程序坞图标与菜单栏图标来自同一份 Windows 图标。`CoreInstaller.msi` 内 `awcc.exe` 的 `.rsrc/ICON/1` 与 `alien_logo.ico` 的 PNG 数据逐字节一致。`AlienHead.png` 是该 256 × 256 图像，SHA-256 为 `c5388bd96bc51885379b1e323bcec9f919f3e8225cb2e707afd99e1a299635e7`。`AWCC.icns` 由它按 macOS 所需尺寸缩放生成，菜单栏按模板图标渲染。
- `GregorDongle_0x4ec0_ModelUserControl.xaml` 使用 722 × 562 画布。将 `layoutLEDs` 下的 Top 和 DashboardPreview 路径按几何边界映射到原画布，按徽标和灯条拆成两层。按键使用 `layoutKeys` 的 buttonMaskKey、maskKey 和 key 路径。对应文件为 `ui/mouse.svg`。这两种视角是平面图层，不支持任意旋转。
- `FX.UI/Views` 下的 MainFXEcoView、PresetEditorView、LightingEffectsView 和 ColorPickerControl 提供尺寸参考。`FX.UI/Assets/PredefinedColorPaletteData.json` 提供 12 个 RGB 颜色。图标、背景、主题和色轮轮廓取自 Core 的 AWCC.Resources，含 Common.xaml、Dark.xaml、Light.xaml、LightDarkThemeControls.xaml、AW_Head_Dark.svg 及 onboard_cover_six / seven。电池和 USB 图标来自设备 XAML。
- 原厂模型的灯光遮罩以整组提供。两个可点击的灯区、中文文字、HEX、屏幕取色、视角切换、设备信息、宏编辑和适配 Mac 窗宽的布局为本项目的实现。界面没有调用 AWCC 服务。

## 驱动核验

- 对照 `FX.Mouse.dll` 6.15.57.0 的 GetDefaultLodValues、SetModelSpecificDefaultValues 和 `GregorDongle_VID_0461_PID_4EC0.dll` 的 settingsEntryProcessorCallBack、SetLODLevel。AW610M 沿用四个毫米选项，驱动发送选中索引乘二。0、2、4、6 分别对应 0.50、1.00、1.50、2.00 mm。显示的是设置值，未对物理离地距离作测量。
- 同一组驱动使用 1 到 4 毫秒的报告周期，界面将其换算为名义频率。运动报告统计单独进行。未确认含义的电量、传感器和校准字节只显示原始值。
- 对照 AW610M 协议记录和本机只读应答核对了设备、按键、宏槽和灯区。写入与读回逻辑用模拟设备测试，不能据此保证所有固件都接受每个灯效、速度和宏页。

## 鼠标测试

AW610M 无线接收器的鼠标接口为 Usage Page 1、Usage 2，和控制接口共用 USB 位置。实机报告描述符确认没有报告 ID，输入报告长度为 11 字节。第 1 字节的低 5 位为按钮，第 2 至 5 字节为有符号小端 X/Y，第 6 字节为有符号滚轮。保留字段不参与统计。DPI 依据控制接口通知后回读的档位变化计算。

## 字体

Inter 18pt Light、Regular、Medium 从 Core 字体目录取得。Copyright (c) 2016 The Inter Project Authors，按 [SIL Open Font License 1.1](https://raw.githubusercontent.com/rsms/inter/master/LICENSE.txt) 使用。随附 `inter-OFL.txt`。汉字使用 macOS 的苹方。
