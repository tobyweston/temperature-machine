---
layout: docs
title: Introduction
---

# Introduction

The temperature-machine is a low cost, do-it-yourself data logger built around the Raspberry Pi and the [DS18B20](https://www.analog.com/media/en/technical-documentation/data-sheets/DS18B20.pdf) temperature sensor. You can track ambient temperature over days, weeks and months and display some pretty graphs.

## Distributed Design

The temperature-machine can run on one or more Raspberry Pis connected to one or more temperature sensors. One Pi acts as the _hub_ or _server_ whilst additional machines act as _clients_ and upload their temperature data to the hub. The hub itself should be connected to a temperature sensor.

Each Pi can have up to five physical sensors attached. This is so that you can get an average temperature for the room (say, placing one sensor high in the room and another at floor level) or up to five individual temperatures. All temperatures will be graphed.

By convention, each machine will identify itself by its hostname. So, if you have a machine in the office, change the hostname (via `raspi-config`) to `office`.

The server listens for clients on the network. When a client starts up, it broadcasts a message asking where the server is. The server replies, and from that the client knows its address and where to send its temperature data. If there's no reply, the client keeps asking.


### Example Setup

The following uses three physical Pi Zeros setup in the following configuration. Each has the room name set as the machine's `hostname`.

 * `study` has the _server_ with one sensor
 * `bedroom 1` has a _client_ with two sensors
 * `kitchen` has a _client_ with one sensor
 
![The web page, showing readings from all three machines](../img/temperature-machine-alt.png)

## Hardware

Build it yourself with the following.

* Raspberry Pi with wifi, such as the [Raspberry Pi Zero W](https://shop.pimoroni.com/products/raspberry-pi-zero-w)
* MicroSD card, 8 GB or more
* DS18B20 1-Wire temperature sensor
* 4.7k Ω resistor
* 2.54mm header strip
* Some jumper wires, or otherwise recycled wires with connectors

**Optional extras:** a case, and a USB to TTL serial connection for setting up without a screen, such as the [Adafruit console cable](https://www.adafruit.com/product/954). See my post on using a [Pi Console Lead](http://baddotrobot.com/blog/2015/12/28/pi-console-lead/). If you're connecting several sensors, look at the [add-on board](add-on_board.html). To see the temperatures without opening the web page, add an [external display](display.html).
