# AI and machine learning

`ai/repair_prediction_model.py` fits multinomial naive Bayes on field-prefixed word counts from device category, brand, model, and symptoms. It ranks possible faults with normalized model scores. Cost and duration are similarity-weighted estimates from up to five examples with the predicted fault. Troubleshooting suggestions come from those matched records. Unknown symptom vocabulary can trigger abstention. Scores are uncalibrated and the interface labels results for technician review.

Supply anonymized, appropriately authorized CSV records with these columns.

```text
repair_id,category,brand,model,symptoms,fault,cost_minor,minutes,recommendation
```

Use distinct repair IDs, one currency, final charges in minor units and observed repair minutes. Supply a traceable source label. Keep personal identifiers out of model features and recommendations. The artifact includes token vocabulary and recommendations from the training records, so store it privately. Keep data and artifacts under the ignored `ai/data` and `ai/artifacts` directories.

Training uses a fixed-seed stratified holdout and reports counts, coverage inputs and mean absolute errors for answered records. A held-out split by repair ID can still share device types or repeated descriptions across partitions. Real-world evaluation should use independent future repair records and representative class coverage.

**No project dataset was supplied.** There is no trained release artifact or measured project accuracy. Test fixtures only validate algorithm behavior. The Node API can call a configured Python service and persist the suggestion separately from financial records. A staff review records the confirmed fault and notes as a separate history entry.
