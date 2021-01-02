---
layout: docs
title: Add-on Board
---

# Add-on Board

Soldering the resistor to between the power and data lines of the sensor cable can be a bit tricky. Especially if you want to connect more than one sensor to your Pi (as you'd solder the resistor to two power and two data lines!).

To make things easier, I designed a (very) simple board. It lets you connect up to five sensors, all you need to do is crimp the sensor cables with the appropriate connector.

The board is available as a [Fritzing file](https://github.com/tobyweston/temperature-machine/blob/master/pizero.fzz) on the Github site. You can get PCBs manufactured pretty cheaply online, I recommend [JCL PCB](https://jlcpcb.com/). 

<mark>Failing that, <a href="https://github.com/HenrysCat">HenrysCat</a> has kindly made the boards available on his <a href="https://coolstuff.fws.store/Temperature_Machine_add-on_board/p7655610_20870085.aspx">storefront</a> for purchase. This storefront isn't associated with temperature-machine but head over to <a href="https://gitter.im/temperature-machine/Lobby#">Gitter</a> to talk to <a href="https://github.com/HenrysCat">HenrysCat</a> direct.
</mark>

<div class="row">
  <div class="col-sm-6 col-md-4">
    <div class="thumbnail">
    <a href="../img/temperature-machine-add-on-1.png">
      <img src="../img/temperature-machine-add-on-1.png" alt="The raw board">
      </a>
      <div class="caption">
        <h3>Basic PCB</h3>
        <p>Add up to five sensors with simple push-on type connectors. You just need to crimp them</p>
      </div>
    </div>
  </div>
  <div class="col-sm-6 col-md-4">
    <div class="thumbnail">
      <a href="../img/temperature-machine-add-on-2.jpg">
        <img src="../img/temperature-machine-add-on-2.jpg" alt="Using right angled headers">
      </a>
      <div class="caption">
        <h3>Adding Headers</h3>
        <p>Using right angled headers on the Pi means you can still use the remaining GPIO pins</p>
      </div>
    </div>
  </div>
</div>
<div class="row">
  <div class="col-sm-6 col-md-4">
    <div class="thumbnail">
      <a href="../img/temperature-machine-add-on-3.jpg">
         <img src="../img/temperature-machine-add-on-3.jpg" alt="Soldering directly onto the Pi Zero">
      </a>
      <div class="caption">
        <h3>Sandwich!</h3>
        <p>Soldering the three pins directly to the add-on board and using the right angled headers keeps the whole thing small</p>
      </div>
    </div>
  </div>
  <div class="col-sm-6 col-md-4">
    <div class="thumbnail">
      <a href="../img/temperature-machine-add-on-4.jpg">
         <img src="../img/temperature-machine-add-on-4.jpg" alt="Finished article">
      </a>
      <div class="caption">
        <h3>Just add Sensors</h3>
        <p>The finished article ready for sensors to be attached</p>
      </div>
    </div>
  </div>
</div>
<div class="row">
  <div class="col-sm-6 col-md-4">
    <div class="thumbnail">
      <a href="../img/temperature-machine-add-on-6.jpg">
        <img src="../img/temperature-machine-add-on-6.jpg" alt="Connected sensor">
      </a>
      <div class="caption">
        <h3>Go go go!</h3>
        <p>A single sensor connected</p>
      </div>
    </div>
  </div>
</div>

For the temperature-machine in my lounge, I mounted it behind my TV and added some [Pimoroni Blinkt!](https://shop.pimoroni.com/products/blinkt) LEDs for ambient lighting. 

<div class="row">
  <div class="col-sm-6 col-md-4">
    <div class="thumbnail">
      <a href="../img/temperature-machine-add-on-5.jpg">
        <img src="../img/temperature-machine-add-on-5.jpg" alt="Combine with Pimoroni's Blinkt LEDs">
      </a>
      <div class="caption">
        <h3>Blinky Lights</h3>
        <p>Adding Pimoroni's Blinkt! for some ambient lighting</p>
      </div>
    </div>
  </div>
</div>

