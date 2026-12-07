"""Publish validated editor artifacts into the user-visible project folder.

Workspace remains a private working cache; the project's piano_score_output is
the user-facing artifact directory. Never silently overwrite a newer file.
"""
from pathlib import Path
import os
import shutil
import tempfile

def output_directory(workspace):
    workspace=Path(workspace)
    meta=workspace/'source_folder.txt'
    if meta.is_file():
        folder=Path(meta.read_text('utf8').strip()).expanduser()
        if folder.is_dir():
            return folder/'piano_score_output'
    return workspace/'output'

def publish(workspace, filename):
    workspace=Path(workspace)
    source=workspace/'output'/filename
    if not source.is_file():
        raise FileNotFoundError(str(source))
    destination=output_directory(workspace)
    if destination.resolve()==source.parent.resolve():
        return source
    destination.mkdir(parents=True,exist_ok=True)
    target=destination/filename
    fd,tmp=tempfile.mkstemp(prefix='.'+filename+'.',suffix='.tmp',dir=destination)
    try:
        with os.fdopen(fd,'wb') as out,source.open('rb') as inp:
            shutil.copyfileobj(inp,out)
            out.flush()
            os.fsync(out.fileno())
        os.replace(tmp,target)
    finally:
        if os.path.exists(tmp):os.unlink(tmp)
    return target

def sync_existing(workspace, names=('piano_only_edited.musicxml','midi_first_drafts.json','midi_first_preview.musicxml')):
    copied={}
    for name in names:
        if (Path(workspace)/'output'/name).is_file():
            copied[name]=str(publish(workspace,name))
    return copied
