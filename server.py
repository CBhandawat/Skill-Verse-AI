"""SkillVerse local server: open Hugging Face models behind a phone-sized learning app.

Models (all in ./hf-models, loaded from disk only):
  SmolLM2-360M           Token Train: next-token odds
  SmolLM2-360M-Instruct  Prompt Forge: answers to your prompts
  all-MiniLM-L6-v2       Embedding Galaxy: word meanings as points

    python server.py          # this computer only: http://localhost:8000
    python server.py --lan    # also reachable from your iPhone on the same Wi-Fi
"""
import argparse
import json
import socket
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import torch
from transformers import AutoModel, AutoModelForCausalLM, AutoTokenizer

ROOT = Path(__file__).resolve().parent
MODELS = ROOT / "hf-models"
device = "mps" if torch.backends.mps.is_available() else "cpu"
TOP_K = 5

# ---------- lazy model registry ----------
_loaded, _load_lock, run_lock = {}, threading.Lock(), threading.Lock()


def get(name):
    with _load_lock:
        if name not in _loaded:
            path = MODELS / name
            print(f"Loading {name} on {device}…", flush=True)
            tok = AutoTokenizer.from_pretrained(path)
            cls = AutoModel if "MiniLM" in name else AutoModelForCausalLM
            model = cls.from_pretrained(path, dtype=torch.float32).to(device).eval()
            _loaded[name] = (model, tok)
        return _loaded[name]


# ---------- Token Train ----------
def step(text, ctx, temp):
    model, tok = get("SmolLM2-360M")
    ids = tok.encode(text) if text else []
    window = ids[-ctx:] if ids else [tok.eos_token_id]
    with run_lock, torch.no_grad():
        logits = model(torch.tensor([window], device=device)).logits[0, -1].float().cpu()
    probs = torch.softmax(logits / temp, dim=-1)
    top_p, top_i = torch.topk(probs, TOP_K)
    pick = int(torch.multinomial(probs, 1))
    piece = lambda i: tok.decode([i])
    return {
        "tokens": [{"id": i, "t": piece(i)} for i in ids],
        "top": [{"id": int(i), "t": piece(int(i)), "p": float(p)} for p, i in zip(top_p, top_i)],
        "tail": max(0.0, 1.0 - float(top_p.sum())),
        "pick": {"id": pick, "t": piece(pick), "p": float(probs[pick])},
        "end": pick == tok.eos_token_id,
        "next_text": tok.decode(ids + [pick]),
    }


# ---------- Prompt Forge ----------
def forge(system, prompt, max_new=110):
    model, tok = get("SmolLM2-360M-Instruct")
    msgs = ([{"role": "system", "content": system}] if system else []) + [{"role": "user", "content": prompt}]
    text = tok.apply_chat_template(msgs, add_generation_prompt=True, tokenize=False)
    enc = tok(text, return_tensors="pt").to(device)
    t0 = time.time()
    with run_lock, torch.no_grad():
        out = model.generate(**enc, max_new_tokens=max_new, do_sample=False,
                             repetition_penalty=1.15, pad_token_id=tok.eos_token_id)
    new = out[0][enc["input_ids"].shape[1]:]
    return {"output": tok.decode(new, skip_special_tokens=True).strip(),
            "tokens": int(new.shape[0]), "ms": int((time.time() - t0) * 1000)}


# ---------- Embedding Galaxy ----------
SEED = ["cat", "dog", "lion", "puppy", "kitten", "pizza", "apple", "bread", "cheese", "banana",
        "train", "car", "bus", "bicycle", "airplane", "star", "moon", "planet", "sun", "rocket",
        "happy", "sad", "angry", "joyful", "computer", "robot", "phone", "internet",
        "king", "queen", "man", "woman", "prince", "princess", "boy", "girl"]
_basis = {}


def embed_raw(words):
    model, tok = get("all-MiniLM-L6-v2")
    enc = tok(words, padding=True, truncation=True, max_length=32, return_tensors="pt").to(device)
    with run_lock, torch.no_grad():
        h = model(**enc).last_hidden_state
    mask = enc["attention_mask"].unsqueeze(-1).float()
    e = (h * mask).sum(1) / mask.sum(1)
    return torch.nn.functional.normalize(e, dim=-1).cpu()


def project(e):
    if not _basis:  # fixed 2D map from the seed words, so stars don't jump when you add one
        s = embed_raw(SEED)
        mean = s.mean(0)
        _, _, v = torch.linalg.svd(s - mean, full_matrices=False)
        xy = (s - mean) @ v[:2].T
        _basis.update(mean=mean, v=v[:2], scale=float(xy.abs().max()))
    return ((e - _basis["mean"]) @ _basis["v"].T) / _basis["scale"]


def analogy(a, b, c, words):
    """Word math: a - b + c, then find the closest word that isn't one of the three."""
    e = embed_raw([a, b, c] + words)
    ea, eb, ec, ew = e[0], e[1], e[2], e[3:]
    norm = lambda v: torch.nn.functional.normalize(v, dim=0)
    mid, res = norm(ea - eb), norm(ea - eb + ec)
    sims = ew @ res
    used = {a.lower(), b.lower(), c.lower()}
    best = [{"w": words[i], "sim": float(sims[i])} for i in sims.argsort(descending=True).tolist()
            if words[i].lower() not in used][:3]
    xy = project(torch.stack([ea, mid, res])).clamp(-1.2, 1.2).tolist()
    return {"a": xy[0], "mid": xy[1], "res": xy[2], "best": best}


def embed(words):
    e = embed_raw(words)
    xy = project(e)
    return {"points": xy.clamp(-1.2, 1.2).tolist(), "sims": (e @ e.T).tolist(),
            "dims": e.shape[1], "vec": e[:, :32].tolist()}


# ---------- HTTP ----------
class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT / "app"), **kwargs)

    def send_json(self, obj, code=200):
        data = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def end_headers(self):
        if not self.path.startswith("/api/"):
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def do_GET(self):
        if self.path == "/api/info":
            model, tok = get("SmolLM2-360M")
            return self.send_json({"model": "SmolLM2-360M", "params": sum(p.numel() for p in model.parameters()),
                                   "vocab": len(tok), "device": device})
        return super().do_GET()

    def do_POST(self):
        n = int(self.headers.get("Content-Length") or 0)
        if n > 20000:
            return self.send_error(413)
        try:
            b = json.loads(self.rfile.read(n) or b"{}")
            if self.path == "/api/step":
                return self.send_json(step(str(b.get("text", ""))[:2000],
                                           max(1, min(256, int(b.get("ctx", 24)))),
                                           max(0.05, min(3.0, float(b.get("temp", 0.8))))))
            if self.path == "/api/forge":
                return self.send_json(forge(str(b.get("system", ""))[:600], str(b.get("prompt", ""))[:1500]))
            if self.path == "/api/analogy":
                a, b2, c = (str(b.get(k, "")).strip()[:40] for k in "abc")
                words = [str(w)[:40] for w in b.get("words", []) if str(w).strip()][:80]
                if not (a and b2 and c and words):
                    return self.send_json({"error": "need a, b, c and words"}, 400)
                return self.send_json(analogy(a, b2, c, words))
            if self.path == "/api/embed":
                words = [str(w)[:40] for w in b.get("words", []) if str(w).strip()][:60]
                return self.send_json(embed(words) if words else {"points": [], "sims": []})
        except (ValueError, TypeError, AttributeError):
            return self.send_json({"error": "bad request"}, 400)
        self.send_error(404)

    def log_message(self, *args):
        pass


def lan_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))
        return s.getsockname()[0]
    except OSError:
        return None
    finally:
        s.close()


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8000)
    ap.add_argument("--lan", action="store_true", help="listen on your Wi-Fi so an iPhone can connect")
    a = ap.parse_args()
    get("SmolLM2-360M")
    srv = ThreadingHTTPServer(("0.0.0.0" if a.lan else "127.0.0.1", a.port), Handler)
    print(f"SkillVerse ready: http://localhost:{a.port}", flush=True)
    if a.lan and (ip := lan_ip()):
        print(f"On your iPhone (same Wi-Fi): http://{ip}:{a.port}", flush=True)
    srv.serve_forever()
