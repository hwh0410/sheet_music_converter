"""Conservative OpenCV detection of measure boxes in a HOMR input image.

Only boxes with a one-to-one count match to per-page MusicXML may be published.
No guessing/interpolation: otherwise return diagnostic data and use manual page mode.
"""
from __future__ import annotations
from dataclasses import dataclass
from pathlib import Path
import cv2
import numpy as np


@dataclass
class System:
    top: int
    bottom: int
    bars: list[int]
    boxes: list[tuple[int, int, int, int]]


def _runs(values: np.ndarray, max_gap: int = 2) -> list[tuple[int, int]]:
    indexes = np.flatnonzero(values)
    if not len(indexes):
        return []
    result = []
    a = b = int(indexes[0])
    for raw in indexes[1:]:
        x = int(raw)
        if x - b <= max_gap + 1:
            b = x
        else:
            result.append((a, b))
            a = b = x
    result.append((a, b))
    return result


def detect_measure_boxes(path: Path, *, staff_threshold: float = .28, line_divisor: int = 7) -> dict:
    gray = cv2.imread(str(path), cv2.IMREAD_GRAYSCALE)
    if gray is None:
        return {'boxes': [], 'reason': '無法讀取影像'}
    height, width = gray.shape
    if height < 200 or width < 400:
        return {'boxes': [], 'reason': '影像解析度不足'}
    mask = cv2.threshold(gray, 180, 255, cv2.THRESH_BINARY_INV)[1]
    # Horizontal stave lines: only long and thin ink structures.
    horizontal = cv2.morphologyEx(mask, cv2.MORPH_OPEN,
                                  cv2.getStructuringElement(cv2.MORPH_RECT, (max(40, width // line_divisor), 1)))
    density = (horizontal[:, int(width * .10):int(width * .93)] > 0).mean(axis=1)
    rows = _runs(density > staff_threshold, max_gap=2)
    centers = [round((a + b) / 2) for a, b in rows if b-a <= max(4, height // 150)]
    staves = []
    i = 0
    while i + 4 < len(centers):
        group = centers[i:i+5]
        gaps = np.diff(group)
        median = float(np.median(gaps))
        if 5 <= median <= max(35, height / 40) and max(abs(gaps-median)) <= max(3, median*.26):
            staves.append((group[0], group[4], median))
            i += 5
        else:
            i += 1
    if not staves or len(staves) % 2:
        return {'boxes': [], 'reason': f'五線譜分組不可靠（找到 {len(staves)} 組）'}
    systems = []
    for k in range(0, len(staves), 2):
        upper, lower = staves[k:k+2]
        gap = lower[0] - upper[1]
        spacing = max(upper[2], lower[2])
        if gap < spacing*2 or gap > spacing*22:
            return {'boxes': [], 'reason': '鋼琴雙譜表間距異常，無法可靠配對'}
        top = max(0, int(upper[0] - 3*spacing))
        bottom = min(height, int(lower[1] + 3*spacing))
        # Detect lines spanning enough of the entire grand staff.
        y1, y2 = upper[0], lower[1]
        roi = mask[y1:y2+1, :]
        vertical = cv2.morphologyEx(roi, cv2.MORPH_OPEN,
                                    cv2.getStructuringElement(cv2.MORPH_RECT, (1, max(12, int((y2-y1)*.65)))))
        score = (vertical > 0).mean(axis=0)
        xs = _runs(score > .51, max_gap=3)
        bars = [round((a+b)/2) for a,b in xs if b-a <= max(8, width//170)]
        # Reject tight duplicate candidates and non-musical partial lines.
        bars = [x for x in bars if int(width*.035) <= x <= int(width*.98)]
        dedup = []
        for x in bars:
            if not dedup or x-dedup[-1] >= max(9, width*.009):
                dedup.append(x)
        # A system needs a reliable left and right boundary: never fabricate bars.
        if len(dedup) < 2:
            return {'boxes': [], 'reason': f'第 {len(systems)+1} 行小節線不足'}
        boxes = [(dedup[j], top, dedup[j+1], bottom)
                 for j in range(len(dedup)-1)
                 if dedup[j+1]-dedup[j] >= max(22, width*.022)]
        if len(boxes) != len(dedup)-1:
            return {'boxes': [], 'reason': f'第 {len(systems)+1} 行小節線間距不可靠'}
        systems.append(System(top, bottom, dedup, boxes))
    boxes = [box for system in systems for box in system.boxes]
    return {'boxes': boxes, 'systems': len(systems), 'detected': len(boxes),
            'image_width': width, 'image_height': height}


def validated_page_boxes(image: Path, expected: int) -> dict:
    """Cross-check multiple staff detectors instead of trusting one lucky count.

    Requiring two matching geometries limits false positives when a threshold
    happens to produce the same number of measures as MusicXML.
    """
    settings = ((.28, 7), (.28, 9), (.28, 11), (.28, 14),
                (.24, 7), (.24, 9), (.24, 11), (.20, 9))
    results = []
    valid = []
    for threshold, divisor in settings:
        found = detect_measure_boxes(image, staff_threshold=threshold, line_divisor=divisor)
        detected = len(found['boxes'])
        results.append({'threshold': threshold, 'line_divisor': divisor,
                        'detected': detected, 'reason': found.get('reason', '')})
        if expected > 0 and detected == expected:
            valid.append(found['boxes'])
    # Two independent parametrizations must produce geometrically close boxes.
    for first in valid:
        for second in valid:
            if first is second:
                continue
            if all(max(abs(a-b) for a,b in zip(box1,box2)) <= 14
                   for box1,box2 in zip(first,second)):
                return {'ok': True, 'expected': expected, 'detected': expected,
                        'boxes': first, 'reason': '', 'attempts': results}
    best = min(results, key=lambda r: abs(r['detected']-expected)) if results else {'detected': 0}
    return {'ok': False, 'expected': expected, 'detected': best['detected'],
            'boxes': [], 'attempts': results,
            'reason': '多組 OpenCV 參數無法確認一致的小節座標；未啟用自動裁切'}
