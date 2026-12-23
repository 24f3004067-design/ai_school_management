"""Layout-agnostic OpenCV OMR extractor using size-aware 2D bubble block clustering."""

from dataclasses import dataclass

import cv2
import numpy as np

from app.services.omr.bubble_detector import (
    calibrate_thresholds,
    evaluate_bubble_group,
    measure_bubble_fill,
)
from app.services.omr.preprocessor import preprocess_sheet
from app.services.omr.template import BubbleTarget

WORK_MAX_DIM = 1600
LETTER_OPTIONS = ("A", "B", "C", "D", "E", "F")
DIGITS = tuple(str(d) for d in range(10))
ALPHABET = tuple(chr(c) for c in range(ord("A"), ord("Z") + 1))


class GenericOMRError(ValueError):
    """Raised when no recognizable OMR bubble grids can be detected on the sheet."""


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
    rows: list[BubbleRun]  # ordered top to bottom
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
    def x_max(self) -> float:
        return max(r.bubbles[-1].cx for r in self.rows)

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


@dataclass(frozen=True)
class GenericExtractionResult:
    roll_number: str | None
    subject_code: str | None
    answers: dict[str, list[str]]
    multiple_marked_questions: list[str]
    blank_questions: list[str]
    uncertain_questions: list[str]
    issues: list[str]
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


def _normalize_and_deskew(image_bgr: np.ndarray) -> tuple[np.ndarray, int]:
    """Scale to working size, warp outer page border if dominant, and correct mild tilt."""
    h, w = image_bgr.shape[:2]
    max_dim = max(h, w)
    if max_dim > WORK_MAX_DIM:
        scale = WORK_MAX_DIM / float(max_dim)
        work = cv2.resize(
            image_bgr,
            (max(1, int(round(w * scale))), max(1, int(round(h * scale)))),
            interpolation=cv2.INTER_AREA,
        )
    else:
        work = image_bgr.copy()

    wh, ww = work.shape[:2]
    gray = cv2.cvtColor(work, cv2.COLOR_BGR2GRAY)
    blur = cv2.GaussianBlur(gray, (5, 5), 0)
    edges = cv2.Canny(blur, 50, 150)
    contours, _ = cv2.findContours(edges, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    img_area = float(wh * ww)

    for cnt in sorted(contours, key=cv2.contourArea, reverse=True)[:5]:
        area = cv2.contourArea(cnt)
        # Only warp a true outer page border (>= 62% of image area) so section boxes aren't cropped
        if not (0.62 * img_area <= area <= 0.96 * img_area):
            continue
        peri = cv2.arcLength(cnt, True)
        approx = cv2.approxPolyDP(cnt, 0.02 * peri, True)
        if len(approx) == 4 and cv2.isContourConvex(approx):
            pts = _order_quad_points(approx.reshape(4, 2).astype(np.float32))
            dst_w = int(max(np.linalg.norm(pts[1] - pts[0]), np.linalg.norm(pts[2] - pts[3])))
            dst_h = int(max(np.linalg.norm(pts[3] - pts[0]), np.linalg.norm(pts[2] - pts[1])))
            if dst_w >= 250 and dst_h >= 250:
                dst = np.float32([[0, 0], [dst_w - 1, 0], [dst_w - 1, dst_h - 1], [0, dst_h - 1]])
                mat = cv2.getPerspectiveTransform(pts, dst)
                work = cv2.warpPerspective(
                    work, mat, (dst_w, dst_h), borderMode=cv2.BORDER_CONSTANT, borderValue=(255, 255, 255)
                )
                break

    skew = _estimate_skew_angle(work)
    applied = 0
    if skew is not None and 0.6 < abs(skew) <= 25.0:
        rh, rw = work.shape[:2]
        center = (rw / 2.0, rh / 2.0)
        rot_mat = cv2.getRotationMatrix2D(center, skew, 1.0)
        cos, sin = abs(rot_mat[0, 0]), abs(rot_mat[0, 1])
        new_w = int(rh * sin + rw * cos)
        new_h = int(rh * cos + rw * sin)
        rot_mat[0, 2] += (new_w / 2.0) - center[0]
        rot_mat[1, 2] += (new_h / 2.0) - center[1]
        work = cv2.warpAffine(
            work, rot_mat, (new_w, new_h), flags=cv2.INTER_LINEAR, borderValue=(255, 255, 255)
        )
        applied = int(round(skew))

    return work, applied


def _estimate_skew_angle(image_bgr: np.ndarray) -> float | None:
    bubbles = _detect_bubbles(image_bgr)
    if len(bubbles) < 12:
        return None

    pts = np.array([(b.cx, b.cy) for b in bubbles], dtype=np.float32)
    med_r = float(np.median([b.r for b in bubbles]))
    angles: list[float] = []

    for i in range(len(pts)):
        diffs = pts - pts[i]
        dists = np.hypot(diffs[:, 0], diffs[:, 1])
        dists[i] = float("inf")
        j = int(np.argmin(dists))
        if dists[j] < 1.5 * med_r or dists[j] > 12.0 * med_r:
            continue
        dx, dy = float(diffs[j, 0]), float(diffs[j, 1])
        ang = float(np.degrees(np.arctan2(dy, dx)))
        # Fold both horizontal (0/180 deg) and vertical (+/-90 deg) grid axes into [-45, +45]
        folded = ((ang + 45.0) % 90.0) - 45.0
        if abs(folded) <= 25.0:
            angles.append(folded)

    if len(angles) < 6:
        return None
    return float(np.median(angles))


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


def _detect_bubbles(image_bgr: np.ndarray) -> list[DetectedBubble]:
    """Detect hollow and solid circular/oval OMR bubbles across dual thresholds."""
    h, w = image_bgr.shape[:2]
    min_dim = float(min(h, w))
    min_d = max(10.0, min_dim * 0.009)
    max_d = min_dim * 0.09

    gray = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY)
    blur = cv2.GaussianBlur(gray, (5, 5), 0)

    block_size = max(25, (min(h, w) // 26) | 1)
    adaptive = cv2.adaptiveThreshold(
        blur, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY_INV, block_size, 10
    )
    close_k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
    adaptive = cv2.morphologyEx(adaptive, cv2.MORPH_CLOSE, close_k)
    _, otsu = cv2.threshold(blur, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)

    raw_bubbles: list[DetectedBubble] = []
    for mask in (adaptive, otsu):
        contours, _ = cv2.findContours(mask, cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)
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

            # Reject solid squares (fiducials/icons)
            if (area / float(bw * bh)) > 0.90:
                continue

            (cx, cy), enc_r = cv2.minEnclosingCircle(cnt)
            raw_bubbles.append(DetectedBubble(cx=float(cx), cy=float(cy), r=float(enc_r)))

    deduped = _deduplicate_bubbles(raw_bubbles)
    if len(deduped) < 8:
        return deduped

    med_r = float(np.median([b.r for b in deduped]))
    return [b for b in deduped if 0.56 * med_r <= b.r <= 1.48 * med_r]


def _cluster_into_grids(bubbles: list[DetectedBubble]) -> list[BubbleGrid]:
    """Cluster bubbles into independent rectangular grids using local-pitch Union-Find."""
    n = len(bubbles)
    if n < 2:
        return []

    # Per-bubble nearest horizontal neighbor (same row & similar radius) and vertical neighbor (same col)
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
            # Separate bubbles of clearly different printed sizes (e.g. letter grid vs digit grid)
            if abs(bi.r - bj.r) > max(1.8, 0.14 * r_avg):
                continue
            dx = abs(bi.cx - bj.cx)
            dy = abs(bi.cy - bj.cy)

            # Vertical edge (adjacent rows in the same column)
            if dx <= 0.65 * r_avg:
                local_y = min(nn_y[i], nn_y[j])
                if local_y < float("inf") and dy <= min(local_y * 1.35, r_avg * 6.5):
                    union(i, j)
                    continue

            # Horizontal edge (adjacent options in the same row, without bridging across separate blocks)
            if dy <= 0.60 * r_avg:
                local_x = min(nn_x[i], nn_x[j])
                if local_x < float("inf") and dx <= min(local_x * 1.30, r_avg * 7.5):
                    union(i, j)

    components: dict[int, list[DetectedBubble]] = {}
    for idx in range(n):
        components.setdefault(find(idx), []).append(bubbles[idx])

    grids: list[BubbleGrid] = []
    for comp in components.values():
        if len(comp) < 4:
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
            BubbleRun(
                cy=float(np.mean([x.cy for x in rl])),
                bubbles=sorted(rl, key=lambda b: b.cx),
            )
            for rl in row_lists
        ]
        # Keep only rectangular grids (all rows have the modal column count)
        col_counts = [r.num_cols for r in runs]
        modal_cols = max(set(col_counts), key=col_counts.count)
        rect_runs = [r for r in runs if r.num_cols == modal_cols]
        if len(rect_runs) >= 2:
            grids.append(BubbleGrid(rows=rect_runs, med_r=comp_r))

    return grids


def _extract_column_grid_code(
    binary_inv: np.ndarray,
    columns: list[list[BubbleTarget]],
    empty_max: float,
    filled_min: float,
    label_prefix: str,
) -> tuple[str | None, list[str]]:
    chars: list[str] = []
    issues: list[str] = []
    for idx, col in enumerate(columns, start=1):
        decision = evaluate_bubble_group(
            binary_inv, col, allow_multiple=False, empty_max=empty_max, filled_min=filled_min
        )
        if decision.status == "valid" and len(decision.selected_options) == 1:
            chars.append(decision.selected_options[0])
        else:
            chars.append("?")
            if decision.status == "multiple":
                issues.append(f"{label_prefix} position {idx}: multiple marked ({', '.join(decision.selected_options)}).")
            elif decision.status == "uncertain":
                issues.append(f"{label_prefix} position {idx}: uncertain mark ({', '.join(decision.uncertain_options)}).")
            else:
                issues.append(f"{label_prefix} position {idx}: blank bubble column.")

    value = "".join(chars)
    is_clean = "?" not in value and len(value) > 0
    return (value if is_clean else None), issues


def _grid_to_digit_columns(grid: BubbleGrid) -> list[list[BubbleTarget]]:
    return [
        [
            BubbleTarget(
                label=DIGITS[r],
                cx=int(round(grid.rows[r].bubbles[c].cx)),
                cy=int(round(grid.rows[r].bubbles[c].cy)),
                radius=max(4, int(round(grid.rows[r].bubbles[c].r))),
            )
            for r in range(10)
        ]
        for c in range(grid.num_cols)
    ]


def _grid_to_letter_pair_columns(grid: BubbleGrid) -> list[list[BubbleTarget]]:
    positions: list[list[BubbleTarget]] = []
    for pair_idx in range(grid.num_cols // 2):
        targets: list[BubbleTarget] = []
        for offset, col in enumerate((pair_idx * 2, pair_idx * 2 + 1)):
            for r in range(13):
                b = grid.rows[r].bubbles[col]
                targets.append(
                    BubbleTarget(
                        label=ALPHABET[offset * 13 + r],
                        cx=int(round(b.cx)),
                        cy=int(round(b.cy)),
                        radius=max(4, int(round(b.r))),
                    )
                )
        positions.append(targets)
    return positions


def _grid_to_letter_26_columns(grid: BubbleGrid) -> list[list[BubbleTarget]]:
    return [
        [
            BubbleTarget(
                label=ALPHABET[r],
                cx=int(round(grid.rows[r].bubbles[c].cx)),
                cy=int(round(grid.rows[r].bubbles[c].cy)),
                radius=max(4, int(round(grid.rows[r].bubbles[c].r))),
            )
            for r in range(26)
        ]
        for c in range(grid.num_cols)
    ]


def _is_column_oriented_10row(grid: BubbleGrid, binary_inv: np.ndarray, filled_min: float) -> bool:
    if grid.num_rows != 10:
        return False
    if grid.num_cols not in (3, 4, 5):
        return True

    row_counts = [0] * 10
    col_counts = [0] * grid.num_cols
    for r in range(10):
        for c in range(grid.num_cols):
            b = grid.rows[r].bubbles[c]
            t = BubbleTarget(label="", cx=int(round(b.cx)), cy=int(round(b.cy)), radius=max(4, int(round(b.r))))
            if measure_bubble_fill(binary_inv, t) >= filled_min:
                row_counts[r] += 1
                col_counts[c] += 1

    if sum(col_counts) == 0:
        return False

    col_single = sum(1 for k in col_counts if k == 1) / float(grid.num_cols)
    row_single = sum(1 for k in row_counts if k == 1) / 10.0
    if col_single >= 0.75 and row_single <= 0.50:
        return True
    if row_single >= 0.70 and col_single <= 0.50:
        return False

    row_pitch = float(np.median([grid.rows[i + 1].cy - grid.rows[i].cy for i in range(9)]))
    return grid.col_pitch <= row_pitch * 1.65


def extract_generic_omr(image_bgr: np.ndarray) -> GenericExtractionResult:
    """Extract roll number, subject code, and (possibly multi-selected) answers from arbitrary layouts."""
    work, rotation_applied = _normalize_and_deskew(image_bgr)
    preprocessed = preprocess_sheet(work)
    binary_inv = preprocessed.binary_inv

    bubbles = _detect_bubbles(work)
    if len(bubbles) < 8:
        raise GenericOMRError("Could not detect enough OMR bubbles on this sheet.")

    all_ratios = [
        measure_bubble_fill(
            binary_inv,
            BubbleTarget(label="", cx=int(round(b.cx)), cy=int(round(b.cy)), radius=max(4, int(round(b.r)))),
        )
        for b in bubbles
    ]
    empty_max, filled_min = calibrate_thresholds(all_ratios)

    grids = _cluster_into_grids(bubbles)
    if not grids:
        raise GenericOMRError("Bubbles were found, but no structured OMR rows or grids could be formed.")

    img_h = float(work.shape[0])

    id_letter_grids = [
        g for g in grids if (g.num_rows == 13 and g.num_cols >= 2 and g.num_cols % 2 == 0) or g.num_rows == 26
    ]
    ten_row_grids = [g for g in grids if g.num_rows == 10]
    other_answer_grids = [
        g for g in grids if g not in id_letter_grids and g not in ten_row_grids and 2 <= g.num_cols <= 6
    ]

    id_digit_grids: list[BubbleGrid] = []
    answer_grids: list[BubbleGrid] = list(other_answer_grids)

    for g in ten_row_grids:
        in_upper_half = g.y_max < img_h * 0.56
        has_lower_grid = any(o.y_min > g.y_max + g.med_r * 1.2 for o in grids if o is not g)
        beside_letter_grid = any(not (lg.y_max < g.y_min or lg.y_min > g.y_max) for lg in id_letter_grids)
        is_non_answer_cols = g.num_cols not in (4, 5)
        if g.num_cols == 1 or beside_letter_grid or (
            in_upper_half
            and has_lower_grid
            and (is_non_answer_cols or _is_column_oriented_10row(g, binary_inv, filled_min))
        ):
            id_digit_grids.append(g)
        else:
            answer_grids.append(g)

    id_digit_grids.sort(key=lambda g: g.x_min)
    id_letter_grids.sort(key=lambda g: g.x_min)

    issues: list[str] = []
    roll_number: str | None = None
    subject_code: str | None = None

    if id_letter_grids:
        first_letter_x = id_letter_grids[0].x_min
        left_digits = [g for g in id_digit_grids if g.x_max < first_letter_x]
        right_digits = [g for g in id_digit_grids if g.x_min >= first_letter_x]

        if left_digits:
            roll_cols: list[list[BubbleTarget]] = []
            for g in left_digits:
                roll_cols.extend(_grid_to_digit_columns(g))
            roll_number, r_issues = _extract_column_grid_code(binary_inv, roll_cols, empty_max, filled_min, "Roll number")
            issues.extend(r_issues)
        else:
            issues.append("Roll number grid not found on this sheet.")

        subj_cols: list[list[BubbleTarget]] = []
        for lg in id_letter_grids:
            if lg.num_rows == 13:
                subj_cols.extend(_grid_to_letter_pair_columns(lg))
            else:
                subj_cols.extend(_grid_to_letter_26_columns(lg))
        for dg in right_digits:
            subj_cols.extend(_grid_to_digit_columns(dg))

        subject_code, s_issues = _extract_column_grid_code(binary_inv, subj_cols, empty_max, filled_min, "Subject code")
        issues.extend(s_issues)
    elif id_digit_grids:
        roll_cols = _grid_to_digit_columns(id_digit_grids[0])
        roll_number, r_issues = _extract_column_grid_code(binary_inv, roll_cols, empty_max, filled_min, "Roll number")
        issues.extend(r_issues)
        if len(id_digit_grids) >= 2:
            subj_cols = []
            for dg in id_digit_grids[1:]:
                subj_cols.extend(_grid_to_digit_columns(dg))
            subject_code, s_issues = _extract_column_grid_code(binary_inv, subj_cols, empty_max, filled_min, "Subject code")
            issues.extend(s_issues)
        else:
            issues.append("Subject code grid not found on this sheet.")
    else:
        issues.append("Roll number grid not found on this sheet.")
        issues.append("Subject code grid not found on this sheet.")

    if not answer_grids:
        raise GenericOMRError("Could not detect any question-answer bubble blocks on this sheet.")

    answer_grids.sort(key=lambda g: (round(g.y_min / max(1.0, img_h * 0.35)), g.x_min))

    answers: dict[str, list[str]] = {}
    multiple_marked: list[str] = []
    blank_questions: list[str] = []
    uncertain_questions: list[str] = []

    q_num = 1
    for grid in answer_grids:
        for run in grid.rows:
            labels = LETTER_OPTIONS[: run.num_cols]
            targets = [
                BubbleTarget(
                    label=labels[idx],
                    cx=int(round(b.cx)),
                    cy=int(round(b.cy)),
                    radius=max(4, int(round(b.r))),
                )
                for idx, b in enumerate(run.bubbles)
            ]
            decision = evaluate_bubble_group(
                binary_inv, targets, allow_multiple=True, empty_max=empty_max, filled_min=filled_min
            )
            key = str(q_num)
            answers[key] = decision.selected_options

            if decision.status == "multiple":
                multiple_marked.append(key)
                issues.append(f"Question {q_num}: multiple options selected ({', '.join(decision.selected_options)}).")
            elif decision.status == "uncertain":
                uncertain_questions.append(key)
                issues.append(f"Question {q_num}: uncertain bubble mark ({', '.join(decision.uncertain_options)}).")
            elif decision.status == "blank":
                blank_questions.append(key)
                issues.append(f"Question {q_num}: blank answer.")

            q_num += 1

    return GenericExtractionResult(
        roll_number=roll_number,
        subject_code=subject_code,
        answers=answers,
        multiple_marked_questions=multiple_marked,
        blank_questions=blank_questions,
        uncertain_questions=uncertain_questions,
        issues=issues,
        rotation_applied=rotation_applied,
    )
