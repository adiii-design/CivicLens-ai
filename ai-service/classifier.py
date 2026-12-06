"""
CivicLens AI - Cloud CLIP & Modular Civic Issue Classifier

Primary mode (when HF_TOKEN is configured):
- Uses Hugging Face InferenceClient zero-shot image classification with
  `openai/clip-vit-large-patch14` (configurable via HF_MODEL_ID).
- Evaluates images against descriptive civic-issue prompts plus an unrelated/unclear
  baseline prompt. Similarity scores are treated as uncalibrated scores with a
  configurable uncertainty threshold (AI_UNCERTAINTY_THRESHOLD).

Fallback mode (when HF_TOKEN is missing or cloud inference fails):
- Explicitly labelled `demo-heuristic` mode using Pillow/NumPy visual features.
- Never presents heuristic output as a cloud AI prediction.
"""

import os
import math
import re

SUPPORTED_CATEGORIES = [
    "Roads",
    "Garbage",
    "Water Supply",
    "Drainage",
    "Electricity and Streetlights",
    "Public Infrastructure",
    "Other",
]

CLIP_LABEL_MAP = {
    "a pothole or damaged asphalt road surface": "Roads",
    "a pile of garbage, litter, or overflowing waste bin": "Garbage",
    "a water pipe leakage or clean water flooding a street": "Water Supply",
    "a clogged storm drain, sewage overflow, or drainage problem": "Drainage",
    "a broken or unlit streetlight pole": "Electricity and Streetlights",
    "damaged public infrastructure such as a bench, railing, or bridge": "Public Infrastructure",
    "a normal clean street or unrelated non-civic photo": "Other",
}

MODEL_NAME = "civic-issue-classifier"
FALLBACK_MODEL_VERSION = "1.0.0-demo-heuristic"
MODELS_DIR = os.path.join(os.path.dirname(__file__), "models")

_cloud_state = {
    "providerReachable": False,
    "inferenceVerified": False,
    "lastCloudStatus": "Not yet verified via live inference",
}

CATEGORY_KEYWORDS = {
    "Roads": ["pothole", "road", "asphalt", "pavement", "crack", "highway", "footpath", "lane"],
    "Garbage": ["garbage", "trash", "waste", "dump", "litter", "bin", "rubbish", "plastic"],
    "Water Supply": ["water", "pipe", "leak", "leakage", "tap", "mainline", "supply", "burst"],
    "Drainage": ["drain", "drainage", "sewage", "sewer", "gutter", "clogged", "manhole", "flooding"],
    "Electricity and Streetlights": ["streetlight", "light", "lamp", "pole", "wire", "spark", "dark", "electric", "outage"],
    "Public Infrastructure": ["bench", "park", "bridge", "railing", "shelter", "building", "signage", "wall"],
}


def get_uncertainty_threshold():
    try:
        val = float(os.environ.get("AI_UNCERTAINTY_THRESHOLD", "0.45"))
        return min(0.95, max(0.1, val))
    except ValueError:
        return 0.45


def get_hf_config():
    token = (os.environ.get("HF_TOKEN") or "").strip()
    model_id = (os.environ.get("HF_MODEL_ID") or "openai/clip-vit-large-patch14").strip()
    return token, model_id


def _softmax(scores):
    max_score = max(scores.values())
    exp_scores = {k: math.exp(v - max_score) for k, v in scores.items()}
    total = sum(exp_scores.values())
    return {k: v / total for k, v in exp_scores.items()}


def _predict_cloud_clip(image_bytes, token, model_id):
    from huggingface_hub import InferenceClient

    client = InferenceClient(token=token, timeout=15)
    candidate_labels = list(CLIP_LABEL_MAP.keys())
    results = client.zero_shot_image_classification(
        image=image_bytes,
        candidate_labels=candidate_labels,
        model=model_id,
    )

    if not results:
        raise ValueError("Empty response from Hugging Face InferenceClient")

    top = results[0]
    top_label = top["label"] if isinstance(top, dict) else getattr(top, "label", "")
    top_score = float(top["score"] if isinstance(top, dict) else getattr(top, "score", 0.0))

    mapped_category = CLIP_LABEL_MAP.get(top_label, "Other")
    threshold = get_uncertainty_threshold()
    is_uncertain = (top_score < threshold) or (mapped_category == "Other")

    _cloud_state["providerReachable"] = True
    _cloud_state["inferenceVerified"] = True
    _cloud_state["lastCloudStatus"] = "Cloud CLIP inference verified"

    return {
        "category": mapped_category,
        "confidence": round(min(1.0, max(0.0, top_score)), 2),
        "is_uncertain": is_uncertain,
        "mode": "cloud-clip",
        "trained_model_loaded": True,
        "model_version": model_id,
        "note": (
            "Cloud CLIP prediction may be uncertain or unrelated. Please review and select the correct category."
            if is_uncertain
            else f"Cloud zero-shot CLIP classification via {model_id}."
        ),
    }


def _predict_demo_heuristic(preprocessed, reason_prefix=""):
    features = preprocessed["features"]
    raw_scores = {
        "Roads": features["edge_density"] * 6.5 + (1.0 - features["mean_luminance"]) * 0.9,
        "Garbage": features["color_variance"] * 4.2 + features["edge_density"] * 3.5,
        "Water Supply": features["blue_dominance"] * 7.5 + features["mean_luminance"] * 0.8,
        "Drainage": features["dark_ratio"] * 1.8 + features["blue_dominance"] * 3.5,
        "Electricity and Streetlights": features["dark_ratio"] * 2.4 + features["bright_spot_ratio"] * 4.0,
        "Public Infrastructure": features["mean_luminance"] * 1.2 + features["edge_density"] * 2.2,
    }

    probabilities = _softmax(raw_scores)
    best_category = max(probabilities, key=probabilities.get)
    confidence = min(round(float(probabilities[best_category]), 2), 0.62)

    return {
        "category": best_category,
        "confidence": confidence,
        "is_uncertain": True,
        "mode": "demo-heuristic",
        "trained_model_loaded": False,
        "model_version": FALLBACK_MODEL_VERSION,
        "note": (
            f"{reason_prefix}Demo heuristic fallback active (not a cloud AI prediction). "
            "Please review and confirm the category."
        ),
    }


def predict_issue(preprocessed, image_bytes=None):
    token, model_id = get_hf_config()

    if token and image_bytes:
        try:
            return _predict_cloud_clip(image_bytes, token, model_id)
        except Exception as exc:
            _cloud_state["providerReachable"] = False
            _cloud_state["inferenceVerified"] = False
            _cloud_state["lastCloudStatus"] = f"Cloud fallback active ({type(exc).__name__})"
            print(f"[AIService] Cloud CLIP unavailable ({type(exc).__name__}); using demo-heuristic fallback.")
            return _predict_demo_heuristic(
                preprocessed,
                reason_prefix="Cloud AI unavailable. ",
            )

    _cloud_state["inferenceVerified"] = False
    _cloud_state["lastCloudStatus"] = "HF_TOKEN not configured"
    return _predict_demo_heuristic(
        preprocessed,
        reason_prefix="HF_TOKEN not configured. ",
    )


def analyze_text(title="", description=""):
    combined = f"{title} {description}".lower()
    scores = {}
    for cat, words in CATEGORY_KEYWORDS.items():
        scores[cat] = sum(1 for w in words if w in combined)

    best_cat = max(scores, key=scores.get)
    if scores[best_cat] == 0:
        best_cat = "Other"

    clean_desc = re.sub(r"\s+", " ", str(description or "")).strip()
    first_sentence = re.split(r"(?<=[.!?])\s+", clean_desc)[0] if clean_desc else ""
    summary = (first_sentence[:180] + "...") if len(first_sentence) > 180 else first_sentence
    if not summary and title:
        summary = str(title).strip()[:180]

    return {
        "suggestedCategory": best_cat,
        "matchedKeywords": scores.get(best_cat, 0),
        "summary": summary,
        "mode": "rule-based-nlp",
        "note": "Generated using keyword matching and extractive summarization.",
    }


def get_service_capabilities():
    token, model_id = get_hf_config()
    token_configured = bool(token)
    verified = _cloud_state["inferenceVerified"]
    return {
        "phase": "CivicLens AI 3.0",
        "classification_enabled": True,
        "text_analysis_enabled": True,
        "tokenConfigured": token_configured,
        "cloudProviderReachable": _cloud_state["providerReachable"],
        "inferenceVerified": verified,
        "demoFallbackActive": not verified,
        "trained_model_loaded": verified,
        "mode": "cloud-clip" if verified else "demo-heuristic",
        "configured_model": model_id,
        "model_version": model_id if verified else FALLBACK_MODEL_VERSION,
        "lastCloudStatus": _cloud_state["lastCloudStatus"] if token_configured else "HF_TOKEN not configured",
        "supported_categories": SUPPORTED_CATEGORIES,
        "low_confidence_threshold": get_uncertainty_threshold(),
    }
