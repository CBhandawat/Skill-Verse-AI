"""Turn demo/SkillVerse-demo.mp4 (vertical phone recording) into a 16:9 video for LinkedIn.

The phone sits on the left; a title panel on the right highlights the module that is playing.
Writes demo/SkillVerse-demo-landscape.mp4.
"""
import subprocess
import tempfile
from pathlib import Path

import imageio_ffmpeg
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "demo" / "SkillVerse-demo.mp4"
OUT = ROOT / "demo" / "SkillVerse-demo-landscape.mp4"

W, H = 1920, 1080
VW, VH = 434, 940                    # phone recording, scaled (780x1688 -> keeps aspect)
VX, VY = 250, (H - VH) // 2          # where the recording goes
R = 46                               # screen corner radius
BEZ = 14                             # bezel thickness

# when each module starts in the source video (seconds)
SEGMENTS = [("train", 0, 29.5), ("city", 29.5, 54), ("forge", 54, 77), ("galaxy", 77, 102), ("done", 102, 999)]
MODULES = [
    ("train", "Token Train", "Next-token prediction", "Tokens, temperature and context windows, on SmolLM2-360M."),
    ("city", "Neuron City", "Neural networks", "A network trained live. Watch backpropagation shrink the gradients."),
    ("forge", "Prompt Forge", "Prompt engineering", "Structured prompts vs. the bare task, side by side."),
    ("galaxy", "Embedding Galaxy", "Vector embeddings", "Nearest neighbours and king − man + woman ≈ queen."),
]

PAGE = """<!DOCTYPE html><html><head><style>
*{box-sizing:border-box;margin:0}
html,body{width:%(W)dpx;height:%(H)dpx;background:transparent;overflow:hidden;
 font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display","Inter",system-ui,sans-serif;color:#111318;-webkit-font-smoothing:antialiased}
svg.bg{position:absolute;inset:0}
.tx{position:absolute;left:880px;top:118px;width:900px}
.eb{font-size:20px;font-weight:650;letter-spacing:.14em;color:#4f46e5;text-transform:uppercase}
h1{font-size:62px;line-height:1.06;font-weight:750;letter-spacing:-.035em;margin:18px 0 18px}
.sub{font-size:24px;color:#646b78;line-height:1.4;max-width:820px}
.mods{margin-top:46px;display:flex;flex-direction:column;gap:12px}
.m{display:grid;grid-template-columns:48px 1fr;gap:20px;align-items:center;padding:16px 24px;border-radius:16px;border:1.5px solid transparent;opacity:.42}
.m .n{width:48px;height:48px;border-radius:12px;display:grid;place-items:center;background:#e9eaf7;color:#4f46e5;font-size:20px;font-weight:700}
.m b{display:block;font-size:27px;font-weight:680;letter-spacing:-.015em}
.m span{display:block;font-size:19px;color:#646b78;margin-top:2px}
.m i{font-style:normal;font-size:15px;font-weight:650;letter-spacing:.1em;text-transform:uppercase;color:#4f46e5;margin-left:12px;vertical-align:3px}
.m.on{opacity:1;background:#fff;border-color:#e3e6ea;box-shadow:0 10px 30px #1113180f,inset 5px 0 0 #4f46e5}
.m.on .n{background:#4f46e5;color:#fff}
.all .m{opacity:1}
.ft{position:absolute;left:880px;bottom:74px;font-size:18px;color:#8a909b;display:flex;gap:26px}
.ft b{color:#111318;font-weight:650}
.next{margin-top:22px;font-size:20px;color:#646b78;padding-left:26px}
.next b{color:#4f46e5}
</style></head><body>
<svg class="bg" width="%(W)d" height="%(H)d">
 <defs>
  <pattern id="d" width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r="1.3" fill="#dfe2e8"/></pattern>
  <filter id="sh" x="-20%%" y="-20%%" width="140%%" height="140%%"><feDropShadow dx="0" dy="24" stdDeviation="30" flood-color="#111318" flood-opacity=".22"/></filter>
 </defs>
 <path fill-rule="evenodd" fill="#f4f5f8" d="M0 0H%(W)dV%(H)dH0Z %(HOLE)s"/>
 <path fill-rule="evenodd" fill="url(#d)" d="M0 0H%(W)dV%(H)dH0Z %(OUTER)s"/>
 <path fill-rule="evenodd" fill="#15171c" filter="url(#sh)" d="%(OUTER)s %(HOLE)s"/>
 <path fill-rule="evenodd" fill="none" stroke="#2a2d35" stroke-width="2" d="%(OUTER)s"/>
</svg>
<div class="tx %(ALL)s">
 <div class="eb">SkillVerse · learn AI hands-on</div>
 <h1>See how AI works,<br>with real models running live</h1>
 <div class="sub">Four interactive modules powered by open models from Hugging Face, running locally on a Mac.</div>
 <div class="mods">%(MODS)s</div>
 %(NEXT)s
</div>
<div class="ft"><span><b>SmolLM2-360M</b> · Instruct</span><span><b>all-MiniLM-L6-v2</b></span><span><b>PyTorch</b> on Apple Silicon</span></div>
</body></html>"""


def rrect(x, y, w, h, r):
    return (f"M{x + r} {y}H{x + w - r}A{r} {r} 0 0 1 {x + w} {y + r}V{y + h - r}A{r} {r} 0 0 1 {x + w - r} {y + h}"
            f"H{x + r}A{r} {r} 0 0 1 {x} {y + h - r}V{y + r}A{r} {r} 0 0 1 {x + r} {y}Z")


def panel(active):
    mods = "".join(
        f'<div class="m{" on" if k == active else ""}"><span class="n">{i + 1}</span><div><b>{name}<i>{concept}</i></b><span>{line}</span></div></div>'
        for i, (k, name, concept, line) in enumerate(MODULES))
    nxt = '<div class="next">Coming next: <b>Data Garden</b> · <b>Agent Arena</b> · <b>Pixel Dreams</b></div>' if active == "done" else ""
    return PAGE % dict(W=W, H=H, MODS=mods, NEXT=nxt, ALL="all" if active == "done" else "",
                       HOLE=rrect(VX + 1, VY + 1, VW - 2, VH - 2, R),
                       OUTER=rrect(VX - BEZ, VY - BEZ, VW + 2 * BEZ, VH + 2 * BEZ, R + BEZ))


def main():
    tmp = Path(tempfile.mkdtemp())
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": W, "height": H})
        for k, _, _ in SEGMENTS:
            pg.set_content(panel(k))
            pg.screenshot(path=str(tmp / f"{k}.png"), omit_background=True)
        b.close()

    ff = imageio_ffmpeg.get_ffmpeg_exe()
    args = [ff, "-y", "-loglevel", "error", "-f", "lavfi", "-i", f"color=c=0xf4f5f8:s={W}x{H}:r=30", "-i", str(SRC)]
    for k, _, _ in SEGMENTS:
        args += ["-loop", "1", "-i", str(tmp / f"{k}.png")]
    f = [f"[1:v]scale={VW}:{VH}:flags=lanczos,setsar=1[ph]", f"[0:v][ph]overlay={VX}:{VY}:shortest=1[v0]"]
    last = "v0"
    for i, (k, a, z) in enumerate(SEGMENTS):
        f.append(f"[{last}][{i + 2}:v]overlay=0:0:shortest=1:enable='between(t,{a},{z})'[v{i + 1}]")
        last = f"v{i + 1}"
    f.append(f"[{last}]format=yuv420p[out]")
    args += ["-filter_complex", ";".join(f), "-map", "[out]", "-t", "113.3", "-c:v", "libx264", "-crf", "20",
             "-preset", "slow", "-color_range", "tv", "-movflags", "+faststart", str(OUT)]
    subprocess.run(args, check=True)
    print(OUT)


if __name__ == "__main__":
    main()
