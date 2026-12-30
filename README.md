<p align="center">
  <img src="AWCC/macos/AlienHead.png" width="68" alt="">
</p>
<h1 align="center">Alienware Command Center for macOS</h1>
<p align="center">
  <strong>English</strong> &nbsp;·&nbsp; <a href="README.zh-CN.md">简体中文</a>
</p>
<p align="center">
  Configure Alienware mice on your Mac. Tune DPI, assign buttons and preview lighting before saving to the mouse.
</p>
<p align="center">
  <a href="#device-support">Device support</a> &nbsp;·&nbsp; <a href="#build-and-install">Build and install</a> &nbsp;·&nbsp; <a href="#first-connection">First connection</a>
</p>

![AW610M dashboard with current DPI, polling rate, battery level and onboard macro usage](docs/screenshots/home-en.png)

The dashboard shows the connected mouse, its firmware and its onboard settings. The menu bar keeps the current DPI and battery level in reach when you close the window.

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

## Build and install

Requires macOS 11 or later, stable Rust and Xcode Command Line Tools with Swift and the macOS SDK. Opening at login requires macOS 13 or later.

Run these commands from the repository root.

```sh
cd AWCC
./scripts/build-macos.sh
```

Move `AWCC/dist/Alienware Command Center.app` to **Applications** and open it. The script also creates a ZIP for the build Mac’s architecture. Local builds use an ad hoc signature and are not notarized by Apple.

## First connection

1. Connect your mouse by USB or plug in its original 2.4 GHz receiver and wake the mouse. If several models are connected, choose one in the device bar.
2. Open **Preferences → App language** to choose **Follow macOS**, **English** or **简体中文**. By default, Chinese systems use Simplified Chinese and all other systems use English.
3. Edit one section at a time. Connecting, waking and refreshing only read settings. Loading a preset updates the editor. **⌘S** saves the current section and reads it back for verification.
4. If the input test gets no data, check **System Settings → Privacy & Security → Input Monitoring**. Quit other mouse utilities if they are using the device.

Presets and optional 30-day battery history stay on this Mac, grouped by model. Closing the window keeps the app running. **⌘Q** stops monitoring and quits.

## Project and licensing

Developed and maintained by **白云 (Baiyun)**. This is an independent project with no affiliation with Dell.

The code is available under the [MIT License](LICENSE). Inter is distributed under the [SIL Open Font License 1.1](AWCC/macos/assets/inter-OFL.txt). Dell and Alienware images, trademarks and derived artwork remain the property of their respective owners and are excluded from the code license. See [asset sources and verification notes](AWCC/macos/ASSETS.md).
