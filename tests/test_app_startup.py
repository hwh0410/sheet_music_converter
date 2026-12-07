"""Import-time smoke test: Flask must register all routes without endpoint collisions."""
import unittest


class DesktopStartupTests(unittest.TestCase):
    def test_app_routes_register_without_collision(self):
        from app import app
        rules = list(app.url_map.iter_rules())
        self.assertTrue(any(rule.rule == '/api/<pid>/measure-crop/<int:index>' for rule in rules))
        self.assertTrue(any(rule.rule == '/api/<pid>/measure-locations' for rule in rules))
        endpoints = [rule.endpoint for rule in rules]
        self.assertEqual(len(endpoints), len(set(endpoints)))


if __name__ == '__main__':
    unittest.main()
