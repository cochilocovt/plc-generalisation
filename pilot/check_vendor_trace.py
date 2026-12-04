"""Compare a manually exported simulator observation CSV against frozen test rows."""
import argparse
import csv
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent


def rows(path, value, required):
    values = {}
    with path.open(encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        if reader.fieldnames is None or reader.fieldnames != required:
            raise ValueError(f"{path.name}: expected columns {','.join(required)}")
        for row in reader:
            if None in row or any(v is None for v in row.values()):
                raise ValueError(f"{path.name}: malformed row {reader.line_num}")
            key = (row["case"], int(row["scan"]))
            if key in values:
                raise ValueError(f"{path.name}: duplicate row {key}")
            values[key] = int(row[value])
    return values


def verdict(expected, observed):
    missing = sorted(expected.keys() - observed.keys())
    unexpected = sorted(observed.keys() - expected.keys())
    differences = [
        {"case": key[0], "scan": key[1], "expected": expected[key], "observed": observed[key]}
        for key in sorted(expected.keys() & observed.keys()) if expected[key] != observed[key]
    ]
    return {"passed": bool(expected) and not (missing or unexpected or differences),
            "expected_rows": len(expected), "observed_rows": len(observed),
            "missing_rows": missing, "unexpected_rows": unexpected, "differences": differences}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("observations", type=Path)
    args = parser.parse_args()
    try:
        expected = rows(HERE / "baseline/vendor-trace-inputs.csv", "expected_total",
                        ["case", "scan", "event_in", "reset_req", "productive", "expected_total"])
        observed = rows(args.observations, "observed_total", ["case", "scan", "observed_total"])
        result = verdict(expected, observed)
    except (ValueError, OSError, csv.Error) as error:
        parser.exit(2, f"Rejected: {error}\n")
    print(json.dumps(result, indent=2))
    return 0 if result["passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
