"""Train a fault classifier and estimate cost/duration from labeled repair records."""

import argparse
import csv
import hashlib
import json
import math
import random
import re
from collections import Counter
from pathlib import Path

TEXT_FIELDS = ("category", "brand", "model", "symptoms")


def tokens(record):
    # Prefix words with their field so a brand and a symptom can have different weights.
    return Counter(
        f"{field}:{word}"
        for field in TEXT_FIELDS
        for word in re.findall(r"\w+", record[field].casefold())
    )


def load(path):
    with open(path, newline="", encoding="utf-8-sig") as source:
        rows = list(csv.DictReader(source))
    seen = set()
    for row in rows:
        for field in (*TEXT_FIELDS, "repair_id", "fault", "recommendation"):
            if not row.get(field, "").strip():
                raise ValueError(f"Missing {field}")
        identity = row["repair_id"].strip()
        if identity in seen:
            raise ValueError("Provide one labeled record per repair")
        seen.add(identity)
        row["cost_minor"] = int(row["cost_minor"])
        row["minutes"] = int(row["minutes"])
        if row["cost_minor"] < 0 or row["minutes"] < 1:
            raise ValueError("Expected nonnegative cost and positive repair duration")
    return rows


def fit(rows):
    labels = {}
    examples = []
    for row in rows:
        term_counts = tokens(row)
        group = labels.setdefault(row["fault"], {"documents": 0, "words": Counter()})
        group["documents"] += 1
        group["words"].update(term_counts)
        examples.append({
            "tokens": list(term_counts), "fault": row["fault"],
            "cost_minor": row["cost_minor"], "minutes": row["minutes"],
            "recommendation": row["recommendation"],
        })
    vocabulary = sorted({word for group in labels.values() for word in group["words"]})
    return {"labels": labels, "vocabulary": vocabulary, "examples": examples}


def predict(model, record):
    query = tokens(record)
    vocabulary = set(model["vocabulary"])
    if not any(word.startswith("symptoms:") and word in vocabulary for word in query):
        return None
    raw = {}
    total_docs = sum(group["documents"] for group in model["labels"].values())
    for label, group in model["labels"].items():
        denominator = sum(group["words"].values()) + len(vocabulary)
        raw[label] = math.log(group["documents"] / total_docs) + sum(
            count * math.log((group["words"].get(word, 0) + 1) / denominator)
            for word, count in query.items() if word in vocabulary
        )
    peak = max(raw.values())
    probabilities = {label: math.exp(score - peak) for label, score in raw.items()}
    total = sum(probabilities.values())
    ranked = sorted(probabilities, key=lambda label: (-probabilities[label], label))
    fault = ranked[0]
    # Estimate time and cost from nearby examples with the selected fault.
    query_words = set(query)
    neighbors = []
    for example in model["examples"]:
        if example["fault"] != fault:
            continue
        words = set(example["tokens"])
        similarity = len(query_words & words) / len(query_words | words)
        if similarity:
            neighbors.append((similarity, example))
    neighbors.sort(key=lambda item: item[0], reverse=True)
    neighbors = neighbors[:5]
    if not neighbors:
        return None
    weight = sum(similarity for similarity, _ in neighbors)
    return {
        "fault": fault,
        "candidates": [{"fault": label, "model_probability": probabilities[label] / total} for label in ranked[:3]],
        "estimated_cost_minor": round(sum(score * row["cost_minor"] for score, row in neighbors) / weight),
        "observed_cost_range_minor": [min(row["cost_minor"] for _, row in neighbors),
                                      max(row["cost_minor"] for _, row in neighbors)],
        "estimated_minutes": round(sum(score * row["minutes"] for score, row in neighbors) / weight),
        "recommendations": list(dict.fromkeys(row["recommendation"] for _, row in neighbors))[:3],
        "neighbor_count": len(neighbors),
    }


def train(csv_path, output, source, currency):
    rows = load(csv_path)
    groups = {}
    for row in rows:
        groups.setdefault(row["fault"], []).append(row)
    if len(groups) < 2 or any(len(group) < 3 for group in groups.values()):
        raise ValueError("Provide at least two fault classes with three distinct labeled repairs per class")
    training, evaluation = [], []
    rng = random.Random(2204)
    for label in sorted(groups):
        group = sorted(groups[label], key=lambda row: row["repair_id"])
        rng.shuffle(group)
        cutoff = max(1, len(group) // 5)
        evaluation.extend(group[:cutoff])
        training.extend(group[cutoff:])
    model = fit(training)
    assessed = [(row, predict(model, row)) for row in evaluation]
    answered = [(row, prediction) for row, prediction in assessed if prediction]
    metrics = {
        "training_rows": len(training), "held_out_rows": len(evaluation),
        "predictions": len(answered), "correct": sum(row["fault"] == result["fault"] for row, result in answered),
        "cost_mae_minor": sum(abs(row["cost_minor"] - result["estimated_cost_minor"]) for row, result in answered) / len(answered) if answered else None,
        "duration_mae_minutes": sum(abs(row["minutes"] - result["estimated_minutes"]) for row, result in answered) / len(answered) if answered else None,
    }
    model.update(source=source, currency=currency, evaluation=metrics)
    model["version"] = hashlib.sha256(json.dumps(model, sort_keys=True).encode()).hexdigest()[:16]
    Path(output).write_text(json.dumps(model, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(metrics, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("csv")
    parser.add_argument("output")
    parser.add_argument("--source", required=True)
    parser.add_argument("--currency", default="LKR")
    arguments = parser.parse_args()
    train(arguments.csv, arguments.output, arguments.source, arguments.currency)
