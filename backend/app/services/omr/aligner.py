"""Standard template fiducial alignment, orientation detection, and perspective warp."""

from dataclasses import dataclass

import cv2
import numpy as np

from app.services.omr.template import (
    CANVAS_HEIGHT,
    CANVAS_WIDTH,
    FIDUCIAL_CENTERS,
    ORIENTATION_MARKER_CENTER,
    ORIENTATION_MARKER_SIZE,
)

DETECTION_MAX_DIM = 1600
BORDER_PAD = 20


class OMRAlignmentError(ValueError):
    """Raised when the standard sheet's corner fiducials cannot be reliably located."""


@dataclass(frozen=True)
class AlignedSheet:
    image_bgr: np.ndarray
    rotation_applied: int


def _order_quad_points(pts: np.ndarray) -> np.ndarray:
    rect = np.zeros((4, 2), dtype=np.float32)
    s = pts.sum(axis=1)
    diff = np.diff(pts, axis=1).reshape(-1)
    rect[0] = pts[np.argmin(s)]
    rect[2] = pts[np.argmax(s)]
    rect[1] = pts[np.argmin(diff)]
    rect[3] = pts[np.argmax(diff)]
    return rect


def _extract_square_contours(binary_inv: np.ndarray, img_area: float) -> list[tuple[float, float, float]]:
    contours, _ = cv2.findContours(binary_inv, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    min_area = img_area * 0.00018
    max_area = img_area * 0.03

    candidates: list[tuple[float, float, float]] = []
    for cnt in contours:
        area = cv2.contourArea(cnt)
        if area < min_area or area > max_area:
            continue

        peri = cv2.arcLength(cnt, True)
        if peri == 0:
            continue
        approx = cv2.approxPolyDP(cnt, 0.04 * peri, True)
        if len(approx) != 4:
            continue

        _x, _y, w, h = cv2.boundingRect(cnt)
        if h == 0 or w == 0:
            continue
        aspect = w / float(h)
        if aspect < 0.72 or aspect > 1.38:
            continue

        # Solid squares fill >= 85% of their bounding box (circles only ~78.5%)
        if (area / float(w * h)) < 0.85:
            continue

        circularity = (4.0 * np.pi * area) / (peri * peri)
        if circularity > 0.88:
            continue

        m = cv2.moments(cnt)
        if m["m00"] == 0:
            continue
        candidates.append((m["m10"] / m["m00"], m["m01"] / m["m00"], area))

    return candidates


def _select_corner_fiducials(
    candidates: list[tuple[float, float, float]], width: int, height: int
) -> np.ndarray | None:
    if len(candidates) < 4:
        return None

    areas = sorted((c[2] for c in candidates), reverse=True)
    ref_area = areas[min(3, len(areas) - 1)]
    filtered = [c for c in candidates if 0.35 * ref_area <= c[2] <= 2.5 * ref_area]
    if len(filtered) < 4:
        return None

    corners = [(0.0, 0.0), (float(width), 0.0), (float(width), float(height)), (0.0, float(height))]
    chosen: list[tuple[float, float]] = []
    used: set[int] = set()

    for corner_x, corner_y in corners:
        best_idx = -1
        best_dist = float("inf")
        for idx, (cx, cy, _area) in enumerate(filtered):
            if idx in used:
                continue
            dist = (cx - corner_x) ** 2 + (cy - corner_y) ** 2
            if dist < best_dist:
                best_dist = dist
                best_idx = idx
        if best_idx == -1:
            return None
        used.add(best_idx)
        chosen.append((filtered[best_idx][0], filtered[best_idx][1]))

    ordered = _order_quad_points(np.array(chosen, dtype=np.float32))
    quad_w = float(np.linalg.norm(ordered[1] - ordered[0]))
    quad_h = float(np.linalg.norm(ordered[3] - ordered[0]))
    if quad_w < width * 0.25 or quad_h < height * 0.25:
        return None

    return ordered


def _find_corner_quad(image_bgr: np.ndarray) -> np.ndarray | None:
    orig_h, orig_w = image_bgr.shape[:2]
    scale = min(1.0, DETECTION_MAX_DIM / float(max(orig_h, orig_w)))
    work = (
        cv2.resize(
            image_bgr,
            (max(1, int(round(orig_w * scale))), max(1, int(round(orig_h * scale)))),
            interpolation=cv2.INTER_AREA,
        )
        if scale < 1.0
        else image_bgr
    )

    padded = cv2.copyMakeBorder(
        work, BORDER_PAD, BORDER_PAD, BORDER_PAD, BORDER_PAD, cv2.BORDER_CONSTANT, value=(255, 255, 255)
    )
    pad_h, pad_w = padded.shape[:2]
    pad_area = float(pad_h * pad_w)

    gray = cv2.cvtColor(padded, cv2.COLOR_BGR2GRAY)
    blur = cv2.GaussianBlur(gray, (5, 5), 0)
    block_size = max(31, (min(pad_h, pad_w) // 24) | 1)
    adaptive = cv2.adaptiveThreshold(
        blur, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY_INV, block_size, 12
    )
    _, otsu = cv2.threshold(blur, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)

    for mask in (adaptive, otsu):
        quad = _select_corner_fiducials(_extract_square_contours(mask, pad_area), pad_w, pad_h)
        if quad is not None:
            return (quad - float(BORDER_PAD)) / scale

    return None


def _score_orientation_marker(warped_bgr: np.ndarray) -> float:
    mx, my = ORIENTATION_MARKER_CENTER
    half = max(6, ORIENTATION_MARKER_SIZE // 3)
    patch = cv2.cvtColor(warped_bgr[my - half : my + half, mx - half : mx + half], cv2.COLOR_BGR2GRAY)
    return float(255.0 - np.mean(patch))


def align_standard_sheet(image_bgr: np.ndarray) -> AlignedSheet:
    """Detect the 4 standard fiducials and warp upright onto 1400x1800 canvas."""
    src_corners = _find_corner_quad(image_bgr)
    if src_corners is None:
        raise OMRAlignmentError("Standard template corner fiducials not found.")

    dst_corners = np.array(FIDUCIAL_CENTERS, dtype=np.float32)
    best_warped: np.ndarray | None = None
    best_score = -1.0
    best_rotation = 0
    scores: list[float] = []

    for shift_idx, rotation_deg in enumerate((0, 270, 180, 90)):
        shifted_src = np.roll(src_corners, -shift_idx, axis=0)
        matrix = cv2.getPerspectiveTransform(shifted_src, dst_corners)
        warped = cv2.warpPerspective(
            image_bgr,
            matrix,
            (CANVAS_WIDTH, CANVAS_HEIGHT),
            flags=cv2.INTER_LINEAR,
            borderMode=cv2.BORDER_CONSTANT,
            borderValue=(255, 255, 255),
        )
        score = _score_orientation_marker(warped)
        scores.append(score)
        if score > best_score:
            best_score = score
            best_warped = warped
            best_rotation = rotation_deg

    # Ensure ONE orientation clearly dominates and the other 3 corners are blank
    sorted_scores = sorted(scores, reverse=True)
    if best_warped is None or best_score < 120.0 or (best_score - sorted_scores[1]) < 60.0:
        raise OMRAlignmentError("Orientation marker does not match standard template.")

    # Verify all 4 fiducial centers are actually dark solid squares on the warped image
    for fx, fy in FIDUCIAL_CENTERS:
        patch = cv2.cvtColor(best_warped[fy - 10 : fy + 10, fx - 10 : fx + 10], cv2.COLOR_BGR2GRAY)
        if float(255.0 - np.mean(patch)) < 120.0:
            raise OMRAlignmentError("Warped corners do not match standard template fiducials.")

    return AlignedSheet(image_bgr=best_warped, rotation_applied=best_rotation)
