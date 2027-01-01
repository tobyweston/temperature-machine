---
layout: docs
title: External display
---

# External display

Add an external display with an ESP32 board, such as the [ESP32-2432S028R](#buying-the-board), known as the Cheap Yellow Display or CYD. You can then view the temperatures at a glance.

Try it in the mockup below. Tap a room to see its chart, then tap the chart to read a past temperature.

<figure>
<div class="cyd"><div class="glass"><img src="../img/display-rooms-2.png" width="640" height="480" alt="The display, showing the lounge at 20.4 degrees and the study at 18.5, each with a line for the last 24 hours"></div></div>
<figcaption>Sample readings.</figcaption>
</figure>
<fieldset class="rooms" hidden><legend>Rooms</legend><label><input type="radio" name="count" value="2" checked> 2</label><label><input type="radio" name="count" value="3"> 3</label><label><input type="radio" name="count" value="4"> 4</label><label><input type="radio" name="count" value="5"> 5</label><label><input type="radio" name="count" value="6"> 6</label><label><input type="radio" name="count" value="7"> 7</label><label><input type="radio" name="count" value="8"> 8</label></fieldset>
<script type="module" src="../js/display.js"></script>

## What it shows

* The temperature in each room, and the change in the past hour
* A line for the last 24 hours, with up to four rooms
* Charts for 24 hours, 7 days and 30 days, with the low, mean and high
* One average for a room with several sensors
* A warning when a room goes offline, a sensor fails or the server can't be reached
* Settings for the server's address and the touchscreen. Hold the screen for 2 seconds to open them. They aren't in the mockup

Above eight rooms, the display splits them into pages of six. See the [screenshots](display/screenshots.html).

## What you need

* A temperature-machine server, version 2.3. Version 2.2.1 has no 7 or 30 day history for the display, and hasn't been tested with it
* An ESP32-2432S028R board, which has a 2.8 inch touchscreen
* A USB cable that carries data, and a USB power supply
* 2.4 GHz wifi, to get the readings from the server
* A computer with Python 3.12 or newer, for the installation only

There is nothing to solder.

### Buying the board

Search for **ESP32-2432S028R**. The board has the ESP32, the screen and the touch sensor in one unit. The R means resistive touch. Don't buy the capacitive version, as its touch sensor is different.

Sellers use the same name for boards with three different display chips. You choose the chip in the configuration.

Chip | Setting | Tested
--- | --- | ---
ILI9342 | `ili9342` | Yes, on a board with one Micro USB socket
ILI9341 | `ili9341` | No
ST7789 | `st7789` | No

The USB sockets don't tell you which chip you have. If you don't know, [try each one](display/installing.html#the-picture-is-wrong).

The [Cheap Yellow Display project](https://github.com/witnessmenow/ESP32-Cheap-Yellow-Display) has more about the board.

Next: [install it](display/installing.html).
