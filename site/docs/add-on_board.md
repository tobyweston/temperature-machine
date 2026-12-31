---
layout: docs
title: Add-on Board
---

# Add-on Board

Soldering the resistor between the power and data lines of the sensor cable can be a bit tricky. Especially if you want to connect more than one sensor to your Pi (as you'd solder the resistor to two power and two data lines!).

To make things easier, I designed a (very) simple board. It lets you connect up to five sensors, all you need to do is crimp the sensor cables with the appropriate connector.

The board is available as a [Fritzing file](https://github.com/tobyweston/temperature-machine/blob/master/pizero.fzz) on the Github site. You can get PCBs manufactured pretty cheaply online, I recommend [JLCPCB](https://jlcpcb.com/). 

HenrysCat has also sold ready-made boards on [their storefront](https://coolstuff.fws.store/Temperature_Machine_add-on_board/p7655610_20870085.aspx). It isn't associated with temperature-machine, so check there whether any are left.

<div class="gallery">
<figure><a href="../img/temperature-machine-add-on-1.png"><img src="../img/temperature-machine-add-on-1.png" alt="The front and back of the bare board" loading="lazy"></a><figcaption><b>Basic PCB</b><br>Add up to five sensors with simple push-on connectors. You just need to crimp them.</figcaption></figure>
<figure><a href="../img/temperature-machine-add-on-2.jpg"><img src="../img/temperature-machine-add-on-2.jpg" alt="A Pi Zero with right-angled header pins" loading="lazy"></a><figcaption><b>Adding headers</b><br>Using right-angled headers on the Pi means you can still use the remaining GPIO pins.</figcaption></figure>
<figure><a href="../img/temperature-machine-add-on-3.jpg"><img src="../img/temperature-machine-add-on-3.jpg" alt="The add-on board mounted on a Pi Zero" loading="lazy"></a><figcaption><b>Sandwich!</b><br>Soldering the three pins directly to the add-on board and using the right-angled headers keeps the whole thing small.</figcaption></figure>
<figure><a href="../img/temperature-machine-add-on-4.jpg"><img src="../img/temperature-machine-add-on-4.jpg" alt="The finished board, showing five sets of sensor pins" loading="lazy"></a><figcaption><b>Just add sensors</b><br>The finished article, ready for sensors to be attached.</figcaption></figure>
<figure><a href="../img/temperature-machine-add-on-6.jpg"><img src="../img/temperature-machine-add-on-6.jpg" alt="The board with one sensor plugged in" loading="lazy"></a><figcaption><b>Go go go!</b><br>A single sensor connected.</figcaption></figure>
<figure><a href="../img/temperature-machine-add-on-5.jpg"><img src="../img/temperature-machine-add-on-5.jpg" alt="The board with a strip of eight LEDs along one edge" loading="lazy"></a><figcaption><b>Blinky lights</b><br>Adding Pimoroni's Blinkt! for some ambient lighting.</figcaption></figure>
</div>

For the temperature-machine in my lounge, I mounted it behind my TV and added some [Pimoroni Blinkt!](https://shop.pimoroni.com/products/blinkt) LEDs for ambient lighting.
