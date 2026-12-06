"""
Image validation utilities for the CivicLens AI service.
"""

import io
import os
from PIL import Image, UnidentifiedImageError

ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024  # 5 MB


def validate_uploaded_image(file_storage):
    """
    Validates an uploaded Flask FileStorage image:
    - Filename and extension check
    - Size <= 5 MB
    - Real image decoding via Pillow (catches corrupted or spoofed files)

    Returns:
        tuple: (is_valid: bool, error_message: str | None, image_bytes: bytes | None)
    """
    if file_storage is None or not file_storage.filename:
        return False, "No image file provided.", None

    ext = os.path.splitext(file_storage.filename)[1].lower()
    if ext not in ALLOWED_EXTENSIONS:
        return (
            False,
            "Unsupported image format. Please upload JPG, JPEG, PNG, or WEBP.",
            None,
        )

    image_bytes = file_storage.read()
    if not image_bytes:
        return False, "Uploaded image file is empty.", None

    if len(image_bytes) > MAX_IMAGE_SIZE_BYTES:
        return False, "Image exceeds the maximum 5 MB size limit.", None

    try:
        with Image.open(io.BytesIO(image_bytes)) as img:
            img.verify()
    except (UnidentifiedImageError, OSError, SyntaxError):
        return False, "Corrupted or invalid image file.", None

    return True, None, image_bytes
