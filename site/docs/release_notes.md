---
layout: docs
title: Release notes
---

# Release notes

What changed in each version, newest first. To update, see [Updating](getting_started/installing.html#updating).

## 2.3 (not released yet)

Runs on current Raspberry Pi OS. Contents may change before release.

* Installs on Raspberry Pi OS Trixie
* Includes its own Java 11. No separate Java install
* Packaged for 32-bit and 64-bit Raspberry Pi OS
* New web page: live readings, with charts for 24 hours, 7 days and 30 days. Separate views for all sensors, a single room, and connected machines
* Optional [external display](display.html), which runs on a low cost ESP32 board with a touchscreen. Shows each room's temperature and charts, and can search for the server. Installed separately
* Starts faster on a Pi Zero: about 85 seconds, previously about 150. Applies from the second start
* Uses less memory: Java heap limited to 128 MB, previously 512 MB
* Shows each machine's operating system, model, uptime, load, temperature, memory and disk, and how often its sensors fail
* Remembers each sensor's place, in `~/.temperature/sensors.txt`, so a machine's sensors can't swap histories. Before moving to a 64-bit system, run 2.3 on the old one first and copy this file too
* One faulty sensor no longer stops a machine's other sensors from being recorded
* Keeps recording if the network is late to start ([#113](https://github.com/tobyweston/temperature-machine/issues/113))
* Live readings no longer disconnect every 60 seconds
* Remote monitoring (JMX) is off by default. It was open to the network without a password
* The web server only serves files from the `~/.temperature` folder

Upgrading:

* History and configuration are kept
* If you've edited `application.ini`, your version is kept, including the old memory and JMX settings
* Dates in the CSV export have a different format, such as `11/10/2017, 08:13` instead of `11/10/17 08:13`
* If you still see the old web page, refresh it once. Older versions told browsers to keep it for a year
* Larger download: about 60 MB including Java, previously 16 MB plus Java

Tested on a Pi Zero: upgrading from 2.1 on Stretch and 2.2 on Buster, and a new install on Trixie. Also tested as a new install on a 64-bit Pi 3 with Trixie, using a simulated sensor. See [Tested systems](tested_systems.html).

## 2.2.1

1 September 2019. Signed packages.

* The package repository is signed, so `apt-get` can verify downloads ([#84](https://github.com/tobyweston/temperature-machine/issues/84))
* The repository address changed. Existing installs need the new address and key, see [Installing](getting_started/installing.html)
* Tested on Raspbian Stretch and Buster

## 2.2

24 July 2019. Runs on Raspbian Buster.

* Uses OpenJDK 8 instead of Oracle Java 8, which was no longer supported ([#89](https://github.com/tobyweston/temperature-machine/issues/89))

## 2.1

28 May 2018. Installs without building from source.

* Packaged as a `.deb`, installed with `apt-get` ([#57](https://github.com/tobyweston/temperature-machine/issues/57))
* Runs as a service and starts on boot
* Settings moved to a configuration file, created with `temperature-machine --init`
* Readings on the web page update live ([#6](https://github.com/tobyweston/temperature-machine/issues/6))
* Export the last 24 hours as CSV ([#32](https://github.com/tobyweston/temperature-machine/issues/32))
* View the logs of the server and every client from the web page ([#21](https://github.com/tobyweston/temperature-machine/issues/21))
* Choose the timezone for charts and logs. Clients can be in different timezones ([#56](https://github.com/tobyweston/temperature-machine/issues/56))
* Shows the version each machine is running ([#22](https://github.com/tobyweston/temperature-machine/issues/22))
* Works over ethernet as well as wifi ([#16](https://github.com/tobyweston/temperature-machine/issues/16), [#17](https://github.com/tobyweston/temperature-machine/issues/17))

## 2.0

3 October 2017. Shows individual sensors.

* Switch between the average for each machine and individual sensors ([#1](https://github.com/tobyweston/temperature-machine/issues/1))
* Interactive 24 hour chart ([#5](https://github.com/tobyweston/temperature-machine/issues/5))
* Supports temperatures below zero ([#13](https://github.com/tobyweston/temperature-machine/issues/13))
* Machines that stop sending readings drop off the current temperatures after 5 minutes ([#10](https://github.com/tobyweston/temperature-machine/issues/10))
* Lists connected machines at `/connections`
* Documentation website ([#7](https://github.com/tobyweston/temperature-machine/issues/7))

## 1.0

9 March 2017. First release. Built from source.

* Records temperatures from DS18B20 sensors, up to five on each machine
* Keeps a month of history in a fixed-size [round robin database](rrd.html)
* Clients find the server on the network and send it their readings
* Web page with current temperatures and charts, averaged across each machine's sensors
