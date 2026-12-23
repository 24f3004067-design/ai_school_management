"""Image preprocessing and adaptive binarization for OMR bubble measurement."""

from dataclasses import dataclass

import cv2
import numpy as np


@dataclass(frozen=True)
class PreprocessedSheet:
    gray: np.ndarray
    enhanced_gray: np.ndarray
    binary_inv: np.ndarray


def preprocess_sheet(image_bgr: np.ndarray) -> PreprocessedSheet:
    """Convert a sheet to denoised grayscale, CLAHE-enhanced gray, and adaptive binary mask."""
    gray = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY)
    denoised = cv2.GaussianBlur(gray, (5, 5), 0)

    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    enhanced = clahe.apply(denoised)

    h, w = enhanced.shape[:2]
    # Window must be much larger than bubble diameter so solid filled bubbles never hollow out
    block_size = max(51, (min(h, w) // 10) | 1)
    adaptive_inv = cv2.adaptiveThreshold(
        enhanced,
        255,
        cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
        cv2.THRESH_BINARY_INV,
        block_size,
        12,
    )

    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
    cleaned_binary = cv2.morphologyEx(adaptive_inv, cv2.MORPH_OPEN, kernel)

    return PreprocessedSheet(
        gray=gray,
        enhanced_gray=enhanced,
        binary_inv=cleaned_binary,
    )
