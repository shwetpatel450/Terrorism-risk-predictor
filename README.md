# Terrorism Risk Predictor

A Flask-based web app for exploring Global Terrorism Database trends and generating an estimated fatalities prediction (`nkill`) from event features.

## Features

- Flask backend with API endpoints
- Custom frontend using HTML/CSS/JavaScript
- Interactive charts and map visuals
- Machine learning prediction service for expected fatalities

## Project Structure

```text
.
|- artifacts/                 # Trained model + metadata
|- static/                    # Frontend JS/CSS
|- templates/                 # Flask HTML templates
|- model_service.py           # Model loading + prediction logic
|- server.py                  # Flask app entrypoint
|- run_server.ps1             # PowerShell helper script
|- requirements.txt
\- globalterrorismdb_0718dist.csv
```

## Getting Started

1. Install dependencies:

```bash
pip install -r requirements.txt
```

2. Start the app:

```bash
python server.py
```

3. Open in browser:

```text
http://localhost:5000
```

## Data

The app attempts to load data from these paths (first match wins):

- `data/globalterrorismdb_0718dist.csv`
- `globalterrorismdb_0718dist.csv`
- `data/cleaned_gtd_sample.csv`

## Model Artifacts

Expected artifact files:

- `artifacts/fatality_model.joblib`
- `artifacts/model_meta.joblib`

## Notes

- This project is intended for educational and analytical use.
- Predictions are model-based estimates and should not be treated as ground truth.
