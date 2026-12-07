"""
Shared data preprocessing for the FixFlow ML models.

What happens here:
  1. read a CSV dataset from ai/datasets/
  2. split features (X) and target (y)
  3. one-hot encode text columns (device_type, symptom, …) into numbers
  4. save/load trained models together with their column list, so prediction
     time uses exactly the same columns as training time.

All three models (fault, cost, time) use these helpers — one place to study.
"""
from __future__ import annotations

import os
from typing import Any, Dict, List, Tuple

import joblib
import pandas as pd

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATASETS = os.path.join(ROOT, "datasets")
MODELS = os.path.join(ROOT, "models")

# Which columns are text (one-hot encoded) and which are plain numbers,
# per model.
MODEL_FEATURES: Dict[str, Dict[str, Any]] = {
    "fault": {
        "csv": "fault_dataset.csv",
        "target": "fault_category",
        "text": ["device_type", "brand_tier", "symptom"],
        "numeric": ["device_age_years", "usage_hours_daily"],
    },
    "cost": {
        "csv": "cost_dataset.csv",
        "target": "cost_lkr",
        "text": ["device_type", "fault_category", "brand_tier", "parts_quality"],
        "numeric": ["device_age_years"],
    },
    "time": {
        "csv": "time_dataset.csv",
        "target": "hours",
        "text": ["device_type", "fault_category", "technician_skill"],
        "numeric": ["workload_open_jobs"],
    },
}


def load_dataset(model_name: str) -> Tuple[pd.DataFrame, pd.Series]:
    """Load a dataset CSV and split it into features (X) and target (y)."""
    spec = MODEL_FEATURES[model_name]
    df = pd.read_csv(os.path.join(DATASETS, spec["csv"]))
    y = df[spec["target"]]
    x = df.drop(columns=[spec["target"]])
    return x, y


def encode_features(x: pd.DataFrame, model_name: str) -> pd.DataFrame:
    """One-hot encode text columns so scikit-learn can use them."""
    spec = MODEL_FEATURES[model_name]
    return pd.get_dummies(x, columns=spec["text"])


def encode_single(sample: Dict[str, Any], columns: List[str], model_name: str) -> pd.DataFrame:
    """Encode one input sample to match the training columns exactly."""
    spec = MODEL_FEATURES[model_name]
    row = {col: float(sample.get(col, 0)) for col in spec["numeric"]}
    df = pd.DataFrame([row])
    for col in spec["text"]:
        value = str(sample.get(col, "unknown"))
        df[f"{col}_{value}"] = 1
    # Reindex to the training columns; missing dummies become 0.
    return df.reindex(columns=columns, fill_value=0)


def save_model(model: Any, columns: List[str], model_name: str) -> str:
    """Save a trained model + its feature columns as one .joblib file."""
    os.makedirs(MODELS, exist_ok=True)
    path = os.path.join(MODELS, f"{model_name}_model.joblib")
    joblib.dump({"model": model, "columns": columns}, path, compress=3)
    return path


def load_model(model_name: str) -> Dict[str, Any]:
    """Load a saved model bundle {model, columns}."""
    path = os.path.join(MODELS, f"{model_name}_model.joblib")
    return joblib.load(path)
