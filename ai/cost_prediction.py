"""
Cost prediction — uses the trained Random Forest regressor
(ai/models/cost_model.joblib) to estimate the repair cost in LKR.

Input example:
    {"device_type": "laptop", "fault_category": "battery",
     "brand_tier": "standard", "device_age_years": 3, "parts_quality": "standard_parts"}

Output example:
    {"estimated_cost_lkr": 12450.0, "currency": "LKR"}
"""
from __future__ import annotations

from typing import Any, Dict

from training.data_preprocessing import encode_single, load_model

MODEL_NAME = "cost"


def predict_cost(sample: Dict[str, Any]) -> Dict[str, Any]:
    bundle = load_model(MODEL_NAME)
    model, columns = bundle["model"], bundle["columns"]
    x = encode_single(sample, columns, MODEL_NAME)
    estimate = float(model.predict(x)[0])
    return {
        "ok": True,
        "estimated_cost_lkr": round(estimate, 0),
        "currency": "LKR",
        "model": "RandomForestRegressor",
        "input": sample,
    }
