"""
FixFlow AI service — repair diagnostics, assistant chat and ML predictions.

Two kinds of intelligence live here:
  1. A deterministic, rule-based diagnostic engine (below) that turns a
     complaint into likely causes, inspection steps and safety notes.
  2. Machine-learning models (scikit-learn Random Forests) for fault
     classification, repair cost estimation and repair time estimation —
     see fault_prediction.py, cost_prediction.py, time_prediction.py and
     the training code in training/.

It powers the AI Diagnosis and AI Assistant pages through the backend proxy
(/api/fn/runAiDiagnosis), which stores history in MySQL.

Run:  uvicorn app:app --host 0.0.0.0 --port 8090
"""
from __future__ import annotations

import re
from typing import Any, Dict, List

from fastapi import FastAPI
from pydantic import BaseModel

from cost_prediction import predict_cost
from fault_prediction import predict_fault
from time_prediction import predict_time

app = FastAPI(title="FixFlow AI Service", version="2.0.0")

MODEL = "fixflow-rules-v1 + sklearn-random-forest"
PROVIDER = "FixFlow Local AI (rule engine + Python ML)"
DISCLAIMER = (
    "Advisory output from the FixFlow local diagnostic engine. "
    "Inspect the device before quoting; always follow ESD and battery safety procedures."
)


class Device(BaseModel):
    type: str = "unknown"
    brand: str = "unknown"
    model: str = "unknown"
    serial: str | None = None


class DiagnoseRequest(BaseModel):
    device: Device = Device()
    complaint: str = ""
    observations: str | None = None
    repairId: str | None = None


class ChatRequest(BaseModel):
    prompt: str = ""
    device: Device | None = None
    complaint: str | None = None


Rule = Dict[str, Any]

RULES: List[Rule] = [
    {
        "id": "battery",
        "keywords": ["battery", "drain", "charge", "charging", "swollen", "swelling", "dies", "power off", "shutdown", "mah"],
        "causes": [
            {"rank": 1, "title": "Battery end of life", "detail": "Capacity has fallen below usable levels; voltage sags under load and the device shuts down early.", "likelihood": "high"},
            {"rank": 2, "title": "Charging circuit or DC-in fault", "detail": "A worn charge port or DC-in board can prevent charging and mimic a dead battery.", "likelihood": "medium"},
            {"rank": 3, "title": "Background power draw", "detail": "A stuck process or failing component can drain the pack faster than normal.", "likelihood": "low"},
        ],
        "inspection": [
            "Run a full charge/discharge cycle and log the measured capacity.",
            "Measure charging voltage and current at the port under load.",
            "Inspect the battery for swelling, heat marks and connector seating.",
            "Check for stuck processes or runaway CPU usage while on battery.",
        ],
        "safety": [
            "Never puncture, bend or compress a swollen battery.",
            "Disconnect the battery before probing the mainboard.",
            "Do not charge a visibly damaged battery — isolate it in a fire-safe container.",
        ],
        "parts": ["Laptop Battery 45Wh", "65W Laptop Charger", "90W Laptop Charger"],
    },
    {
        "id": "display",
        "keywords": ["screen", "display", "cracked", "crack", "bleed", "black", "flicker", "touch", "dead pixel", "no image", "lines"],
        "causes": [
            {"rank": 1, "title": "Damaged display panel", "detail": "Impact damage or panel failure — bleeding, lines or dead zones after a drop point to the assembly.", "likelihood": "high"},
            {"rank": 2, "title": "Display cable or backlight issue", "detail": "A loose eDP/ribbon cable or failing backlight can blank the screen without panel damage.", "likelihood": "medium"},
            {"rank": 3, "title": "Graphics output fault", "detail": "If an external monitor is also blank, suspect the GPU or board video path.", "likelihood": "low"},
        ],
        "inspection": [
            "Shine a light across the panel to check for a faint image (backlight test).",
            "Connect an external monitor to isolate panel vs. board.",
            "Reseat the display cable at both ends before quoting a panel.",
            "Run the touch grid test on touch devices.",
        ],
        "safety": [
            "Power down and disconnect AC power and the battery before opening the device.",
            "Glass shards from a cracked panel can cut — wear gloves.",
        ],
        "parts": ["iPhone 13 Display", "Samsung S23 Display"],
    },
    {
        "id": "liquid",
        "keywords": ["water", "liquid", "spill", "coffee", "wet", "rain", "corrosion", "rust"],
        "causes": [
            {"rank": 1, "title": "Liquid ingress corrosion", "detail": "Residue on the board creates leakage paths and shorts; damage grows over time if untreated.", "likelihood": "high"},
            {"rank": 2, "title": "Shorted power rail", "detail": "A rail shorted by liquid can prevent power-on entirely.", "likelihood": "medium"},
            {"rank": 3, "title": "Connector oxidation", "detail": "Oxidised battery/display connectors cause intermittent faults.", "likelihood": "medium"},
        ],
        "inspection": [
            "Do not power the device on — open it and inspect for residue.",
            "Clean the board with isopropyl alcohol and a soft brush; inspect under magnification.",
            "Check corrosion around the battery connector and charge IC.",
            "After cleaning, power on with a current-limited supply.",
        ],
        "safety": [
            "Disconnect the battery immediately; do not attempt to power on a wet device.",
            "Batteries exposed to liquid can short and heat — monitor them closely.",
        ],
        "parts": ["Full Service & Cleaning", "Premium Thermal Paste"],
    },
    {
        "id": "thermal",
        "keywords": ["overheat", "overheating", "hot", "thermal", "throttl", "shut down", "fan", "noise", "loud", "dust"],
        "causes": [
            {"rank": 1, "title": "Blocked heatsink or failing fan", "detail": "Dust-clogged fins or a worn fan bearing cause heat soak and thermal shutdowns.", "likelihood": "high"},
            {"rank": 2, "title": "Dried thermal paste", "detail": "Degraded paste raises CPU temperatures by 10–20°C under load.", "likelihood": "medium"},
            {"rank": 3, "title": "Sensor or board fault", "detail": "Incorrect thermal readings can force protective shutdowns.", "likelihood": "low"},
        ],
        "inspection": [
            "Log CPU/GPU temperatures at idle and under load.",
            "Inspect and clean the heatsink fins and fan blades.",
            "Reseat the heatsink with fresh thermal paste.",
            "Verify fan RPM readings in the BIOS or diagnostics.",
        ],
        "safety": [
            "Let the device cool before opening — heatsinks retain heat.",
            "Hold fans still while blowing compressed air to avoid overspinning them.",
        ],
        "parts": ["Cooling Fan (Universal)", "Premium Thermal Paste", "Full Service & Cleaning"],
    },
    {
        "id": "boot",
        "keywords": ["won't turn on", "not turning on", "no power", "dead", "boot", "won't start", "no boot", "restart", "bsod", "blue screen", "hang", "freezes", "stuck"],
        "causes": [
            {"rank": 1, "title": "Power delivery failure", "detail": "A failed charger, DC jack or power rail leaves the device completely dead.", "likelihood": "high"},
            {"rank": 2, "title": "Firmware or storage boot fault", "detail": "Corrupt firmware or a failing SSD produces hangs, loops or recovery screens.", "likelihood": "medium"},
            {"rank": 3, "title": "Memory fault", "detail": "Failing RAM causes crashes, blue screens and random restarts.", "likelihood": "medium"},
        ],
        "inspection": [
            "Test with a known-good charger and measure the DC-in voltage.",
            "Try a minimal boot (one RAM stick, no peripherals).",
            "Run memory diagnostics and a storage S.M.A.R.T. test.",
            "Reset the EC/BIOS (disconnect battery + CMOS) before condemning the board.",
        ],
        "safety": [
            "Disconnect AC power before reseating memory or storage.",
            "Use an ESD strap when handling boards.",
        ],
        "parts": ["65W Laptop Charger", "DDR4 8GB RAM Module", "512GB NVMe SSD"],
    },
    {
        "id": "storage",
        "keywords": ["slow", "storage", "disk", "ssd", "hdd", "data recovery", "files", "full", "corrupt", "format"],
        "causes": [
            {"rank": 1, "title": "Failing storage device", "detail": "Reallocated sectors and pending sector counts predict imminent drive failure.", "likelihood": "high"},
            {"rank": 2, "title": "File system corruption", "detail": "Interrupted writes or bad updates leave the file system inconsistent.", "likelihood": "medium"},
            {"rank": 3, "title": "Malware or bloat", "detail": "Background load can make a healthy machine feel unusable.", "likelihood": "low"},
        ],
        "inspection": [
            "Read S.M.A.R.T. attributes — reallocated/pending sector counts first.",
            "Back up user data before any repair attempt.",
            "Run a file system check and a full surface scan.",
            "Compare boot and application load times after cleanup.",
        ],
        "safety": [
            "Never run repair tools on a failing disk before imaging it — clone first.",
        ],
        "parts": ["512GB NVMe SSD", "1TB SATA SSD", "Data Recovery (Software)"],
    },
    {
        "id": "keyboard",
        "keywords": ["keyboard", "key", "keys", "trackpad", "touchpad", "typing", "stuck", "input"],
        "causes": [
            {"rank": 1, "title": "Keyboard or membrane failure", "detail": "Spilled liquid or wear causes dead or repeating keys.", "likelihood": "high"},
            {"rank": 2, "title": "Ribbon cable seating", "detail": "A loose keyboard/trackpad cable causes partial input loss.", "likelihood": "medium"},
            {"rank": 3, "title": "Board input controller", "detail": "Rare controller faults disable several input devices at once.", "likelihood": "low"},
        ],
        "inspection": [
            "Test in the BIOS to rule out software.",
            "Reseat the keyboard and trackpad ribbon cables.",
            "Inspect for liquid residue under the keycaps.",
        ],
        "safety": ["Disconnect the battery before removing input flex cables."],
        "parts": ["Full Service & Cleaning"],
    },
    {
        "id": "printer",
        "keywords": ["printer", "print", "ink", "cartridge", "paper jam", "5b00", "error code"],
        "causes": [
            {"rank": 1, "title": "Waste-ink absorber full", "detail": "Error 5B00 and similar codes mean the absorber counter has overflowed.", "likelihood": "high"},
            {"rank": 2, "title": "Carriage or paper-feed obstruction", "detail": "Torn paper and debris stall the carriage and trigger errors.", "likelihood": "medium"},
            {"rank": 3, "title": "Dried ink in the head", "detail": "Infrequent use dries ink in the nozzles and causes banding.", "likelihood": "medium"},
        ],
        "inspection": [
            "Read the exact error code from the panel.",
            "Inspect and clean the absorber pad; reset the counter after service.",
            "Clear the paper path and run a nozzle check.",
        ],
        "safety": ["Wear gloves — waste ink stains skin and is an irritant."],
        "parts": ["Full Service & Cleaning"],
    },
]

GENERIC_RULE: Rule = {
    "id": "general",
    "causes": [
        {"rank": 1, "title": "Intermittent hardware fault", "detail": "The reported symptom can come from several assemblies; a structured bench inspection will isolate it.", "likelihood": "medium"},
        {"rank": 2, "title": "Firmware or software issue", "detail": "Update or configuration problems can present as hardware faults.", "likelihood": "medium"},
        {"rank": 3, "title": "Power or connector problem", "detail": "Loose connectors and marginal power delivery cause inconsistent behaviour.", "likelihood": "low"},
    ],
    "inspection": [
        "Reproduce the fault and record the exact steps and error messages.",
        "Run the manufacturer hardware diagnostics.",
        "Inspect connectors and cables for damage or looseness.",
        "Check for recent drops, spills or updates before the fault appeared.",
    ],
    "safety": [
        "Disconnect AC power before opening the device.",
        "Use ESD protection when handling boards.",
    ],
    "parts": ["Full Service & Cleaning"],
}


def score(rule: Rule, text: str) -> int:
    return sum(1 for kw in rule.get("keywords", []) if kw in text)


def analyse(complaint: str, observations: str | None, device_type: str) -> Dict[str, Any]:
    text = f"{complaint} {observations or ''}".lower()
    scored = sorted(((score(rule, text), rule) for rule in RULES), key=lambda item: item[0], reverse=True)
    hits = [rule for s, rule in scored if s > 0]
    if not hits:
        hits = [GENERIC_RULE]
        confidence = 0.55
    else:
        confidence = min(0.95, 0.62 + 0.09 * scored[0][0] + (0.05 if device_type != "unknown" else 0))
    causes: List[Dict[str, Any]] = []
    for rule in hits[:2]:
        causes.extend(rule["causes"])
    causes = causes[:3]
    for index, cause in enumerate(causes, start=1):
        cause["rank"] = index
    inspection: List[str] = []
    safety: List[str] = []
    parts: List[str] = []
    for rule in hits[:2]:
        inspection.extend(rule["inspection"])
        safety.extend(rule["safety"])
        for part in rule["parts"]:
            if part not in parts:
                parts.append(part)
    return {
        "causes": causes,
        "inspectionSteps": inspection[:6],
        "safetyWarnings": safety[:4],
        "suggestedParts": parts[:4],
        "confidence": round(confidence, 2),
        "disclaimer": DISCLAIMER,
    }


@app.get("/health")
def health() -> Dict[str, Any]:
    return {"ok": True, "service": "fixflow-ai", "model": MODEL, "provider": PROVIDER}


@app.post("/diagnose")
def diagnose(request: DiagnoseRequest) -> Dict[str, Any]:
    result = analyse(request.complaint, request.observations, request.device.type)

    # Machine-learning estimates (Python ML — see ai/ folder). These are added
    # alongside the rule-based diagnosis; existing fields are unchanged.
    ml: Dict[str, Any] = {}
    try:
        fault = predict_fault({
            "device_type": request.device.type,
            "symptom": _symptom_from_text(f"{request.complaint} {request.observations or ''}"),
            "device_age_years": 2,
            "usage_hours_daily": 6,
        })
        ml["fault"] = {"fault_category": fault["fault_category"], "confidence": fault["confidence"]}
        cost = predict_cost({
            "device_type": request.device.type,
            "fault_category": fault["fault_category"],
            "brand_tier": "standard",
            "device_age_years": 2,
        })
        ml["estimated_cost_lkr"] = cost["estimated_cost_lkr"]
        duration = predict_time({
            "device_type": request.device.type,
            "fault_category": fault["fault_category"],
        })
        ml["estimated_hours"] = duration["estimated_hours"]
    except Exception as error:  # models missing → rule engine still works
        ml["error"] = str(error)

    return {"ok": True, "diagnosis": result, "ml": ml, "model": MODEL, "provider": PROVIDER}


def _symptom_from_text(text: str) -> str:
    """Map free complaint text to the closest symptom keyword for the ML model."""
    lower = text.lower()
    mapping = [
        ("battery", "battery_drains"), ("drain", "battery_drains"), ("charge", "charging_fault"),
        ("charging", "charging_fault"), ("screen", "screen_crack"), ("crack", "screen_crack"),
        ("display", "screen_crack"), ("overheat", "overheating"), ("hot", "overheating"),
        ("no power", "no_power"), ("dead", "no_power"), ("slow", "slow_performance"),
        ("water", "water_damage"), ("spill", "water_damage"), ("audio", "audio_fault"),
        ("sound", "audio_fault"), ("camera", "camera_fault"), ("reboot", "random_reboot"),
        ("wifi", "wifi_fault"), ("keyboard", "keyboard_fault"),
    ]
    for keyword, symptom in mapping:
        if keyword in lower:
            return symptom
    return "slow_performance"


@app.post("/chat")
def chat(request: ChatRequest) -> Dict[str, Any]:
    prompt = (request.prompt or "").strip()
    lower = prompt.lower()
    text = f"{lower} {request.complaint or ''}"
    device = request.device
    context = ""
    if device and device.type != "unknown":
        context = f"For the {device.brand} {device.model} ({device.type}): "

    if re.search(r"\b(hello|hi|hey|good (morning|afternoon|evening))\b", lower):
        reply = (
            "Hello! I'm the FixFlow assistant. Tell me the device and symptom — for example "
            "\"iPhone 13, no image after a drop\" — and I'll suggest inspection steps, likely "
            "causes and the parts you may need."
        )
    elif any(kw in text for kw in ["price", "cost", "quote", "charge", "how much"]):
        reply = (
            f"{context}I can suggest which parts are usually involved, but pricing depends on the "
            "inspection outcome. Check the Inventory page for current LKR prices, then build an "
            "estimate from the repair screen once the diagnosis is confirmed."
        )
    elif any(kw in text for kw in ["warranty", "claim"]):
        reply = (
            f"{context}Repairs carry a 3-month service warranty and parts carry 6–12 months by "
            "default (see Settings). If the device failed after service, open a warranty claim from "
            "the Warranties module — attach the original invoice number and the fault description."
        )
    else:
        result = analyse(prompt, request.complaint, device.type if device else "unknown")
        top = result["causes"][0]["title"] if result["causes"] else "an intermittent hardware fault"
        steps = "; ".join(result["inspectionSteps"][:2]) if result["inspectionSteps"] else "reproduce the fault and run hardware diagnostics"
        reply = (
            f"{context}the most likely cause is {top.lower()}. I would start with: {steps}. "
            "Use the AI Diagnosis screen for the full structured analysis with parts and safety "
            "notes — it saves the result to the repair history."
        )
    return {"ok": True, "response": reply, "model": MODEL, "provider": PROVIDER}


# ---------------------------------------------------------------------------
# Machine-learning prediction endpoints (Python ML — see ai/training/)
# ---------------------------------------------------------------------------

class FaultRequest(BaseModel):
    deviceType: str = "laptop"
    brandTier: str = "standard"
    deviceAgeYears: float = 2
    symptom: str = "slow_performance"
    usageHoursDaily: float = 6


class CostRequest(BaseModel):
    deviceType: str = "laptop"
    faultCategory: str = "software"
    brandTier: str = "standard"
    deviceAgeYears: float = 2
    partsQuality: str = "standard_parts"


class TimeRequest(BaseModel):
    deviceType: str = "laptop"
    faultCategory: str = "software"
    workload: float = 0
    technicianSkill: str = "senior"


@app.post("/predict/fault")
def predict_fault_endpoint(request: FaultRequest) -> Dict[str, Any]:
    """ML fault classification: device details + symptom → fault category."""
    return predict_fault({
        "device_type": request.deviceType,
        "brand_tier": request.brandTier,
        "device_age_years": request.deviceAgeYears,
        "symptom": request.symptom,
        "usage_hours_daily": request.usageHoursDaily,
    })


@app.post("/predict/cost")
def predict_cost_endpoint(request: CostRequest) -> Dict[str, Any]:
    """ML cost estimation: device + fault details → estimated repair cost (LKR)."""
    return predict_cost({
        "device_type": request.deviceType,
        "fault_category": request.faultCategory,
        "brand_tier": request.brandTier,
        "device_age_years": request.deviceAgeYears,
        "parts_quality": request.partsQuality,
    })


@app.post("/predict/time")
def predict_time_endpoint(request: TimeRequest) -> Dict[str, Any]:
    """ML time estimation: device + fault + workload → estimated repair hours."""
    return predict_time({
        "device_type": request.deviceType,
        "fault_category": request.faultCategory,
        "workload_open_jobs": request.workload,
        "technician_skill": request.technicianSkill,
    })
