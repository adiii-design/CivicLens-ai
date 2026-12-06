"""
Image preprocessing pipeline for CivicLens AI.
"""

import io
import numpy as np
from PIL import Image


TARGET_SIZE = (224, 224)


def preprocess_image(image_bytes):
    """
    Decodes raw image bytes into a normalized RGB numpy array (224x224x3, float32 in [0, 1])
    and extracts basic visual descriptors for modular classification.
    """
    with Image.open(io.BytesIO(image_bytes)) as img:
        rgb_img = img.convert("RGB")
        resized = rgb_img.resize(TARGET_SIZE, Image.Resampling.BILINEAR)
        arr = np.asarray(resized, dtype=np.float32) / 255.0

    # Compute deterministic visual statistics
    mean_rgb = arr.mean(axis=(0, 1))
    std_rgb = arr.std(axis=(0, 1))
    luminance = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]

    # Simple spatial gradient magnitude (edge/texture density)
    gx = np.abs(np.diff(luminance, axis=1)).mean()
    gy = np.abs(np.diff(luminance, axis=0)).mean()
    edge_density = float((gx + gy) / 2.0)

    # Dark ratio & bright-spot ratio (useful for night/streetlight scenes)
    dark_ratio = float((luminance < 0.22).mean())
    bright_spot_ratio = float((luminance > 0.85).mean())

    # Blue-cyan dominance (useful for water reflection/puddle scenes)
    blue_dominance = float(np.maximum(0.0, arr[:, :, 2] - arr[:, :, 0]).mean())

    # Warm/earthy or cluttered color variance (useful for waste/garbage scenes)
    color_variance = float(std_rgb.mean())

    return {
        "tensor": np.expand_dims(arr, axis=0),  # (1, 224, 224, 3)
        "features": {
            "mean_luminance": float(luminance.mean()),
            "edge_density": edge_density,
            "dark_ratio": dark_ratio,
            "bright_spot_ratio": bright_spot_ratio,
            "blue_dominance": blue_dominance,
            "color_variance": color_variance,
            "mean_r": float(mean_rgb[0]),
            "mean_g": float(mean_rgb[1]),
            "mean_b": float(mean_rgb[2]),
        },
    }
