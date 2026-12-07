"""Protect editor artifacts against a newly generated recognition source."""
import hashlib
import json
from pathlib import Path

def fingerprint(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()

def guard(project, source_path, *, create=False):
    folder=Path(project)/'output'
    marker=folder/'editor_source.json'
    current=fingerprint(source_path)
    try:
        stored=json.loads(marker.read_text('utf8'))
    except FileNotFoundError:
        if create:
            folder.mkdir(parents=True,exist_ok=True)
            marker.write_text(json.dumps({'sha256':current}),encoding='utf8')
        return current
    if stored.get('sha256')!=current:
        raise ValueError('辨識來源 MusicXML 已變更；舊編輯索引已停用。請先備份編輯資料，再建立新編輯版本。')
    return current
