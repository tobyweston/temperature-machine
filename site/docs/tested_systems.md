---
layout: docs
title: Tested systems
---

# Tested systems

Which Raspberry Pis and versions of Raspberry Pi OS (formerly Raspbian) 2.3 has been tested on, using real Pis.

2.3 isn't released yet. These tests used builds from 31 December 2026 and 1 January 2027, and the upgrade tests will be repeated with the final package.

## Installing and running

| Pi | System | Used as | New install | Records | Draws charts | Restarts after a reboot |
|---|---|---|---|---|---|---|
| Pi Zero (v1.2) | Stretch (9), 32-bit | Client | Not tested | Yes | Doesn't apply | Yes |
| Pi Zero (v1.2) | Stretch (9), 32-bit | Server | Not tested | Yes | Yes | Not tested |
| Pi Zero (v1.2) | Buster (10), 32-bit | Server | Not tested | Yes | Yes | Yes |
| Pi Zero (v1.2) | Trixie (13), 32-bit | Server | Yes | Yes | Yes | Yes |
| Pi 3 Model B (v1.2) | Trixie (13), 64-bit | Server | Yes | Yes, with a simulated sensor | Yes | Yes |

Not tested on a real Pi yet: Bullseye (11), Bookworm (12), and any other model. On 64-bit, a real sensor, running as a client and upgrading are also untested.

## Upgrading and going back

| System | Upgrade | Going back | Upgrading again |
|---|---|---|---|
| Stretch (9) | 2.1 to 2.3, works | 2.3 to 2.1, works | Works |
| Buster (10) | 2.2 to 2.3, works | 2.3 to 2.2.1, works | Works |

Settings were kept each time. History is kept on the server, and was checked on Buster.

History and settings copied from Buster to a new install on Trixie also worked.
