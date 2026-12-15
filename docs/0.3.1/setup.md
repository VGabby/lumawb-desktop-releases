# Lumawb Desktop 0.3 installation and setup

[Download Lumawb Desktop 0.3.1](https://github.com/VGabby/lumawb-desktop-releases/releases/tag/v0.3.1). For updates within the 0.3 series, open **Settings → General → Updates** and choose **Check for updates**. The Render Worker remains at version 0.1.5. The Settings screenshots show the redesign from the preview build. The pairing and rendering illustrations use sample data from earlier betas.

## Install

Open **Assets** on the release page. Download the Desktop package for your machine and [Lumawb Render Worker 0.1.5 (.ccx)](https://github.com/VGabby/lumawb-desktop-releases/releases/download/v0.3.0/Lumawb-Render-Worker-0.1.5.ccx).

- **Windows x64** — Run the Desktop setup EXE on Windows 10 version 2004 or later, or Windows 11. Windows may show a publisher warning when you run the installer.
- **Apple Silicon Mac** — Extract the Desktop ZIP and move **Lumawb Desktop.app** to Applications. macOS 14 or later is required. The Mac app uses an ad hoc signature. If macOS blocks the first launch, use Apple’s instructions for opening a trusted app. [Apple first-launch help](https://support.apple.com/en-us/102445)
- **Photoshop 23.3 or later** — The installer targets 23.3 and later. Rendering was verified on 26.2. Installation and rendering on 23.3 are pending verification. Open the panel’s `.ccx` installer in Creative Cloud Desktop, then open **Plugins → Lumawb Render Worker** in Photoshop. If the installer fails, extract the [0.1.5 panel source ZIP](https://github.com/VGabby/lumawb-desktop-releases/releases/download/v0.3.0/Lumawb-Render-Worker-0.1.5-source.zip) and enable Developer Mode for Photoshop and Adobe UXP Developer Tool. With Photoshop running, choose **Add Plugin** in the Developer Tool, select `Lumawb-Render-Worker/plugin/manifest.json`, and click **Load**. [Adobe installation guide](https://developer.adobe.com/uxp/guides/how-to/distribution/install/)

## Find the right Settings tab

- **API & rendering** contains the API port, client access, renderer and worker connection settings. Use **Save & restart API** when an API change needs to be applied while Lumawb is running.
- **Notifications** contains Telegram pairing and monitoring. These actions apply independently of API settings. If you move away with an API draft, **Review API changes** takes you back to it.
- **General** contains theme, window behavior, launch at login, and updates. Use **Save app preferences** for window and sign-in changes.

![API & rendering in Lumawb Settings](../0.3.0/screenshots/api-rendering.webp)

![Notifications showing Telegram alerts and the data disclosure](../0.3.0/screenshots/notifications.webp)

![General Settings with the update controls open](../0.3.0/screenshots/general.webp)

## Pair and render on the same machine

1. In Desktop, open **Settings → API & rendering → Renderers & workers** and choose **Photoshop pool** for `/process`. For **Photoshop workers connect from**, keep **This computer only**.

   ![Settings with Photoshop pool selected for /process and This computer only selected under Worker connection](../0.3.0-beta.4/screenshots/01-pool-settings.png)

2. Open **Workers → Add worker**, name the Photoshop machine, then click **Create enrollment** and **Save API settings**.

   ![Worker enrollment form with an example machine name and the Create enrollment button](../0.3.0-beta.4/screenshots/02-enroll-worker.png)

3. Go to **Overview** and click **Start API**. Wait for the API server to show **Running**.

   ![Desktop Overview with the Start API button and the local API address](../0.3.0-beta.4/screenshots/03-start-api.png)

4. In **Workers**, select the machine and click **Show pairing details**. Use **Copy broker address** and **Copy pairing code**. Codes are single-use and expire after five minutes.

   ![Desktop pairing details with Copy broker address and Copy pairing code buttons](../0.3.0-beta.4/screenshots/04-pairing-details.png)

5. In the **Lumawb Render Worker** panel, paste the broker address and pairing code, then click **Connect**. Confirm the panel shows **Ready**.

   <img src="../0.3.0-beta.4/screenshots/05-photoshop-connect.png" alt="Photoshop worker panel preview with the broker address, masked pairing code, and Connect button" width="310"> <img src="../0.3.0-beta.4/screenshots/05b-photoshop-ready.png" alt="Photoshop worker panel preview showing Ready and the connected broker" width="310">

6. Send a JPEG from the Desktop machine. Use the API port shown in Overview and replace `photo.jpg` with your file path.

   ```sh
   curl --fail-with-body --max-time 250 -F "file=@photo.jpg" http://127.0.0.1:8080/process -o rendered.jpg
   ```

   Four requests can be in flight at once. When all slots are in use, the API returns `429 pool_capacity_exhausted`. Wait for a request to finish before retrying. If no worker is eligible, the API returns `503 pool_unavailable` before inference.

   Upload and inference have up to 90 seconds, including a 30-second upload limit. The request can take up to 215 seconds through the worker result, plus up to 30 seconds to transfer the response.

   On Windows PowerShell, use `curl.exe`. For a client using API access authentication, send `Authorization: Bearer <API_TOKEN>`. The worker pairing code is separate.

7. Open `rendered.jpg`. In Desktop, open **Activity → Failures** to inspect an unsuccessful request and read its HTTP status and reason. API startup faults, such as a port that is already in use, appear in a persistent banner. The banner clears when the API recovers. The panel returns to **Ready**. Add a separate enrollment for each Photoshop machine.

   ![Activity showing a successful sample /process request with its worker, inference, queue, render, and total timings](../0.3.0-beta.5/screenshots/06-request-activity.webp)

## Connect another Photoshop machine

- **HTTPS** is the recommended choice. Select **Another computer via HTTPS** and enter a trusted address such as `https://workers.example:8443/pool`. Configure the proxy to strip `/pool`, forward the worker routes to the Desktop loopback API at `/worker/v1/`, and support WebSocket upgrades. The certificate must be trusted by the Photoshop machine.
- **Direct HTTP** uses a separate worker port without a proxy. Select **Another computer via direct HTTP** and enter an address Photoshop can reach, such as `http://studio.local:8081/pool`. The port must differ from the API port. Apply the changes and allow that port through the host firewall as needed. HTTP sends photos and credentials without encryption. If Photoshop blocks it, use trusted HTTPS. [Adobe UXP network guidance](https://developer.adobe.com/uxp/guides/how-to/recipes/network/)

![Worker connection settings for direct HTTP with an example address and an inline encryption warning](../0.3.0-beta.4/screenshots/07-remote-worker.png)

After saving and restarting the API, copy the applied broker address and a fresh pairing code. Worker access and client API access have separate settings.

## Get Telegram alerts

1. In **Settings → Notifications → Telegram alerts**, select **Copy pairing link**. Alerts are off until you subscribe.
2. Transfer the link privately to the device where you use Telegram and open it there. Select **Start** if prompted, then **Subscribe**. The link expires after 10 minutes and works once. If it expires, copy a fresh link in Desktop.
3. Desktop shows **Waiting for Telegram** until the service confirms the pairing. When it shows **Connected**, choose **Send test alert** in Telegram. Find your machine under **My machines** in the welcome message or Telegram’s native Menu.

Monitoring starts after you subscribe. Lumawb sends health check-ins while Desktop is open. For a new subscription, three categories start on.

| Alert | When it fires |
| --- | --- |
| API health | The API repeatedly fails its local probe while Desktop is still checking in, or Desktop stops checking in. These produce separate alerts. Expected-online hours apply to missing check-ins. |
| No Photoshop workers connected | The API is running in Photoshop pool mode and two checks find zero connected panels. A busy panel still counts as connected. |
| Photoshop render timed out | A worker misses its render deadline. A summary can group repeat timeouts by worker over five minutes. |

Detailed request history, performance timings, photos, local paths, machine addresses and raw errors stay on this computer. Look in **Activity** for request details. Cloudflare receives the health check-ins and alert events needed to deliver notifications.

### Manage alerts and invite teammates

- In Telegram, open **My machines → Manage** to change delivery for that machine in your chat. Use **Pause alerts** for an hour or until 09:00 the next day in the machine’s time zone. Use **Resume now** to restore delivery sooner. Past timeout messages are skipped.
- Choose **Stop monitoring** in Desktop to stop reporting for this machine across all chats. Keep Desktop open until the service confirms the change. Chat subscriptions and delivery preferences are saved.
- If you paired the machine yourself, open **My machines → Manage → Invite teammates** to create a reusable link. Share it privately. Each teammate must choose **Subscribe**. Revoke or replace the link to stop new subscribers using the old link. Existing subscribers keep their access.

## Upgrade or troubleshoot

- **On 0.3.0** — Use **Settings → General → Updates → Check for updates** to install 0.3.1 directly. Your settings carry forward.
- **On Beta 9** — Use **Settings → Updates → Check for updates** and install **0.3.0-beta.10**, the signed bridge. Once Lumawb restarts, check again and install the latest **0.3.x** release. The bridge updates the feed routing. Your existing settings carry forward.
- **On 0.2.x** — The 0.2.x updater continues to serve its own releases. Use the 0.3.0 download above if you choose to move to 0.3.

- **Existing Telegram alerts** — Existing subscriptions and explicit preferences carry forward. Monitoring stays off if you opted out. Existing subscribers can enable the new no-worker alert in Telegram. If timeout sharing was previously off, Desktop keeps it off until you stop and start monitoring.
- **Support reporting only** — The 0.3 release uses Telegram alerts in place of Support reporting and clears pending legacy diagnostics from the local upload queue. If you never linked to Telegram, use **Copy pairing link** when you want to start monitoring. Previous cloud records follow the existing retention schedule.
- **Earlier beta** — Keep existing `/process` settings. If you only configured the former second render route, choose its renderer under `/process` and point your clients there. Existing Lumawb Render Worker 0.1.5 pairings carry forward.
- **No worker is Ready** — Check that the API is running with **Photoshop pool** selected. Confirm the broker address, connection mode, and pairing code. `503 pool_unavailable` means Lumawb rejected the request before inference.
- **Worker is Quarantined** — Verify Photoshop has finished the previous job, disconnect the panel if needed, then use **Recover worker** in Desktop and reconnect. Check **Activity** for the last outcome.
