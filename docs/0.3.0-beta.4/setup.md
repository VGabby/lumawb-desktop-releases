# Lumawb Desktop Beta 4 installation and setup

[Download Desktop, the Photoshop panel, and checksums](https://github.com/VGabby/lumawb-desktop-releases/releases/tag/v0.3.0-beta.4). Install the beta manually. The panel reports version `0.1.5` in Adobe tools. The Desktop screenshots and Photoshop panel previews use sample pairing and request data.

## Install

Open **Assets** on the release page. Download the Desktop package for your machine and [Lumawb Render Worker 0.1.5 (.ccx)](https://github.com/VGabby/lumawb-desktop-releases/releases/download/v0.3.0-beta.4/Lumawb-Render-Worker-0.1.5.ccx).

![Beta 4 release assets showing the Apple Silicon ZIP, Windows setup EXE, and Render Worker 0.1.5 CCX and source ZIP](screenshots/00-release-downloads.png)

- **Windows x64** — Run the Desktop setup EXE on Windows 10 version 2004 or later, or Windows 11. The beta installer is unsigned and Windows may show a publisher warning.
- **Apple Silicon Mac** — Extract the Desktop ZIP and move **Lumawb Desktop.app** to Applications. macOS 14 or later is required. The beta uses an ad hoc signature. If macOS blocks the first launch, use Apple’s instructions for opening a trusted app. [Apple first-launch help](https://support.apple.com/en-us/102445)
- **Photoshop 23.3 or later** — The installer targets 23.3 and later. Rendering was verified on 26.2. Installation and rendering on 23.3 are pending verification. Open the panel’s `.ccx` installer in Creative Cloud Desktop, then open **Plugins → Lumawb Render Worker** in Photoshop. If the installer fails, extract the [0.1.5 panel source ZIP](https://github.com/VGabby/lumawb-desktop-releases/releases/download/v0.3.0-beta.4/Lumawb-Render-Worker-0.1.5-source.zip) and enable Developer Mode for Photoshop and Adobe UXP Developer Tool. With Photoshop running, choose **Add Plugin** in the Developer Tool, select `Lumawb-Render-Worker/plugin/manifest.json`, and click **Load**. [Adobe installation guide](https://developer.adobe.com/uxp/guides/how-to/distribution/install/)

## Pair and render on the same machine

1. In Desktop, open **Settings → Renderer & output** and choose **Photoshop pool** for `/process`. Under **Worker connection**, keep **This computer only**.

   ![Settings with Photoshop pool selected for /process and This computer only selected under Worker connection](screenshots/01-pool-settings.png)

2. Open **Workers → Add worker**, name the Photoshop machine, then click **Create enrollment** and **Save settings**.

   ![Worker enrollment form with an example machine name and the Create enrollment button](screenshots/02-enroll-worker.png)

3. Go to **Overview** and click **Start API**. Wait for the API server to show **Running**.

   ![Desktop Overview with the Start API button and the local API address](screenshots/03-start-api.png)

4. In **Workers**, select the machine and click **Show pairing details**. Use **Copy broker address** and **Copy pairing code**. Codes are single-use and expire after five minutes.

   ![Desktop pairing details with Copy broker address and Copy pairing code buttons](screenshots/04-pairing-details.png)

5. In the **Lumawb Render Worker** panel, paste the broker address and pairing code, then click **Connect**. Confirm the panel shows **Ready**.

   <img src="screenshots/05-photoshop-connect.png" alt="Photoshop worker panel preview with the broker address, masked pairing code, and Connect button" width="310"> <img src="screenshots/05b-photoshop-ready.png" alt="Photoshop worker panel preview showing Ready and the connected broker" width="310">

6. Send a JPEG from the Desktop machine. Use the API port shown in Overview and replace `photo.jpg` with your file path.

   ```sh
   curl --fail-with-body -F "file=@photo.jpg" http://127.0.0.1:8080/process -o rendered.jpg
   ```

   On Windows PowerShell, use `curl.exe`. For a client using API access authentication, send `Authorization: Bearer <API_TOKEN>`. The worker pairing code is separate.

7. Open `rendered.jpg`. In Desktop, select the request in **Activity** to see its outcome and timings. The panel returns to **Ready**. Add a separate enrollment for each Photoshop machine.

   ![Activity showing a successful sample /process request with its worker, inference, queue, render, and total timings](screenshots/06-request-activity.png)

## Connect another Photoshop machine

- **HTTPS** is the recommended choice. Select **Another computer via HTTPS** and enter a trusted address such as `https://workers.example:8443/pool`. Configure the proxy to strip `/pool`, forward the worker routes to the Desktop loopback API at `/worker/v1/`, and support WebSocket upgrades. The certificate must be trusted by the Photoshop machine.
- **Direct HTTP** uses a separate worker port without a proxy. Select **Another computer via direct HTTP** and enter an address Photoshop can reach, such as `http://studio.local:8081/pool`. The port must differ from the API port. Apply the changes and allow that port through the host firewall as needed. HTTP sends photos and credentials without encryption. If Photoshop blocks it, use trusted HTTPS. [Adobe UXP network guidance](https://developer.adobe.com/uxp/guides/how-to/recipes/network/)

![Worker connection settings for direct HTTP with an example address and an inline encryption warning](screenshots/07-remote-worker.png)

After saving and restarting the API, copy the applied broker address and a fresh pairing code. Worker access and client API access have separate settings.

## Upgrade or troubleshoot

- **Earlier beta** — Keep existing `/process` settings. If you only configured the former second render route, choose its renderer under `/process` and point your clients there. Re-pair older Photoshop workers using this panel.
- **No worker is Ready** — Check that the API is running with **Photoshop pool** selected. Confirm the broker address, connection mode, and pairing code. `503 pool_unavailable` means Lumawb rejected the request before inference.
- **Worker is Quarantined** — Verify Photoshop has finished the previous job, disconnect the panel if needed, then use **Recover worker** in Desktop and reconnect. Check **Activity** for the last outcome.
