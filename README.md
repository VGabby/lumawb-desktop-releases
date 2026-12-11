# Lumawb Desktop 0.3.x

Lumawb runs a local photo-processing API. The optional Lumawb Render Worker panel lets Photoshop apply its Camera Raw settings and return a rendered JPEG.

## Beta 6 downloads

| Download | Requirements |
| --- | --- |
| [Desktop for Windows x64](https://github.com/VGabby/lumawb-desktop-releases/releases/download/v0.3.0-beta.6/Lumawb-Desktop-0.3.0-beta.6-win32-x64-setup.exe) | Windows 10 version 2004 or later, or Windows 11 |
| [Desktop for Apple Silicon](https://github.com/VGabby/lumawb-desktop-releases/releases/download/v0.3.0-beta.6/Lumawb-Desktop-0.3.0-beta.6-darwin-arm64.app.zip) | macOS 14 or later |
| [Photoshop panel 0.1.5](https://github.com/VGabby/lumawb-desktop-releases/releases/download/v0.3.0-beta.5/Lumawb-Render-Worker-0.1.5.ccx) · [UXP source](https://github.com/VGabby/lumawb-desktop-releases/releases/download/v0.3.0-beta.5/Lumawb-Render-Worker-0.1.5-source.zip) | Targets Photoshop 23.3 or later. Verified on 26.2. |

Install Beta 6 manually to join the beta update channel. After that, use **Settings → Updates** to install newer betas. **Remote Logging** is off until you choose to share diagnostics with a support-issued code. See the [illustrated setup guide](docs/0.3.0-beta.6/setup.md) for installation, pairing, and a test request. [Release notes and SHA-256 checksums](https://github.com/VGabby/lumawb-desktop-releases/releases/tag/v0.3.0-beta.6)

The beta uses `POST /process` for image rendering, `POST /predict` for Camera Raw settings, and `GET /status` for health. Photoshop workers connect locally by default. For another machine, use a trusted HTTPS broker address or explicitly enable direct HTTP.

[System design](docs/lumawb-system-design.html) · [Stable Desktop downloads](https://github.com/VGabby/lumawb-desktop-releases/releases/latest)
