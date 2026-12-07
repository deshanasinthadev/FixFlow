# Copilot model behavior

The conversational workflow controls intake and diagnostic questions. Fault prediction still uses the statistical Python model described in [AI and ML documentation](./AI_AND_ML_DOCUMENTATION.md). Training produces a model version hash based on the artifact and reports holdout counts and error metrics. The Python service reports the model version for health and predictions.

The prediction estimates cost and duration from nearby labeled cases of the predicted fault. The displayed cost range is the observed minimum and maximum among those cases. It is not a calibrated confidence interval. The result requires technician verification. No project dataset, measured accuracy, or release model has been invented. Match quality for Sinhala and Singlish inputs depends on the authorized training dataset.

With no model configured, Copilot can still collect details and serve authorized database queries. It reports predictor failure or insufficient evidence without fabricating fault, cost, or duration output.
