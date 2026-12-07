#!/usr/bin/env python3
"""
AI/ML test — verifies the trained models and prints real input/output examples.
Run:  python tests/ai/ml_test.py        (from the repository root)
"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "ai"))

from cost_prediction import predict_cost          # noqa: E402
from fault_prediction import predict_fault        # noqa: E402
from time_prediction import predict_time          # noqa: E402

passed = 0
failed = 0


def record(name, ok, detail=""):
    global passed, failed
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + (f" — {detail}" if detail else ""))
    if ok:
        passed += 1
    else:
        failed += 1


def main():
    # 1. Fault classification
    fault = predict_fault({
        "device_type": "laptop", "brand_tier": "standard",
        "device_age_years": 3, "symptom": "battery_drains", "usage_hours_daily": 6,
    })
    record("fault prediction returns a category + confidence",
           fault["ok"] and fault["fault_category"] in [
               "battery", "display", "motherboard", "software", "storage",
               "cooling", "power_charging", "camera_audio", "connectivity"],
           json.dumps(fault["top3"][:2]))
    record("fault confidence is a probability (0..1)", 0 < fault["confidence"] <= 1)
    record("fault top3 has 3 candidates", len(fault["top3"]) == 3)

    # 2. Cost estimation
    cost = predict_cost({
        "device_type": "laptop", "fault_category": "battery",
        "brand_tier": "standard", "device_age_years": 3, "parts_quality": "standard_parts",
    })
    record("cost estimate is positive LKR", cost["ok"] and cost["estimated_cost_lkr"] > 0,
           f"{cost['estimated_cost_lkr']} LKR")

    # 3. Time estimation
    duration = predict_time({
        "device_type": "laptop", "fault_category": "motherboard",
        "workload_open_jobs": 4, "technician_skill": "senior",
    })
    record("time estimate is a sane duration (0.5..48h)",
           duration["ok"] and 0.5 <= duration["estimated_hours"] <= 48,
           f"{duration['estimated_hours']} hours")

    # 4. Different inputs give different predictions (the model is actually learning)
    cheap = predict_cost({"device_type": "smartphone", "fault_category": "software",
                          "brand_tier": "budget", "device_age_years": 1, "parts_quality": "standard_parts"})
    expensive = predict_cost({"device_type": "laptop", "fault_category": "motherboard",
                              "brand_tier": "premium", "device_age_years": 6, "parts_quality": "premium_parts"})
    record("model distinguishes cheap vs expensive repairs",
           cheap["estimated_cost_lkr"] < expensive["estimated_cost_lkr"],
           f"{cheap['estimated_cost_lkr']} < {expensive['estimated_cost_lkr']}")

    print(f"\n=== {passed}/{passed + failed} checks passed ===")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
