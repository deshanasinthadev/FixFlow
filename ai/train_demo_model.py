"""Train the demo model and replay the fixture diagnoses through the real predictor."""

import contextlib
import csv
import json
import sys
import tempfile
from pathlib import Path

from repair_prediction_model import predict, train


def main():
    payload = json.load(sys.stdin)
    with tempfile.TemporaryDirectory() as directory:
        csv_path = Path(directory) / "synthetic-repairs.csv"
        output = Path(directory) / "demo-model.json"
        with csv_path.open("w", newline="", encoding="utf-8") as handle:
            writer = csv.DictWriter(handle, fieldnames=payload["training"][0].keys())
            writer.writeheader()
            writer.writerows(payload["training"])
        with contextlib.redirect_stdout(sys.stderr):
            train(csv_path, output, "Synthetic Sri Lankan FixFlow demo training fixtures", "LKR")
        model = json.loads(output.read_text(encoding="utf-8"))
    results = [{
        "source": "demo_replay",
        "model_version": model["version"],
        "currency": model["currency"],
        "review_required": True,
        "suggestion": predict(model, job),
    } for job in payload["jobs"]]
    json.dump({"results": results, "model_version": model["version"], "model": model}, sys.stdout)


if __name__ == "__main__":
    main()
