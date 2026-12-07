"""Optional score editor plugin. Core recognition remains independent."""
import io, json, hashlib, re, uuid
from types import SimpleNamespace
import xml.etree.ElementTree as ET
from pathlib import Path
import fitz
from PIL import Image
from flask import request, jsonify, send_file, abort
from musicxml_timeline import analyze_musicxml
from midi_timeline import report as midi_report, update as midi_update
from midi_first import get_measure as get_midi_draft, tie_forward as midi_tie_forward, set_meter as midi_set_meter, edit_event as midi_edit_event, bulk_adjust as midi_bulk_adjust
from midi_first_export import build as build_midi_first
from midi_first_commit import commit_measure as commit_midi_first
from rest_diagnostics import diagnose as rest_diagnose
from midi_musicxml_export import export as export_midi_musicxml
from musicxml_edit import edit_note
from musicxml_operations import apply_operation
from edit_history import before_edit, change_history, read as read_edit_history
from editor_source_guard import guard as editor_source_guard
from editor_export_diagnostics import diagnose as export_diagnose
from measure_locator import validated_page_boxes
from system_locator import locate_systems, system_measure_counts
from export_layout import verified_export_systems

def register_editor(app, project, source_dir, order):
    """Explicit opt-in connection: project resolver is provided by the core."""
    @app.get('/api/<pid>/midi-first/<int:part>/<int:measure>')
    def midi_first_measure_route(pid,part,measure):
        try:
            return jsonify(get_midi_draft(project(pid),part,measure))
        except (ValueError,OSError,IndexError) as exc:
            return jsonify(error=str(exc)),400

    @app.post('/api/<pid>/midi-first/commit')
    def midi_first_commit_route(pid):
        data=request.get_json(silent=True) or {}
        part,measure=data.get('part'),data.get('measure')
        if type(part)!=int or type(measure)!=int:return jsonify(error='小節索引錯誤'),400
        try:
            return jsonify(commit_midi_first(project(pid),part,measure,replace_legacy_notations=data.get('replace_legacy_notations') is True))
        except (ValueError,OSError,ET.ParseError,IndexError) as exc:
            return jsonify(error=str(exc)),400

    @app.post('/api/<pid>/midi-first/preview')
    def midi_first_preview_route(pid):
        data=request.get_json(silent=True) or {}
        part,measure=data.get('part'),data.get('measure')
        if type(part)!=int or type(measure)!=int:
            return jsonify(error='小節索引錯誤'),400
        p=project(pid)
        try:
            draft=get_midi_draft(p,part,measure)
            linked=any(n.get('tie_next') for n in draft['notes'])
            output=p/'output'/'midi_first_preview.musicxml'
            if linked:
                staging=p/'output'/'midi_first_preview_stage.musicxml'
                try:
                    build_midi_first(p,part,measure,staging,allow_incomplete_tie=True,replace_legacy_notations=data.get('replace_legacy_notations') is True)
                    result=build_midi_first(p,part,measure+1,output,source_override=staging,replace_legacy_notations=data.get('replace_legacy_notations') is True)
                finally:staging.unlink(missing_ok=True)
            else:
                result=build_midi_first(p,part,measure,output,replace_legacy_notations=data.get('replace_legacy_notations') is True)
            return jsonify(ok=True,preview=result)
        except (ValueError,OSError,ET.ParseError,IndexError) as exc:
            return jsonify(error=str(exc)),400

    @app.get('/api/<pid>/midi-first/preview-download')
    def midi_first_preview_download(pid):
        output=project(pid)/'output'/'midi_first_preview.musicxml'
        if not output.is_file():
            return jsonify(error='請先產生預覽檔'),404
        return send_file(output,as_attachment=True,download_name='midi_first_preview.musicxml')

    @app.post('/api/<pid>/midi-first/meter')
    def midi_first_meter_route(pid):
        payload=request.get_json(silent=True) or {}
        part=payload.get('part')
        measure=payload.get('measure')
        numerator=payload.get('numerator')
        denominator=payload.get('denominator')
        if any(type(n)!=int for n in (part,measure,numerator,denominator)):
            return jsonify(error='請輸入有效的整數拍號與小節位置'),400
        try:
            return jsonify(ok=True,measure=midi_set_meter(project(pid),part,measure,numerator,denominator))
        except (ValueError,OSError) as exc:
            return jsonify(error=str(exc)),400

    @app.post('/api/<pid>/midi-first/bulk')
    def midi_first_bulk_route(pid):
        data=request.get_json(silent=True) or {}
        if type(data.get('part'))!=int or type(data.get('measure'))!=int:
            return jsonify(error='小節索引不正確'),400
        try:
            result=midi_bulk_adjust(project(pid),data['part'],data['measure'],
                data.get('notes'),data.get('start_delta','0'),
                data.get('duration_delta','0'))
            return jsonify(ok=True,measure=result)
        except (ValueError,TypeError,ZeroDivisionError,OSError) as exc:
            return jsonify(error=str(exc)),400

    @app.post('/api/<pid>/midi-first/note')
    def midi_first_note_route(pid):
        data=request.get_json(silent=True) or {}
        if type(data.get('part'))!=int or type(data.get('measure'))!=int:
            return jsonify(error='小節索引不正確'),400
        try:
            result=midi_edit_event(project(pid),data['part'],data['measure'],data.get('operation'),
                                   note_id=data.get('note'),pitch=data.get('pitch'),
                                   start=data.get('start'),duration=data.get('duration'),staff=data.get('staff'))
            return jsonify(ok=True,measure=result)
        except (ValueError,OSError,TypeError) as exc:
            return jsonify(error=str(exc)),400

    @app.post('/api/<pid>/midi-first/tie')
    def midi_first_tie_route(pid):
        payload=request.get_json(silent=True) or {}
        part=payload.get('part')
        measure=payload.get('measure')
        note=payload.get('note')
        if type(part)!=int or type(measure)!=int or type(note) not in (int,str):
            return jsonify(error='音符或小節定位不正確'),400
        try:
            return jsonify(ok=True,measure=get_midi_draft(project(pid),part,measure)
                          if note is None else midi_tie_forward(project(pid),part,measure,note))
        except (ValueError,OSError) as exc:
            return jsonify(error=str(exc)),400

    # V5.5 Advanced: read-only rhythm analysis; original recognition output is unchanged.
    @app.get('/api/<pid>/rhythm-analysis')
    def rhythm_analysis(pid):
        p = project(pid)
        xml_file = p/'output'/'piano_only_merged.musicxml'
        # A newly opened managed project may already have XML from the stable app.
        origin = source_dir(p)
        if not xml_file.is_file() and origin and origin.is_dir():
            published = origin/'piano_score_output'/'piano_only_merged.musicxml'
            if published.is_file():
                xml_file = published
        edited = p/'output'/'piano_only_edited.musicxml'
        if edited.is_file(): xml_file = edited
        if not xml_file.is_file():
            return jsonify(error='尚無 MusicXML 辨識結果，請先執行 HOMR。'),404
        try:
            return jsonify(analyze_musicxml(xml_file))
        except Exception as exc:
            return jsonify(error='MusicXML 節奏分析失敗：'+str(exc)),400


    # V5.6: local non-destructive editing; never overwrite HOMR files.
    @app.post('/api/<pid>/edit-note')
    def edit_note_route(pid):
        p=project(pid)
        data=request.get_json(silent=True) or {}
        base=p/'output'/'piano_only_merged.musicxml'
        origin=source_dir(p)
        if not base.is_file() and origin:
            base=origin/'piano_score_output'/'piano_only_merged.musicxml'
        if not base.is_file(): return jsonify(error='找不到原始 MusicXML'),404
        dest=p/'output'/'piano_only_edited.musicxml'
        try:
            editor_source_guard(p,base,create=True)
            part=data.get('part_index')
            measure=data.get('measure_index')
            ordinal=data.get('note_index')
            if any(type(x) is not int for x in (part,measure,ordinal)):
                raise ValueError('無效的音符定位')
            before_edit(p/'output')
            edit_note(dest if dest.is_file() else base,dest,part,measure,ordinal,
                      pitch=data.get('pitch'),duration=data.get('duration'))
            (p/'output'/'piano_only_midi_export.musicxml').unlink(missing_ok=True)
            return jsonify(ok=True,edited_file=str(dest),report=analyze_musicxml(dest))
        except (ValueError,TypeError,ET.ParseError,OSError) as exc:
            return jsonify(error=str(exc)),400


    @app.post('/api/<pid>/note-operation')
    def note_operation_route(pid):
        p=project(pid)
        data=request.get_json(silent=True) or {}
        original=p/'output'/'piano_only_merged.musicxml'
        origin=source_dir(p)
        if not original.is_file() and origin:
            original=origin/'piano_score_output'/'piano_only_merged.musicxml'
        if not original.is_file(): return jsonify(error='找不到原始 MusicXML'),404
        destination=p/'output'/'piano_only_edited.musicxml'
        try:
            editor_source_guard(p,original,create=True)
            indices=(data.get('part_index'),data.get('measure_index'),data.get('note_index'))
            if any(type(x) is not int for x in indices):
                raise ValueError('音符索引不正確')
            before_edit(p/'output')
            apply_operation(destination if destination.is_file() else original,
                            destination,*indices,operation=data.get('operation'),
                            pitch=data.get('pitch'),mode=data.get('mode'),
                            edge=data.get('edge'),duration=data.get('duration'))
            (p/'output'/'piano_only_midi_export.musicxml').unlink(missing_ok=True)
            return jsonify(ok=True,report=analyze_musicxml(destination))
        except (ValueError,TypeError,OSError,ET.ParseError) as exc:
            return jsonify(error=str(exc)),400


    @app.post('/api/<pid>/edit-history/<direction>')
    def edit_history_route(pid,direction):
        p=project(pid)
        if direction not in ('undo','redo'): abort(404)
        try:
            change_history(p/'output',direction)
            (p/'output'/'piano_only_midi_export.musicxml').unlink(missing_ok=True)
            edited=p/'output'/'piano_only_edited.musicxml'
            original=p/'output'/'piano_only_merged.musicxml'
            origin=source_dir(p)
            if not original.is_file() and origin:
                original=origin/'piano_score_output'/'piano_only_merged.musicxml'
            report=analyze_musicxml(edited if edited.is_file() else original)
            history=read_edit_history(p/'output')
            return jsonify(ok=True,report=report,has_edited=edited.is_file(),
                           undo=bool(history['undo']),redo=bool(history['redo']))
        except (ValueError,OSError,ET.ParseError) as exc:
            return jsonify(error=str(exc)),400


    @app.get('/api/<pid>/edit-history/status')
    def edit_history_status(pid):
        p=project(pid)
        history=read_edit_history(p/'output')
        return jsonify(undo=bool(history['undo']),redo=bool(history['redo']),
                       has_edited=(p/'output'/'piano_only_edited.musicxml').is_file())


    @app.get('/api/<pid>/editor-export-diagnostics')
    def editor_export_diagnostics(pid):
        try:
            return jsonify(export_diagnose(project(pid)))
        except (ValueError,TypeError,OSError,ET.ParseError) as exc:
            return jsonify(error=str(exc)),400

    @app.post('/api/<pid>/export-midi-musicxml')
    def export_midi_musicxml_route(pid):
        p=project(pid)
        try:
            result=export_midi_musicxml(p,p/'output'/'piano_only_midi_export.musicxml')
            return jsonify(ok=True,details=result)
        except (ValueError,TypeError,OSError,ET.ParseError) as exc:
            return jsonify(error=str(exc)),400


    @app.get('/api/<pid>/midi-musicxml-download')
    def midi_musicxml_download(pid):
        p=project(pid)
        file=p/'output'/'piano_only_midi_export.musicxml'
        if not file.is_file():abort(404)
        return send_file(file,as_attachment=True,download_name='piano_only_midi_export.musicxml')


    @app.get('/api/<pid>/edited-musicxml')
    def download_edited_musicxml(pid):
        p=project(pid)
        edited=p/'output'/'piano_only_edited.musicxml'
        if not edited.is_file(): abort(404)
        return send_file(edited,as_attachment=True,download_name='piano_only_edited.musicxml',
                         mimetype='application/vnd.recordare.musicxml+xml')


    @app.get('/api/<pid>/rest-diagnostics')
    def rest_diagnostics_route(pid):
        try: return jsonify(measures=rest_diagnose(midi_report(project(pid))))
        except (ValueError,OSError,ET.ParseError) as exc: return jsonify(error=str(exc)),400


    @app.get('/api/<pid>/midi-timeline')
    def midi_timeline_route(pid):
        try: return jsonify(midi_report(project(pid)))
        except (ValueError,OSError,ET.ParseError) as exc:return jsonify(error=str(exc)),400

    @app.post('/api/<pid>/midi-edit')
    def midi_edit_route(pid):
        payload=request.get_json(silent=True) or {}
        try:
            result=midi_update(project(pid),payload.get('part'),payload.get('measure'),
                               payload.get('note'),payload.get('start'),payload.get('duration'))
            return jsonify(ok=True,report=result)
        except (ValueError,TypeError,IndexError,OSError,ET.ParseError) as exc:
            return jsonify(error=str(exc)),400


    # V5.5.3: reference image for side-by-side rhythm review.
    def reference_pages(p):
        """Use the exact stitched HOMR input when present, else its published PDF."""
        local = sorted((p/'output').glob('score_*.png'), key=order)
        if local:
            return ('images', local)
        origin = source_dir(p)
        candidates = [p/'output'/'piano_only_combined.pdf']
        if origin and origin.is_dir():
            candidates.append(origin/'piano_score_output'/'piano_only_combined.pdf')
        for candidate in candidates:
            if candidate.is_file():
                return ('pdf', candidate)
        return (None, None)


    def reference_measure_ranges(p, page_count):
        """Only claim an automatic page mapping when all per-page XML counts match."""
        xml_folder = p/'output'/'homr_batch_input'
        source_xml = sorted(xml_folder.glob('score_*.musicxml'), key=order)
        if len(source_xml) != page_count:
            return []
        try:
            sizes = []
            for file in source_xml:
                root = ET.parse(file).getroot()
                parts = [el for el in root if el.tag.rsplit('}',1)[-1] == 'part']
                if not parts:
                    return []
                measures = [el for el in parts[0] if el.tag.rsplit('}',1)[-1] == 'measure']
                if not measures:
                    return []
                sizes.append(len(measures))
            final = p/'output'/'piano_only_merged.musicxml'
            if not final.is_file():
                return []
            root = ET.parse(final).getroot()
            parts = [el for el in root if el.tag.rsplit('}',1)[-1] == 'part']
            count = len([el for el in parts[0] if el.tag.rsplit('}',1)[-1] == 'measure']) if parts else 0
            if sum(sizes) != count:
                return []
            start = 1
            result = []
            for index, size in enumerate(sizes, 1):
                result.append({'page': index, 'start_measure': start, 'end_measure': start + size - 1})
                start += size
            return result
        except (OSError, ValueError, ET.ParseError):
            return []


    @app.get('/api/<pid>/reference')
    def reference_info(pid):
        p = project(pid)
        kind, source = reference_pages(p)
        if kind is None:
            return jsonify(error='找不到此專案的辨識輸入譜面，請先整理輸出 PDF。'),404
        if kind == 'images':
            count = len(source)
        else:
            with fitz.open(str(source)) as doc:
                count = len(doc)
        ranges = reference_measure_ranges(p, count)
        return jsonify(pages=count, page_ranges=ranges, auto_page_mapping=bool(ranges))


    @app.get('/api/<pid>/reference/<int:page>')
    def reference_image(pid, page):
        p = project(pid)
        kind, source = reference_pages(p)
        if kind is None:
            abort(404)
        if kind == 'images':
            if not 1 <= page <= len(source):
                abort(404)
            return send_file(source[page-1], mimetype='image/png')
        with fitz.open(str(source)) as doc:
            if not 1 <= page <= len(doc):
                abort(404)
            pix = doc[page-1].get_pixmap(matrix=fitz.Matrix(1.65, 1.65),
                                         colorspace=fitz.csRGB, alpha=False)
            data = pix.tobytes('png')
        return send_file(io.BytesIO(data), mimetype='image/png')



    # V5.5.4: strict image-to-MusicXML measure count validation.
    def _measure_location_fingerprint(paths):
        """Invalidate the cache when any recognition input or XML changes."""
        signature = {'version': 5, 'files': []}
        for path in paths:
            stat = path.stat()
            signature['files'].append([str(path.resolve()), stat.st_size, stat.st_mtime_ns])
        return hashlib.sha256(json.dumps(signature, sort_keys=True).encode()).hexdigest()


    def _load_measure_location_cache(cache_path, fingerprint):
        try:
            data = json.loads(cache_path.read_text('utf8'))
            if data.get('fingerprint') == fingerprint and isinstance(data.get('result'), dict):
                result = data['result']
                return dict(result, cached=True)
        except (OSError, ValueError, TypeError):
            pass
        return None


    def _save_measure_location_cache(cache_path, fingerprint, result):
        try:
            cache_path.parent.mkdir(parents=True, exist_ok=True)
            temp = cache_path.with_name(cache_path.name + '.' + uuid.uuid4().hex + '.tmp')
            temp.write_text(json.dumps({'fingerprint': fingerprint, 'result': result}, ensure_ascii=False), 'utf8')
            temp.replace(cache_path)
        except OSError:
            # Caching must never prevent the existing preview from working.
            pass


    def strict_measure_locations(p):
        source_kind, images = reference_pages(p)
        page_xml_dir = p/'output'/'homr_batch_input'
        xml_files = sorted(page_xml_dir.glob('score_*.musicxml'), key=order)
        merged = p/'output'/'piano_only_merged.musicxml'
        if not merged.is_file() or source_kind != 'images' or not images:
            return {'ok': False, 'reason': '缺少同一次辨識的逐頁 PNG 或合併 MusicXML，停用自動小節定位', 'locations': []}
        if len(xml_files) != len(images) or [f.stem for f in xml_files] != [f.stem for f in images]:
            return {'ok': False, 'reason': '單頁 XML 與 PNG 頁數或檔名不一致，停用自動定位', 'locations': []}
        try:
            fingerprint = _measure_location_fingerprint([merged, *xml_files, *images])
        except OSError:
            fingerprint = None
        cache_path = p/'output'/'measure_locations_cache.json'
        if fingerprint:
            cached = _load_measure_location_cache(cache_path, fingerprint)
            if cached is not None:
                return cached
        try:
            merged_count = len(analyze_musicxml(merged)['parts'][0]['measures'])
            page_counts = [len(analyze_musicxml(f)['parts'][0]['measures']) for f in xml_files]
        except (IndexError, KeyError, ValueError, OSError, ET.ParseError) as e:
            return {'ok': False, 'reason': 'MusicXML 小節數讀取失敗：' + str(e), 'locations': []}
        if sum(page_counts) != merged_count:
            return {'ok': False, 'reason': f'逐頁 MusicXML 共 {sum(page_counts)} 小節，合併後為 {merged_count} 小節，禁止自動定位', 'locations': [],
                    'expected_total': merged_count, 'per_page_total': sum(page_counts)}
        locations = []
        next_index = 1
        diagnostics = []
        system_locations = []
        export_rows = verified_export_systems(p)
        for page, (image, count) in enumerate(zip(images, page_counts), 1):
            try:
                detected = validated_page_boxes(image, count)
                ok = bool(detected['ok'])
                reason = detected.get('reason', '')
                found_count = detected['detected']
            except Exception as exc:
                detected = {'boxes': []}
                ok = False
                reason = '影像定位發生錯誤：' + str(exc)
                found_count = 0
            # Prefer the exact user-selected rows from the original export.
            # Historical projects can be recovered when recomposition matches
            # the saved HOMR input image pixel-for-pixel.
            rows = [r for r in export_rows if r['page'] == page]
            counts = system_measure_counts(xml_files[page-1]) if rows else None
            if rows and counts and len(rows) == len(counts) and sum(counts) == count:
                row_results = []
                for original, row_count in zip(rows, counts):
                    # Row geometry is exact, even if individual barline detection fails.
                    row_results.append({'system': original['system'], 'count': row_count,
                                        'box': original['box'], 'ok': False,
                                        'boxes': [], 'reason': '整行位置已確認；小節線尚未單獨驗證'})
                system_result = {'ok': True, 'systems': row_results,
                                 'system_count': len(rows), 'xml_system_count': len(counts)}
            else:
                try:
                    system_result = locate_systems(image, xml_files[page-1], count)
                except Exception as exc:
                    system_result = {'ok': False, 'reason': str(exc)}
                if rows and not system_result.get('ok'):
                    system_result['reason'] = ('原始裁切行已確認，但 MusicXML 換行數與原始行數不同；'
                                               + system_result.get('reason', ''))
            if system_result.get('ok'):
                offset = next_index
                for sys_item in system_result['systems']:
                    system_locations.append({'page': page, 'start_index': offset,
                                             'end_index': offset + sys_item['count'] - 1,
                                             'box': sys_item['box'], 'ok': sys_item['ok'],
                                             'reason': sys_item.get('reason','')})
                    if sys_item['ok'] and not ok:
                        for k, box in enumerate(sys_item['boxes']):
                            locations.append({'index': offset + k, 'page': page, 'box': box})
                    offset += sys_item['count']
            diagnostics.append({'page': page, 'systems_ok': bool(system_result.get('ok')),
                                'system_reason': system_result.get('reason', ''),
                                'image_system_count': system_result.get('system_count'),
                                'xml_system_count': system_result.get('xml_system_count'),
                                'start_index': next_index,
                                'end_index': next_index + count - 1,
                                'expected': count, 'detected': found_count,
                                'ok': ok, 'reason': reason})
            if ok:
                for offset, box in enumerate(detected['boxes']):
                    locations.append({'index': next_index + offset, 'page': page, 'box': list(box)})
            next_index += count
        # Each page has a deterministic range from MusicXML, even if image detection fails.
        # Never fabricate missing measure locations.
        result = {'ok': bool(locations), 'all_pages_ok': all(item['ok'] for item in diagnostics),
                  'locations': locations, 'systems': system_locations, 'expected_total': merged_count,
                  'detected_total': len(locations), 'pages': diagnostics,
                  'reason': '' if locations else '所有頁面的小節定位都未通過驗證',
                  'cached': False}
        if fingerprint:
            _save_measure_location_cache(cache_path, fingerprint, result)
        return result


    @app.get('/api/<pid>/system-crop/<int:index>')
    def system_crop(pid, index):
        p = project(pid)
        result = strict_measure_locations(p)
        item = next((x for x in result.get('systems', [])
                     if x['start_index'] <= index <= x['end_index']), None)
        if item is None:
            return jsonify(error='此小節所在行無法可靠對應'), 409
        kind, images = reference_pages(p)
        if kind != 'images':
            abort(404)
        with Image.open(images[item['page']-1]) as source:
            x1, y1, x2, y2 = item['box']
            buffer = io.BytesIO()
            source.crop((x1,y1,x2,y2)).save(buffer,format='PNG')
        buffer.seek(0)
        return send_file(buffer,mimetype='image/png')


    @app.get('/api/<pid>/measure-locations')
    def measure_locations(pid):
        return jsonify(strict_measure_locations(project(pid)))


    @app.get('/api/<pid>/measure-crop/<int:index>')
    def measure_crop(pid, index):
        p = project(pid)
        result = strict_measure_locations(p)
        item = next((x for x in result['locations'] if x['index'] == index), None)
        if item is None:
            return jsonify(error='此小節所在頁面尚未通過定位驗證'), 409
        kind, images = reference_pages(p)
        if kind != 'images':
            abort(404)
        with Image.open(images[item['page']-1]) as source:
            left, top, right, bottom = item['box']
            pad_x, pad_y = max(7, round((right-left)*.04)), max(7, round((bottom-top)*.06))
            crop = source.crop((max(0,left-pad_x), max(0,top-pad_y),
                                min(source.width,right+pad_x), min(source.height,bottom+pad_y)))
            buffer = io.BytesIO()
            crop.save(buffer, format='PNG')
        buffer.seek(0)
        return send_file(buffer, mimetype='image/png')



    return SimpleNamespace(
        strict_measure_locations=strict_measure_locations,
        measure_location_fingerprint=_measure_location_fingerprint,
        load_measure_location_cache=_load_measure_location_cache,
        save_measure_location_cache=_save_measure_location_cache,
    )
