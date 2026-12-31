---
aspect: 4:3
size: 2K
model: gemini-3.1-flash-image
layout: wiring.svg
reference: ../assets/img/temperature-machine-add-on-2.jpg
---
# Wiring: a Raspberry Pi Zero W and one sensor

```text
SUBJECT
A Raspberry Pi Zero W seen from directly above, wired to a DS18B20 temperature sensor. It teaches people which pins to
use, so the wiring must match the layout guide exactly. The board is the main object; the sensor is much smaller.

THE BOARD
A long thin green board with rounded corners and a hole in each corner. Two rows of 20 gold pins run along its bottom
edge. A square black chip sits in the middle, with a smaller silver one beside it. Three small silver sockets sit on
the top edge. A silver memory card slot is at the right end and a thin pale connector at the left end.

THE WIRES, the most important part
Exactly three wires, and every one starts at a pin in the UPPER of the two rows of pins:
- red, from the first pin at the far right, marked 1
- yellow, from the fourth pin from the right, marked 7
- black, from the fifth pin from the right, marked 9
Each wire passes between the pins of the lower row, leaves the bottom edge of the board, and curves left to the
sensor. They never cross or touch. One beige resistor with coloured bands bridges the red and yellow wires, joined to
each by a short grey lead. It does not touch the black wire.

THE SENSOR
A short black sleeve that all three wires enter from the right, then a rounded stainless steel tube pointing left.

LABELS, exactly these
1, 7 and 9 in small round tags in the colour of their wire, and 4.7 kΩ beside the resistor. The board has no lettering.

GROUND
Pure white #ffffff to every edge, with no shadow on the ground.
```
