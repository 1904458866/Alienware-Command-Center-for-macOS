<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/alien_head_dark.png">
    <img src="AWCC/macos/AlienHead.png" height="52" alt="">
  </picture>
</p>
<h1 align="center">Alienware Command Center for macOS</h1>
<p align="center">
  <strong>English</strong> &nbsp;·&nbsp; <a href="README.zh-CN.md">简体中文</a>
</p>
<p align="center">
  AWCC for Mac is an unofficial app for seven Alienware gaming mice.<br>
  Set DPI, remap buttons, preview AlienFX RGB lighting and track battery life.
</p>
<p align="center">
  <a href="https://github.com/1904458866/Alienware-Command-Center-for-macOS/releases/download/v2.3.1/AWCC-2.3.1-universal.dmg"><img src="docs/download-en.png" width="260" alt="Download the universal DMG for macOS"></a>
</p>
<p align="center">
  <a href="https://github.com/1904458866/Alienware-Command-Center-for-macOS/releases/latest"><img src="https://img.shields.io/github/v/release/1904458866/Alienware-Command-Center-for-macOS?color=087576" alt="Latest release"></a>
  <a href="https://github.com/1904458866/Alienware-Command-Center-for-macOS/releases"><img src="https://img.shields.io/github/downloads/1904458866/Alienware-Command-Center-for-macOS/total?color=087576" alt="Total release asset downloads"></a>
  <img src="https://img.shields.io/badge/macOS-11%2B-087576" alt="macOS 11 or later">
  <img src="https://img.shields.io/badge/Mac-Intel%20%26%20Apple%20silicon-087576" alt="Intel and Apple silicon">
</p>
<p align="center">
  <a href="#device-support">Supported mice</a> &nbsp;·&nbsp; <a href="#download-and-install">Installation and ZIP files</a> &nbsp;·&nbsp; <a href="#first-connection">First connection</a> &nbsp;·&nbsp; <a href="#contribute">Contribute</a>
</p>

![AW610M dashboard with current DPI, polling rate, battery level and onboard macro usage](docs/screenshots/home-en.png)

The dashboard shows the connected mouse, its firmware and its onboard settings. The menu bar keeps the current DPI and battery level in reach when you close the window.

If AWCC works well for you, please give the project a **Star** on GitHub. You can also [share your test results](https://github.com/1904458866/Alienware-Command-Center-for-macOS/issues/new?template=device-report.md) or [send a pull request](CONTRIBUTING.md#send-a-change).

## Inside the app

| AlienFX lighting · AW620M | Button bindings · AW510M |
| :---: | :---: |
| [![Color wheel and three independent lighting zones](docs/screenshots/lighting-en.png)](docs/screenshots/lighting-en.png) | [![Ten physical buttons mapped on the mouse](docs/screenshots/bindings-en.png)](docs/screenshots/bindings-en.png) |
| **DPI and polling rate · Pro Mouse** | **Input tests · AW720M** |
| [![Five DPI stages with per-stage polling rates](docs/screenshots/dpi-en.png)](docs/screenshots/dpi-en.png) | [![Live button map and mouse input statistics](docs/screenshots/test-en.png)](docs/screenshots/test-en.png) |

- **Lighting** — Preview colors from two angles. Adjust zones independently or apply a change across all zones.
- **Buttons and macros** — Pick a physical button on the mouse image. Assign a function, media control or onboard macro.
- **Sensor** — Set DPI stages and polling rate. Adjust lift-off distance and calibrate the surface on supported models.
- **Mouse test** — Record the five standard buttons, scrolling, movement and polling rate in a single run. Press **Esc** to stop early.

## Device support

| Mouse | Configuration link | DPI stages | Max DPI | Buttons | Lighting |
| --- | --- | ---: | ---: | ---: | --- |
| AW310M | 2.4 GHz | 3 | 12,000 | 6 | Light strip |
| AW510M | USB | 5 | 16,000 | 10 | Single zone |
| AW610M | USB / 2.4 GHz | 5 | 16,000 | 7 | Logo, light strip |
| AW320M | USB | 5 | 19,000 | 6 | Logo |
| AW620M | USB / 2.4 GHz | 5 | 26,000 | 7 | Logo, side, wheel |
| AW720M | USB / 2.4 GHz | 5 | 26,000 | 8 | Logo |
| Alienware Pro Mouse | USB / 2.4 GHz | 5 | 26,000 | 6 | None |

The AW720M also supports input tests over Bluetooth. Use USB or its receiver to change settings. The Pro Mouse has 40 macro slots and a polling rate for each DPI stage, up to 8,000 Hz over USB or 4,000 Hz over 2.4 GHz. The other models have 10 macro slots each.

**Hardware verification.** Read-only checks on an AW610M receiver covered firmware, DPI, lighting, battery, button mappings and macro slots. The other six models use device definitions from the original Dell package. Hardware verification is pending, particularly for lighting readback and multi-page macros.

## Download and install

Download the [universal DMG](https://github.com/1904458866/Alienware-Command-Center-for-macOS/releases/download/v2.3.1/AWCC-2.3.1-universal.dmg) for macOS 11 or later. It runs natively on Intel and Apple silicon. Open the disk image and drag **Alienware Command Center** into **Applications**. If you're updating, save your edits and quit the previous version first.

[Apple silicon ZIP](https://github.com/1904458866/Alienware-Command-Center-for-macOS/releases/download/v2.3.1/AWCC-2.3.1-arm64.zip) · [Intel ZIP](https://github.com/1904458866/Alienware-Command-Center-for-macOS/releases/download/v2.3.1/AWCC-2.3.1-x86_64.zip) · [SHA-256 checksums](https://github.com/1904458866/Alienware-Command-Center-for-macOS/releases/download/v2.3.1/SHA256SUMS.txt) · [Release notes](https://github.com/1904458866/Alienware-Command-Center-for-macOS/releases/latest)

The app uses an ad hoc signature and has not been notarized by Apple. macOS may block the first launch. AWCC uses the built-in macOS HID interface, so you don't need a separate Alienware mouse driver. Opening at login requires macOS 13 or later.

### Build from source

Install stable Rust and the Xcode Command Line Tools with Swift and the macOS SDK. Run these commands from the repository root.

```sh
cd AWCC
./scripts/build-macos.sh
```

The script creates `AWCC/dist/Alienware Command Center.app` and a ZIP for the build Mac’s architecture.

## First connection

1. Connect your mouse by USB or plug in its original 2.4 GHz receiver and wake the mouse. If several models are connected, choose one in the device bar.
2. Open **Preferences → App language** to choose **Follow macOS**, **English** or **简体中文**. By default, Chinese systems use Simplified Chinese and all other systems use English.
3. Edit one section at a time. Connecting, waking and refreshing only read settings. Loading a preset updates the editor. **⌘S** saves the current section and reads it back for verification. On the Lighting tab, only edited zones are saved. With no edits, click **Sync lighting** to reapply the selected zones to the mouse.
4. If the input test gets no data, check **System Settings → Privacy & Security → Input Monitoring**. Quit other mouse utilities if they are using the device.

Presets and optional 30-day battery history stay on this Mac, grouped by model. Closing the window keeps the app running. **⌘Q** stops monitoring and quits. Enable **Hide Dock icon when the window closes** in Preferences to keep only the menu bar icon visible after closing the window.

## Contribute

Have one of the six models awaiting hardware verification? [Send a device report](https://github.com/1904458866/Alienware-Command-Center-for-macOS/issues/new?template=device-report.md) with your mouse model, connection type, macOS version and what worked. A read-only check is enough.

If you fix a bug, improve a translation or add device support, please send a [pull request](https://github.com/1904458866/Alienware-Command-Center-for-macOS/compare) to `main`. I review and merge contributions here so everyone can use the improvements. See the [contribution guide](CONTRIBUTING.md) to get started.

## Attribution and licensing

Created and maintained by **白云 (Baiyun)**. This project is independent of Dell.

The code is licensed under the [MIT License](LICENSE). **Keep the original credit** `Copyright (c) 2026 白云` and the permission notice in all copies or substantial portions of the software, including modified versions. The macOS build script includes `LICENSE` in the app bundle.

When publishing a modified version, please also credit the original project in your README or About screen.

> Based on [Alienware Command Center for macOS](https://github.com/1904458866/Alienware-Command-Center-for-macOS) by 白云 (Baiyun).

Inter is distributed under the [SIL Open Font License 1.1](AWCC/macos/assets/inter-OFL.txt). Dell and Alienware images, trademarks and derived artwork belong to their respective owners and are excluded from the code license. See [asset sources and verification notes](AWCC/macos/ASSETS.md).
