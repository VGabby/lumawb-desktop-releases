# Beta 4 setup

[Download Desktop, the Photoshop panel, and checksums](https://github.com/VGabby/lumawb-desktop-releases/releases/tag/v0.3.0-beta.4). The panel reports version `0.1.4` in Adobe tools.

## Install

- **Windows x64** — Run the Desktop setup EXE on Windows 10 version 2004 or later, or Windows 11. The beta installer is unsigned and Windows may show a publisher warning.
- **Apple Silicon Mac** — Extract the Desktop ZIP and move **Lumawb Desktop.app** to Applications. macOS 14 or later is required. The beta uses an ad hoc signature. If macOS blocks the first launch, use Apple’s instructions for opening a trusted app. [Apple first-launch help](https://support.apple.com/en-us/102445)
- **Photoshop 26.2 or later** — Open the panel’s `.ccx` installer in Creative Cloud Desktop, then open **Plugins → Lumawb Render Worker** in Photoshop. If the CCX installer fails, extract the panel source ZIP and load `plugin/manifest.json` through Adobe UXP Developer Tool with Developer Mode enabled. [Adobe installation guide](https://developer.adobe.com/uxp/guides/how-to/distribution/install/)

## Pair and render on the same machine

1. In Desktop, open **Settings → Renderer & output** and choose **Photoshop pool** for `/process`. Under **Worker connection**, keep **This computer only**.
2. Open **Workers → Add worker**, name this Photoshop machine, save settings, and start the API from **Overview**.
3. Open the worker’s pairing details and use **Copy broker address** and **Copy pairing code**. Paste both into the Photoshop panel, click **Connect**, and check for **Ready**. Each code is single-use and expires after five minutes.
4. Send a JPEG from the Desktop machine. Use the API port shown in Overview.

   ```sh
   curl --fail-with-body -F "file=@photo.jpg" http://127.0.0.1:8080/process -o rendered.jpg
   ```

   On Windows PowerShell, use `curl.exe`. For a client using API access authentication, send `Authorization: Bearer <API_TOKEN>`. The worker pairing code is separate.

5. Verify the returned JPEG and open **Activity** in Desktop to see the request result and timings. The panel returns to **Ready**. Add a separate enrollment for each Photoshop machine.

## Connect another Photoshop machine

- **HTTPS** is the recommended choice. Select **Another computer via HTTPS** and enter a trusted address such as `https://workers.example:8443/pool`. Configure the proxy to strip `/pool`, forward the worker routes to the Desktop loopback API at `/worker/v1/`, and support WebSocket upgrades. The certificate must be trusted by the Photoshop machine.
- **Direct HTTP** uses a separate worker port without a proxy. Select **Another computer via direct HTTP** and enter an address Photoshop can reach, such as `http://studio.local:8081/pool`. The port must differ from the API port. Apply the changes and allow that port through the host firewall as needed. HTTP sends photos and credentials without encryption. If Photoshop blocks it, use trusted HTTPS. [Adobe UXP network guidance](https://developer.adobe.com/uxp/guides/how-to/recipes/network/)

After saving and restarting the API, copy the applied broker address and a fresh pairing code. Worker access and client API access have separate settings.

## Upgrade or troubleshoot

- **Earlier beta** — Keep existing `/process` settings. If you only configured the former second render route, choose its renderer under `/process` and point your clients there. Re-pair older Photoshop workers using this panel.
- **No worker is Ready** — Check that the API is running with **Photoshop pool** selected. Confirm the broker address, connection mode, and pairing code. `503 pool_unavailable` means Lumawb rejected the request before inference.
- **Worker is Quarantined** — Verify Photoshop has finished the previous job, disconnect the panel if needed, then use **Recover worker** in Desktop and reconnect. Check **Activity** for the last outcome.
