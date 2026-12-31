#!/usr/bin/env python3
"""
Draws the plain SVG sketches of the scenes in "What you could measure". Run it after changing one.
They share the shapes below so that they look like one set, and they're the layout guides for the Gemini briefs.
"""
from pathlib import Path

HERE = Path(__file__).resolve().parent
GREEN, DEEP, SILK, INK, GOLD, RED, YELLOW = "#0c6b41", "#07452b", "#f6f9f5", "#16211b", "#d9b45b", "#d8232a", "#f8cd1c"
WOOD, PALE = "#b98f3a", "#d8e8d2"


def label(x, y, name, temperature, width=250):
    """The same card everywhere: the sensor's name, with its temperature below. x is the centre."""
    return (f'<g transform="translate({x - width / 2} {y})"><rect x="6" y="6" width="{width}" height="96" rx="12" fill="{INK}" opacity=".25"/>'
            f'<rect width="{width}" height="96" rx="12" fill="{SILK}"/>'
            f'<text x="{width / 2}" y="34" font-size="24">{name}</text><text x="{width / 2}" y="80" font-size="42">{temperature}</text></g>')


def scene(name, ground, floor, body):
    (HERE / f"{name}.svg").write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800" width="1200" height="800" font-family="Martian Mono, Menlo, Consolas, monospace" '
        f'font-weight="700" text-anchor="middle" fill="{INK}">\n<rect width="1200" height="800" fill="{ground}"/>'
        f'<rect y="670" width="1200" height="130" fill="{floor}"/>\n{body}\n</svg>\n')


def bee(x, y, size, happy, turn=0):
    face = ('<path d="M52-2Q62 12 74 0" />' if happy else '<path d="M52 9Q62-4 74 8"/>')
    brow = '' if happy else '<path d="M42-22 54-29M70-29 82-22"/>'
    tear = '' if happy else f'<path d="M82-4q9 13 0 18q-9-5 0-18z" fill="{SILK}" stroke="none"/>'
    return (f'<g transform="translate({x} {y}) rotate({turn}) scale({size})">'
            f'<g fill="{SILK}" stroke="{INK}" stroke-width="4"><ellipse cx="-12" cy="-46" rx="22" ry="36" transform="rotate(-24 -12 -46)"/><ellipse cx="20" cy="-46" rx="20" ry="34" transform="rotate(16 20 -46)"/></g>'
            f'<path d="M-84 0-62-10V10Z"/><ellipse rx="68" ry="38" fill="{YELLOW}" stroke="{INK}" stroke-width="4"/>'
            f'<path d="M-44-29Q-36 0-44 29L-26 35Q-18 0-26-35ZM-8-38Q0 0-8 38L12 37Q20 0 12-37Z"/>'
            f'<circle cx="60" cy="-6" r="32" fill="{GOLD}" stroke="{INK}" stroke-width="4"/><circle cx="52" cy="-12" r="5"/><circle cx="74" cy="-12" r="5"/>'
            f'<g fill="none" stroke="{INK}" stroke-width="4" stroke-linecap="round">{face}{brow}<path d="M50-36Q46-54 36-58M70-36Q76-54 86-56"/></g>{tear}</g>')


def hive(x, extra=""):
    """A box hive on legs. x is the centre."""
    boxes = "".join(f'<rect x="{x - 150}" y="{y}" width="300" height="90" fill="{GOLD}"/><rect x="{x + 100}" y="{y}" width="50" height="90" fill="{WOOD}"/>'
                    f'<rect x="{x - 40}" y="{y + 30}" width="80" height="16" rx="8" fill="{WOOD}"/>' for y in (386, 476))
    return (f'<path d="M{x - 130} 580h28v92h-28zM{x + 102} 580h28v92h-28z" fill="{INK}"/>{boxes}<rect x="{x - 170}" y="566" width="340" height="24" fill="{WOOD}"/>'
            f'<rect x="{x - 60}" y="548" width="120" height="18" rx="6" fill="{INK}"/><path d="M{x - 172} 390V356H{x + 172}V390Z" fill="{GREEN}"/><rect x="{x + 100}" y="356" width="72" height="34" fill="{DEEP}"/>{extra}')


def house():
    room = lambda x, y, w, h, fill: f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{fill}"/>'
    return (f'<rect x="800" y="70" width="60" height="150" fill="{RED}"/><path d="M600 40 1090 300H110Z" fill="{RED}"/><path d="M600 92 960 288H240Z" fill="#fbe9c0"/>'
            f'<rect x="160" y="290" width="880" height="384" fill="{DEEP}"/>'
            + room(176, 302, 416, 174, "#f7dfa0") + room(608, 302, 416, 174, "#f3b9ae") + room(176, 490, 416, 180, YELLOW) + room(608, 490, 416, 180, "#a9cdb8")
            + f'<g fill="{DEEP}"><path d="M192 430h150v46h-12v-14H204v14h-12zM192 396h12v40h-12z"/><path d="M850 424h150v52H850zM862 388h126v40H862z"/><path d="M192 590h150v80H192zM356 540h54v130h-54z"/><path d="M850 594h154v12h-14v64h-12v-64H876v64h-12v-64h-14zM896 540h76v46h-76z"/><path d="M700 250h64v38h-64zM700 236h64v10h-64z" fill="{WOOD}"/></g>'
            f'<path d="M212 402h48v24h-48z" fill="{SILK}"/><path d="M902 546h64v34h-64z" fill="{SILK}"/>'
            + label(600, 172, "loft", "13.5°", 200) + label(476, 320, "bedroom", "18.2°", 200) + label(722, 320, "lounge", "21.4°", 200)
            + label(498, 512, "kitchen", "20.8°", 180) + label(722, 512, "study", "19.3°", 200))


def hives():
    flakes = "".join(f'<circle cx="{x}" cy="{y}" r="7" fill="{SILK}"/>' for x, y in ((680, 80), (760, 200), (850, 60), (1010, 110), (1120, 70), (1150, 230), (650, 300), (1110, 400), (660, 520), (1140, 560)))
    return (f'<rect x="600" width="600" height="800" fill="#a9cdb8"/><rect x="600" y="670" width="600" height="130" fill="{SILK}"/><circle cx="90" cy="90" r="54" fill="{GOLD}"/>{flakes}'
            + hive(300) + hive(900, f'<path d="M728 356q0-26 34-26h276q34 0 34 26z" fill="{SILK}"/>')
            + bee(290, 210, 1.45, True, -8) + bee(500, 330, .55, True, 10) + bee(96, 300, .55, True, -14) + bee(880, 220, 1.45, False, 6)
            + label(300, 420, "hive #1", "34.0°") + label(900, 420, "hive #2", "11.5°"))


def barrel(x, y=360):
    return (f'<path d="M{x - 100} {y}h200q36 155 0 310h-200q-36-155 0-310z" fill="{GOLD}"/><path d="M{x + 44} {y}h56q36 155 0 310h-56q26-155 0-310z" fill="{WOOD}"/>'
            f'<path d="M{x - 108} {y + 34}h216l6 26h-228zM{x - 114} {y + 250}h228l-6 26h-216z" fill="{INK}"/>')


def beer():
    bubbles = "".join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{YELLOW}"/>' for x, y, r in ((180, 300, 12), (206, 262, 8), (170, 232, 6), (478, 300, 12), (506, 258, 9), (484, 220, 6)))
    bottle = lambda x, fill: f'<path d="M{x} 176V92q0-16 12-24V36h20v32q12 8 12 24v84z" fill="{fill}"/><rect x="{x}" y="112" width="44" height="34" fill="{SILK}"/>'
    glass = lambda x: f'<path d="M{x} 104h52l-7 72h-38z" fill="#f0a3a0"/>'
    bottles = "".join(bottle(x, c) for x, c in ((130, DEEP), (190, GREEN), (250, DEEP), (560, YELLOW), (620, DEEP), (680, YELLOW))) + "".join(glass(x) for x in (370, 436, 850, 916, 982))
    pint = (f'<path d="M930 330h190l-26 340H956z" fill="{SILK}"/><path d="M944 400h162l-20 256H964z" fill="{YELLOW}"/><path d="M1054 400h52l-20 256h-44z" fill="{GOLD}"/>'
            f'<path d="M922 392q-22-52 28-62 14-46 62-28 44-26 70 14 54-4 48 44 8 24-14 40H932z" fill="{SILK}"/><g fill="{SILK}"><circle cx="990" cy="560" r="8"/><circle cx="1016" cy="500" r="6"/><circle cx="1000" cy="450" r="7"/><circle cx="1034" cy="600" r="7"/></g>')
    return (f'<path d="M80 176h1040v20H80z" fill="{INK}"/>{bottles}{bubbles}' + barrel(190) + barrel(490) + barrel(780) + pint
            + label(190, 448, "barrel #1", "19.5°", 210) + label(490, 448, "barrel #2", "21.0°", 210) + label(780, 448, "barrel #3", "12.0°", 210))


def plant(x, fruit, height=150):
    y = 640 - height
    leaves = "".join(f'<path d="M{x} {y + i}q{d * 60}-46 {d * 78} 6q{-d * 40} 34 {-d * 78}-6z" fill="{GREEN}"/>' for i, d in ((20, 1), (46, -1), (80, 1), (104, -1)) if i < height - 40)
    dots = "".join(f'<circle cx="{x + dx}" cy="{y + dy}" r="15" fill="{RED}"/>' for dx, dy in ((36, 54), (-34, 82), (30, 112))) if fruit else ""
    return f'<rect x="{x - 4}" y="{y}" width="8" height="{height}" fill="{DEEP}"/>{leaves}{dots}<path d="M{x - 42} 612h84l-12 58h-60z" fill="{WOOD}"/>'


def greenhouse():
    stars = "".join(f'<circle cx="{x}" cy="{y}" r="4" fill="{SILK}"/>' for x, y in ((80, 210), (180, 80), (330, 50), (760, 60), (900, 130), (1130, 300), (980, 50), (60, 380)))
    return (f'{stars}<circle cx="1080" cy="120" r="54" fill="{GOLD}"/><circle cx="1058" cy="108" r="48" fill="{DEEP}"/>'
            f'<path d="M110 670V330L460 110 810 330V670Z" fill="#fbe48a"/><g fill="none" stroke="{SILK}" stroke-width="14" stroke-linejoin="round"><path d="M110 670V330L460 110 810 330V670M110 330H810M460 110V670M285 220V670M635 220V670"/></g>'
            + plant(200, True, 190) + plant(372, True, 190) + plant(548, False, 90) + plant(720, False, 90)
            + f'<path d="M930 670v-60q0-54 44-54t44 54v60z" fill="{GREEN}"/><path d="M1020 670v-90q0-70 56-70t56 70v90z" fill="{GREEN}"/><path d="M1026 556q10-46 50-46t50 46q-24-16-50-4-26-12-50 4zM934 590q8-34 40-34t40 34q-20-10-40-2-20-8-40 2z" fill="{SILK}"/>'
            + label(286, 350, "tomatoes", "16.8°", 220) + label(634, 350, "seedlings", "18.5°", 220) + label(1020, 380, "outside", "−1.5°", 220))


scene("rooms", PALE, GREEN, house())
scene("hives", YELLOW, GREEN, hives())
scene("beer", RED, INK, beer())
scene("greenhouse", DEEP, SILK, greenhouse())
