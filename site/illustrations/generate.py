#!/usr/bin/env python3
"""
Draws an illustration with Gemini from its brief, e.g. ./generate.py hero --variants 2

The house style in _house.md goes first, then the brief. The brief's `layout` is a plain SVG that the model restyles,
which keeps facts such as pin positions right, and `reference` is a photo of the real thing. Drafts go in
../target/illustrations with the prompt that made each. Two runs never match, so keep the one you like.
Needs GEMINI_API_KEY, ImageMagick and Google Chrome.
"""
import argparse, base64, json, os, re, subprocess, sys, tempfile, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / "target/illustrations"
ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/interactions"
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"


def read(name):
    text = (HERE / f"{name}.md").read_text()
    front = re.match(r"---\n(.*?)\n---\n", text, re.S)
    settings = dict(re.findall(r"^(\w+): (.+)$", front.group(1), re.M)) if front else {}
    return settings, re.search(r"```text\n(.*?)```", text, re.S).group(1).strip()


def attach(data, mime):
    return {"type": "image", "mime_type": mime, "data": base64.b64encode(data).decode()}


def render(svg):
    height = re.search(r'<svg[^>]* height="(\d+)"', svg.read_text())
    with tempfile.TemporaryDirectory() as folder:
        shot = Path(folder) / "guide.png"
        subprocess.run([CHROME, "--headless=new", f"--user-data-dir={folder}/chrome", "--no-first-run", "--hide-scrollbars",
                        f"--window-size=1200,{height.group(1) if height else 900}", f"--screenshot={shot}", svg.as_uri()], check=True, capture_output=True, timeout=40)
        return shot.read_bytes()


def find_image(node):
    """The first large block of base64 data, wherever it is in the response."""
    if isinstance(node, dict):
        if isinstance(node.get("data"), str) and len(node["data"]) > 2048:
            return base64.b64decode(node["data"])
        node = list(node.values())
    if isinstance(node, list):
        return next(filter(None, map(find_image, node)), None)


def main():
    options = argparse.ArgumentParser()
    options.add_argument("name")
    options.add_argument("--variants", type=int, default=1)
    options.add_argument("--model")
    options = options.parse_args()

    settings, brief = read(options.name)
    prompt = f"Create an illustration for a website.\n\n{read('_house')[1]}\n\n{brief}"
    images = []
    if "layout" in settings:
        prompt += "\n\nLAYOUT GUIDE\nThe first attached image is a plain draft. Redraw it in the house style with far more polish. "
        prompt += ("Keep its labels and overall arrangement, but add what the brief describes and improve the drawing freely."
                   if settings.get("freedom") == "loose" else "Keep its content, labels, arrangement and every connection exactly.")
        images.append(attach(render(HERE / settings["layout"]), "image/png"))
    if "reference" in settings:
        prompt += "\n\nREFERENCE\nThe last attached image is " + settings.get("shows", "a photo of the real object. Use it only to "
                   "get the look of the parts right. Do not copy its angle, background or lighting.")
        images.append(attach((HERE / settings["reference"]).read_bytes(), "image/jpeg"))
    model = options.model or settings["model"]
    body = json.dumps({"model": model, "input": [{"type": "text", "text": prompt}, *images], "response_format": {
        "type": "image", "mime_type": "image/jpeg", "aspect_ratio": settings["aspect"], "image_size": settings["size"]}}).encode()
    OUT.mkdir(parents=True, exist_ok=True)

    def draw(number):
        request = urllib.request.Request(ENDPOINT, body, {"x-goog-api-key": os.environ["GEMINI_API_KEY"], "Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(request, timeout=180) as response:
                image = find_image(json.load(response))
        except urllib.error.HTTPError as error:
            sys.exit(f"Gemini returned {error.code}: {error.read().decode(errors='replace')[:400]}")
        if not image:
            sys.exit("Gemini answered without an image")
        file = OUT / f"{options.name}_{number}.jpg"
        file.write_bytes(image)
        file.with_suffix(".prompt.txt").write_text(f"model {model}\n\n{prompt}\n")
        print(file)

    with ThreadPoolExecutor() as pool:
        list(pool.map(draw, range(1, options.variants + 1)))


if __name__ == "__main__":
    main()
