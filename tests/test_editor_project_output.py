import tempfile
import unittest
from pathlib import Path
from editor_project_output import output_directory,publish,sync_existing

class EditorOutputTests(unittest.TestCase):
    def test_published_file_is_visible_from_real_project(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d);project=root/'My Score';project.mkdir()
            cache=root/'workspace'/'abc';(cache/'output').mkdir(parents=True)
            (cache/'source_folder.txt').write_text(str(project),'utf8')
            original=cache/'output'/'piano_only_edited.musicxml'
            original.write_text('<score/>','utf8')
            result=publish(cache,'piano_only_edited.musicxml')
            self.assertEqual(result,project/'piano_score_output'/'piano_only_edited.musicxml')
            self.assertEqual(result.read_text('utf8'),'<score/>')
            self.assertEqual(original.read_text('utf8'),'<score/>')
            original.write_text('<score id="new"/>','utf8')
            sync_existing(cache)
            self.assertEqual(result.read_text('utf8'),'<score id="new"/>')
    def test_fallback_is_workspace_when_no_project_folder(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d);(p/'output').mkdir()
            f=p/'output'/'piano_only_edited.musicxml';f.write_text('ok')
            self.assertEqual(output_directory(p),p/'output')
            self.assertEqual(publish(p,f.name),f)
