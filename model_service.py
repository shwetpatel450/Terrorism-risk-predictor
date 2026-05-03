from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, r2_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder

MODEL_PATH = Path("artifacts/fatality_model.joblib")
META_PATH = Path("artifacts/model_meta.joblib")

FEATURES = [
    "iyear",
    "imonth",
    "region_txt",
    "country_txt",
    "attacktype1_txt",
    "weaptype1_txt",
    "targtype1_txt",
]
TARGET = "nkill"


@dataclass
class TrainResult:
    pipeline: Pipeline
    metadata: dict[str, Any]
    metrics: dict[str, float]


def _resolve_data_path() -> Path:
    candidates = [
        Path("data/globalterrorismdb_0718dist.csv"),
        Path("globalterrorismdb_0718dist.csv"),
        Path("data/cleaned_gtd_sample.csv"),
    ]
    for candidate in candidates:
        if candidate.exists():
            return candidate
    raise FileNotFoundError(
        "Could not find a GTD CSV. Put the file in project root or in data/."
    )


def load_dataset() -> pd.DataFrame:
    data_path = _resolve_data_path()
    df = pd.read_csv(data_path, encoding="latin1", low_memory=False)

    for col in FEATURES + [TARGET]:
        if col not in df.columns:
            df[col] = np.nan

    df["iyear"] = pd.to_numeric(df["iyear"], errors="coerce").fillna(1970).astype(int)
    df["imonth"] = pd.to_numeric(df["imonth"], errors="coerce").fillna(1).clip(1, 12).astype(
        int
    )
    df[TARGET] = pd.to_numeric(df[TARGET], errors="coerce").fillna(0).clip(lower=0)

    cat_cols = [c for c in FEATURES if c not in {"iyear", "imonth"}]
    for col in cat_cols:
        df[col] = df[col].fillna("Unknown").astype(str)

    return df


def _build_pipeline() -> Pipeline:
    numeric_features = ["iyear", "imonth"]
    categorical_features = [c for c in FEATURES if c not in numeric_features]

    preprocessor = ColumnTransformer(
        transformers=[
            ("num", "passthrough", numeric_features),
            (
                "cat",
                OneHotEncoder(handle_unknown="ignore", sparse_output=True),
                categorical_features,
            ),
        ]
    )

    model = RandomForestRegressor(
        n_estimators=220,
        min_samples_leaf=2,
        random_state=42,
        n_jobs=1,
    )

    return Pipeline([("prep", preprocessor), ("model", model)])


def train_and_save(max_rows: int = 80000) -> TrainResult:
    df = load_dataset()[FEATURES + [TARGET]].dropna(subset=[TARGET]).copy()
    if len(df) > max_rows:
        df = df.sample(n=max_rows, random_state=42)

    X = df[FEATURES]
    y = np.log1p(df[TARGET].values)

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42
    )

    pipeline = _build_pipeline()
    pipeline.fit(X_train, y_train)

    pred_log = pipeline.predict(X_test)
    pred = np.expm1(np.maximum(pred_log, 0))
    actual = np.expm1(y_test)

    metrics = {
        "mae": float(mean_absolute_error(actual, pred)),
        "r2": float(r2_score(actual, pred)),
    }

    metadata = {
        "features": FEATURES,
        "target": TARGET,
        "choices": {
            "region_txt": sorted(df["region_txt"].dropna().astype(str).unique().tolist()),
            "country_txt": sorted(df["country_txt"].dropna().astype(str).unique().tolist()),
            "attacktype1_txt": sorted(
                df["attacktype1_txt"].dropna().astype(str).unique().tolist()
            ),
            "weaptype1_txt": sorted(
                df["weaptype1_txt"].dropna().astype(str).unique().tolist()
            ),
            "targtype1_txt": sorted(
                df["targtype1_txt"].dropna().astype(str).unique().tolist()
            ),
        },
        "train_rows": int(len(df)),
        "sampled": bool(len(load_dataset()) > len(df)),
    }

    MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(pipeline, MODEL_PATH)
    joblib.dump(metadata, META_PATH)

    return TrainResult(pipeline=pipeline, metadata=metadata, metrics=metrics)


def load_or_train_model(force_retrain: bool = False) -> tuple[Pipeline, dict[str, Any]]:
    if not force_retrain and MODEL_PATH.exists() and META_PATH.exists():
        return joblib.load(MODEL_PATH), joblib.load(META_PATH)

    result = train_and_save()
    return result.pipeline, result.metadata


def predict_fatalities(pipeline: Pipeline, payload: dict[str, Any]) -> float:
    input_df = pd.DataFrame([payload], columns=FEATURES)
    pred_log = float(pipeline.predict(input_df)[0])
    pred = float(np.expm1(max(pred_log, 0)))
    return max(0.0, pred)
