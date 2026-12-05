# Lumawb Desktop 0.3.0 Beta 2

English narration transcript

## 00:00 · Get the beta

Lumawb Desktop 0.3.0 Beta 2 brings multiple Photoshop machines into one render pool.

On the GitHub prerelease page, download the Windows x64 installer, or the Apple Silicon app. This is a manual beta install.

## 00:17 · Configure a route

On the machine running Lumawb, open Settings. Under Renderer and output, select Photoshop pool for the route your client uses.

For workers on other machines, enter the private HTTPS address of your worker proxy. The worker address is separate from the client API address.

Save your settings, then start the API.

## 00:41 · Connect your workers

Open Workers, select Add worker, and give the machine a name. Create one enrollment per Photoshop installation.

Save the enrollment. With Photoshop idle, use Copy endpoint and paste the full address into Main, then Connect, in the existing panel.

If switching an existing connection, disconnect first. Keep the endpoint private, and repeat for your second machine.

## 01:08 · Send overlapping requests

After both workers show Ready, send two image requests to the route you enabled.

In this simulation, two workers are busy at the same time. One coordinator dispatches both jobs, with one render slot per Photoshop instance.

## 01:25 · Review a completed render

Open Activity. Select the request number for a successful render to see which machine handled it and how long it took.

When the previews are available, Before render shows the input, and After render shows the returned image.

This example uses simulated images. During your pilot, check the actual exported pixels in licensed Photoshop.

## 01:49 · Run your first pilot

If a request reports no eligible worker, check that the API is running and at least one enrolled panel shows Ready.

For your first pilot, use test images on two licensed machines, send overlapping requests, and compare the returned images in Activity.
