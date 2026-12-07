"""
Train the fault classification model.

Algorithm: Random Forest Classifier (an ensemble of decision trees —
it votes across many trees trained on random subsets of the data).
Target: fault_category (battery, display, motherboard, …).

Run:  python training/train_fault_model.py
Output: ai/models/fault_model.joblib
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split

from training.data_preprocessing import encode_features, load_dataset, save_model

RANDOM_STATE = 42


def train():
    x, y = load_dataset("fault")
    x_encoded = encode_features(x, "fault")
    x_train, x_test, y_train, y_test = train_test_split(
        x_encoded, y, test_size=0.2, random_state=RANDOM_STATE, stratify=y
    )
    model = RandomForestClassifier(
        n_estimators=60, max_depth=12, random_state=RANDOM_STATE
    )
    model.fit(x_train, y_train)
    accuracy = model.score(x_test, y_test)
    path = save_model(model, list(x_encoded.columns), "fault")
    print(f"fault model trained — test accuracy {accuracy:.3f}")
    print(f"saved: {path}")
    return model, x_test, y_test


if __name__ == "__main__":
    train()
