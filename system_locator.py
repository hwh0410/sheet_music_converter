"""Conservative system-level source-image locator.

A system can be mapped only if MusicXML has explicit line-break metadata and
the number/order of imaged grand-staff systems agrees. No guessed boundaries.
"""
from pathlib import Path
import xml.etree.ElementTree as ET
import cv2
import numpy as np
from measure_locator import _runs, validated_page_boxes


def _local(tag):
    return tag.rsplit('}', 1)[-1]


def system_measure_counts(xml_path):
    root = ET.parse(xml_path).getroot()
    parts = [node for node in root if _local(node.tag) == 'part']
    if not parts:
        return None
    measures = [node for node in parts[0] if _local(node.tag) == 'measure']
    if not measures:
        return None
    starts = [0]
    for i, measure in enumerate(measures):
        if not i:
            continue
        if any(_local(child.tag) == 'print' and child.get('new-system') == 'yes'
               for child in measure):
            starts.append(i)
    # A single group is credible only when the image truly has one system.
    return [b - a for a, b in zip(starts, starts[1:] + [len(measures)])]


def detect_system_regions(image_path):
    image = cv2.imread(str(image_path), cv2.IMREAD_GRAYSCALE)
    if image is None:
        return []
    h, w = image.shape
    if h < 180 or w < 320:
        return []
    mask = cv2.threshold(image, 185, 255, cv2.THRESH_BINARY_INV)[1]
    candidates = []
    for divisor in (7, 10, 14):
        horizontal = cv2.morphologyEx(
            mask, cv2.MORPH_OPEN,
            cv2.getStructuringElement(cv2.MORPH_RECT, (max(35, w // divisor), 1)))
        profile = (horizontal[:, int(w*.10):int(w*.94)] > 0).mean(axis=1)
        lines = [round((a+b)/2) for a,b in _runs(profile > .22, max_gap=2)
                 if b-a <= max(5, h//120)]
        staves = []
        i = 0
        while i+4 < len(lines):
            group = lines[i:i+5]
            d = np.diff(group)
            med = float(np.median(d))
            if 4 < med < 42 and max(abs(d-med)) <= max(3,med*.28):
                staves.append((group[0],group[4],med))
                i += 5
            else:
                i += 1
        if not staves or len(staves)%2:
            continue
        regions = []
        for j in range(0,len(staves),2):
            first, second = staves[j:j+2]
            space = max(first[2],second[2])
            if second[0]-first[1] < space*2 or second[0]-first[1] > space*22:
                regions = []
                break
            regions.append([0,max(0,int(first[0]-3*space)),w,min(h,int(second[1]+3*space))])
        if regions:
            candidates.append(regions)
    # Require two independent configurations with the same system geometry.
    for first in candidates:
        for second in candidates:
            if first is second or len(first)!=len(second):
                continue
            if all(max(abs(a-b) for a,b in zip(x,y)) <= 18
                   for x,y in zip(first,second)):
                return first
    return []


def locate_systems(image_path: Path, xml_path: Path, expected_page_measures: int):
    counts = system_measure_counts(xml_path)
    regions = detect_system_regions(image_path)
    if not counts or sum(counts) != expected_page_measures or len(counts)!=len(regions):
        return {'ok': False, 'reason': '譜面行數與 MusicXML 換行標記不一致，不能安全對位',
                'system_count': len(regions), 'xml_system_count': len(counts or [])}
    # Each row gets its own OpenCV barline validation; other rows can still succeed.
    out = []
    for idx,(bbox,count) in enumerate(zip(regions,counts),1):
        x1,y1,x2,y2 = bbox
        roi = cv2.imread(str(image_path),cv2.IMREAD_GRAYSCALE)
        if roi is None:
            return {'ok': False, 'reason': '無法讀取來源影像'}
        roi = roi[y1:y2,x1:x2]
        # Use a deterministic temporary file within the function scope.
        import tempfile
        with tempfile.TemporaryDirectory(prefix='pss_system_') as tmp:
            filename = Path(tmp)/'row.png'
            cv2.imwrite(str(filename),roi)
            detection = validated_page_boxes(filename,count)
        boxes = [[a+x1,b+y1,c+x1,d+y1] for a,b,c,d in detection['boxes']]
        out.append({'system':idx, 'count':count, 'box':bbox,
                    'ok':bool(detection['ok']), 'boxes':boxes,
                    'reason':detection.get('reason','')})
    return {'ok': True, 'systems': out}
