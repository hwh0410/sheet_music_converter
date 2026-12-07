"""Merge consecutive pages of MusicXML into one score, with strict part checks.

This is a structural (not musical) merge: repeat and cross-page musical
semantics must be reviewed in a score editor after optical recognition.
"""
from __future__ import annotations
import copy
import re
import xml.etree.ElementTree as ET
from pathlib import Path


def _local(tag):
    return tag.rsplit('}', 1)[-1]


def _children(elem, name):
    return [c for c in elem if _local(c.tag) == name]


def _score(path):
    if not Path(path).is_file() or Path(path).stat().st_size == 0:
        raise ValueError(f'缺少或空白的 MusicXML：{path}')
    tree = ET.parse(path)
    root = tree.getroot()
    if _local(root.tag) != 'score-partwise':
        raise ValueError(f'只支援 score-partwise MusicXML：{path}')
    parts = _children(root, 'part')
    if not parts:
        raise ValueError(f'檔案沒有譜表 Part：{path}')
    return root, parts


def merge_musicxml(paths, output_path):
    paths = [Path(p) for p in paths]
    if not paths:
        raise ValueError('沒有任何 MusicXML 可合併')
    root, original_parts = _score(paths[0])
    target_ids = [p.get('id') for p in original_parts]
    if len(set(target_ids)) != len(target_ids) or any(not x for x in target_ids):
        raise ValueError('第一頁的 Part ID 不完整')
    base_counts = [len(_children(part, 'measure')) for part in original_parts]
    if not all(base_counts):
        raise ValueError('第一頁存在空白 Part')
    expected_parts = len(original_parts)
    total_per_part = list(base_counts)
    for page_num, file in enumerate(paths[1:], 2):
        _, new_parts = _score(file)
        if len(new_parts) != expected_parts:
            raise ValueError(
                f'第 {page_num} 張圖片辨識出 {len(new_parts)} 個 Part，'
                f'而第一張為 {expected_parts} 個；為避免合錯聲部，已停止。'
            )
        new_counts = [len(_children(p, 'measure')) for p in new_parts]
        if len(set(new_counts)) != 1:
            raise ValueError(f'第 {page_num} 張各 Part 小節數不一致：{new_counts}')
        for target, incoming in zip(original_parts, new_parts):
            for measure in _children(incoming, 'measure'):
                cloned = copy.deepcopy(measure)
                cloned.set('number', str(total_per_part[original_parts.index(target)] + 1))
                # Distinct number for each appended measure, avoiding duplicate numbering.
                target.append(cloned)
                total_per_part[original_parts.index(target)] += 1
    # Renumber measures across each part; consecutive bars are for editing convenience.
    for part in original_parts:
        for n, measure in enumerate(_children(part, 'measure'), 1):
            measure.set('number', str(n))
            measure.attrib.pop('implicit', None) if n > 1 else None
    output = Path(output_path)
    output.parent.mkdir(parents=True, exist_ok=True)
    # Preserve score metadata and part-list from first recognized page.
    ET.indent(root, space='  ')
    tmp = output.with_suffix('.tmp')
    ET.ElementTree(root).write(tmp, encoding='utf-8', xml_declaration=True)
    # Ensure output is itself parseable, before replacing the result.
    _score(tmp)
    tmp.replace(output)
    return {'pages': len(paths), 'parts': expected_parts, 'measures': total_per_part}
