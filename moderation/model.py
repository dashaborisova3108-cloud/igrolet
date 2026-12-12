import json
import os
import unicodedata

import numpy as np
from scipy.special import expit
import torch
from transformers import AutoModelForSequenceClassification, AutoTokenizer

from resources import CACHE, MODEL_REV, ROOT, prepare

HEAD = ROOT / "head.json"
THRESHOLD = 0.5
WINDOW = 192
STRIDE = 48
IGNORED = dict.fromkeys(map(ord, "\u00ad\u200b\u2060\ufeff"))


def normalize(text):
    return " ".join(unicodedata.normalize("NFKC", text).translate(IGNORED).split())


class Moderator:
    def __init__(self, *, trained=True):
        torch.set_num_threads(int(os.environ.get("IGROLET_MOD_THREADS", "6")))
        prepare()
        self.tokenizer = AutoTokenizer.from_pretrained(CACHE, local_files_only=True)
        self.model = AutoModelForSequenceClassification.from_pretrained(
            CACHE, local_files_only=True, attn_implementation="eager"
        ).eval().requires_grad_(False)
        self.toxic = self.model.config.label2id["toxicity"]
        self.head = json.loads(HEAD.read_text(encoding="utf-8")) if trained else None
        if self.head and (self.head["model_revision"] != MODEL_REV or
                          len(self.head["delta"]) != self.model.config.hidden_size):
            raise ValueError("The trained head does not match the encoder revision.")

    @torch.inference_mode()
    def encode(self, texts):
        tokens = self.tokenizer(
            [normalize(text) for text in texts], padding=True, truncation=True,
            max_length=WINDOW, stride=STRIDE, return_overflowing_tokens=True,
            return_tensors="pt",
        )
        owners = tokens.pop("overflow_to_sample_mapping").numpy()
        features = []

        def capture(_, inputs):
            features.append(inputs[0])

        handle = self.model.classifier.register_forward_pre_hook(capture)
        try:
            logits = self.model(**tokens).logits[:, self.toxic].numpy()
        finally:
            handle.remove()
        return owners, logits, features[0].numpy()

    def scores(self, texts):
        owners, baseline, features = self.encode(texts)
        adapted = baseline + features @ self.head["delta"] + self.head["bias"]
        result = np.zeros(len(texts))
        np.maximum.at(result, owners, expit(adapted))
        return result
