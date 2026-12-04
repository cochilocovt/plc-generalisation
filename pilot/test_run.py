import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

from run import Contract, emit_c, emit_st

PILOT = Path(__file__).resolve().parent
DATA = json.loads((PILOT / "counter.contract.json").read_text())

class ContractTests(unittest.TestCase):
    def test_requires_all_supported_fields(self):
        omitted = dict(DATA)
        omitted.pop("edge_memory")
        for obj in (omitted, {**DATA, "task_period_ms": 10}):
            with self.subTest(obj=obj), self.assertRaises(ValueError):
                Contract.load(json.dumps(obj))

    def test_bad_values(self):
        for key, value in (("schema", "unknown"), ("scope", "production"),
                           ("priority", ["count", "count"]), ("limit", True),
                           ("limit", 32768), ("trigger", "EventIn();"),
                           ("revision", "bad*)")):
            with self.subTest(key=key, value=value), self.assertRaises(ValueError):
                Contract.load(json.dumps({**DATA, key: value}))

    def test_no_duplicate_keys(self):
        with self.assertRaisesRegex(ValueError, "duplicate field"):
            Contract.load(json.dumps(DATA)[:-1] + ', "limit": 5}')

    def test_reset_precedes_event_in_both_outputs(self):
        spec = Contract.load(json.dumps(DATA))
        alt = Contract.load(json.dumps({**DATA, "priority": ["count", "reset"]}))
        self.assertIn("IF ResetReq THEN", emit_st(spec))
        self.assertIn("ELSIF ResetReq THEN", emit_st(alt))
        self.assertIn("    if (reset)", emit_c(spec))
        self.assertIn("else if (reset)", emit_c(alt))

    @unittest.skipUnless(shutil.which("cc"), "requires cc")
    def test_cli_expected_and_changed_contract(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            base = [sys.executable, str(PILOT / "run.py")]
            job = subprocess.run(base + ["--output", str(root / "baseline"), "--mutations"],
                                 capture_output=True, text=True, timeout=20)
            self.assertEqual(job.returncode, 0, job.stderr)
            evidence = json.loads(job.stdout)
            self.assertEqual(evidence["bounded_comparison"]["sequences"], 4680)
            self.assertEqual(evidence["bounded_comparison"]["observations"], 18056)
            self.assertEqual(evidence["bounded_comparison"]["mismatches"], 0)
            self.assertTrue(all(evidence["named_cases_passed"].values()))
            self.assertEqual(evidence["detected_policy_changes"]["event-first"], ["T02"])
            self.assertFalse(evidence["st_executed"])

            changed = root / "changed.json"
            changed.write_text(json.dumps({**DATA, "revision": "counter-r02", "priority": ["count", "reset"]}))
            job = subprocess.run(base + ["--contract", str(changed), "--output", str(root / "changed")],
                                 capture_output=True, text=True, timeout=20)
            self.assertEqual(job.returncode, 1, job.stderr)
            evidence = json.loads(job.stdout)
            self.assertFalse(evidence["named_cases_passed"]["T02 reset wins"])
            self.assertGreater(evidence["bounded_comparison"]["mismatches"], 0)

            job = subprocess.run(base + ["--output", str(root / "baseline")],
                                 capture_output=True, text=True, timeout=20)
            self.assertEqual(job.returncode, 2)
            self.assertIn("existing evidence is not overwritten", job.stderr)

class VendorTraceCheckerTests(unittest.TestCase):
    def test_checker_reports_different_missing_unexpected_and_duplicate_rows(self):
        import csv
        with (PILOT / "baseline/vendor-trace-inputs.csv").open(newline="") as f:
            baseline = [(x["case"], x["scan"], x["expected_total"]) for x in csv.DictReader(f)]
        payloads = [
            (baseline, 0, None),
            ([*baseline[:-1], ("T99", "1", "0")], 1, "missing_rows"),
            ([("T01", "1", "0"), *baseline[1:]], 1, "differences"),
            ([*baseline, baseline[0]], 2, None),
        ]
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "observations.csv"
            for data, status, field in payloads:
                with self.subTest(status=status, field=field):
                    with p.open("w", newline="") as f:
                        writer = csv.writer(f)
                        writer.writerow(["case", "scan", "observed_total"])
                        writer.writerows(data)
                    job = subprocess.run([sys.executable, str(PILOT / "check_vendor_trace.py"), str(p)],
                                         capture_output=True, text=True, timeout=5)
                    self.assertEqual(job.returncode, status, job.stderr)
                    if field:
                        self.assertTrue(json.loads(job.stdout)[field])

if __name__ == "__main__":
    unittest.main()
