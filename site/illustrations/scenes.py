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


def pi(x, y):
    """A small Raspberry Pi with its row of gold pins."""
    return (f'<rect x="{x - 32}" y="{y - 18}" width="64" height="36" rx="7" fill="{GREEN}" stroke="{SILK}" stroke-width="4"/>'
            f'<path d="M{x - 20} {y - 8}H{x + 22}" stroke="{GOLD}" stroke-width="6" stroke-dasharray="6 6"/><rect x="{x - 8}" y="{y}" width="16" height="11" fill="{INK}"/>')


def server(x, y):
    return (f'<rect x="{x - 62}" y="{y - 26}" width="124" height="52" rx="9" fill="{GREEN}" stroke="{SILK}" stroke-width="5"/>'
            f'<text x="{x}" y="{y + 8}" font-size="24" fill="{SILK}">server</text>')


def wifi(path):
    """Dotted: readings sent to the server over the network."""
    dots = 'fill="none" stroke-linecap="round" stroke-dasharray="0 21"'
    return f'<path d="{path}" {dots} stroke="{SILK}" stroke-width="15"/><path d="{path}" {dots} stroke="{RED}" stroke-width="10"/>'


def cable(path):
    """Solid: a sensor wired to a Pi, ending in its steel probe."""
    x, y = path.split()[-2:]
    return (f'<path d="{path}" fill="none" stroke="{INK}" stroke-width="7" stroke-linecap="round"/>'
            f'<rect x="{float(x) - 8}" y="{float(y) - 6}" width="16" height="40" rx="8" fill="#c9d2cc" stroke="{INK}" stroke-width="3"/>')


def bee(x, y, size, happy, turn=0):
    """A round, fuzzy soft toy of a bee, seen from the front."""
    fur = lambda shape, colour: f'<{shape} fill="{colour}" stroke="{colour}" stroke-width="17" stroke-dasharray="0 13" stroke-linecap="round"/><{shape} fill="{colour}"/>'
    wing, body = fur('ellipse rx="40" ry="27"', SILK), fur('ellipse rx="74" ry="80"', YELLOW)
    clip = f"b{x}{y}"
    droop = 0 if happy else 26
    feelers = "".join(f'<path d="M{d * 24}-70Q{d * 30}-104 {d * 48}{-106 + droop}" fill="none" stroke="{INK}" stroke-width="6" stroke-linecap="round"/><circle cx="{d * 50}" cy="{-108 + droop}" r="11"/>' for d in (-1, 1))
    wings = "".join(f'<g transform="translate({d * 74} -14) rotate({d * (-28 if happy else 24)})">{wing}</g>' for d in (-1, 1))
    mouth = "M-11-22Q0-8 11-22" if happy else "M-10-12Q0-24 10-12"
    mood = "" if happy else (f'<path d="M-40-52-24-60M40-52 24-60" fill="none" stroke="{INK}" stroke-width="5" stroke-linecap="round"/><path d="M38-26q12 18 0 24q-12-6 0-24z" fill="#8fc3dc"/>'
                             f'<path d="M-66 8Q0 34 66 8L68 28Q0 54-68 28Z" fill="{RED}"/><path d="M26 34l26-6 8 50-26 6z" fill="{RED}"/>')
    return (f'<g transform="translate({x} {y}) rotate({turn}) scale({size})">{wings}{feelers}<ellipse cx="-26" cy="88" rx="17" ry="11"/><ellipse cx="26" cy="88" rx="17" ry="11"/>'
            f'<clipPath id="{clip}"><ellipse rx="82" ry="90"/></clipPath>{body}'
            f'<g clip-path="url(#{clip})"><path d="M-90 12Q0 38 90 12V34Q0 60-90 34ZM-90 56Q0 82 90 56V76Q0 104-90 76Z"/></g>'
            f'<circle cx="-30" cy="-36" r="7"/><circle cx="30" cy="-36" r="7"/><circle cx="-46" cy="-18" r="11" fill="#f3a08c"/><circle cx="46" cy="-18" r="11" fill="#f3a08c"/>'
            f'<path d="{mouth}" fill="none" stroke="{INK}" stroke-width="5" stroke-linecap="round"/>{mood}</g>')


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
            + f'<g fill="{DEEP}"><path d="M192 430h150v46h-12v-14H204v14h-12zM192 396h12v40h-12z"/><path d="M850 424h150v52H850zM862 388h126v40H862z"/><path d="M192 590h150v80H192zM356 540h54v130h-54z"/><path d="M850 594h154v12h-14v64h-12v-64H876v64h-12v-64h-14z"/><path d="M700 250h64v38h-64zM700 236h64v10h-64z" fill="{WOOD}"/></g>'
            f'<path d="M212 402h48v24h-48z" fill="{SILK}"/>'
            + label(600, 172, "loft", "13.5°", 200) + label(476, 320, "bedroom", "18.2°", 200) + label(722, 320, "lounge", "21.4°", 200)
            + label(498, 512, "kitchen", "20.8°", 180) + label(722, 512, "study", "19.3°", 200)
            + wifi("M872 288C970 330 1000 450 952 540") + wifi("M508 446C700 446 850 460 902 540") + wifi("M860 372C862 440 900 480 926 540") + wifi("M530 642C680 648 800 640 862 588")
            + pi(860, 268) + pi(476, 446) + pi(860, 352) + pi(498, 642) + server(927, 567))


def hives():
    flakes = "".join(f'<circle cx="{x}" cy="{y}" r="7" fill="{SILK}"/>' for x, y in ((680, 80), (760, 200), (850, 60), (1010, 110), (1120, 70), (1150, 230), (650, 300), (1110, 400), (1140, 560)))
    return (f'<rect x="600" width="600" height="800" fill="#a9cdb8"/><rect x="600" y="670" width="600" height="130" fill="{SILK}"/><circle cx="90" cy="90" r="54" fill="{GOLD}"/>{flakes}'
            + hive(300) + hive(900, f'<path d="M728 356q0-26 34-26h276q34 0 34 26z" fill="{SILK}"/>')
            + bee(300, 220, 1.2, True, -5) + bee(500, 300, .5, True, 10) + bee(92, 330, .5, True, -12) + bee(900, 206, 1.2, False, 4)
            + wifi("M704 478C680 570 540 580 514 486") + pi(716, 454) + server(508, 454)
            + label(300, 420, "hive #1", "34.0°") + label(900, 420, "hive #2", "11.5°"))


def barrel(x, y=360):
    return (f'<path d="M{x - 100} {y}h200q36 155 0 310h-200q-36-155 0-310z" fill="{GOLD}"/><path d="M{x + 44} {y}h56q36 155 0 310h-56q26-155 0-310z" fill="{WOOD}"/>'
            f'<path d="M{x - 108} {y + 34}h216l6 26h-228zM{x - 114} {y + 250}h228l-6 26h-216z" fill="{INK}"/>')


def beer():
    bubbles = "".join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{YELLOW}"/>' for x, y, r in ((130, 326, 12), (154, 292, 8), (120, 262, 6), (430, 326, 12), (456, 288, 9), (434, 252, 6)))
    bottle = lambda x, fill: f'<path d="M{x} 176V92q0-16 12-24V36h20v32q12 8 12 24v84z" fill="{fill}"/><rect x="{x}" y="112" width="44" height="34" fill="{SILK}"/>'
    glass = lambda x: f'<path d="M{x} 104h52l-7 72h-38z" fill="#f0a3a0"/>'
    bottles = "".join(bottle(x, c) for x, c in ((130, DEEP), (190, GREEN), (250, DEEP), (530, YELLOW), (590, DEEP), (650, YELLOW))) + "".join(glass(x) for x in (370, 436, 850, 916, 982))
    pint = (f'<path d="M930 330h190l-26 340H956z" fill="{SILK}"/><path d="M944 400h162l-20 256H964z" fill="{YELLOW}"/><path d="M1054 400h52l-20 256h-44z" fill="{GOLD}"/>'
            f'<path d="M922 392q-22-52 28-62 14-46 62-28 44-26 70 14 54-4 48 44 8 24-14 40H932z" fill="{SILK}"/><g fill="{SILK}"><circle cx="990" cy="560" r="8"/><circle cx="1016" cy="500" r="6"/><circle cx="1000" cy="450" r="7"/><circle cx="1034" cy="600" r="7"/></g>')
    return (f'<path d="M80 176h1040v20H80z" fill="{INK}"/>{bottles}{bubbles}' + barrel(190) + barrel(490) + barrel(780) + pint
            + cable("M760 170C760 300 220 210 220 346") + cable("M780 170C780 290 520 230 520 346") + cable("M800 170C800 250 810 270 810 346") + server(780, 148)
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
            + cable("M430 424C424 500 398 520 398 590") + cable("M490 424C496 500 522 520 522 590") + wifi("M856 446C760 520 580 516 524 430") + server(460, 398) + pi(872, 428)
            + label(286, 350, "tomatoes", "16.8°", 220) + label(634, 350, "seedlings", "18.5°", 220) + label(1020, 380, "outside", "−1.5°", 220))


scene("rooms", PALE, GREEN, house())
scene("hives", "#fbe48a", GREEN, hives())
scene("beer", RED, INK, beer())
scene("greenhouse", DEEP, SILK, greenhouse())
