from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import os
from tempfile import NamedTemporaryFile

import requests

ROOT = Path(__file__).resolve().parent
CACHE = ROOT / ".cache"
MODEL = "Horizon-Labs/multilingual-toxicity-small"
MODEL_REV = "6bdda41cf23da5f6178907cf87de794f95e9cdea"
PUBLIC_TRAIN = "Horizon-Labs/civil-comments-multilingual"
PUBLIC_TRAIN_REV = "46a1a1b77c1a2be7d474123aa3f385b4a734c6e5"
PUBLIC_TEST = "textdetox/multilingual_toxicity_dataset"
PUBLIC_TEST_REV = "01907546324b0330d2d8b7669648cc18823323e5"
TEST_LANGS = "am ar de en es fr he hi hin it ja ru tt uk zh".split()
MODEL_FILES = ("config.json", "model.safetensors", "tokenizer.json",
               "tokenizer_config.json", "special_tokens_map.json")


def fetch(repo, revision, remote, local):
    dest = CACHE / local
    if not dest.is_file():
        dest.parent.mkdir(parents=True, exist_ok=True)
        temp_file = NamedTemporaryFile(dir=dest.parent, suffix=".part", delete=False)
        tmp = Path(temp_file.name)
        try:
            with temp_file as file, requests.get(
                f"https://huggingface.co/{repo}/resolve/{revision}/{remote}",
                stream=True, timeout=(15, 120)
            ) as response:
                response.raise_for_status()
                for block in response.iter_content(chunk_size=1024 * 1024):
                    file.write(block)
            os.replace(tmp, dest)
        finally:
            tmp.unlink(missing_ok=True)
    return dest


def prepare(include_data=False):
    jobs = [(MODEL, MODEL_REV, file, file) for file in MODEL_FILES]
    if include_data:
        jobs.append((f"datasets/{PUBLIC_TRAIN}", PUBLIC_TRAIN_REV, "train.parquet", "train.parquet"))
        jobs.extend(
            (f"datasets/{PUBLIC_TEST}", PUBLIC_TEST_REV,
             f"data/{lang}-00000-of-00001.parquet", f"test/{lang}.parquet")
            for lang in TEST_LANGS
        )
    with ThreadPoolExecutor(max_workers=8) as executor:
        list(executor.map(lambda job: fetch(*job), jobs))


if __name__ == "__main__":
    import sys
    prepare(include_data="--data" in sys.argv)
