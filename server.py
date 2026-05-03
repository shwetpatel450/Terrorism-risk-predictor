from __future__ import annotations

from functools import lru_cache

import pandas as pd
from flask import Flask, jsonify, render_template, request

from model_service import load_dataset, load_or_train_model, predict_fatalities, train_and_save


app = Flask(__name__, static_folder="static", template_folder="templates")


@lru_cache(maxsize=1)
def get_data() -> pd.DataFrame:
    return load_dataset()


@lru_cache(maxsize=1)
def get_model_bundle():
    pipeline, metadata = load_or_train_model()
    return pipeline, metadata


def _apply_filters(df: pd.DataFrame, args) -> pd.DataFrame:
    out = df.copy()

    year_start = args.get("year_start", type=int)
    year_end = args.get("year_end", type=int)
    country = args.get("country", type=str)
    attack_type = args.get("attack_type", type=str)

    if year_start is not None:
        out = out[out["iyear"] >= year_start]
    if year_end is not None:
        out = out[out["iyear"] <= year_end]
    if country:
        out = out[out["country_txt"] == country]
    if attack_type:
        out = out[out["attacktype1_txt"] == attack_type]

    return out


def _dashboard_payload(args) -> dict:
    df = _apply_filters(get_data(), args)

    if df.empty:
        return {
            "kpis": {
                "total_incidents": 0,
                "countries": 0,
                "avg_fatalities": 0,
                "start_year": 0,
                "end_year": 0,
            },
            "charts": {
                "trend": {"years": [], "attacks": []},
                "fatalities": {"years": [], "values": []},
                "top_countries": [],
                "attack_types": [],
                "map_points": [],
            },
        }

    annual = df.groupby("iyear").size().reset_index(name="attacks")
    fatalities = df.groupby("iyear", as_index=False)["nkill"].sum()

    top_countries = df["country_txt"].value_counts().head(12).reset_index()
    top_countries.columns = ["label", "value"]

    top_types = df["attacktype1_txt"].value_counts().head(10).reset_index()
    top_types.columns = ["label", "value"]

    map_df = df.dropna(subset=["latitude", "longitude"]).copy()
    if len(map_df) > 6000:
        map_df = map_df.sample(6000, random_state=42)

    return {
        "kpis": {
            "total_incidents": int(len(df)),
            "countries": int(df["country_txt"].nunique()),
            "avg_fatalities": round(float(df["nkill"].mean()), 2),
            "start_year": int(df["iyear"].min()),
            "end_year": int(df["iyear"].max()),
        },
        "charts": {
            "trend": {
                "years": annual["iyear"].astype(int).tolist(),
                "attacks": annual["attacks"].astype(int).tolist(),
            },
            "fatalities": {
                "years": fatalities["iyear"].astype(int).tolist(),
                "values": fatalities["nkill"].round(2).tolist(),
            },
            "top_countries": top_countries.to_dict(orient="records"),
            "attack_types": top_types.to_dict(orient="records"),
            "map_points": map_df[
                ["latitude", "longitude", "country_txt", "attacktype1_txt", "iyear", "nkill"]
            ].to_dict(orient="records"),
        },
    }


@app.get("/")
def index():
    return render_template("index.html")


@app.get("/api/dashboard")
def dashboard():
    return jsonify(_dashboard_payload(request.args))


@app.get("/api/options")
def options():
    _, metadata = get_model_bundle()
    df = get_data()
    return jsonify(
        {
            **metadata["choices"],
            "years": {
                "min": int(df["iyear"].min()),
                "max": int(df["iyear"].max()),
            },
        }
    )


@app.post("/api/predict")
def predict():
    payload = request.get_json(force=True) or {}
    pipeline, _ = get_model_bundle()

    prediction = predict_fatalities(
        pipeline,
        {
            "iyear": int(payload["iyear"]),
            "imonth": int(payload["imonth"]),
            "region_txt": str(payload["region_txt"]),
            "country_txt": str(payload["country_txt"]),
            "attacktype1_txt": str(payload["attacktype1_txt"]),
            "weaptype1_txt": str(payload["weaptype1_txt"]),
            "targtype1_txt": str(payload["targtype1_txt"]),
        },
    )
    return jsonify({"predicted_fatalities": round(float(prediction), 3)})


@app.post("/api/retrain")
def retrain():
    result = train_and_save()
    get_model_bundle.cache_clear()
    get_data.cache_clear()
    return jsonify(
        {
            "status": "ok",
            "train_rows": result.metadata["train_rows"],
            "mae": round(result.metrics["mae"], 4),
            "r2": round(result.metrics["r2"], 4),
        }
    )


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=False, use_reloader=False)
