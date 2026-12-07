# AI implementation guide

## Follow a prediction

1. [ConnectedWorkspace.tsx](<../../frontend/connected/src/app/ConnectedWorkspace.tsx>) requests a diagnosis on a repair. The connected [Node router](../../server/index.mjs) checks JWT, account role and access to that repair. It sends category, brand, model and symptoms to Python. The Next demo also calls Python through its [AI route](../../frontend/src/app/api/ai/route.ts).
2. [prediction_api.py](../../ai/prediction_api.py) loads a JSON artifact at startup. `POST /predict` validates the input and calls `predict`. `GET /health` returns the model version and currency.
3. [repair_prediction_model.py](../../ai/repair_prediction_model.py) lowercases and counts field-prefixed words, then uses multinomial naive Bayes to rank faults. For the best fault, it compares the request to up to five same-fault training examples by Jaccard overlap. A similarity-weighted average gives cost and duration. The model returns recommendations from those examples and abstains if it finds no matching symptom vocabulary.
4. The connected API saves suggestions in `diagnostic_suggestions`. Next saves diagnosis calls in `ai_diagnostics`. The UI displays advice for a technician to review.

## Training data and evaluation

- [Demo cases](../../database/demo-data/demo-catalog.mjs) and [fixture generation](../../database/demo-data/demo-fixtures.mjs) produce **90 synthetic labeled examples**. [train_demo_model.py](../../ai/train_demo_model.py) writes them to a temporary CSV, trains the artifact and replays matching demo jobs during seeding. The temporary file is cleaned up automatically.
- The artifact is generated at `ai/artifacts/demo-model.json` and ignored by Git. Use [train-demo-model.mjs](../../scripts/setup/train-demo-model.mjs) to regenerate it without a database. Give the command an output folder to keep an existing artifact untouched.
- To train with authorized records, supply a CSV containing `repair_id,category,brand,model,symptoms,fault,recommendation,cost_minor,minutes`. Use unique repair IDs, a single currency and at least two faults with three records per fault. Remove customer identifiers from features and free-text recommendations. Store private CSV and model files in the ignored `ai/data/` and `ai/artifacts/` directories.
- `train` groups records by fault and makes a reproducible stratified split. It records the training and held-out sizes, number of predictions and correct faults, mean absolute cost error in minor units and mean absolute duration error in minutes.

~~~powershell
py -B ai/repair_prediction_model.py ai/data/labeled-repairs.csv ai/artifacts/model.json --source "Authorized repair records" --currency LKR
py -B ai/prediction_api.py ai/artifacts/model.json
py -B -m unittest discover -s ai
~~~

Model `2444b66982f19a6c` rebuilt byte-for-byte from the synthetic fixtures. Training used 75 examples and held out 15. It predicted and classified all 15 correctly in this synthetic split. Mean absolute error was about **LKR 424.39** and **11.33 minutes** on those predictions. The fixtures contain related scenario variations, so these values do not establish real-world accuracy. Scores are uncalibrated. Cost and time can drift as parts prices, shop practices and fault mix change. Real repair evaluation remains open.

## Verified HTTP example

~~~json
{
  "category": "laptop",
  "brand": "Dell",
  "model": "Latitude",
  "symptoms": "Laptop is not turning on and has no power light"
}
~~~

The local predictor returned `DC input failure`, an estimated cost of `736783` minor units (LKR 7,367.83), an observed range of LKR 6,600–8,150 and an estimate of 77 minutes. It used five neighbors and suggested checking the compatible adapter and DC input. The response included the model version and `review_required: true`.

## Chat and technician feedback

- [Copilot.tsx](<../../frontend/connected/src/app/Copilot.tsx>) sends connected chat turns to [handleCopilot](../../server/services/copilot.mjs). The service handles intents, scoped lookups, English/Sinhala/Singlish and drafts that need explicit confirmation. For suitable device questions it can call `predictDevice`. [copilot-provider.mjs](../../server/services/copilot-provider.mjs) can add general guidance through optional local Ollama.
- A technician can record a finding through `POST /api/repairs/{id}/diagnosis-review`. The [router](../../server/index.mjs) stores it in `diagnosis_reviews`. Training is a separate explicit process. The Next Business Assistant uses data summaries and rule-based question routing. Its stock forecast is based on sales and stock, and the diagnosis flow calls Python.
