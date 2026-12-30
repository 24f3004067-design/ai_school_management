"""OpenCV roll-number bubble detection on a preprocessed OMR image."""

from dataclasses import dataclass
from pathlib import Path

import cv2
import numpy as np

DEFAULT_EMPTY_MAX_RATIO = 0.20
DEFAULT_FILLED_MIN_RATIO = 0.42
STRONG_FILL_RATIO = 0.65
MIN_DOMINANT_MARGIN = 0.12
DIGITS = tuple(str(d) for d in range(10))


class OMRRollDetectionError(ValueError):
    """Raised when a processed OMR image cannot be loaded or analyzed."""


@dataclass(frozen=True)
class DetectedBubble:
    cx: float
    cy: float
    r: float


@dataclass
class BubbleRun:
    cy: float
    bubbles: list[DetectedBubble]

    @property
    def num_cols(self) -> int:
        return len(self.bubbles)


@dataclass
class BubbleGrid:
    rows: list[BubbleRun]
    med_r: float

    @property
    def num_rows(self) -> int:
        return len(self.rows)

    @property
    def num_cols(self) -> int:
        return self.rows[0].num_cols

    @property
    def x_min(self) -> float:
        return min(r.bubbles[0].cx for r in self.rows)

    @property
    def y_min(self) -> float:
        return self.rows[0].cy

    @property
    def y_max(self) -> float:
        return self.rows[-1].cy

    @property
    def col_pitch(self) -> float:
        if self.num_cols < 2:
            return 0.0
        xs = [float(np.median([r.bubbles[c].cx for r in self.rows])) for c in range(self.num_cols)]
        return float(np.median([xs[i + 1] - xs[i] for i in range(len(xs) - 1)]))

    @property
    def row_pitch(self) -> float:
        if self.num_rows < 2:
            return 0.0
        return float(np.median([self.rows[i + 1].cy - self.rows[i].cy for i in range(self.num_rows - 1)]))


@dataclass(frozen=True)
class RollDetectionResult:
    detected_roll_number: str | None
    digit_columns: int
    bubbles_detected: int
    column_details: list[dict]
    issues: list[str]


def _deduplicate_bubbles(raw: list[DetectedBubble]) -> list[DetectedBubble]:
    ordered = sorted(raw, key=lambda b: b.r, reverse=True)
    kept: list[DetectedBubble] = []
    for cand in ordered:
        if any(
            float(np.hypot(cand.cx - e.cx, cand.cy - e.cy)) <= max(e.r, cand.r) * 0.65
            for e in kept
        ):
            continue
        kept.append(cand)
    return kept


def _detect_bubbles(binary_inv: np.ndarray) -> list[DetectedBubble]:
    h, w = binary_inv.shape[:2]
    min_dim = float(min(h, w))
    min_d = max(10.0, min_dim * 0.009)
    max_d = min_dim * 0.09

    # Light close heals thin circle borders on thresholded scans
    close_k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
    mask = cv2.morphologyEx(binary_inv, cv2.MORPH_CLOSE, close_k)

    contours, _ = cv2.findContours(mask, cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)
    raw: list[DetectedBubble] = []
    for cnt in contours:
        _x, _y, bw, bh = cv2.boundingRect(cnt)
        if bw < min_d or bh < min_d or bw > max_d or bh > max_d:
            continue
        aspect = bw / float(bh)
        if aspect < 0.68 or aspect > 1.45:
            continue
        area = cv2.contourArea(cnt)
        peri = cv2.arcLength(cnt, True)
        if peri == 0 or area <= 0:
            continue
        circularity = (4.0 * np.pi * area) / (peri * peri)
        if circularity < 0.60:
            continue
        hull = cv2.convexHull(cnt)
        hull_area = cv2.contourArea(hull)
        if hull_area <= 0 or (area / hull_area) < 0.84:
            continue
        # Reject solid square corner fiducials
        if (area / float(bw * bh)) > 0.90:
            continue

        (cx, cy), enc_r = cv2.minEnclosingCircle(cnt)
        raw.append(DetectedBubble(cx=float(cx), cy=float(cy), r=float(enc_r)))

    deduped = _deduplicate_bubbles(raw)
    if len(deduped) < 10:
        return deduped

    med_r = float(np.median([b.r for b in deduped]))
    return [b for b in deduped if 0.56 * med_r <= b.r <= 1.48 * med_r]


def _cluster_into_grids(bubbles: list[DetectedBubble]) -> list[BubbleGrid]:
    n = len(bubbles)
    if n < 10:
        return []

    nn_x = [float("inf")] * n
    nn_y = [float("inf")] * n
    for i in range(n):
        bi = bubbles[i]
        for j in range(n):
            if i == j:
                continue
            bj = bubbles[j]
            r_avg = 0.5 * (bi.r + bj.r)
            if abs(bi.r - bj.r) > max(1.8, 0.14 * r_avg):
                continue
            dx = abs(bi.cx - bj.cx)
            dy = abs(bi.cy - bj.cy)
            if dy <= 0.60 * r_avg and dx >= 1.5 * r_avg and dx < nn_x[i]:
                nn_x[i] = dx
            if dx <= 0.60 * r_avg and dy >= 1.5 * r_avg and dy < nn_y[i]:
                nn_y[i] = dy

    parent = list(range(n))

    def find(a: int) -> int:
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    def union(a: int, b: int) -> None:
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[ra] = rb

    for i in range(n):
        bi = bubbles[i]
        for j in range(i + 1, n):
            bj = bubbles[j]
            r_avg = 0.5 * (bi.r + bj.r)
            if abs(bi.r - bj.r) > max(1.8, 0.14 * r_avg):
                continue
            dx = abs(bi.cx - bj.cx)
            dy = abs(bi.cy - bj.cy)

            if dx <= 0.65 * r_avg:
                local_y = min(nn_y[i], nn_y[j])
                if local_y < float("inf") and dy <= min(local_y * 1.35, r_avg * 6.5):
                    union(i, j)
                    continue
            if dy <= 0.60 * r_avg:
                local_x = min(nn_x[i], nn_x[j])
                if local_x < float("inf") and dx <= min(local_x * 1.30, r_avg * 7.5):
                    union(i, j)

    components: dict[int, list[DetectedBubble]] = {}
    for idx in range(n):
        components.setdefault(find(idx), []).append(bubbles[idx])

    grids: list[BubbleGrid] = []
    for comp in components.values():
        if len(comp) < 10:
            continue
        comp_r = float(np.median([b.r for b in comp]))
        row_tol = max(5.0, comp_r * 0.65)
        comp.sort(key=lambda b: b.cy)

        row_lists: list[list[DetectedBubble]] = []
        for b in comp:
            if not row_lists or abs(b.cy - float(np.mean([x.cy for x in row_lists[-1]]))) > row_tol:
                row_lists.append([b])
            else:
                row_lists[-1].append(b)

        runs = [
            BubbleRun(cy=float(np.mean([x.cy for x in rl])), bubbles=sorted(rl, key=lambda b: b.cx))
            for rl in row_lists
        ]
        col_counts = [r.num_cols for r in runs]
        modal_cols = max(set(col_counts), key=col_counts.count)
        rect_runs = [r for r in runs if r.num_cols == modal_cols]
        if len(rect_runs) >= 2:
            grids.append(BubbleGrid(rows=rect_runs, med_r=comp_r))

    return grids


def _measure_fill(binary_inv: np.ndarray, b: DetectedBubble) -> float:
    cx, cy = int(round(b.cx)), int(round(b.cy))
    inner_r = max(3, int(round(b.r * 0.68)))
    x1, y1 = max(0, cx - inner_r), max(0, cy - inner_r)
    x2, y2 = min(binary_inv.shape[1], cx + inner_r + 1), min(binary_inv.shape[0], cy + inner_r + 1)
    if x2 <= x1 or y2 <= y1:
        return 0.0
    roi = binary_inv[y1:y2, x1:x2]
    mask = np.zeros_like(roi, dtype=np.uint8)
    cv2.circle(mask, (cx - x1, cy - y1), inner_r, 255, -1)
    total = int(cv2.countNonZero(mask))
    if total == 0:
        return 0.0
    return int(cv2.countNonZero(cv2.bitwise_and(roi, mask))) / float(total)


def _calibrate_thresholds(ratios: list[float]) -> tuple[float, float]:
    if len(ratios) < 12:
        return DEFAULT_EMPTY_MAX_RATIO, DEFAULT_FILLED_MIN_RATIO
    p25 = float(np.percentile(ratios, 25))
    if p25 <= 0.09:
        return DEFAULT_EMPTY_MAX_RATIO, DEFAULT_FILLED_MIN_RATIO
    return min(0.36, p25 + 0.14), min(0.62, max(0.46, p25 + 0.28))


def _pick_roll_grid(
    grids: list[BubbleGrid],
    img_h: int,
    binary_inv: np.ndarray,
    filled_min: float,
) -> BubbleGrid | None:
    ten_row = [g for g in grids if g.num_rows == 10]
    if not ten_row:
        return None

    # Only pick a genuine roll-number digit grid (not an answer block)
    candidates: list[BubbleGrid] = []
    for g in ten_row:
        in_upper = g.y_max < img_h * 0.62
        has_lower = any(o.y_min > g.y_max + g.med_r * 1.2 for o in grids if o is not g)
        if g.num_cols == 1 or (in_upper and has_lower):
            candidates.append(g)
            continue
        # Standalone 10-row grid: verify column-oriented fills (one mark per column)
        col_hits = [0] * g.num_cols
        row_hits = [0] * 10
        for r in range(10):
            for c in range(g.num_cols):
                if _measure_fill(binary_inv, g.rows[r].bubbles[c]) >= filled_min:
                    col_hits[c] += 1
                    row_hits[r] += 1
        col_single = sum(1 for k in col_hits if k == 1) / float(g.num_cols)
        row_single = sum(1 for k in row_hits if k == 1) / 10.0
        if col_single >= 0.75 and row_single <= 0.55:
            candidates.append(g)
        elif in_upper and g.row_pitch > 0 and g.col_pitch <= g.row_pitch * 1.75:
            candidates.append(g)

    if not candidates:
        return None

    # Roll number grid sits leftmost in the top band
    candidates.sort(key=lambda g: (round(g.y_min / max(1.0, img_h * 0.25)), g.x_min))
    return candidates[0]


def detect_roll_number_from_processed_image(processed_path: Path) -> RollDetectionResult:
    """Detect the roll-number bubble grid and read shaded digits from a preprocessed OMR image."""
    if not processed_path.is_file():
        raise OMRRollDetectionError(f"Processed OMR image not found: {processed_path}")

    raw_bytes = processed_path.read_bytes()
    if not raw_bytes:
        raise OMRRollDetectionError("Processed OMR image file is empty.")

    arr = np.frombuffer(raw_bytes, dtype=np.uint8)
    gray = cv2.imdecode(arr, cv2.IMREAD_GRAYSCALE)
    if gray is None or gray.size == 0:
        raise OMRRollDetectionError("Processed image could not be decoded.")

    # Preprocessed sheet has dark ink on white background -> invert so ink = 255
    _, binary_inv = cv2.threshold(gray, 127, 255, cv2.THRESH_BINARY_INV)
    bubbles = _detect_bubbles(binary_inv)
    if len(bubbles) < 10:
        return RollDetectionResult(
            detected_roll_number=None,
            digit_columns=0,
            bubbles_detected=len(bubbles),
            column_details=[],
            issues=["Not enough OMR bubbles detected on the processed image."],
        )

    ratios = [_measure_fill(binary_inv, b) for b in bubbles]
    empty_max, filled_min = _calibrate_thresholds(ratios)

    grids = _cluster_into_grids(bubbles)
    roll_grid = _pick_roll_grid(grids, gray.shape[0], binary_inv, filled_min)
    if roll_grid is None:
        return RollDetectionResult(
            detected_roll_number=None,
            digit_columns=0,
            bubbles_detected=len(bubbles),
            column_details=[],
            issues=["Roll-number bubble grid (10 rows, digits 0–9) could not be found."],
        )

    digits: list[str] = []
    column_details: list[dict] = []
    issues: list[str] = []

    for col_idx in range(roll_grid.num_cols):
        measured = [
            (DIGITS[row_idx], _measure_fill(binary_inv, roll_grid.rows[row_idx].bubbles[col_idx]))
            for row_idx in range(10)
        ]
        filled = [item for item in measured if item[1] >= filled_min]
        uncertain = [item for item in measured if empty_max <= item[1] < filled_min]
        filled_labels = [d for d, _ in filled]
        uncertain_labels = [d for d, _ in uncertain]

        if len(filled) == 1:
            winner_digit, winner_ratio = filled[0]
            if uncertain:
                top_unc_ratio = max(r for _, r in uncertain)
                if winner_ratio < STRONG_FILL_RATIO or (winner_ratio - top_unc_ratio) < MIN_DOMINANT_MARGIN:
                    digits.append("?")
                    col_status = "uncertain"
                    issues.append(
                        f"Roll column {col_idx + 1}: uncertain mark ({', '.join([winner_digit, *uncertain_labels])})."
                    )
                else:
                    digits.append(winner_digit)
                    col_status = "valid"
            else:
                digits.append(winner_digit)
                col_status = "valid"
        elif len(filled) >= 2:
            digits.append("?")
            col_status = "multiple_marked"
            issues.append(f"Roll column {col_idx + 1}: multiple digits marked ({', '.join(filled_labels)}).")
        elif uncertain:
            digits.append("?")
            col_status = "uncertain"
            issues.append(f"Roll column {col_idx + 1}: uncertain mark ({', '.join(uncertain_labels)}).")
        else:
            digits.append("?")
            col_status = "blank"
            issues.append(f"Roll column {col_idx + 1}: blank digit column.")

        column_details.append(
            {
                "position": col_idx + 1,
                "detected_digit": digits[-1] if digits[-1] != "?" else None,
                "status": col_status,
                "filled_options": filled_labels,
                "uncertain_options": uncertain_labels,
            }
        )

    roll_value = "".join(digits)
    is_clean = "?" not in roll_value and len(roll_value) > 0
    return RollDetectionResult(
        detected_roll_number=roll_value if is_clean else None,
        digit_columns=roll_grid.num_cols,
        bubbles_detected=len(bubbles),
        column_details=column_details,
        issues=issues,
    )
