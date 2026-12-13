import csv
import hashlib
import json
import time
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
import pyarrow.parquet as pq
from scipy.optimize import minimize
from scipy.special import expit

from model import HEAD, THRESHOLD, WINDOW, Moderator, normalize
from resources import CACHE, MODEL_REV, PUBLIC_TRAIN_REV, PUBLIC_TEST_REV, ROOT, TEST_LANGS, prepare

SEED = 20261213
REGULARIZATION = 0.035
TRAIN_PER_CLASS = 32
TEST_PER_CLASS = 70
LANG_CODES = dict(zip(
    "Amharic Arabic German English Spanish French Hebrew Hindi Italian Japanese Russian Tatar Ukrainian Chinese".split(),
    "am ar de en es fr he hi it ja ru tt uk zh".split(),
    strict=True,
))


def sample(rows, limit, excluded):
    groups = defaultdict(list)
    seen = set(excluded)
    for row in rows:
        key = normalize(row["text"]).casefold()
        if not 4 <= len(key) <= 260 or key in seen:
            continue
        seen.add(key)
        groups[row["language"], row["label"]].append(row)
    rng = np.random.default_rng(SEED)
    selection = []
    for group in sorted(groups):
        candidates = groups[group]
        indices = rng.permutation(len(candidates))[:limit]
        selection.extend(candidates[i] for i in indices)
    return selection


def public_training():
    fields = ["text", "source_text", "lang", "toxicity", "insult", "obscene"]
    for batch in pq.ParquetFile(CACHE / "train.parquet").iter_batches(columns=fields):
        for row in batch.to_pylist():
            lang = LANG_CODES.get(row["lang"])
            if not lang:
                continue
            relevant = max(row["insult"], row["obscene"])
            if relevant >= 0.5:
                label = 1
            elif row["toxicity"] <= 0.08 and relevant <= 0.08:
                label = 0
            else:
                continue
            yield dict(text=row["text"], language=lang, label=label, tag="public")
            yield dict(text=row["source_text"], language="en", label=label, tag="public")


def data():
    with (ROOT / "scenarios.tsv").open(encoding="utf-8", newline="") as file:
        scenarios = [dict(row, label=int(row["label"])) for row in csv.DictReader(file, delimiter="\t")]
    synthetic_train = [row for row in scenarios if row["split"] == "train"]
    synthetic_test = [row for row in scenarios if row["split"] == "test"]
    bullying_audit = [row for row in scenarios if row["split"] == "audit"]
    keys = [normalize(row["text"]).casefold() for row in scenarios]
    if len(set(keys)) != len(keys):
        raise ValueError("Duplicate synthetic text")
    public_test = sample(
        (dict(text=row["text"], language=lang, label=row["toxic"], tag="public")
         for lang in TEST_LANGS
         for row in pq.read_table(CACHE / "test" / f"{lang}.parquet").to_pylist()),
        TEST_PER_CLASS, keys,
    )
    exclusion = set(keys) | {normalize(row["text"]).casefold() for row in public_test}
    public_train = sample(public_training(), TRAIN_PER_CLASS, exclusion)
    return public_train + synthetic_train, {
        "public": public_test, "game": synthetic_test, "bullying_audit": bullying_audit,
    }


def encode(model, rows):
    ordered = sorted(rows, key=lambda row: len(row["text"]))
    batches = []
    for start in range(0, len(ordered), 24):
        texts = [row["text"] for row in ordered[start:start + 24]]
        owners, logits, features = model.encode(texts)
        if len(owners) != len(texts):
            raise ValueError("Dataset sample exceeded one token window")
        batches.append(np.column_stack((logits, features)))
        if start % 480 == 0:
            print(f"Encoded {min(start + 24, len(ordered))}/{len(ordered)}", flush=True)
    return ordered, np.concatenate(batches).astype(np.float64)


def single_window(model, rows):
    tokens = model.tokenizer([normalize(row["text"]) for row in rows],
                             truncation=False, return_length=True)
    return [row for row, length in zip(rows, tokens["length"], strict=True) if length <= WINDOW]


def fit(rows, matrix):
    labels = np.array([row["label"] for row in rows])
    weights = np.array([1.0 if row["tag"] == "public" else 8.0 for row in rows])
    weights /= weights.sum()
    original, features = matrix[:, 0], matrix[:, 1:]

    def loss(params):
        delta, bias = params[:-1], params[-1]
        logits = original + features @ delta + bias
        residual = weights * (expit(logits) - labels)
        value = weights @ (np.logaddexp(0, logits) - labels * logits)
        value += REGULARIZATION * (delta @ delta) / 2
        gradient = np.r_[features.T @ residual + REGULARIZATION * delta, residual.sum()]
        return value, gradient

    result = minimize(loss, np.zeros(matrix.shape[1]), method="L-BFGS-B", jac=True)
    if not result.success:
        raise RuntimeError(result.message)
    return result.x, {"iterations": result.nit, "loss_before": loss(np.zeros(matrix.shape[1]))[0],
                      "loss_after": result.fun}


def metrics(labels, scores):
    predicted = scores >= THRESHOLD
    tp = int(np.sum((labels == 1) & predicted))
    fp = int(np.sum((labels == 0) & predicted))
    fn = int(np.sum((labels == 1) & ~predicted))
    tn = len(labels) - tp - fp - fn

    def divide(numerator, denominator):
        return round(numerator / denominator, 4) if denominator else None

    return dict(n=len(labels), tp=tp, fp=fp, fn=fn, tn=tn,
                precision=divide(tp, tp + fp), recall=divide(tp, tp + fn),
                f1=divide(2 * tp, 2 * tp + fp + fn))


def evaluate(rows, matrix, params):
    base = expit(matrix[:, 0])
    adapted = expit(matrix[:, 0] + matrix[:, 1:] @ params[:-1] + params[-1])
    labels = np.array([row["label"] for row in rows])
    groups = {"all": np.ones(len(rows), dtype=bool)}
    for field in ("language", "tag"):
        for value in sorted({row[field] for row in rows}):
            groups[f"{field}/{value}"] = np.array([row[field] == value for row in rows])
    return {
        group: {"baseline": metrics(labels[mask], base[mask]),
                "trained": metrics(labels[mask], adapted[mask])}
        for group, mask in groups.items()
    }


def write_json(path: Path, obj):
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main(eval_only):
    start = time.perf_counter()
    prepare(include_data=True)
    train, tests = data()
    model = Moderator(trained=eval_only)
    train = single_window(model, train)
    tests = {name: single_window(model, rows) for name, rows in tests.items()}
    if eval_only:
        params = np.r_[model.head["delta"], model.head["bias"]]
        optimization = model.head["optimization"]
        if training_hash(train) != model.head["training_sha256"]:
            raise ValueError("Training data differs from the saved head.")
    else:
        train, train_matrix = encode(model, train)
        params, optimization = fit(train, train_matrix)
        write_json(HEAD, dict(model_revision=MODEL_REV, training_sha256=training_hash(train),
                              delta=params[:-1].tolist(), bias=float(params[-1]),
                              optimization=optimization))
    report = {}
    for name, rows in tests.items():
        rows, matrix = encode(model, rows)
        report[name] = evaluate(rows, matrix, params)
    counts = dict(sorted(Counter("public" if row["tag"] == "public" else "synthetic"
                                 for row in train).items()))
    write_json(ROOT / "metrics.json", dict(
        model_revision=MODEL_REV, public_train_revision=PUBLIC_TRAIN_REV,
        public_test_revision=PUBLIC_TEST_REV, threshold=THRESHOLD, seed=SEED,
        train_counts=counts, optimization=optimization, evaluation=report,
    ))
    print(json.dumps({name: groups["all"] for name, groups in report.items()}, indent=2))
    print(f"Elapsed: {time.perf_counter() - start:.1f} s")


def training_hash(rows):
    keys = sorted((row["language"], row["label"], row["text"]) for row in rows)
    return hashlib.sha256(json.dumps(keys, ensure_ascii=False).encode("utf-8")).hexdigest()


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="Train or evaluate the Игролёт moderation head.")
    parser.add_argument("--eval-only", action="store_true")
    main(parser.parse_args().eval_only)
