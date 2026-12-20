"""Download the three open models SkillVerse uses into ./hf-models (about 1.4 GB)."""
from pathlib import Path

from huggingface_hub import snapshot_download

ROOT = Path(__file__).resolve().parent.parent / "hf-models"
MODELS = {
    "SmolLM2-360M": "HuggingFaceTB/SmolLM2-360M",                    # Token Train
    "SmolLM2-360M-Instruct": "HuggingFaceTB/SmolLM2-360M-Instruct",  # Prompt Forge
    "all-MiniLM-L6-v2": "sentence-transformers/all-MiniLM-L6-v2",    # Embedding Galaxy
}
FILES = ["config.json", "generation_config.json", "model.safetensors", "special_tokens_map.json",
         "tokenizer.json", "tokenizer_config.json", "vocab.txt"]

for name, repo in MODELS.items():
    print(f"Downloading {repo} …")
    snapshot_download(repo, local_dir=ROOT / name, allow_patterns=FILES)
print(f"Done: models are in {ROOT}")
