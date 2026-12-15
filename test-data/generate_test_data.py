"""Generate signed FC1 test packets for OM_TCard.html.

This is test fixture tooling only -- nothing here is part of the app.
Run:  python generate_test_data.py
Writes .txt files (one FC1:... packet per file) into subfolders.
Paste a file's contents into the app's scanner "paste packet" box.
"""
import base64
import json
import random
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path

OUT = Path(__file__).resolve().parent
KEY = "test-key-884"
INC = "TEST-INC-001"
DIV = "North Division"
COMMS = "GRN 401 / PMR 7"
TZ = timezone(timedelta(hours=11))
START = datetime(2026, 12, 15, 6, 0, tzinfo=TZ)

rng = random.Random(8842026)
FIRST = ["Alex", "Blair", "Casey", "Devon", "Ellis", "Frankie", "George", "Harley",
         "Indie", "Jamie", "Kai", "Logan", "Morgan", "Nicky", "Ollie", "Pat",
         "Quinn", "Riley", "Sam", "Taylor", "Uma", "Victor", "Wren", "Xander"]
LAST = ["Alpha", "Bravo", "Charlie", "Delta", "Echo", "Foxtrot", "Gamma", "Hotel",
        "India", "Juliet", "Kilo", "Lima", "Mango", "Nova", "Oscar", "Papa",
        "Quebec", "Romeo", "Sierra", "Tango", "Uniform", "Victor", "Whisky", "Xray"]
BRIGADES = ["Testvale", "Flat Rock", "Pinehill", "Rivergum"]
AGENCIES = ["FIRE", "FIRE", "FIRE", "FIRE", "FIRE", "FRNSW", "NPWS", "CONTRACT", "SES"]
counter = 0


def make_person():
    global counter
    counter += 1
    n = counter
    qual = rng.choice([1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6])
    lic = ["C"]
    if qual >= 3:
        lic.append("MR")
    if qual >= 4 and rng.random() < 0.7:
        lic.append("HR")
    diet = rng.choice([0, 0, 0, 1, 2, 3, 4, 5, 6])
    spec = rng.sample(["FAA", "RFD", "TFT", "TFI", "TFF", "BAO", "SFF", "RAFT", "SWR"], rng.choice([0, 0, 1, 2]))
    ba = 2 if "BAO" in spec else 1 if "SFF" in spec else 0
    saw = 2 if "TFT" in spec else 1 if "TFI" in spec else 3 if "TFF" in spec else 0

    return {
        "id": str(900000 + n),
        "name": f"{FIRST[(n - 1) % 24]} {LAST[(n - 1) // 24]}",
        "brigade": rng.choice(BRIGADES),
        "agency": rng.choice(AGENCIES),
        "qual": qual,
        "lic": lic,
        "ba": ba,
        "saw": saw,
        "spec": spec,
        "diet": diet,
        "dietNote": "Test allergy note" if diet == 6 else ("Test GF note" if diet == 3 else ""),
        "mobile": f"0400 000 {n:03d}",
        "ice": f"Test Contact {n} 0400 000 999",
    }


def make_crew(size):
    roles = ["OIC", "DRV"] + ["CREW"] * max(0, size - 2)
    return [{"role": r, "person": make_person()} for r in roles[:size]]


def make_truck(callsign, cat, weight, caba, roof, crew_size, comms_fitted, task, sector="Gold"):
    finish = START + timedelta(hours=12)
    return {
        "t": "T",
        "callsign": callsign,
        "agency": "FIRE",
        "cat": cat,
        "weight": weight,
        "caba": caba,
        "roof": roof,
        "req": "",
        "dur": "3D",
        "stId": "",
        "comms": ["PSN", "FG", "UHFCB"],
        "status": "AVL",
        "task": task,
        "dtgStart": START.isoformat(),
        "shiftHrs": 12,
        "dtgFinish": finish.isoformat(),
        "loc": {"grid": "MGA 000000 0000000", "w3w": "///test.test.test"},
        "checks": {"IMASAFER": True, "H2O25": True, "LACES": rng.random() < 0.5, "SMEAC": rng.random() < 0.5},
        "crew": make_crew(crew_size),
        "shiftHistory": [],
        "alloc": {"incId": INC, "division": DIV, "sector": sector, "comms": COMMS},
    }


def sig4(b64, key):
    h = 2166136261
    for ch in f"{key}:{b64}":
        h ^= ord(ch)
        h = (h * 16777619) & 0xFFFFFFFF
    return format(h, "08X")[:4]


def encode(obj):
    raw = json.dumps(obj, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    b64 = base64.b64encode(raw).decode("ascii")
    return f"FC1:{b64}:{sig4(b64, KEY)}"


def write_packet(relpath, obj):
    path = OUT / relpath
    path.parent.mkdir(parents=True, exist_ok=True)
    packet = encode(obj)
    path.write_text(packet + "\n", encoding="utf-8")
    # roundtrip self-check
    parts = packet.split(":")
    assert parts[0] == "FC1" and sig4(parts[1], KEY) == parts[2]
    back = json.loads(base64.b64decode(parts[1]))
    assert back.get("t") == obj.get("t"), relpath
    print(f"{relpath}  t={obj.get('t')}  chars={len(packet)}")
    return obj


def slug(text):
    return re.sub(r"[^A-Z0-9]+", "-", text.upper()).strip("-")


def main():
    # ---- trucks: 6 x CAT1 + a mix of others ----
    trucks = []
    for i in range(1, 7):  # six CAT1
        trucks.append(make_truck(f"NORTHVALE {i}A", "CAT1", "H", 4, f"7{i}01", 5,
                                 ["PMR", "GRN", "UHFCB"], "TESTVALE STAGING AREA"))
    others = [
        make_truck("NORTHVALE 2B", "CAT2", "M", 2, "7202", 4, ["PMR", "UHFCB"], "TESTVALE STAGING AREA"),
        make_truck("NORTHVALE 6B", "CAT6", "M", 2, "7206", 4, ["GRN", "UHFCB"], "TESTVALE STAGING AREA"),
        make_truck("NORTHVALE 7A", "CAT7", "L", 0, "7207", 3, ["UHFCB"], "TESTVALE TRACK CLOSED"),
        make_truck("NORTHVALE 9A", "CAT9", "H", 6, "7209", 5, ["PMR", "GRN"], "TESTVALE STAGING AREA"),
        make_truck("BULK 1", "BULK", "H", 0, "7301", 2, ["PMR", "GRN", "UHFCB"], "WATER POINT TEST"),
        make_truck("CMD 1", "CMD", "M", 0, "7302", 2, ["PMR", "GRN", "UHFCB", "FG"], "TESTVALE STAGING AREA"),
        make_truck("DOZER 1", "DOZER", "H", 0, "7303", 2, ["GRN"], "TEST DOZER LINE"),
    ]
    trucks += others
    by_callsign = {t["callsign"]: t for t in trucks}
    for t in trucks:
        write_packet(f"trucks/{slug(t['callsign'])}-{t['cat']}.txt", t)

    # ---- strike teams (C packets containing the same truck objects) ----
    def strike(callsign, sector, comms, members):
        return {
            "t": "C", "level": "ST", "callsign": callsign, "comms": comms,
            "division": DIV, "sector": sector, "opsStarter": None,
            "units": [by_callsign[c] for c in members], "containers": [],
        }

    gold_st1 = strike("GOLD ST1", "Gold", COMMS, ["NORTHVALE 1A", "NORTHVALE 2A", "NORTHVALE 3A", "NORTHVALE 6B"])
    gold_st2 = strike("GOLD ST2", "Gold", COMMS, ["NORTHVALE 4A", "NORTHVALE 5A", "NORTHVALE 6A"])
    silver_st1 = strike("SILVER ST1", "Silver", "GRN 402 / PMR 8", ["NORTHVALE 2B", "NORTHVALE 7A", "BULK 1"])
    for s in (gold_st1, gold_st2, silver_st1):
        write_packet(f"strike/{slug(s['callsign'])}.txt", s)

    # ---- sector packet (paste at Operations) ----
    gold_sector = {
        "t": "C", "level": "SEC", "callsign": "Gold Sector Leader", "comms": COMMS,
        "division": DIV, "sector": "Gold",
        "opsStarter": {"incId": INC, "division": DIV, "sector": "Gold",
                       "leaderTitle": "Gold Sector Leader", "divSectors": ["Gold", "Silver", "Blue"],
                       "divLeaderTitles": [], "comms": COMMS, "targetLevel": "SEC"},
        "units": [by_callsign["NORTHVALE 9A"], by_callsign["CMD 1"]],
        "containers": [gold_st1, gold_st2],
    }
    gold_sector["opsStarter"]["divLeaderTitles"] = ["Gold Sector Leader", "Silver Sector Leader", "Blue Sector Leader"]
    write_packet("sector/GOLD-SECTOR.txt", gold_sector)

    # ---- division packet (paste at Operations) ----
    north_div = {
        "t": "C", "level": "DIV", "callsign": "NORTH DIV 1", "comms": COMMS,
        "division": DIV, "sector": "",
        "opsStarter": {"incId": INC, "division": DIV, "sector": "",
                       "leaderTitle": "", "divSectors": ["Gold", "Silver", "Blue"],
                       "divLeaderTitles": ["Gold Sector Leader", "Silver Sector Leader", "Blue Sector Leader"],
                       "comms": COMMS, "targetLevel": "DIV"},
        "units": [by_callsign["DOZER 1"]],
        "containers": [gold_sector],
    }
    write_packet("division/NORTH-DIVISION.txt", north_div)

    # ---- starters (paste/scan FIRST so the test key is adopted) ----
    write_packet("starters/starter-gold-sector.txt", {
        "t": "A", "targetLevel": "SEC", "incId": INC, "incName": "Test Complex Fire", "level": "L3",
        "division": DIV, "sector": "Gold",
        "leaderTitle": "Gold Sector Leader",
        "divSectors": ["Gold", "Silver", "Blue"],
        "divLeaderTitles": ["Gold Sector Leader", "Silver Sector Leader", "Blue Sector Leader"],
        "comms": COMMS, "secKey": KEY, "includeCrit": False, "critInfo": "",
    })
    write_packet("starters/starter-north-division.txt", {
        "t": "A", "targetLevel": "DIV", "incId": INC, "incName": "Test Complex Fire", "level": "L3",
        "division": DIV, "sector": "",
        "leaderTitle": "",
        "divSectors": ["Gold", "Silver", "Blue"],
        "divLeaderTitles": ["Gold Sector Leader", "Silver Sector Leader", "Blue Sector Leader"],
        "comms": COMMS, "secKey": KEY, "includeCrit": False, "critInfo": "",
    })

    (OUT / "START-HERE.txt").write_text(START_HERE, encoding="utf-8")
    print(f"Done. {counter} test people, {len(trucks)} trucks. Key = {KEY}")


START_HERE = """TEST PACKETS FOR OM_TCard.html -- all names/units are fake test fixtures.

Incident: TEST-INC-001   Key: test-key-884

HOW TO USE (paste path -- works on the same phone/browser):
  Open the scanner on the relevant tab (Scan button), paste the whole
  contents of a .txt file into "Paste FC1:... packet", tap Import Packet.
  Paste a STARTER first so the phone adopts the test key and later packets
  verify without the signature warning.

SCENARIO A -- downward flow (starter -> strike -> command):
  1. Command tab scanner (cmd): paste starters/starter-gold-sector.txt
     -> Sector level unlocks, sector locked to Gold, callsign defaults to
        "Gold Sector Leader" if blank.
     (Or paste starters/starter-north-division.txt -> Division unlocks,
      sector list shows Gold/Silver/Blue Sector Leader titles.)
  2. Strike tab scanner: paste trucks/*.txt one by one (6 x CAT1 named
     NORTHVALE 1A..6A, plus CAT2/CAT6/CAT7/CAT9/BULK/CMD/DOZER).
     Or paste strike/GOLD-ST1.txt into the Strike scanner to attach the
     whole team as a subordinate container.
  3. Strike tab: set callsign GOLD ST1, then Command tab
     "Pull Strike Team In" (same-phone shortcut) or scan the strike
     packet at Command. Check the sector alloc stamped on its trucks.
  4. Command tab Export Upward -> Operations scanner: paste it in.
     Check the AIIMS dashboard: strike teams appear under Gold sector.

SCENARIO B -- straight to Operations:
  Operations scanner: paste sector/GOLD-SECTOR.txt
     -> Gold sector with GOLD ST1 + GOLD ST2 + direct CAT9/CMD units.
  Operations scanner: paste division/NORTH-DIVISION.txt
     -> North Division containing the Gold sector (+ DOZER 1 direct).
  Then open AIIMS Structure (button in Operations) and the reports.

SCENARIO C -- bulk counts:
  Paste all trucks/*.txt at Operations (they carry Gold alloc, so they
  file under North Division / Gold), paste strike/SILVER-ST1.txt at
  Operations, then check dashboard totals, catering roll-up and audits.

CLEAN UP: header menu (top right) -> Clear all local data.

REGENERATE: python generate_test_data.py  (edit counts/names in the script)
"""
if __name__ == "__main__":
    main()
