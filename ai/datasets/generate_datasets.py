#!/usr/bin/env python3
"""
Generate the synthetic training datasets used by the FixFlow ML models.

IMPORTANT: these datasets are SYNTHETIC (generated, not collected from real
repairs). They encode realistic relationships between device details, symptoms,
fault categories, repair costs (LKR) and repair durations (hours) so the models
have something meaningful to learn. Real deployment would retrain on the shop's
own repair history exported from MySQL.

Run:  python datasets/generate_datasets.py
Output: fault_dataset.csv, cost_dataset.csv, time_dataset.csv (this folder)
"""
import csv
import os
import random

random.seed(42)  # deterministic — the same data is generated every run

OUT = os.path.dirname(os.path.abspath(__file__))

DEVICE_TYPES = ["laptop", "smartphone", "tablet", "desktop", "smartwatch"]
BRAND_TIERS = ["premium", "standard", "budget"]
SYMPTOMS = [
    "battery_drains", "screen_crack", "overheating", "no_power",
    "slow_performance", "water_damage", "audio_fault", "camera_fault",
    "charging_fault", "random_reboot", "wifi_fault", "keyboard_fault",
]
FAULT_CATEGORIES = [
    "battery", "display", "motherboard", "software", "storage",
    "cooling", "power_charging", "camera_audio", "connectivity",
]

# Most likely fault for each symptom (duplicates = higher probability,
# plus a little realistic noise so the classifier has to learn).
SYMPTOM_TO_FAULT = {
    "battery_drains":  ["battery"] * 7 + ["power_charging", "software", "motherboard"],
    "screen_crack":    ["display"] * 8 + ["motherboard", "display"],
    "overheating":     ["cooling"] * 7 + ["motherboard", "battery", "software"],
    "no_power":        ["power_charging"] * 6 + ["motherboard", "battery", "power_charging", "software"],
    "slow_performance":["software"] * 6 + ["storage", "motherboard", "software", "battery"],
    "water_damage":    ["motherboard"] * 6 + ["power_charging", "display", "motherboard", "battery"],
    "audio_fault":     ["camera_audio"] * 7 + ["software", "motherboard", "connectivity"],
    "camera_fault":    ["camera_audio"] * 8 + ["motherboard", "software"],
    "charging_fault":  ["power_charging"] * 7 + ["battery", "motherboard", "software"],
    "random_reboot":   ["battery"] * 4 + ["software"] * 3 + ["motherboard", "storage", "battery"],
    "wifi_fault":      ["connectivity"] * 7 + ["software", "motherboard", "connectivity"],
    "keyboard_fault":  ["connectivity"] * 5 + ["display", "motherboard", "software", "connectivity", "battery"],
}

# Repair cost base (LKR) per fault category.
COST_BASE = {
    "battery": 8000, "display": 15000, "motherboard": 35000, "software": 5000,
    "storage": 12000, "cooling": 7000, "power_charging": 9000,
    "camera_audio": 10000, "connectivity": 6000,
}
DEVICE_COST_MULT = {"laptop": 1.4, "smartphone": 1.0, "tablet": 1.1, "desktop": 1.2, "smartwatch": 0.8}
TIER_COST_MULT = {"premium": 1.5, "standard": 1.0, "budget": 0.75}
PARTS_COST_MULT = {"premium_parts": 1.4, "standard_parts": 1.0}

# Repair duration base (hours) per fault category.
TIME_BASE = {
    "battery": 1.5, "display": 2.0, "motherboard": 6.0, "software": 1.0,
    "storage": 2.0, "cooling": 1.5, "power_charging": 2.0,
    "camera_audio": 2.5, "connectivity": 1.5,
}
DEVICE_TIME_MULT = {"laptop": 1.2, "smartphone": 1.0, "tablet": 1.1, "desktop": 1.0, "smartwatch": 1.3}
SKILL_TIME_MULT = {"specialist": 0.8, "senior": 1.0, "junior": 1.3}


def write_fault_dataset(n=1200):
    """Fault classification: device details + symptom → fault category."""
    path = os.path.join(OUT, "fault_dataset.csv")
    with open(path, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["device_type", "brand_tier", "device_age_years", "symptom", "usage_hours_daily", "fault_category"])
        for _ in range(n):
            device = random.choice(DEVICE_TYPES)
            tier = random.choice(BRAND_TIERS)
            age = round(random.uniform(0, 8), 1)
            symptom = random.choice(SYMPTOMS)
            usage = random.randint(1, 16)
            fault = random.choice(SYMPTOM_TO_FAULT[symptom])
            # Older devices drift toward battery/motherboard faults a little.
            if age > 5 and random.random() < 0.15:
                fault = random.choice(["battery", "motherboard"])
            w.writerow([device, tier, age, symptom, usage, fault])
    print(f"wrote {path} ({n} rows)")


def write_cost_dataset(n=900):
    """Cost estimation: device + fault details → repair cost in LKR."""
    path = os.path.join(OUT, "cost_dataset.csv")
    with open(path, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["device_type", "fault_category", "brand_tier", "device_age_years", "parts_quality", "cost_lkr"])
        for _ in range(n):
            device = random.choice(DEVICE_TYPES)
            fault = random.choice(FAULT_CATEGORIES)
            tier = random.choice(BRAND_TIERS)
            age = round(random.uniform(0, 8), 1)
            parts = random.choice(list(PARTS_COST_MULT))
            cost = COST_BASE[fault] * DEVICE_COST_MULT[device] * TIER_COST_MULT[tier]
            cost *= (1 + 0.06 * age) * PARTS_COST_MULT[parts]
            cost *= random.uniform(0.85, 1.15)  # realistic variation
            w.writerow([device, fault, tier, age, parts, round(cost, 0)])
    print(f"wrote {path} ({n} rows)")


def write_time_dataset(n=900):
    """Time estimation: device + fault + workload → repair duration in hours."""
    path = os.path.join(OUT, "time_dataset.csv")
    with open(path, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["device_type", "fault_category", "workload_open_jobs", "technician_skill", "hours"])
        for _ in range(n):
            device = random.choice(DEVICE_TYPES)
            fault = random.choice(FAULT_CATEGORIES)
            workload = random.randint(0, 12)
            skill = random.choice(list(SKILL_TIME_MULT))
            hours = TIME_BASE[fault] * DEVICE_TIME_MULT[device]
            hours *= (1 + 0.05 * workload) * SKILL_TIME_MULT[skill]
            hours *= random.uniform(0.85, 1.15)
            w.writerow([device, fault, workload, skill, round(max(0.5, hours), 2)])
    print(f"wrote {path} ({n} rows)")


if __name__ == "__main__":
    write_fault_dataset()
    write_cost_dataset()
    write_time_dataset()
