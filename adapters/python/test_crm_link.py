# python3 -m unittest adapters/python/test_crm_link.py
import time
import unittest

from crm_link import CrmLink, alert_key, same_token

TOKEN = "ntl_" + "a" * 64


class CrmLinkTest(unittest.TestCase):
    def test_without_token_silent_and_404(self):
        calls = []
        crm = CrmLink(token="", sender=lambda *a: calls.append(a))
        self.assertFalse(crm.boot())
        self.assertEqual(crm.check("Bearer x"), 404)
        self.assertEqual(calls, [])

    def test_events_go_through_worker(self):
        calls = []
        crm = CrmLink(token=TOKEN, app="A", revision="r1", sender=lambda m, p, b: calls.append((m, p, b)))
        self.assertTrue(crm.boot())
        for _ in range(50):
            if calls:
                break
            time.sleep(0.02)
        self.assertEqual(calls[0][:2], ("POST", "/api/link/events"))
        self.assertEqual(calls[0][2]["data"]["revision"], "r1")

    def test_status_contract_and_token(self):
        crm = CrmLink(token=TOKEN, app="A", revision="r2", users=lambda: {"total": 7, "active7d": 2}, sender=lambda *a: None)
        self.assertEqual(crm.check("Bearer " + "ntl_" + "b" * 64), 401)
        self.assertEqual(crm.check("Bearer " + TOKEN), 200)
        s = crm.status()
        self.assertEqual((s["schemaVersion"], s["revision"], s["users"], s["db"]), (1, "r2", {"total": 7, "active7d": 2}, True))

    def test_alerts_glued_for_10_minutes(self):
        crm = CrmLink(token=TOKEN, sender=lambda *a: None)
        self.assertTrue(crm.alert(ValueError("нет заказа 15"), where="GET /o/15", now=1000))
        self.assertFalse(crm.alert(ValueError("нет заказа 16"), where="GET /o/16", now=1001))
        self.assertTrue(crm.alert(ValueError("нет заказа 17"), where="GET /o/17", now=1000 + 601))
        self.assertEqual(alert_key(ValueError("a 1"), "/x/5"), alert_key(ValueError("a 2"), "/x/9"))
        self.assertTrue(same_token(TOKEN, TOKEN) and not same_token("", ""))


if __name__ == "__main__":
    unittest.main()
