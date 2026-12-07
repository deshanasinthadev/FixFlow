"""
Train the repair cost estimation model.

Algorithm: Random Forest Regressor (ensemble of decision trees averaging
their numeric predictions).
Target: cost_lkr — the estimated repair cost in Sri Lankan Rupees.

Run:  python training/train_cost_model.py
Output: ai/models/cost_model.joblib
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from sklearn.ensemble import RandomForestRegressor
from sklearn.model_selection import train_test_split

from training.data_preprocessing import encode_features, load_dataset, save_model

RANDOM_STATE = 42


def train():
    x, y = load_dataset("cost")
    x_encoded = encode_features(x, "cost")
    x_train, x_test, y_train, y_test = train_test_split(
        x_encoded, y, test_size=0.2, random_state=RANDOM_STATE
    )
    model = RandomForestRegressor(
        n_estimators=60, max_depth=12, random_state=RANDOM_STATE
    )
    model.fit(x_train, y_train)
    r2 = model.score(x_test, y_test)
    path = save_model(model, list(x_encoded.columns), "cost")
    print(f"cost model trained — test R^2 {r2:.3f}")
    print(f"saved: {path}")
    return model, x_test, y_test


if __name__ == "__main__":
    train()
