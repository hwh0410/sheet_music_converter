"""Conservative publication of an already round-trip-validated MIDI-first preview."""
from pathlib import Path
from xml.etree import ElementTree as ET
from midi_first_export import build
from midi_first import get_measure,load,draft_path
from midi_timeline import xml_for,overlay_file
from edit_history import before_edit
from musicxml_regression import compare
from editor_project_output import publish

def commit_measure(project,part,measure,replace_legacy_notations=False):
    p=Path(project)
    if overlay_file(p).exists():
        raise ValueError('尚有舊版 MIDI 時間覆寫資料，請先清除或轉換，避免音符索引錯位')
    draft=get_measure(p,part,measure)
    if not draft.get('draft'):
        raise ValueError('請先編輯 MIDI 草稿')
    if any(n.get('tie_prev') for n in draft['notes']):
        raise ValueError('跨小節 Tie 請從前一小節執行確定儲存')
    linked=any(n.get('tie_next') for n in draft['notes'])
    following=get_measure(p,part,measure+1) if linked else None
    if linked and not any(n.get('tie_prev') for n in following['notes']):
        raise ValueError('下一小節缺少對應的 Tie 延續')
    output=p/'output'
    source=Path(xml_for(p))
    destination=output/'piano_only_edited.musicxml'
    preview=output/'midi_first_commit_candidate.musicxml'
    second=output/'midi_first_commit_following.musicxml'
    try:
        build(p,part,measure,preview,allow_incomplete_tie=linked,replace_legacy_notations=replace_legacy_notations)
        final=preview
        affected={(part,measure)}
        normalized={(part,measure)} if draft.get('normalized_slur_ids') else set()
        if linked:
            build(p,part,measure+1,second,source_override=preview,replace_legacy_notations=replace_legacy_notations)
            final=second
            affected.add((part,measure+1))
            if following.get('normalized_slur_ids'):normalized.add((part,measure+1))
        checked=compare(source,final,affected_measures=affected,
                        normalized_slur_measures=normalized,
                        replaced_notation_measures=affected if replace_legacy_notations else ())
        if not checked['valid']:
            raise ValueError('局部替換驗證失敗：'+'；'.join(checked['errors']))
        ET.parse(final)
        before_edit(output)
        final.replace(destination)
        published=publish(p,'piano_only_edited.musicxml')
        (output/'piano_only_midi_export.musicxml').unlink(missing_ok=True)
        remaining=load(p)
        remaining.pop(f'{part}:{measure}',None)
        if linked:remaining.pop(f'{part}:{measure+1}',None)
        path=draft_path(p)
        if path.exists():
            import json
            temp=path.with_suffix('.tmp')
            temp.write_text(json.dumps(remaining,ensure_ascii=False,indent=2),encoding='utf8')
            temp.replace(path)
        if path.exists():publish(p,'midi_first_drafts.json')
        return {'ok':True,'part':part,'measure':measure,'file':str(destination),'published':str(published)}
    finally:
        preview.unlink(missing_ok=True)
        second.unlink(missing_ok=True)
