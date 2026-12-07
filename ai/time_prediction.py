"""
Time prediction — uses the trained Random Forest regressor
(ai/models/time_model.joblib) to estimate how long a repair will take (hours).

Input example:
    {"device_type": "laptop", "fault_category": "motherboard",
     "workload_open_jobs": 4, "technician_skill": "senior"}

Output example:
    {"estimated_hours": 7.2}
"""
from __future__ import annotations

from typing import Any, Dict

from training.data_preprocessing import encode_single, load_model

MODEL_NAME = "time"


def predict_time(sample: Dict[str, Any]) -> Dict[str, Any]:
    bundle = load_model(MODEL_NAME)
    model, columns = bundle["model"], bundle["columns"]
    x = encode_single(sample, columns, MODEL_NAME)
    estimate = float(model.predict(x)[0])
    return {
        "ok": True,
        "estimated_hours": round(estimate, 2),
        "model": "RandomForestRegressor",
        "input": sample,
    }
