# SkillVerse AI

**See how AI works, with real models running live.**

SkillVerse is a mobile-first learning app with four hands-on modules. Each one runs a real open model from Hugging Face on your own computer, so you can see how it behaves instead of reading about it.

![SkillVerse demo: Token Train, Neuron City, Prompt Forge and Embedding Galaxy](demo/preview.gif)

▶️ **Full demo (1:53):** [download MP4, 16:9](https://github.com/CBhandawat/Skill-Verse-AI/raw/main/demo/SkillVerse-demo-landscape.mp4) · [vertical phone version](https://github.com/CBhandawat/Skill-Verse-AI/raw/main/demo/SkillVerse-demo.mp4)

## Modules

| Module | Concept | What you do |
|---|---|---|
| 🔤 **Token Train** | Next-token prediction | Type text and watch it split into tokens with their vocabulary IDs. SmolLM2-360M scores all 49,152 possible next tokens and samples one. Change the **temperature** to push probability into the long tail, and shrink the **context window** to drop old tokens. |
| 🧠 **Neuron City** | Neural networks | A 2 → *N* → 1 network trains live in the browser. With 1 hidden neuron, the XOR dataset plateaus; with 5, it converges. The **Errors** view colours each connection by its gradient, so you can watch backpropagation reduce the loss. |
| 🛠️ **Prompt Forge** | Prompt engineering | Add a role, audience, format, length and example to a bare task. Run both versions on SmolLM2-360M-Instruct and compare the answers side by side. A diagram shows which parts go into the system prompt and which into the user message. |
| 🌌 **Embedding Galaxy** | Vector embeddings | Words become 384-dimensional vectors (all-MiniLM-L6-v2), drawn on a 2D map. Find nearest neighbours by cosine similarity, and try **vector arithmetic**: king − man + woman ≈ queen. |

There is also a **Progress** tab with 13 exercises. Coming next: Data Garden (bias and overfitting), Agent Arena (tool use and planning) and Pixel Dreams (diffusion).

## Run it

You need Python 3.10+ and about 1.5 GB of disk space for the models. It's fastest on an Apple Silicon Mac (it uses PyTorch's MPS backend), and also runs on CPU.

```bash
git clone https://github.com/CBhandawat/Skill-Verse-AI.git
cd Skill-Verse-AI
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python scripts/download_models.py   # downloads the 3 models into ./hf-models
python server.py
```

Then open **http://localhost:8000**.

### On your iPhone

```bash
python server.py --lan
```

The server prints a Wi-Fi address such as `http://192.168.1.20:8000`. Open it in Safari on a phone on the same network, then tap **Share → Add to Home Screen** to use it like an app.

## How it works

```
app/            the web app: plain HTML, CSS and JavaScript, no build step
  index.html    layout and styles (light and dark mode)
  core.js       tabs, progress, About sheets
  train.js      Token Train          → POST /api/step
  city.js       Neuron City          (the network trains in the browser, no server needed)
  forge.js      Prompt Forge         → POST /api/forge
  galaxy.js     Embedding Galaxy     → POST /api/embed, /api/analogy
server.py       Python standard-library HTTP server + PyTorch/Transformers
scripts/
  download_models.py   fetches the models from Hugging Face
  record_demo.py       records the phone demo video (Playwright)
  make_landscape.py    turns it into the 16:9 video
```

| Model | Used by | Size |
|---|---|---|
| [HuggingFaceTB/SmolLM2-360M](https://huggingface.co/HuggingFaceTB/SmolLM2-360M) | Token Train | 362M parameters |
| [HuggingFaceTB/SmolLM2-360M-Instruct](https://huggingface.co/HuggingFaceTB/SmolLM2-360M-Instruct) | Prompt Forge | 362M parameters |
| [sentence-transformers/all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) | Embedding Galaxy | 22M parameters, 384 dimensions |

Everything runs locally: no API keys, and nothing you type leaves your computer.

### Re-recording the demo

```bash
pip install -r requirements-demo.txt
python -m playwright install chromium
python server.py &                 # the recorder drives the running app
python scripts/record_demo.py      # → demo/SkillVerse-demo.mp4 (vertical)
python scripts/make_landscape.py   # → demo/SkillVerse-demo-landscape.mp4 (16:9)
```

## License

[Apache 2.0](LICENSE)
