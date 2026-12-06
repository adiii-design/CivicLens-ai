"""
CivicLens AI - Python Flask AI Microservice
"""

import os
from datetime import datetime, timezone
from flask import Flask, jsonify, request
from dotenv import load_dotenv

from classifier import MODEL_NAME, analyze_text, get_service_capabilities, predict_issue
from preprocessing import preprocess_image
from utils.validation import validate_uploaded_image

load_dotenv(os.path.join(os.path.dirname(__file__), "..", ".env"))
load_dotenv()

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 6 * 1024 * 1024


@app.route("/health", methods=["GET"])
def health_check():
    return (
        jsonify(
            {
                "success": True,
                "service": "CivicLens AI Service",
                "status": "running",
                "capabilities": get_service_capabilities(),
                "timestamp": datetime.now(timezone.utc).isoformat(),
            }
        ),
        200,
    )


@app.route("/predict", methods=["POST"])
def predict():
    file_storage = request.files.get("image")
    is_valid, error_message, image_bytes = validate_uploaded_image(file_storage)

    if not is_valid:
        return jsonify({"success": False, "message": error_message}), 400

    try:
        preprocessed = preprocess_image(image_bytes)
        result = predict_issue(preprocessed, image_bytes=image_bytes)

        return (
            jsonify(
                {
                    "success": True,
                    "prediction": {
                        "category": result["category"],
                        "confidence": result["confidence"],
                        "isUncertain": result["is_uncertain"],
                        "mode": result["mode"],
                        "trainedModelLoaded": result["trained_model_loaded"],
                        "modelVersion": result["model_version"],
                        "note": result["note"],
                    },
                    "model": MODEL_NAME,
                }
            ),
            200,
        )
    except Exception:
        return (
            jsonify(
                {
                    "success": False,
                    "message": "Failed to process image for AI prediction.",
                }
            ),
            500,
        )


@app.route("/analyze-text", methods=["POST"])
def analyze_text_route():
    payload = request.get_json(silent=True) or {}
    title = payload.get("title", "")
    description = payload.get("description", "")

    if not str(description).strip():
        return jsonify({"success": False, "message": "Description is required."}), 400

    analysis = analyze_text(title=title, description=description)
    return jsonify({"success": True, "analysis": analysis}), 200


@app.errorhandler(413)
def file_too_large(_error):
    return (
        jsonify(
            {
                "success": False,
                "message": "Uploaded image exceeds the maximum allowed size (5 MB).",
            }
        ),
        413,
    )


if __name__ == "__main__":
    port = int(os.environ.get("AI_SERVICE_PORT", 5001))
    debug_mode = os.environ.get("NODE_ENV", "development") == "development"
    app.run(host="127.0.0.1", port=port, debug=debug_mode)
