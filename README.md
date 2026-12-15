# Lumawb Desktop 0.3.x

Lumawb runs a local photo-processing API. The optional Lumawb Render Worker panel lets Photoshop apply its Camera Raw settings and return a rendered JPEG.

## 0.3.1 downloads

| Download | Requirements |
| --- | --- |
| [Desktop for Windows x64](https://github.com/VGabby/lumawb-desktop-releases/releases/download/v0.3.1/Lumawb-Desktop-0.3.1-win32-x64-setup.exe) | Windows 10 version 2004 or later, or Windows 11 |
| [Desktop for Apple Silicon](https://github.com/VGabby/lumawb-desktop-releases/releases/download/v0.3.1/Lumawb-Desktop-0.3.1-darwin-arm64.app.zip) | macOS 14 or later |
| [Photoshop panel 0.1.5](https://github.com/VGabby/lumawb-desktop-releases/releases/download/v0.3.0/Lumawb-Render-Worker-0.1.5.ccx) · [UXP source](https://github.com/VGabby/lumawb-desktop-releases/releases/download/v0.3.0/Lumawb-Render-Worker-0.1.5-source.zip) | Targets Photoshop 23.3 or later. Verified on 26.2. |

On Beta 9, check for updates under **Settings → Updates**. Install the bridge and check again for the latest 0.3 release. On 0.3.0 or later, updates are under **Settings → General** and Telegram alerts are under **Settings → Notifications**. The 0.2.x line keeps its existing updater. See the [illustrated setup guide](docs/0.3.1/setup.md) for installation, pairing, and a test request. [Release notes and SHA-256 checksums](https://github.com/VGabby/lumawb-desktop-releases/releases/tag/v0.3.1)

Lumawb 0.3 uses `POST /process` for image rendering, `POST /predict` for Camera Raw settings, and `GET /status` for health. Photoshop workers connect locally by default. For another machine, use a trusted HTTPS broker address or explicitly enable direct HTTP.

[System design](docs/lumawb-system-design.html) · [0.2.x downloads](https://github.com/VGabby/lumawb-desktop-releases/releases/latest)
