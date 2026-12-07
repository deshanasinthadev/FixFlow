import unittest
import json
from threading import Thread
from urllib.request import Request, urlopen

from prediction_api import create_server
from repair_prediction_model import fit, predict


class ModelUnitTests(unittest.TestCase):
    def test_fault_conditioned_estimates_and_abstention(self):
        # Test fixtures exercise the algorithm and are not an evaluation dataset.
        context = {"category": "laptop", "brand": "Fixture", "model": "QA"}
        rows = [
            {**context, "symptoms": "battery drains", "fault": "power", "recommendation": "Inspect battery",
             "cost_minor": 500, "minutes": 20},
            {**context, "symptoms": "flickering screen", "fault": "display", "recommendation": "Inspect panel",
             "cost_minor": 1500, "minutes": 50},
        ]
        model = fit(rows)
        power = predict(model, {**context, "symptoms": "battery drains"})
        display = predict(model, {**context, "symptoms": "flickering screen"})
        self.assertEqual((power["fault"], power["estimated_minutes"]), ("power", 20))
        self.assertEqual((display["fault"], display["estimated_cost_minor"]), ("display", 1500))
        self.assertNotEqual(power["recommendations"], display["recommendations"])
        self.assertIsNone(predict(model, {**context, "symptoms": "unseen"}))

    def test_service_returns_advisory_result_and_abstains_over_http(self):
        # Temporary in-memory model for protocol testing only.
        context = {"category": "laptop", "brand": "Fixture", "model": "QA"}
        fixture = {**context, "symptoms": "battery drains", "fault": "power", "recommendation": "Inspect battery",
                   "cost_minor": 500, "minutes": 20}
        with create_server({**fit([fixture]), "currency": "LKR"}, 0) as server:
            worker = Thread(target=server.serve_forever, daemon=True)
            worker.start()
            base = f"http://127.0.0.1:{server.server_port}"
            try:
                with urlopen(base + "/health", timeout=2) as response:
                    self.assertEqual(json.load(response)["status"], "ready")
                for symptoms, expected in [("battery drains", "power"), ("unseen", None)]:
                    request = Request(base + "/predict", data=json.dumps({**context, "symptoms": symptoms}).encode(),
                                      headers={"Content-Type": "application/json"})
                    with urlopen(request, timeout=2) as response:
                        value = json.load(response)
                    self.assertTrue(value["review_required"])
                    self.assertEqual(value["suggestion"]["fault"] if value["suggestion"] else None, expected)
            finally:
                server.shutdown()
                worker.join(timeout=2)
