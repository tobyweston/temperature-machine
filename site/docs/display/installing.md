---
layout: docs
title: Install the display
---

# Install the display

These steps put the software on an [ESP32-2432S028R board](../display.html#what-you-need). Do them on your computer, not on the Pi.

The display software is built with [ESPHome](https://esphome.io). You need Git, and Python 3.12 or newer. The commands are for macOS and Linux.

## Prepare

1. On the Pi that runs the server, get its IP address.

    ```
    hostname -I
    ```

1. In your router, reserve that address for the Pi. If the address changes, you must [change it on the display](#change-the-server-address).

1. On your computer, get the code.

    ```
    git clone --depth 1 https://github.com/tobyweston/temperature-machine.git
    cd temperature-machine/esp32-dashboard
    ```

1. Install ESPHome.

    ```
    python3 -m venv .venv
    source .venv/bin/activate
    pip install esphome==2026.12.3
    ```

## Configure

1. Make a file for your wifi details.

    ```
    cp secrets.example.yaml secrets.yaml
    ```

1. Open `secrets.yaml`. Set `wifi_ssid` and `wifi_password`. Set `ota_password` to a new password. Git ignores this file.

1. Open `temperature-dashboard.yaml`. Set these values under `substitutions`.

    Setting | Value
    --- | ---
    `server` | The IP address of the server
    `timezone` | Your timezone, such as `Europe/London`
    `chip` | `ili9342`, `ili9341` or `st7789`. If you don't know, start with `ili9342`

1. At the end of the file, replace `study` and `lounge` with your rooms. The order sets their colours. Rooms that you leave out still show.

## Install

1. Connect the board to your computer with the USB cable.

1. Build and install the software. The first build downloads the compiler, so it takes longer.

    ```
    esphome run temperature-dashboard.yaml
    ```

1. Select the USB serial port when ESPHome asks.

1. Wait for the log to appear. Press <kbd>ctrl + c</kbd> to close it. The display continues to run.

## Set up the touchscreen

<figure><img class="still" src="../../img/display-set-up.png" width="640" height="480" alt="The display, with a cross in the top left corner and the words: Tap the cross, 1 of 3, to set up the touchscreen"></figure>

1. Tap the centre of each of the three crosses. If there is no cross, touch the screen.

1. Tap a room. Make sure that its chart opens.

1. Disconnect the board from your computer. Connect it to a USB power supply.

To set up the touchscreen again, hold the screen for 6 seconds.

## Change the server address

Do this on the display. You don't need to install again.

1. Show all the rooms. Hold the screen for 2 seconds. The settings open.

1. Tap **Server address**. The display searches for the server.

1. Tap **Use this**.

If the display can't find the server, tap **Type it instead**. Type the address. Tap **Save**.

The display keeps the address when you turn it off. If you change `server` in `temperature-dashboard.yaml` and install again, it uses that address instead.

## Update

Once the display is on your wifi, you don't need the USB cable.

```
cd temperature-machine
git pull --autostash
cd esp32-dashboard
source .venv/bin/activate
esphome run temperature-dashboard.yaml --device temperature-dashboard.local
```

## If something goes wrong

### There is no serial port

1. Try a different USB cable. Some cables only carry power.
1. If the board has a USB-C socket, use a USB-A to USB-C cable. Some boards don't work with USB-C at both ends.
1. Install the driver for the CH340 USB chip.

### The picture is wrong

If the picture is cut off, garbled, mirrored or the wrong colour, the chip setting is wrong.

1. Change `chip` in `temperature-dashboard.yaml`.
1. Install again with the USB cable connected.
1. Repeat with the next chip until the picture is correct.

### The display says "No Wi-Fi"

1. Check `wifi_ssid` and `wifi_password` in `secrets.yaml`.
1. Make sure that the network is 2.4 GHz. The board can't use 5 GHz.
1. Install again.

### The display says "Can't reach the temperature-machine"

1. Open `http://your_server_address:11900` in a browser. If the page doesn't open, correct the server first.
1. On the display, tap **Settings**. [Change the server address](#change-the-server-address).

If the display shows a red bar with "Connection lost", tap the bar to open the settings.

### Taps land in the wrong place

Hold the screen for 6 seconds. Tap each cross again.

### The 7 or 30 day chart is nearly empty

The server started to record a short time ago. The chart fills as the server runs.
