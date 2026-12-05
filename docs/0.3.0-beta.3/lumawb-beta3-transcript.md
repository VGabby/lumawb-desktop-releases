# Lumawb Desktop 0.3.0-beta.3

Photoshop render pool setup guide · English narration transcript

The Lumawb screens use the compiled Beta 3 interface with a simulated bridge. Photoshop screens and request data are illustrative.

## 00:00 · How the pool works

Your client sends photos to the API on the Lumawb coordinator.

Each Photoshop panel opens its own private connection back to that same coordinator.

Lumawb assigns jobs to available panels. Each panel returns a JPEG to Lumawb, which replies to the client.

## 00:18 · Set the pool address

In Lumawb Settings, under Renderer & output, choose Photoshop pool for the route your client uses.

Under Worker connection, set Photoshop pool address to your private HTTPS reverse proxy for this same coordinator. Save settings.

## 00:34 · Enroll workers and copy links

Open Workers, then Add worker. Give the machine a name and choose Deployed panel (9dbc017).

Enter a unique, case-sensitive Panel clientId for this machine. Click Create enrollment, then Save settings.

From Overview, click Start API.

In the worker’s pairing details, click Copy panel link. Privately share the full link and matching clientId with that tester.

## 00:58 · Connect the existing panel

Before changing the endpoint or clientId, wait for current work to finish, then disconnect the panel from Main.

In the existing panel’s Settings, enter the exact clientId. Paste the full copied link into endpoint and click Apply.

Open Main, paste the same full copied link into the connection field, then click Connect.

## 01:19 · Check Ready and review a result

Back in Lumawb, open Workers and check that each connected machine shows Ready.

From your client, send a synthetic photo to the pool-enabled route. In Activity, open the matching request number.

Check the outcome and timings, then compare Before render and After render when previews are available.

## 01:38 · Troubleshoot and recover

Check that the API is running, your route uses Photoshop pool, and the panel has the exact Settings clientId and matching link.

From the Photoshop host, check the private network or VPN, trusted HTTPS, and WebSocket upgrades through the proxy.

If a worker is quarantined, verify on that host that any dialog, render, export and cleanup have finished. Disconnect the old panel.

In Workers, select the machine. Confirm that Photoshop is idle, click Recover worker, then reconnect from Main.

## 02:11 · What the pilot still needs

The panel screens and request are simulated. The example pixels illustrate the preview.

Live panels, Camera Raw pixel parity, production proxy behavior, and load still need verification on the pilot.
