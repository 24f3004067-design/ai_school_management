"""Bubble fill measurement and multi-select group classification."""

from dataclasses import dataclass

import cv2
import numpy as np

from app.services.omr.template import BubbleTarget

DEFAULT_EMPTY_MAX_RATIO = 0.20
DEFAULT_FILLED_MIN_RATIO = 0.42
STRONG_FILL_RATIO = 0.65
MIN_DOMINANT_MARGIN = 0.12


@dataclass(frozen=True)
class BubbleMeasurement:
    label: str
    fill_ratio: float
    state: str  # "filled" | "uncertain" | "empty"


@dataclass(frozen=True)
class GroupDecision:
    selected_options: list[str]
    status: str  # "valid" | "multiple" | "blank" | "uncertain"
    uncertain_options: list[str]
    measurements: list[BubbleMeasurement]


def measure_bubble_fill(binary_inv: np.ndarray, target: BubbleTarget) -> float:
    """Measure dark-pixel fraction [0.0, 1.0] inside a bubble's inner circle."""
    inner_radius = max(3, int(round(target.radius * 0.68)))
    x1 = max(0, target.cx - inner_radius)
    y1 = max(0, target.cy - inner_radius)
    x2 = min(binary_inv.shape[1], target.cx + inner_radius + 1)
    y2 = min(binary_inv.shape[0], target.cy + inner_radius + 1)

    if x2 <= x1 or y2 <= y1:
        return 0.0

    roi = binary_inv[y1:y2, x1:x2]
    mask = np.zeros_like(roi, dtype=np.uint8)
    cv2.circle(mask, (target.cx - x1, target.cy - y1), inner_radius, 255, -1)

    total = int(cv2.countNonZero(mask))
    if total == 0:
        return 0.0

    return int(cv2.countNonZero(cv2.bitwise_and(roi, mask))) / float(total)


def calibrate_thresholds(all_ratios: list[float]) -> tuple[float, float]:
    """Compute sheet-adaptive (empty_max, filled_min) tolerant to printed letters inside bubbles."""
    if len(all_ratios) < 12:
        return DEFAULT_EMPTY_MAX_RATIO, DEFAULT_FILLED_MIN_RATIO

    p25 = float(np.percentile(all_ratios, 25))
    # Pure white bubble interiors have p25 ~ 0.00-0.05; sheets with printed A/B/C/D text
    # inside unfilled bubbles have p25 ~ 0.12-0.25.
    if p25 <= 0.09:
        return DEFAULT_EMPTY_MAX_RATIO, DEFAULT_FILLED_MIN_RATIO

    empty_max = min(0.36, p25 + 0.14)
    filled_min = min(0.62, max(0.46, p25 + 0.28))
    return empty_max, filled_min


def evaluate_bubble_group(
    binary_inv: np.ndarray,
    targets: list[BubbleTarget],
    *,
    allow_multiple: bool = True,
    empty_max: float = DEFAULT_EMPTY_MAX_RATIO,
    filled_min: float = DEFAULT_FILLED_MIN_RATIO,
) -> GroupDecision:
    """Classify a row/column of bubbles, returning ALL filled options when multiple are marked."""
    measurements: list[BubbleMeasurement] = []
    for target in targets:
        ratio = measure_bubble_fill(binary_inv, target)
        if ratio >= filled_min:
            state = "filled"
        elif ratio >= empty_max:
            state = "uncertain"
        else:
            state = "empty"
        measurements.append(BubbleMeasurement(label=target.label, fill_ratio=ratio, state=state))

    filled = [m for m in measurements if m.state == "filled"]
    uncertain = [m for m in measurements if m.state == "uncertain"]
    filled_labels = [m.label for m in filled]
    uncertain_labels = [m.label for m in uncertain]

    if len(filled) >= 2:
        return GroupDecision(
            selected_options=filled_labels,
            status="multiple",
            uncertain_options=uncertain_labels,
            measurements=measurements,
        )

    if len(filled) == 1:
        winner = filled[0]
        if uncertain and not allow_multiple:
            # Strict single-value column (e.g. roll number digit): check if runner-up is ambiguous
            top_unc = max(uncertain, key=lambda m: m.fill_ratio)
            if winner.fill_ratio < STRONG_FILL_RATIO or (winner.fill_ratio - top_unc.fill_ratio) < MIN_DOMINANT_MARGIN:
                return GroupDecision(
                    selected_options=[],
                    status="uncertain",
                    uncertain_options=[winner.label, *uncertain_labels],
                    measurements=measurements,
                )
        if uncertain and allow_multiple:
            return GroupDecision(
                selected_options=filled_labels,
                status="uncertain",
                uncertain_options=uncertain_labels,
                measurements=measurements,
            )
        return GroupDecision(
            selected_options=filled_labels,
            status="valid",
            uncertain_options=[],
            measurements=measurements,
        )

    if uncertain:
        return GroupDecision(
            selected_options=[],
            status="uncertain",
            uncertain_options=uncertain_labels,
            measurements=measurements,
        )

    return GroupDecision(
        selected_options=[],
        status="blank",
        uncertain_options=[],
        measurements=measurements,
    )
