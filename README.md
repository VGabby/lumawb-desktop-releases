# Lumawb Desktop 0.3.x

Lumawb runs a local photo-processing API. The optional Lumawb Render Worker panel lets Photoshop apply its Camera Raw settings and return a rendered JPEG.

## Beta 9 downloads

| Download | Requirements |
| --- | --- |
| [Desktop for Windows x64](https://github.com/VGabby/lumawb-desktop-releases/releases/download/v0.3.0-beta.9/Lumawb-Desktop-0.3.0-beta.9-win32-x64-setup.exe) | Windows 10 version 2004 or later, or Windows 11 |
| [Desktop for Apple Silicon](https://github.com/VGabby/lumawb-desktop-releases/releases/download/v0.3.0-beta.9/Lumawb-Desktop-0.3.0-beta.9-darwin-arm64.app.zip) | macOS 14 or later |
| [Photoshop panel 0.1.5](https://github.com/VGabby/lumawb-desktop-releases/releases/download/v0.3.0-beta.9/Lumawb-Render-Worker-0.1.5.ccx) · [UXP source](https://github.com/VGabby/lumawb-desktop-releases/releases/download/v0.3.0-beta.9/Lumawb-Render-Worker-0.1.5-source.zip) | Targets Photoshop 23.3 or later. Verified on 26.2. |

On Beta 6 or later, use **Settings → Updates**. On earlier releases, install Beta 9 manually to join the beta channel. New installations start with Telegram alerts off. Pair from **Settings → Telegram alerts** when you want to start monitoring. See the [illustrated setup guide](docs/0.3.0-beta.9/setup.md) for installation, pairing, and a test request. [Release notes and SHA-256 checksums](https://github.com/VGabby/lumawb-desktop-releases/releases/tag/v0.3.0-beta.9)

The beta uses `POST /process` for image rendering, `POST /predict` for Camera Raw settings, and `GET /status` for health. Photoshop workers connect locally by default. For another machine, use a trusted HTTPS broker address or explicitly enable direct HTTP.

[System design](docs/lumawb-system-design.html) · [Stable Desktop downloads](https://github.com/VGabby/lumawb-desktop-releases/releases/latest)
