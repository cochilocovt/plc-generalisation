"""Restricted offline research fixture: contract -> ST sketch and compiled C shadow."""

import argparse
import csv
import ctypes
from dataclasses import dataclass
import hashlib
import itertools
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from lab import CASES, Scan, trace  # Independent reviewed-behavior reference, not a generator.


def no_duplicate_keys(pairs):
    unique = {}
    for key, value in pairs:
        if key in unique:
            raise ValueError(f"duplicate field: {key}")
        unique[key] = value
    return unique


@dataclass(frozen=True)
class Contract:
    revision: str
    priority: tuple
    trigger: str
    edge_memory: str
    first_sample_high: str
    overflow: str
    limit: int

    @classmethod
    def load(cls, content):
        d = json.loads(content, object_pairs_hook=no_duplicate_keys)
        expected = set(cls.__dataclass_fields__) | {"schema", "scope"}
        if type(d) is not dict or set(d) != expected:
            raise ValueError("contract must contain exactly the v1 fields")
        if d.pop("schema") != "veemap.offline-counter/v1" or d.pop("scope") != "synthetic-only":
            raise ValueError("unsupported schema or scope (no production targets)")
        for k, allowed in {
            "trigger": ("rising", "level"),
            "edge_memory": ("every-scan", "productive-without-reset"),
            "first_sample_high": ("count-if-eligible", "sample-only"),
            "overflow": ("saturate", "wrap"),
        }.items():
            if d[k] not in allowed:
                raise ValueError(f"{k} must be one of {allowed}")
        if d["priority"] not in (["reset", "count"], ["count", "reset"]):
            raise ValueError("priority must declare reset and count once each, in order")
        d["priority"] = tuple(d["priority"])
        if type(d["limit"]) is not int or not 1 <= d["limit"] <= 32767:
            raise ValueError("limit must be an integer in [1, 32767]")
        if type(d["revision"]) is not str or not d["revision"].isascii() or not (
            1 <= len(d["revision"]) <= 64 and
            all(c.isalnum() or c in "-_." for c in d["revision"])
        ):
            raise ValueError("revision must be a 1–64 character ASCII identifier")
        return cls(**d)


def emit_st(spec):
    """Only routine body. The host must provide internal tags and explicit fixture reset."""
    rising_only = spec.trigger == "rising"
    condition = "Productive AND EventIn" + (" AND NOT PreviousEvent" if rising_only else "")
    if spec.first_sample_high == "sample-only":
        condition += " AND SeenScan"
    saturation_branch = ["    ELSE", "        Total := 0;"] if spec.overflow == "wrap" else []
    actions = {
        "reset": ("ResetReq", ["    Total := 0;"]),
        "count": (condition, [
            f"    IF Total < {spec.limit} THEN",
            "        Total := Total + 1;",
            *saturation_branch,
            "    END_IF;",
        ]),
    }
    lines = [
        f"(* Synthetic counter {spec.revision}; for simulator review only. *)",
        "(* Initialise Total to 0, PreviousEvent and SeenScan to FALSE per trace. *)",
    ]
    for keyword, rule in zip(("IF", "ELSIF"), spec.priority):
        guard, body = actions[rule]
        lines.append(f"{keyword} {guard} THEN")
        lines.extend(body)
    lines.append("END_IF;")
    if spec.edge_memory == "every-scan":
        lines.append("PreviousEvent := EventIn;")
    else:
        lines.extend(["IF Productive AND NOT ResetReq THEN", "    PreviousEvent := EventIn;", "END_IF;"])
    return "\n".join(lines + ["SeenScan := TRUE;"]) + "\n"


def emit_c(spec):
    """Separate emitter for a CPU-executable shadow, not an ST compiler."""
    cond = "productive && event"
    if spec.trigger == "rising":
        cond += " && !*previous"
    if spec.first_sample_high == "sample-only":
        cond += " && *seen"
    update = "if (productive && !reset) *previous = event;" if spec.edge_memory != "every-scan" else "*previous = event;"
    capped = " else *total = 0;" if spec.overflow == "wrap" else ""
    actions = {
        "reset": f"if (reset) {{ *total = 0; }}",
        "count": f"if ({cond}) {{ if (*total < {spec.limit}) ++*total;{capped} }}",
    }
    return (
        "void counter_scan(int event, int reset, int productive, "
        "int *previous, int *seen, int *total) {\n"
        + "    " + " else ".join(actions[a] for a in spec.priority)
        + "\n    " + update + "\n    *seen = 1;\n}\n"
    )


def run_compiled(spec, work):
    source, binary = work / "counter.c", work / "counter.so"
    source.write_text(emit_c(spec), encoding="utf-8")
    # Explicit argument vector and finite timeout; no shell or dynamic contract code.
    subprocess.run(["cc", "-std=c11", "-O2", "-Wall", "-Wextra", "-Werror",
                    "-shared", "-fPIC", str(source), "-o", str(binary)], check=True, timeout=20)
    library = ctypes.CDLL(str(binary))
    scan = library.counter_scan
    ptr = ctypes.POINTER(ctypes.c_int)
    scan.argtypes, scan.restype = [ctypes.c_int] * 3 + [ptr] * 3, None

    def evaluate(samples):
        previous, seen, total = (ctypes.c_int(0) for _ in range(3))
        results = []
        for sample in samples:
            scan(sample.event, sample.reset, sample.productive, ctypes.byref(previous),
                 ctypes.byref(seen), ctypes.byref(total))
            results.append(total.value)
        return results

    return evaluate


def compare(spec, *, exhaustive):
    with tempfile.TemporaryDirectory() as tmp:
        run = run_compiled(spec, Path(tmp))
        cases = {name: run(steps) == exp for name, (steps, exp) in CASES.items()}
        comparison = None
        if exhaustive:
            inputs = tuple(Scan(*values) for values in itertools.product((False, True), repeat=3))
            # Cover all sequences of lengths one through four. State starts fresh for each sequence.
            comparison = {"sequences": 0, "observations": 0, "mismatches": 0, "first_difference": None}
            for length in range(1, 5):
                for vector in itertools.product(inputs, repeat=length):
                    observed = run(vector)
                    expected = trace(vector, "reference")
                    comparison["sequences"] += 1
                    comparison["observations"] += length
                    comparison["mismatches"] += observed != expected
                    if observed != expected and comparison["first_difference"] is None:
                        comparison["first_difference"] = {
                            "scans": [s.__dict__ for s in vector], "expected": expected, "observed": observed,
                        }
        return cases, comparison


VARIANTS = {
    "level-sensitive": {"trigger": "level"},
    "event-first": {"priority": ["count", "reset"]},
    "gated-edge-memory": {"edge_memory": "productive-without-reset"},
    "wrap": {"overflow": "wrap"},
    "startup-sample-only": {"first_sample_high": "sample-only"},
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--contract", type=Path, default=Path(__file__).with_name("counter.contract.json"))
    parser.add_argument("--output", type=Path, required=True, help="write artifacts to an empty/new directory")
    parser.add_argument("--mutations", action="store_true", help="check five alternative policies against frozen expectations")
    args = parser.parse_args()
    try:
        with args.contract.open("rb") as source:
            raw = source.read(8193)
        if len(raw) > 8192:
            raise ValueError("contract exceeds 8 KiB limit")
        contract = Contract.load(raw)
        if not shutil.which("cc"):
            raise ValueError("cc is required for compiling the C shadow")
        out = args.output
        if out.exists() and any(out.iterdir()):
            raise ValueError("output directory must be empty; existing evidence is not overwritten")
        named, exhaustive = compare(contract, exhaustive=True)
        mutations = {}
        if args.mutations:
            original = json.loads(raw, object_pairs_hook=no_duplicate_keys)
            for name, changes in VARIANTS.items():
                mutant = Contract.load(json.dumps({**original, **changes, "revision": name}))
                results, _ = compare(mutant, exhaustive=False)
                mutations[name] = [key.split()[0] for key, passed in results.items() if not passed]
        passed = all(named.values()) and exhaustive["mismatches"] == 0 and all(mutations.values())
        evidence = {
            "revision": contract.revision,
            "source_sha256": hashlib.sha256(raw).hexdigest(),
            "verification_target": "compiled C shadow vs frozen Python fixtures",
            "c_compiler": subprocess.check_output(["cc", "--version"], text=True, timeout=5).splitlines()[0],
            "st_executed": False, "vendor_simulators_run": [],
            "named_cases_passed": named, "bounded_comparison": exhaustive,
            "detected_policy_changes": mutations, "passed": passed,
        }
        out.mkdir(parents=True, exist_ok=True)
        (out / "counter.routine.st").write_text(emit_st(contract), encoding="utf-8")
        (out / "counter.shadow.c").write_text(emit_c(contract), encoding="utf-8")
        (out / "evidence.json").write_text(json.dumps(evidence, indent=2) + "\n", encoding="utf-8")
        with (out / "vendor-trace-inputs.csv").open("w", encoding="utf-8", newline="") as f:
            writer = csv.writer(f, lineterminator="\n")
            writer.writerow(["case", "scan", "event_in", "reset_req", "productive", "expected_total"])
            for name, (steps, exp) in CASES.items():
                for i, (s, value) in enumerate(zip(steps, exp, strict=True), 1):
                    writer.writerow([name.split()[0], i, int(s.event), int(s.reset), int(s.productive), value])
        print(json.dumps(evidence, indent=2))
        return 0 if passed else 1
    except (ValueError, OSError, subprocess.SubprocessError) as error:
        parser.exit(2, f"Rejected: {error}\n")


if __name__ == "__main__":
    sys.exit(main())
