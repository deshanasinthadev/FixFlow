"""
Fault prediction — uses the trained Random Forest classifier
(ai/models/fault_model.joblib) to predict the most likely fault category
for a device + symptom.

Input example:
    {"device_type": "laptop", "brand_tier": "standard", "device_age_years": 3,
     "symptom": "battery_drains", "usage_hours_daily": 6}

Output example:
    {"fault_category": "battery", "confidence": 0.83, "top3": [...]}
"""
from __future__ import annotations

from typing import Any, Dict

from training.data_preprocessing import encode_single, load_model

MODEL_NAME = "fault"


def predict_fault(sample: Dict[str, Any]) -> Dict[str, Any]:
    bundle = load_model(MODEL_NAME)
    model, columns = bundle["model"], bundle["columns"]
    x = encode_single(sample, columns, MODEL_NAME)
    proba = model.predict_proba(x)[0]
    order = sorted(range(len(proba)), key=lambda i: proba[i], reverse=True)
    top3 = [
        {"fault_category": model.classes_[i], "confidence": round(float(proba[i]), 3)}
        for i in order[:3]
    ]
    return {
        "ok": True,
        "fault_category": top3[0]["fault_category"],
        "confidence": top3[0]["confidence"],
        "top3": top3,
        "model": "RandomForestClassifier",
        "input": sample,
    }
