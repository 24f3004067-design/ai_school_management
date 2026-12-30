
from pathlib import Path
from dataclasses import dataclass

import cv2
import numpy as np


MIN_IMAGE_DIM = 100
MIN_SHEET_AREA_RATIO = 0.25


class OMRPreprocessError(ValueError):
    pass


@dataclass(frozen=True)
class PreprocessResult:
    processed_image_path: str
    boundary_detected: bool
    alignment_method: str
    rotation_angle: float
    image_width: int
    image_height: int


# Arrange sheet corners in the correct order
def order_corners(points):
    ordered = np.zeros((4, 2), dtype=np.float32)

    sums = points.sum(axis=1)
    differences = np.diff(points, axis=1).reshape(-1)

    ordered[0] = points[np.argmin(sums)]       # Top-left
    ordered[1] = points[np.argmin(differences)] # Top-right
    ordered[2] = points[np.argmax(sums)]       # Bottom-right
    ordered[3] = points[np.argmax(differences)] # Bottom-left

    return ordered


# Find the OMR sheet boundary
def find_sheet_boundary(gray):

    height, width = gray.shape
    minimum_area = height * width * MIN_SHEET_AREA_RATIO

    edges = cv2.Canny(gray, 50, 150)

    kernel = cv2.getStructuringElement(
        cv2.MORPH_RECT, (5, 5)
    )

    edges = cv2.dilate(edges, kernel, iterations=1)

    contours, _ = cv2.findContours(
        edges,
        cv2.RETR_EXTERNAL,
        cv2.CHAIN_APPROX_SIMPLE
    )

    # Check the five largest contours
    contours = sorted(
        contours,
        key=cv2.contourArea,
        reverse=True
    )[:5]

    for contour in contours:

        if cv2.contourArea(contour) < minimum_area:
            continue

        perimeter = cv2.arcLength(contour, True)

        corners = cv2.approxPolyDP(
            contour,
            0.02 * perimeter,
            True
        )

        if len(corners) == 4 and cv2.isContourConvex(corners):
            return order_corners(
                corners.reshape(4, 2).astype(np.float32)
            )

    return None


# Straighten and crop the sheet using its four corners
def correct_perspective(image, corners):

    top_left, top_right, bottom_right, bottom_left = corners

    width = int(max(
        np.linalg.norm(top_right - top_left),
        np.linalg.norm(bottom_right - bottom_left)
    ))

    height = int(max(
        np.linalg.norm(bottom_left - top_left),
        np.linalg.norm(bottom_right - top_right)
    ))

    if width < MIN_IMAGE_DIM or height < MIN_IMAGE_DIM:
        return None

    destination = np.float32([
        [0, 0],
        [width - 1, 0],
        [width - 1, height - 1],
        [0, height - 1]
    ])

    matrix = cv2.getPerspectiveTransform(corners, destination)

    return cv2.warpPerspective(
        image,
        matrix,
        (width, height),
        flags=cv2.INTER_LINEAR,
        borderMode=cv2.BORDER_CONSTANT,
        borderValue=255
    )


# Correct small image rotation
def correct_rotation(gray):

    _, inverted = cv2.threshold(
        gray,
        0,
        255,
        cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU
    )

    coordinates = np.column_stack(
        np.where(inverted > 0)
    )

    if len(coordinates) < 200:
        return gray, 0.0

    points = coordinates[:, ::-1].astype(np.float32)

    angle = float(cv2.minAreaRect(points)[-1])

    if angle < -45:
        angle += 90
    elif angle > 45:
        angle -= 90

    if abs(angle) < 0.5 or abs(angle) > 25:
        return gray, 0.0

    height, width = gray.shape

    center = (width / 2, height / 2)

    matrix = cv2.getRotationMatrix2D(
        center, angle, 1.0
    )

    cos = abs(matrix[0, 0])
    sin = abs(matrix[0, 1])

    new_width = int(height * sin + width * cos)
    new_height = int(height * cos + width * sin)

    matrix[0, 2] += new_width / 2 - center[0]
    matrix[1, 2] += new_height / 2 - center[1]

    rotated = cv2.warpAffine(
        gray,
        matrix,
        (new_width, new_height),
        flags=cv2.INTER_LINEAR,
        borderMode=cv2.BORDER_CONSTANT,
        borderValue=255
    )

    return rotated, round(angle, 2)


# Main preprocessing function
def preprocess_omr_image(
    input_path: Path,
    output_path: Path
) -> PreprocessResult:

    # 1. Check file
    if not input_path.is_file():
        raise OMRPreprocessError("OMR image not found.")

    raw_bytes = input_path.read_bytes()

    if not raw_bytes:
        raise OMRPreprocessError("OMR image is empty.")

    # 2. Read image
    image = cv2.imdecode(
        np.frombuffer(raw_bytes, dtype=np.uint8),
        cv2.IMREAD_COLOR
    )

    if image is None or image.size == 0:
        raise OMRPreprocessError("Invalid image file.")

    height, width = image.shape[:2]

    if height < MIN_IMAGE_DIM or width < MIN_IMAGE_DIM:
        raise OMRPreprocessError("Image resolution is too small.")

    # 3. Convert to grayscale
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)

    # 4. Remove noise
    blurred = cv2.GaussianBlur(gray, (5, 5), 0)

    # 5. Detect sheet boundary
    corners = find_sheet_boundary(blurred)

    boundary_detected = False
    alignment_method = "none"
    rotation_angle = 0.0

    aligned = gray

    # 6. Correct perspective if boundary is found
    if corners is not None:

        corrected = correct_perspective(gray, corners)

        if corrected is not None:
            aligned = corrected
            boundary_detected = True
            alignment_method = "perspective_warp"

    # 7. Otherwise correct rotation
    if not boundary_detected:

        aligned, rotation_angle = correct_rotation(blurred)

        if rotation_angle != 0:
            alignment_method = "deskew"

    # 8. Apply noise reduction
    aligned_blur = cv2.GaussianBlur(
        aligned, (5, 5), 0
    )

    height, width = aligned_blur.shape

    # Keep threshold window odd and at least 51 pixels
    block_size = max(
        51,
        (min(height, width) // 10) | 1
    )

    # 9. Convert image to black and white
    thresholded = cv2.adaptiveThreshold(
        aligned_blur,
        255,
        cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
        cv2.THRESH_BINARY,
        block_size,
        11
    )

    # 10. Save processed image
    output_path.parent.mkdir(
        parents=True,
        exist_ok=True
    )

    success, encoded = cv2.imencode(
        ".png", thresholded
    )

    if not success:
        raise OMRPreprocessError(
            "Failed to process OMR image."
        )

    output_path.write_bytes(encoded.tobytes())

    # 11. Return processing information
    return PreprocessResult(
        processed_image_path=output_path.as_posix(),
        boundary_detected=boundary_detected,
        alignment_method=alignment_method,
        rotation_angle=rotation_angle,
        image_width=int(width),
        image_height=int(height)
    )
