"""Record a guided demo of SkillVerse at iPhone size.

Needs the server running (python server.py). Writes demo/SkillVerse-demo.mp4.
"""
import base64
import shutil
import subprocess
import tempfile
from pathlib import Path

import imageio_ffmpeg
from playwright.sync_api import sync_playwright

URL = "http://localhost:8000/"
W, H = 390, 844
OUT = Path(__file__).resolve().parent.parent / "demo" / "SkillVerse-demo.mp4"

OVERLAY_JS = """
(() => {
  if (document.getElementById('demo-cap')) return;
  const st = document.createElement('style');
  st.textContent = `#demo-cap{position:fixed;left:12px;right:12px;top:10px;z-index:50;background:#111318eb;color:#fff;
    font:600 15px/1.35 -apple-system,BlinkMacSystemFont,system-ui,sans-serif;text-align:center;padding:10px 14px;border-radius:12px;
    box-shadow:0 6px 20px #0004;opacity:0;transform:translateY(-8px);transition:opacity .3s,transform .3s;pointer-events:none}
    #demo-cap.on{opacity:1;transform:none}
    .demo-tap{position:fixed;z-index:60;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;
    border:3px solid #4f46e5;background:#4f46e533;pointer-events:none;animation:dtap .6s ease-out forwards}
    @keyframes dtap{from{transform:scale(.5);opacity:1}to{transform:scale(1.4);opacity:0}}`;
  document.head.appendChild(st);
  const c = document.createElement('div'); c.id = 'demo-cap'; document.body.appendChild(c);
})()
"""


def main():
    tmp = Path(tempfile.mkdtemp())
    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(viewport={"width": W, "height": H}, device_scale_factor=2, color_scheme="light")
        page = ctx.new_page()
        wait = page.wait_for_timeout

        # Chrome's own screencast gives frames at device pixels (780x1688), unlike Playwright's video recorder
        frames = []
        cdp = ctx.new_cdp_session(page)

        def on_frame(ev):
            n = len(frames)
            (tmp / f"f{n:05d}.jpg").write_bytes(base64.b64decode(ev["data"]))
            frames.append(ev["metadata"]["timestamp"])
            cdp.send("Page.screencastFrameAck", {"sessionId": ev["sessionId"]})

        cdp.on("Page.screencastFrame", on_frame)

        def overlay():
            page.evaluate(OVERLAY_JS)

        def cap(text):
            overlay()
            page.evaluate("t => { const c = document.getElementById('demo-cap'); c.textContent = t; c.classList.toggle('on', !!t) }", text)

        def ripple(x, y):
            overlay()
            page.evaluate("([x, y]) => { const d = document.createElement('div'); d.className = 'demo-tap'; d.style.left = x + 'px'; d.style.top = y + 'px'; document.body.appendChild(d); setTimeout(() => d.remove(), 700) }", [x, y])

        def tap(sel, pause=500):
            el = page.locator(sel).first
            el.scroll_into_view_if_needed()
            b = el.bounding_box()
            x, y = b["x"] + b["width"] / 2, b["y"] + b["height"] / 2
            ripple(x, y)
            page.mouse.click(x, y)
            wait(pause)

        def slide(sel, value, pause=700):
            el = page.locator(sel).first
            el.scroll_into_view_if_needed()
            b = el.bounding_box()
            lo, hi = float(el.get_attribute("min")), float(el.get_attribute("max"))
            ripple(b["x"] + 10 + (b["width"] - 20) * (value - lo) / (hi - lo), b["y"] + b["height"] / 2)
            page.evaluate("([s, v]) => { const e = document.querySelector(s); e.value = v; e.dispatchEvent(new Event('input', {bubbles: true})) }", [sel, value])
            wait(pause)

        def lets_go(caption, read=3200):
            page.wait_for_selector("#about.open", timeout=8000)
            cap(caption)
            wait(read)
            page.evaluate("document.querySelector('#about .sheet').scrollTo({top: 400, behavior: 'smooth'})")
            wait(1400)
            tap("#ab-go", 700)

        def scroll(sel, top, pause=900):
            page.evaluate("([s, t]) => document.querySelector(s).scrollTo({top: t, behavior: 'smooth'})", [sel, top])
            wait(pause)

        # ---------- Token Train ----------
        page.goto(URL + "#train")
        page.wait_for_load_state("networkidle")
        cdp.send("Page.startScreencast", {"format": "jpeg", "quality": 92, "maxWidth": W * 2, "maxHeight": H * 2, "everyNthFrame": 1})
        wait(300)
        lets_go("Token Train: how language models generate text")
        cap("Text is split into tokens, each with a vocabulary ID")
        page.fill("#tr-say", "")
        page.locator("#tr-say").type("Once upon a time, a brave little dragon", delay=55)
        wait(1500)
        cap("Generate 5 tokens, sampled one at a time")
        tap("#tr-x5", 300)
        page.wait_for_function("!document.getElementById('tr-go').disabled", timeout=30000)
        wait(1200)
        cap("Higher temperature shifts probability to rare tokens")
        slide("#tr-temp", 1.8, 1200)
        tap("#tr-go", 300)
        page.wait_for_function("!document.getElementById('tr-go').disabled", timeout=30000)
        wait(1200)
        cap("A smaller context window drops the oldest tokens")
        slide("#tr-ctx", 6, 2200)
        slide("#tr-temp", 0.8, 300)

        # ---------- Neuron City ----------
        cap("")
        tap("#t-city", 600)
        lets_go("Neuron City: a neural network trained live")
        cap("XOR data with 1 hidden neuron: training plateaus")
        tap("[data-set=xor]", 400)
        slide("#ct-n", 1, 400)
        scroll("#v-city .scroll", 0, 400)
        tap("#ct-go", 3800)
        tap("#ct-go", 500)
        cap("5 neurons, Errors view: red marks large gradients")
        slide("#ct-n", 5, 300)
        scroll("#v-city .scroll", 0, 400)
        tap("#ct-ve", 2600)
        cap("Backpropagation reduces the loss until it converges")
        tap("#ct-go", 5500)
        tap("#ct-go", 1600)
        cap("Weights view: blue positive, orange negative")
        tap("#ct-vw", 2200)

        # ---------- Prompt Forge ----------
        cap("")
        tap("#t-forge", 600)
        lets_go("Prompt Forge: structured prompts vs. the bare task")
        tap("[data-t=explain]", 500)
        cap("Baseline: the task on its own")
        tap("#fg-plain", 300)
        page.wait_for_function("!document.getElementById('fg-plain').disabled", timeout=30000)
        wait(2600)
        scroll("#v-forge .scroll", 0, 600)
        cap("Add components: role, audience, format, length")
        for k in ["role", "aud", "fmt", "len"]:
            tap(f"[data-p={k}]", 650)
        wait(600)
        cap("Run the engineered prompt")
        tap("#fg-go", 300)
        page.wait_for_function("!document.getElementById('fg-go').disabled", timeout=30000)
        wait(3200)
        cap("Compare the two answers")
        tap("#fg-sp", 2400)
        tap("#fg-sf", 2200)

        # ---------- Embedding Galaxy ----------
        cap("")
        tap("#t-galaxy", 600)
        lets_go("Embedding Galaxy: meaning as geometry")
        page.wait_for_selector("#gx-svg .star", timeout=20000)
        cap("Similar meanings cluster together")
        wait(2200)
        cap("Nearest neighbours by cosine similarity")
        star = page.evaluate("""() => { const g = [...document.querySelectorAll('#gx-svg .star')].find(g => g.textContent === 'cat');
            const b = g.querySelectorAll('circle')[2].getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2] }""")
        ripple(*star); page.mouse.click(*star); wait(2600)
        cap("Vector arithmetic: king − man + woman")
        scroll("#v-galaxy .scroll", 330, 900)
        tap("[data-m='0']", 300)
        page.wait_for_selector("#gx-svg .mring", timeout=20000)
        cap("Apply the man → woman offset to king…")
        wait(2400)
        cap("…the nearest word is queen")
        wait(2000)
        scroll("#v-galaxy .scroll", 330, 2600)
        cap("Another: puppy − dog + cat")
        tap("[data-m='2']", 300)
        page.wait_for_selector("#gx-svg .mring", timeout=20000)
        wait(3000)
        scroll("#v-galaxy .scroll", 330, 2200)

        # ---------- Map ----------
        cap("")
        tap("#t-map", 600)
        cap("Progress: exercises and upcoming modules")
        wait(1800)
        scroll("#v-map .scroll", 700, 2200)
        scroll("#v-map .scroll", 99999, 2600)
        cap("SkillVerse: learn AI hands-on with real open models")
        wait(2600)

        cdp.send("Page.stopScreencast")
        ctx.close()
        browser.close()

    # Frames arrive only when the screen changes: hold each one until the next arrives
    lines = ["ffconcat version 1.0"]
    for i, t in enumerate(frames):
        dur = (frames[i + 1] - t) if i + 1 < len(frames) else 1.5
        lines += [f"file f{i:05d}.jpg", f"duration {max(dur, 0.001):.4f}"]
    lines.append(f"file f{len(frames) - 1:05d}.jpg")
    (tmp / "list.ffconcat").write_text("\n".join(lines))
    OUT.parent.mkdir(exist_ok=True)
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    subprocess.run([ffmpeg, "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(tmp / "list.ffconcat"),
                    "-vf", f"fps=30,scale={W * 2}:{H * 2}:flags=lanczos:in_range=pc:out_range=tv,format=yuv420p", "-color_range", "tv", "-c:v", "libx264",
                    "-crf", "20", "-movflags", "+faststart", str(OUT)], check=True)
    print(len(frames), "frames")
    shutil.rmtree(tmp, ignore_errors=True)
    print(OUT)


if __name__ == "__main__":
    main()
