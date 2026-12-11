# Lumawb Desktop Beta 8 installation and setup

[Download Desktop, the Photoshop panel, and checksums](https://github.com/VGabby/lumawb-desktop-releases/releases/tag/v0.3.0-beta.8). If you already run Beta 6 or Beta 7, use **Settings → Updates** and select **Check for updates**, then **Update**. Install Beta 8 manually if you use Beta 5 or earlier. The panel reports version `0.1.5` in Adobe tools. The Support reporting screenshots are from the published Beta 8 Mac app. The pairing and rendering illustrations use sample data from earlier betas.

## Install

Open **Assets** on the release page. Download the Desktop package for your machine and [Lumawb Render Worker 0.1.5 (.ccx)](https://github.com/VGabby/lumawb-desktop-releases/releases/download/v0.3.0-beta.8/Lumawb-Render-Worker-0.1.5.ccx).

- **Windows x64** — Run the Desktop setup EXE on Windows 10 version 2004 or later, or Windows 11. The beta installer is unsigned and Windows may show a publisher warning.
- **Apple Silicon Mac** — Extract the Desktop ZIP and move **Lumawb Desktop.app** to Applications. macOS 14 or later is required. The beta uses an ad hoc signature. If macOS blocks the first launch, use Apple’s instructions for opening a trusted app. [Apple first-launch help](https://support.apple.com/en-us/102445)
- **Photoshop 23.3 or later** — The installer targets 23.3 and later. Rendering was verified on 26.2. Installation and rendering on 23.3 are pending verification. Open the panel’s `.ccx` installer in Creative Cloud Desktop, then open **Plugins → Lumawb Render Worker** in Photoshop. If the installer fails, extract the [0.1.5 panel source ZIP](https://github.com/VGabby/lumawb-desktop-releases/releases/download/v0.3.0-beta.8/Lumawb-Render-Worker-0.1.5-source.zip) and enable Developer Mode for Photoshop and Adobe UXP Developer Tool. With Photoshop running, choose **Add Plugin** in the Developer Tool, select `Lumawb-Render-Worker/plugin/manifest.json`, and click **Load**. [Adobe installation guide](https://developer.adobe.com/uxp/guides/how-to/distribution/install/)

## Pair and render on the same machine

1. In Desktop, open **Settings → Renderer & output** and choose **Photoshop pool** for `/process`. Under **Worker connection**, keep **This computer only**.

   ![Settings with Photoshop pool selected for /process and This computer only selected under Worker connection](../0.3.0-beta.4/screenshots/01-pool-settings.png)

2. Open **Workers → Add worker**, name the Photoshop machine, then click **Create enrollment** and **Save settings**.

   ![Worker enrollment form with an example machine name and the Create enrollment button](../0.3.0-beta.4/screenshots/02-enroll-worker.png)

3. Go to **Overview** and click **Start API**. Wait for the API server to show **Running**.

   ![Desktop Overview with the Start API button and the local API address](../0.3.0-beta.4/screenshots/03-start-api.png)

4. In **Workers**, select the machine and click **Show pairing details**. Use **Copy broker address** and **Copy pairing code**. Codes are single-use and expire after five minutes.

   ![Desktop pairing details with Copy broker address and Copy pairing code buttons](../0.3.0-beta.4/screenshots/04-pairing-details.png)

5. In the **Lumawb Render Worker** panel, paste the broker address and pairing code, then click **Connect**. Confirm the panel shows **Ready**.

   <img src="../0.3.0-beta.4/screenshots/05-photoshop-connect.png" alt="Photoshop worker panel preview with the broker address, masked pairing code, and Connect button" width="310"> <img src="../0.3.0-beta.4/screenshots/05b-photoshop-ready.png" alt="Photoshop worker panel preview showing Ready and the connected broker" width="310">

6. Send a JPEG from the Desktop machine. Use the API port shown in Overview and replace `photo.jpg` with your file path.

   ```sh
   curl --fail-with-body -F "file=@photo.jpg" http://127.0.0.1:8080/process -o rendered.jpg
   ```

   On Windows PowerShell, use `curl.exe`. For a client using API access authentication, send `Authorization: Bearer <API_TOKEN>`. The worker pairing code is separate.

7. Open `rendered.jpg`. In Desktop, open **Activity** to filter by time or failures. Select a request to see its outcome and timings. The panel returns to **Ready**. Add a separate enrollment for each Photoshop machine.

   ![Activity showing a successful sample /process request with its worker, inference, queue, render, and total timings](../0.3.0-beta.5/screenshots/06-request-activity.webp)

## Connect another Photoshop machine

- **HTTPS** is the recommended choice. Select **Another computer via HTTPS** and enter a trusted address such as `https://workers.example:8443/pool`. Configure the proxy to strip `/pool`, forward the worker routes to the Desktop loopback API at `/worker/v1/`, and support WebSocket upgrades. The certificate must be trusted by the Photoshop machine.
- **Direct HTTP** uses a separate worker port without a proxy. Select **Another computer via direct HTTP** and enter an address Photoshop can reach, such as `http://studio.local:8081/pool`. The port must differ from the API port. Apply the changes and allow that port through the host firewall as needed. HTTP sends photos and credentials without encryption. If Photoshop blocks it, use trusted HTTPS. [Adobe UXP network guidance](https://developer.adobe.com/uxp/guides/how-to/recipes/network/)

![Worker connection settings for direct HTTP with an example address and an inline encryption warning](../0.3.0-beta.4/screenshots/07-remote-worker.png)

After saving and restarting the API, copy the applied broker address and a fresh pairing code. Worker access and client API access have separate settings.

## Share diagnostics with support

1. Open **Settings** and look for **Support reporting** in the right column. It shows **Off** before enrollment. You can use the API and local Activity with sharing off.

   ![Lumawb Desktop Beta 8 Settings with Support reporting set to Off and the Enter support code button in the right column](screenshots/01-support-reporting-before-enrollment.webp)

2. Choose **Enter support code**, paste the one-time code from support, then select **Connect and share diagnostics**. Ask support for a fresh code if yours has expired or already been used.

   <img src="screenshots/02-support-enrollment-code.webp" alt="Expanded Support reporting form with an empty Support code field and the Connect and share diagnostics button" width="340">

3. Open **Details** and choose **Copy reference** to share your support reference. This section also shows pending uploads and the last successful upload.

Uploads contain structured API and worker outcomes, timings and opaque correlation IDs. Photos, file paths, addresses, credentials and free-text errors are excluded. Pending uploads retry after a restart. Turn **Share diagnostics** off to clear pending uploads while keeping the enrollment and local Activity.

## Monitor API health

1. In **Settings → Support reporting**, enroll with the one-time code from support if needed. An existing enrollment carries over from Beta 6 or Beta 7.
2. Expand **Support reporting** if it is collapsed. When it shows **Connected**, check **Monitor API health** below **Share diagnostics**. It starts off for new installations. Existing preferences carry over. Lumawb reports API health about once a minute while the app is open. A running API can still be waiting to load its model.

   <img src="screenshots/03-support-reporting-connected.webp" alt="Connected Support reporting with Share diagnostics checked and the separate Monitor API health checkbox directly below it, ready to turn on" width="340">

3. Check **Last check-in** for the collector acknowledgement. Turn monitoring off ahead of planned shutdowns and wait for confirmation.

Support can receive **Lumawb API down** after three failed probes while the app is still checking in, or **Client stopped reporting** after about four minutes without a heartbeat. Shutdown, sleep, a crash or a network interruption can cause the latter. **Photoshop render timed out** requires both heartbeat and diagnostic sharing to be on. Heartbeats contain the API health outcome, with photos, local URLs, paths and raw errors kept on the machine.

## Upgrade or troubleshoot

- **Earlier beta** — Keep existing `/process` settings. If you only configured the former second render route, choose its renderer under `/process` and point your clients there. Existing Lumawb Render Worker 0.1.5 pairings carry forward.
- **No worker is Ready** — Check that the API is running with **Photoshop pool** selected. Confirm the broker address, connection mode, and pairing code. `503 pool_unavailable` means Lumawb rejected the request before inference.
- **Worker is Quarantined** — Verify Photoshop has finished the previous job, disconnect the panel if needed, then use **Recover worker** in Desktop and reconnect. Check **Activity** for the last outcome.
