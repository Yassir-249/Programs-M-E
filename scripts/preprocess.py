#!/usr/bin/env python3
"""
Preprocess 249Dashboard CSV data into clean JSON files for the M&E dashboard.

Handles two column formats (old and new), date normalization, SDG-to-USD conversion,
deduplication, and data cleanup.
"""

import csv
import json
import re
import os
from datetime import datetime
from collections import defaultdict

# Paths
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.dirname(SCRIPT_DIR)
CSV_PATH = os.path.join(ROOT_DIR, "249Dashboard - Sheet4.csv")
DATA_DIR = os.path.join(ROOT_DIR, "data")

os.makedirs(DATA_DIR, exist_ok=True)

# SDG to USD exchange rates by period (parallel/market rates)
# Source: "Monetary Disintegration and Market Bifurcation" report (Feb 2026)
# Using parallel market rates as startups transact in the real economy, not at official rates.
EXCHANGE_RATES = [
    {"period": "Jan-Jun 2022",  "start": "2022-01", "end": "2022-06", "rate": 450,  "source": "Post-reform stabilization; CEIC data ~446-450 parallel"},
    {"period": "Jul-Dec 2022",  "start": "2022-07", "end": "2022-12", "rate": 500,  "source": "Creeping devaluation post-Oct 2021 coup"},
    {"period": "Jan-Mar 2023",  "start": "2023-01", "end": "2023-03", "rate": 550,  "source": "Pre-war gap widening; parallel ~550-580"},
    {"period": "Apr-Jun 2023",  "start": "2023-04", "end": "2023-06", "rate": 750,  "source": "War shock; parallel jumped 580 to 700-800"},
    {"period": "Jul-Sep 2023",  "start": "2023-07", "end": "2023-09", "rate": 850,  "source": "Parallel hit 880 in Sep 2023 (People's Daily)"},
    {"period": "Oct-Dec 2023",  "start": "2023-10", "end": "2023-12", "rate": 1000, "source": "Breached 1,000 barrier by end of 2023"},
    {"period": "Jan-Mar 2024",  "start": "2024-01", "end": "2024-03", "rate": 1200, "source": "Continued deterioration toward Apr 1,450"},
    {"period": "Apr-Jun 2024",  "start": "2024-04", "end": "2024-06", "rate": 1450, "source": "Parallel ~1,450; WFP/ReliefWeb data"},
    {"period": "Jul-Sep 2024",  "start": "2024-07", "end": "2024-09", "rate": 2100, "source": "Jul parallel surged to 2,100 (Dabanga Sudan)"},
    {"period": "Oct-Dec 2024",  "start": "2024-10", "end": "2024-12", "rate": 2500, "source": "Dec parallel ~2,550; currency bifurcation"},
    {"period": "Jan-Jun 2025",  "start": "2025-01", "end": "2025-06", "rate": 2650, "source": "Mar 2025 parallel ~2,679 (World Bank)"},
    {"period": "Jul-Dec 2025",  "start": "2025-07", "end": "2025-12", "rate": 3100, "source": "Trending toward Jan 2026 collapse"},
    {"period": "Jan-Feb 2026",  "start": "2026-01", "end": "2026-12", "rate": 3550, "source": "Jan 2026 parallel ~3,550-3,600; banks at 3,627"},
]

def get_exchange_rate(month_str):
    """Get SDG-to-USD rate for a given YYYY-MM string."""
    for r in EXCHANGE_RATES:
        if r["start"] <= month_str <= r["end"]:
            return r["rate"]
    # Fallback for dates outside range
    if month_str < "2022-01":
        return 570
    return 601

def sdg_to_usd(value_sdg, month_str):
    """Convert SDG amount to USD."""
    if value_sdg is None or value_sdg == 0:
        return 0
    rate = get_exchange_rate(month_str)
    return round(value_sdg / rate, 2)

def parse_date(date_str):
    """Normalize various date formats to YYYY-MM-01."""
    if not date_str or not date_str.strip():
        return None
    date_str = date_str.strip()

    # ISO format: 2024-10-15T03:39:43.000Z
    if "T" in date_str and "-" in date_str:
        try:
            dt = datetime.fromisoformat(date_str.replace("Z", "+00:00"))
            return dt.strftime("%Y-%m-01")
        except ValueError:
            pass

    # YYYY-MM-DD format
    if re.match(r"^\d{4}-\d{2}-\d{2}$", date_str):
        try:
            dt = datetime.strptime(date_str, "%Y-%m-%d")
            return dt.strftime("%Y-%m-01")
        except ValueError:
            pass

    # M/D/YYYY format
    if "/" in date_str:
        try:
            dt = datetime.strptime(date_str, "%m/%d/%Y")
            return dt.strftime("%Y-%m-01")
        except ValueError:
            pass

    # "October 1, 2022" format
    try:
        dt = datetime.strptime(date_str, "%B %d, %Y")
        return dt.strftime("%Y-%m-01")
    except ValueError:
        pass

    return None

def parse_timestamp(ts_str):
    """Parse a submission timestamp to naive datetime for dedup ordering."""
    if not ts_str or not ts_str.strip():
        return None
    ts_str = ts_str.strip()

    # ISO format
    if "T" in ts_str:
        try:
            dt = datetime.fromisoformat(ts_str.replace("Z", "+00:00"))
            return dt.replace(tzinfo=None)  # Make naive for comparison
        except ValueError:
            pass

    # M/D/YYYY H:MM PM format
    for fmt in ["%m/%d/%Y %I:%M %p", "%m/%d/%Y %I:%M:%S %p", "%m/%d/%Y"]:
        try:
            return datetime.strptime(ts_str, fmt)
        except ValueError:
            continue

    return None

def safe_int(val):
    """Parse a value to int, return 0 for empty/invalid."""
    if val is None:
        return 0
    val = str(val).strip().replace(",", "")
    if not val:
        return 0
    try:
        return int(float(val))
    except (ValueError, TypeError):
        return 0

def safe_float(val):
    """Parse a value to float, return 0 for empty/invalid."""
    if val is None:
        return 0.0
    val = str(val).strip().replace(",", "")
    if not val:
        return 0.0
    try:
        return float(val)
    except (ValueError, TypeError):
        return 0.0

def normalize_program(name):
    """Normalize program names.
    OC Khartoum and OC Sudan are the same program (data entry inconsistency).
    """
    if not name:
        return None
    name = name.strip()
    mapping = {
        "SME Catelyzer": "SME Catalyser",
        "SME Catalyzer": "SME Catalyser",
        "Orange Corners Darfur Incubation": "Orange Corners Darfur",
        "Orange Corners Sudan Incubation": "Orange Corners",
        "Orange Corners Khartoum Incubation": "Orange Corners",
        "Orange Corners Khartoum": "Orange Corners",
        "Orange Corners Sudan": "Orange Corners",
    }
    return mapping.get(name, name)

def clean_batch(batch_str):
    """Strip Arabic text from batch names."""
    if not batch_str or not batch_str.strip():
        return ""
    batch_str = batch_str.strip()
    # Remove Arabic characters and cleanup
    # "Batch 5 | الدفعة 5" -> "Batch 5"
    # "Batch 7 I 7 الدفعة" -> "Batch 7"
    # First try splitting on | or I separator
    if "|" in batch_str:
        batch_str = batch_str.split("|")[0].strip()
    elif " I " in batch_str:
        batch_str = batch_str.split(" I ")[0].strip()

    # Remove any remaining Arabic characters
    batch_str = re.sub(r'[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]+', '', batch_str).strip()
    # Clean up extra spaces
    batch_str = re.sub(r'\s+', ' ', batch_str).strip()
    return batch_str

def is_test_id(startup_id):
    """Check if an ID is a test entry."""
    if not startup_id:
        return False
    return "test" in startup_id.lower()

def detect_format(row, header):
    """Detect if a row uses old or new format.
    New format: column index 24 (OC Batch in old) contains 'Batch' text.
    Old format has 37 columns, new format has fewer meaningful columns
    and 'Batch' appears at column index ~24.
    """
    # The new format rows come from "Orange Corners Sudan Incubation" and later entries
    # Key difference: old format has "created jobs yes/no" at col 4, new format drops it
    # In new format, col 4 goes straight to number of jobs
    # Detection: check if column 24 contains "Batch" text (it's the OC Batch field shifted)
    if len(row) > 24:
        col24 = str(row[24]).strip()
        if "Batch" in col24 or "الدفعة" in col24:
            # But we need to distinguish - in old format, col 28 has the batch
            # In new format, col 24 has it
            # Check: in old format, col 24 = Followers Count (a number)
            # In new format, col 24 = Batch field (text)
            try:
                float(col24.replace(",", ""))
                return "old"  # It's a number, old format
            except ValueError:
                return "new"  # It's text, new format
    return "old"

def parse_row_old(row):
    """Parse a row in the OLD format (923 rows)."""
    return {
        "timestamp": row[0] if len(row) > 0 else "",
        "program": row[1] if len(row) > 1 else "",
        "startup_id": row[2] if len(row) > 2 else "",
        "month": row[3] if len(row) > 3 else "",
        "created_jobs_yn": row[4] if len(row) > 4 else "",
        "jobs_created": safe_int(row[5]) if len(row) > 5 else 0,
        "male_employment": safe_int(row[6]) if len(row) > 6 else 0,
        "female_employment": safe_int(row[7]) if len(row) > 7 else 0,
        "age_range_male": row[8] if len(row) > 8 else "",
        "age_range_female": row[9] if len(row) > 9 else "",
        "salary_range": row[10] if len(row) > 10 else "",
        "partnerships": row[11] if len(row) > 11 else "",
        "partnership_program": row[12] if len(row) > 12 else "",
        "partnership_oc": row[13] if len(row) > 13 else "",
        "partnership_other": row[14] if len(row) > 14 else "",
        "revenue_sdg": safe_float(row[15]) if len(row) > 15 else 0,
        "expenses_sdg": safe_float(row[16]) if len(row) > 16 else 0,
        "assets_sdg": safe_float(row[17]) if len(row) > 17 else 0,
        "products_sold": safe_int(row[18]) if len(row) > 18 else 0,
        "online_channels": row[19] if len(row) > 19 else "",
        "has_website": row[20] if len(row) > 20 else "",
        "has_instagram": row[21] if len(row) > 21 else "",
        "has_linkedin": row[22] if len(row) > 22 else "",
        "has_facebook": row[23] if len(row) > 23 else "",
        "followers_count": safe_int(row[24]) if len(row) > 24 else 0,
        "website_followers": safe_int(row[25]) if len(row) > 25 else 0,
        "instagram_followers": safe_int(row[26]) if len(row) > 26 else 0,
        "facebook_followers": safe_int(row[27]) if len(row) > 27 else 0,
        "linkedin_followers": safe_int(row[28]) if len(row) > 28 else 0,
        "oc_batch": row[29] if len(row) > 29 else "",
        "sanad_batch": row[30] if len(row) > 30 else "",
        "partnerships_yn": row[31] if len(row) > 31 else "",
        "new_assets_yn": row[32] if len(row) > 32 else "",
        "num_new_assets": safe_int(row[33]) if len(row) > 33 else 0,
        "sales_yn": row[34] if len(row) > 34 else "",
        "incubation_phase": row[35] if len(row) > 35 else "",
        "months_field": row[36] if len(row) > 36 else "",
    }

def parse_row_new(row):
    """Parse a row in the NEW format (shifted left, no 'created jobs y/n' column)."""
    # New format: col 4 = jobs_created (number), no "created jobs y/n" field
    # Everything after that shifts left by 1
    return {
        "timestamp": row[0] if len(row) > 0 else "",
        "program": row[1] if len(row) > 1 else "",
        "startup_id": row[2] if len(row) > 2 else "",
        "month": row[3] if len(row) > 3 else "",
        "created_jobs_yn": "",
        "jobs_created": safe_int(row[4]) if len(row) > 4 else 0,
        "male_employment": safe_int(row[5]) if len(row) > 5 else 0,
        "female_employment": safe_int(row[6]) if len(row) > 6 else 0,
        "age_range_male": row[7] if len(row) > 7 else "",
        "age_range_female": row[8] if len(row) > 8 else "",
        "salary_range": row[9] if len(row) > 9 else "",
        "partnerships": row[10] if len(row) > 10 else "",
        "partnership_program": row[11] if len(row) > 11 else "",
        "partnership_oc": row[12] if len(row) > 12 else "",
        "partnership_other": row[13] if len(row) > 13 else "",
        "revenue_sdg": safe_float(row[14]) if len(row) > 14 else 0,
        "expenses_sdg": safe_float(row[15]) if len(row) > 15 else 0,
        "assets_sdg": safe_float(row[16]) if len(row) > 16 else 0,
        "products_sold": safe_int(row[17]) if len(row) > 17 else 0,
        "online_channels": row[18] if len(row) > 18 else "",
        "has_website": row[19] if len(row) > 19 else "",
        "has_instagram": row[20] if len(row) > 20 else "",
        "has_linkedin": row[21] if len(row) > 21 else "",
        "has_facebook": row[22] if len(row) > 22 else "",
        # In new format, col 23 is followers_count but it may have shifted
        # Actually in new format: columns are different after online_channels
        # Looking at the data: col 19=channels, col 20-23 are social booleans BUT
        # the new format doesn't have explicit boolean columns
        # Let me re-examine: new format rows show Facebook,,,27,,Batch 7
        # So: col 19=channels, col 20=has_website(?), col 21=instagram_followers, col 22=facebook_followers, col 23=linkedin_followers, col 24=batch
        # Wait, looking more carefully at row 925:
        # ...no,2010000,1053000,,5,Facebook,,,27,,Batch 7 I 7 الدفعة,,,No,Yes,Batch 7...
        # col 14=no(partnerships_yn), 15=revenue, 16=expenses, 17=assets, 18=products,
        # 19=channels(Facebook), 20=empty, 21=empty, 22=27(followers?), 23=empty, 24=Batch
        "followers_count": 0,  # Will compute from individual channels
        "website_followers": safe_int(row[20]) if len(row) > 20 else 0,
        "instagram_followers": safe_int(row[21]) if len(row) > 21 else 0,
        "facebook_followers": safe_int(row[22]) if len(row) > 22 else 0,
        "linkedin_followers": safe_int(row[23]) if len(row) > 23 else 0,
        "oc_batch": row[24] if len(row) > 24 else "",
        "sanad_batch": row[25] if len(row) > 25 else "",
        "partnerships_yn": row[26] if len(row) > 26 else "",
        "new_assets_yn": row[27] if len(row) > 27 else "",
        "num_new_assets": safe_int(row[28]) if len(row) > 28 else 0,
        "sales_yn": row[29] if len(row) > 29 else "",
        "incubation_phase": row[30] if len(row) > 30 else "",
        "months_field": "",
    }

def parse_new_format_revised(row):
    """Revised new format parser based on actual data inspection.

    New format example (row 925):
    0: timestamp
    1: Orange Corners Sudan Incubation
    2: 249-kh-24-OC-38472
    3: 2025-08-01
    4: (empty - this was "created jobs yn" in old, now it's gone, so...)

    Actually, let me re-examine. The new format detection triggers when col 24
    has "Batch" text. Let me look at what's actually in those columns.

    Row 925 split:
    [0]2025-08-21T13:44:46.000Z, [1]Orange Corners Sudan Incubation,
    [2]249-kh-24-OC-38472, [3]2025-08-01, [4](empty), [5](empty),
    [6](empty), [7](empty), [8](empty), [9](empty), [10](empty),
    [11](empty), [12](empty), [13](empty), [14]no, [15]2010000,
    [16]1053000, [17](empty), [18]5, [19]Facebook, [20](empty),
    [21](empty), [22]27, [23](empty), [24]Batch 7 I 7 الدفعة,
    ...

    But wait - in OLD format col 4 = "created jobs yn", and row 924 which
    is detected as old has col 4 = empty. So detection isn't about which
    program, it's about the actual column layout.

    The key insight from the plan: new format drops the "created jobs y/n"
    column. So in new format:
    col 4 = Number of jobs (was col 5 in old)
    col 5 = Male employment (was col 6)
    ...everything shifted left by 1

    But row 925 has empties in cols 4-13, which could be either format.

    Let me check row 929 which has actual data:
    [0]2025-09-03T08:10:15.000Z, [1]OC Sudan Incubation,
    [2]249-kh-24-OC-62950, [3]2025-08-01, [4]1, [5]1, [6]0,
    [7]36-40, [8](empty), [9]50 - 100 USD, [10](empty), [11](empty),
    [12](empty), [13](empty), [14]yes, [15]0, [16]2000000, [17](empty),
    [18](empty), [19]Facebook, [20](empty), [21](empty), [22]5355,
    [23](empty), [24]Batch 7 I 7 الدفعة

    In old format, col 4 would be "yes/no", col 5 would be number.
    Here col 4 = 1 (a number), col 5 = 1.

    If this were old format: created_jobs_yn=1 (wrong, should be yes/no)
    If this were new format: jobs_created=1, male=1, female=0, age_male=36-40

    The new format makes more sense. Col 4=jobs, col 5=male, col 6=female.
    And col 14 shifted from partnerships_yn concept to just a marker.

    Actually looking at old format col 14 = partnership_other, col 15 = revenue.
    In new format (shifted by 1): col 13 = partnership_other, col 14 = revenue.
    But col 14 = "yes" or "no" in new format rows...

    Let me reconsider. Maybe it's shifted differently.
    """
    pass


def main():
    print(f"Reading CSV from: {CSV_PATH}")

    rows = []
    with open(CSV_PATH, "r", encoding="utf-8-sig") as f:
        reader = csv.reader(f)
        header = next(reader)  # Skip header
        for row in reader:
            rows.append(row)

    print(f"Total raw rows: {len(rows)}")
    print(f"Header columns ({len(header)}): {header[:10]}...")

    # First pass: detect format for each row and analyze column patterns
    # Let's look at specific rows to understand the new format better
    print("\n--- Analyzing format differences ---")

    # Check a few rows around the transition point
    for i in [0, 100, 500, 920, 923, 924, 925, 930, 1000, 1100]:
        if i < len(rows):
            row = rows[i]
            fmt = detect_format(row, header)
            col4 = row[4] if len(row) > 4 else "N/A"
            col14 = row[14] if len(row) > 14 else "N/A"
            col24 = row[24] if len(row) > 24 else "N/A"
            col28 = row[28] if len(row) > 28 else "N/A"
            # Strip Arabic for printing
            def ascii_safe(s):
                return re.sub(r'[^\x00-\x7f]', '?', str(s))
            print(f"  Row {i}: fmt={fmt}, program={ascii_safe(row[1][:30])}, col4='{ascii_safe(col4)}', col14='{ascii_safe(col14)}', col24='{ascii_safe(col24)}', col28='{ascii_safe(col28)}'")


    # Parse all rows
    parsed = []
    old_count = 0
    new_count = 0
    skipped_empty_program = 0
    skipped_test = 0
    skipped_bad_date = 0

    for i, row in enumerate(rows):
        program = normalize_program(row[1].strip() if len(row) > 1 else "")
        startup_id = row[2].strip() if len(row) > 2 else ""

        # Skip empty program
        if not program:
            skipped_empty_program += 1
            continue

        # Skip test IDs
        if is_test_id(startup_id):
            skipped_test += 1
            continue

        # Detect format and parse
        fmt = detect_format(row, header)

        if fmt == "new":
            record = parse_row_new_v2(row)
            new_count += 1
        else:
            record = parse_row_old(row)
            old_count += 1

        # Normalize program name
        record["program"] = normalize_program(record["program"])

        # Clean batch
        batch = record.get("oc_batch", "") or record.get("sanad_batch", "")
        record["batch"] = clean_batch(batch)

        # Parse and normalize date
        month = parse_date(record["month"])
        if not month:
            # Try the months_field as fallback
            month = parse_date(record.get("months_field", ""))

        if not month:
            skipped_bad_date += 1
            continue

        # Exclude obviously wrong dates
        year = int(month[:4])
        if year < 2020:
            skipped_bad_date += 1
            continue

        record["month"] = month

        # Parse timestamp for dedup
        record["_timestamp"] = parse_timestamp(record["timestamp"])

        # Compute followers_count for new format
        if record["followers_count"] == 0:
            record["followers_count"] = (
                record["website_followers"] +
                record["instagram_followers"] +
                record["facebook_followers"] +
                record["linkedin_followers"]
            )

        # Convert financials to USD
        record["revenue_usd"] = sdg_to_usd(record["revenue_sdg"], month)
        record["expenses_usd"] = sdg_to_usd(record["expenses_sdg"], month)
        record["assets_usd"] = sdg_to_usd(record["assets_sdg"], month)

        # Handle multi-ID entries (split on comma or semicolon)
        ids = [startup_id]
        if startup_id and ("," in startup_id or ";" in startup_id):
            ids = [s.strip() for s in re.split(r"[,;]", startup_id) if s.strip()]

        for sid in ids:
            r = dict(record)
            r["startup_id"] = sid
            parsed.append(r)

    print(f"\nFormat counts: old={old_count}, new={new_count}")
    print(f"Skipped: empty_program={skipped_empty_program}, test={skipped_test}, bad_date={skipped_bad_date}")
    print(f"Parsed rows (before dedup): {len(parsed)}")

    # Deduplication: same startup_id + same month -> keep latest timestamp
    dedup = {}
    for r in parsed:
        key = (r["startup_id"], r["month"])
        if key in dedup:
            existing_ts = dedup[key]["_timestamp"]
            new_ts = r["_timestamp"]
            if new_ts and (not existing_ts or new_ts > existing_ts):
                dedup[key] = r
        else:
            dedup[key] = r

    records = list(dedup.values())
    print(f"Records after dedup: {len(records)}")

    # Clean up internal fields and prepare output
    output_records = []
    for r in records:
        # Normalize boolean fields
        has_website = str(r.get("has_website", "")).upper() == "TRUE"
        has_instagram = str(r.get("has_instagram", "")).upper() == "TRUE"
        has_linkedin = str(r.get("has_linkedin", "")).upper() == "TRUE"
        has_facebook = str(r.get("has_facebook", "")).upper() == "TRUE"

        # Also check from online_channels field
        channels = str(r.get("online_channels", "")).lower()
        if "website" in channels:
            has_website = True
        if "instagram" in channels or "instgram" in channels:
            has_instagram = True
        if "linkedin" in channels:
            has_linkedin = True
        if "facebook" in channels:
            has_facebook = True

        clean = {
            "startup_id": r["startup_id"],
            "program": r["program"],
            "batch": r["batch"],
            "month": r["month"],
            "jobs_created": r["jobs_created"],
            "male_employment": r["male_employment"],
            "female_employment": r["female_employment"],
            "age_range_male": r["age_range_male"],
            "age_range_female": r["age_range_female"],
            "salary_range": r.get("salary_range", ""),
            "has_partnerships": str(r.get("partnerships_yn", "")).strip().lower() in ["yes", "true", "1"] or bool(r.get("partnerships", "").strip()),
            "revenue_sdg": r["revenue_sdg"],
            "expenses_sdg": r["expenses_sdg"],
            "assets_sdg": r["assets_sdg"],
            "revenue_usd": r["revenue_usd"],
            "expenses_usd": r["expenses_usd"],
            "assets_usd": r["assets_usd"],
            "products_sold": r["products_sold"],
            "has_website": has_website,
            "has_instagram": has_instagram,
            "has_linkedin": has_linkedin,
            "has_facebook": has_facebook,
            "followers_count": r["followers_count"],
            "website_followers": r["website_followers"],
            "instagram_followers": r["instagram_followers"],
            "facebook_followers": r["facebook_followers"],
            "linkedin_followers": r["linkedin_followers"],
            "incubation_phase": r.get("incubation_phase", ""),
        }
        output_records.append(clean)

    # Sort by month
    output_records.sort(key=lambda x: (x["month"], x["startup_id"]))

    # === Generate JSON outputs ===

    # 1. monthly_data.json
    with open(os.path.join(DATA_DIR, "monthly_data.json"), "w", encoding="utf-8") as f:
        json.dump(output_records, f, indent=2, ensure_ascii=False)
    print(f"\nWrote monthly_data.json ({len(output_records)} records)")

    # 2. aggregates.json
    unique_startups = set(r["startup_id"] for r in output_records if r["startup_id"])
    total_jobs = sum(r["jobs_created"] for r in output_records)
    total_male = sum(r["male_employment"] for r in output_records)
    total_female = sum(r["female_employment"] for r in output_records)
    total_revenue_usd = sum(r["revenue_usd"] for r in output_records)
    total_expenses_usd = sum(r["expenses_usd"] for r in output_records)
    total_followers = max((r["followers_count"] for r in output_records), default=0)
    programs_list = sorted(set(r["program"] for r in output_records))

    # Social media reach: sum of latest followers per startup
    latest_followers = {}
    for r in output_records:
        sid = r["startup_id"]
        if sid and r["followers_count"] > 0:
            if sid not in latest_followers or r["month"] > latest_followers[sid]["month"]:
                latest_followers[sid] = r
    social_reach = sum(r["followers_count"] for r in latest_followers.values())

    aggregates = {
        "total_startups": len(unique_startups),
        "total_jobs_created": total_jobs,
        "total_male_employment": total_male,
        "total_female_employment": total_female,
        "total_revenue_usd": round(total_revenue_usd, 2),
        "total_expenses_usd": round(total_expenses_usd, 2),
        "programs_active": len(programs_list),
        "programs": programs_list,
        "social_media_reach": social_reach,
        "date_range": {
            "start": min(r["month"] for r in output_records),
            "end": max(r["month"] for r in output_records),
        },
        "total_records": len(output_records),
    }

    with open(os.path.join(DATA_DIR, "aggregates.json"), "w", encoding="utf-8") as f:
        json.dump(aggregates, f, indent=2, ensure_ascii=False)
    print(f"Wrote aggregates.json")

    # 3. time_series.json
    monthly = defaultdict(lambda: {
        "jobs_created": 0, "male_employment": 0, "female_employment": 0,
        "revenue_usd": 0, "expenses_usd": 0, "assets_usd": 0,
        "followers_count": 0, "products_sold": 0, "num_startups": 0,
        "website_followers": 0, "instagram_followers": 0,
        "facebook_followers": 0, "linkedin_followers": 0,
        "by_program": defaultdict(lambda: {
            "jobs_created": 0, "revenue_usd": 0, "male_employment": 0,
            "female_employment": 0, "followers_count": 0, "num_startups": 0,
        })
    })

    for r in output_records:
        m = monthly[r["month"]]
        m["jobs_created"] += r["jobs_created"]
        m["male_employment"] += r["male_employment"]
        m["female_employment"] += r["female_employment"]
        m["revenue_usd"] += r["revenue_usd"]
        m["expenses_usd"] += r["expenses_usd"]
        m["assets_usd"] += r["assets_usd"]
        m["followers_count"] += r["followers_count"]
        m["products_sold"] += r["products_sold"]
        m["num_startups"] += 1
        m["website_followers"] += r["website_followers"]
        m["instagram_followers"] += r["instagram_followers"]
        m["facebook_followers"] += r["facebook_followers"]
        m["linkedin_followers"] += r["linkedin_followers"]

        bp = m["by_program"][r["program"]]
        bp["jobs_created"] += r["jobs_created"]
        bp["revenue_usd"] += r["revenue_usd"]
        bp["male_employment"] += r["male_employment"]
        bp["female_employment"] += r["female_employment"]
        bp["followers_count"] += r["followers_count"]
        bp["num_startups"] += 1

    time_series = []
    for month_key in sorted(monthly.keys()):
        entry = {"month": month_key}
        m = monthly[month_key]
        for k, v in m.items():
            if k == "by_program":
                entry["by_program"] = dict(v)
            else:
                entry[k] = round(v, 2) if isinstance(v, float) else v
        time_series.append(entry)

    with open(os.path.join(DATA_DIR, "time_series.json"), "w", encoding="utf-8") as f:
        json.dump(time_series, f, indent=2, ensure_ascii=False)
    print(f"Wrote time_series.json ({len(time_series)} months)")

    # 4. programs.json
    prog_data = defaultdict(lambda: {
        "total_startups": set(),
        "total_jobs": 0, "male_employment": 0, "female_employment": 0,
        "total_revenue_usd": 0, "total_expenses_usd": 0,
        "total_followers": 0, "records": 0,
        "batches": set(), "months": set(),
        "has_website_count": 0, "has_instagram_count": 0,
        "has_linkedin_count": 0, "has_facebook_count": 0,
        "partnership_count": 0,
    })

    for r in output_records:
        p = prog_data[r["program"]]
        if r["startup_id"]:
            p["total_startups"].add(r["startup_id"])
        p["total_jobs"] += r["jobs_created"]
        p["male_employment"] += r["male_employment"]
        p["female_employment"] += r["female_employment"]
        p["total_revenue_usd"] += r["revenue_usd"]
        p["total_expenses_usd"] += r["expenses_usd"]
        p["total_followers"] += r["followers_count"]
        p["records"] += 1
        if r["batch"]:
            p["batches"].add(r["batch"])
        p["months"].add(r["month"])
        if r["has_website"]:
            p["has_website_count"] += 1
        if r["has_instagram"]:
            p["has_instagram_count"] += 1
        if r["has_linkedin"]:
            p["has_linkedin_count"] += 1
        if r["has_facebook"]:
            p["has_facebook_count"] += 1
        if r["has_partnerships"]:
            p["partnership_count"] += 1

    programs_out = {}
    for prog_name, p in prog_data.items():
        num_startups = len(p["total_startups"])
        programs_out[prog_name] = {
            "name": prog_name,
            "total_startups": num_startups,
            "total_jobs": p["total_jobs"],
            "male_employment": p["male_employment"],
            "female_employment": p["female_employment"],
            "total_revenue_usd": round(p["total_revenue_usd"], 2),
            "total_expenses_usd": round(p["total_expenses_usd"], 2),
            "avg_revenue_usd": round(p["total_revenue_usd"] / max(num_startups, 1), 2),
            "avg_jobs": round(p["total_jobs"] / max(num_startups, 1), 2),
            "total_followers": p["total_followers"],
            "records": p["records"],
            "batches": sorted(p["batches"]),
            "date_range": {"start": min(p["months"]), "end": max(p["months"])},
            "partnership_rate": round(p["partnership_count"] / max(p["records"], 1) * 100, 1),
            "digital_presence": {
                "website": p["has_website_count"],
                "instagram": p["has_instagram_count"],
                "linkedin": p["has_linkedin_count"],
                "facebook": p["has_facebook_count"],
            },
        }

    with open(os.path.join(DATA_DIR, "programs.json"), "w", encoding="utf-8") as f:
        json.dump(programs_out, f, indent=2, ensure_ascii=False)
    print(f"Wrote programs.json ({len(programs_out)} programs)")

    # 5. exchange_rates.json
    with open(os.path.join(DATA_DIR, "exchange_rates.json"), "w", encoding="utf-8") as f:
        json.dump(EXCHANGE_RATES, f, indent=2, ensure_ascii=False)
    print(f"Wrote exchange_rates.json")

    # Summary
    print("\n=== Summary ===")
    print(f"Total startups: {aggregates['total_startups']}")
    print(f"Total jobs: {aggregates['total_jobs_created']}")
    print(f"Revenue (USD): ${aggregates['total_revenue_usd']:,.2f}")
    print(f"Programs: {', '.join(aggregates['programs'])}")
    print(f"Date range: {aggregates['date_range']['start']} to {aggregates['date_range']['end']}")


def parse_row_new_v2(row):
    """Parse new format rows. The key difference is that the 'created jobs y/n'
    column (col 4 in old) is dropped. Detection confirmed by col 24 containing
    'Batch' text instead of a number.

    New format mapping (shifted left by 1 from col 4 onwards):
    0: timestamp
    1: program
    2: startup_id
    3: month
    4: jobs_created (was col 5)
    5: male_employment (was col 6)
    6: female_employment (was col 7)
    7: age_range_male (was col 8)
    8: age_range_female (was col 9)
    9: salary_range (was col 10)
    10: partnerships (was col 11)
    11: partnership_program (was col 12)
    12: partnership_oc (was col 13)
    13: partnership_other (was col 14)
    14: partnerships_yn -- this appears to be a new field or revenue shifted
    15: revenue_sdg (was col 15, but now some rows show 'no' at col 14)
    16: expenses_sdg
    17: assets_sdg
    18: products_sold
    19: online_channels
    20-23: social followers (website, instagram, facebook, linkedin) -- no boolean columns
    24: oc_batch
    25+: remaining fields
    """
    # Check if col 14 looks like a y/n field (partnerships y/n added in new format)
    col14 = row[14].strip().lower() if len(row) > 14 else ""

    if col14 in ["yes", "no", "yes ", "no ", ""]:
        # New format has partnerships y/n at col 14, financials start at col 15
        return {
            "timestamp": row[0] if len(row) > 0 else "",
            "program": row[1] if len(row) > 1 else "",
            "startup_id": row[2] if len(row) > 2 else "",
            "month": row[3] if len(row) > 3 else "",
            "created_jobs_yn": "",
            "jobs_created": safe_int(row[4]) if len(row) > 4 else 0,
            "male_employment": safe_int(row[5]) if len(row) > 5 else 0,
            "female_employment": safe_int(row[6]) if len(row) > 6 else 0,
            "age_range_male": row[7] if len(row) > 7 else "",
            "age_range_female": row[8] if len(row) > 8 else "",
            "salary_range": row[9] if len(row) > 9 else "",
            "partnerships": row[10] if len(row) > 10 else "",
            "partnership_program": row[11] if len(row) > 11 else "",
            "partnership_oc": row[12] if len(row) > 12 else "",
            "partnership_other": row[13] if len(row) > 13 else "",
            "partnerships_yn": col14,
            "revenue_sdg": safe_float(row[15]) if len(row) > 15 else 0,
            "expenses_sdg": safe_float(row[16]) if len(row) > 16 else 0,
            "assets_sdg": safe_float(row[17]) if len(row) > 17 else 0,
            "products_sold": safe_int(row[18]) if len(row) > 18 else 0,
            "online_channels": row[19] if len(row) > 19 else "",
            "has_website": "",
            "has_instagram": "",
            "has_linkedin": "",
            "has_facebook": "",
            "followers_count": 0,
            "website_followers": safe_int(row[20]) if len(row) > 20 else 0,
            "instagram_followers": safe_int(row[21]) if len(row) > 21 else 0,
            "facebook_followers": safe_int(row[22]) if len(row) > 22 else 0,
            "linkedin_followers": safe_int(row[23]) if len(row) > 23 else 0,
            "oc_batch": row[24] if len(row) > 24 else "",
            "sanad_batch": "",
            "new_assets_yn": row[27] if len(row) > 27 else "",
            "num_new_assets": safe_int(row[28]) if len(row) > 28 else 0,
            "sales_yn": row[29] if len(row) > 29 else "",
            "incubation_phase": row[30] if len(row) > 30 else "",
            "months_field": "",
        }
    else:
        # Fallback: treat like old format but without created_jobs_yn
        return parse_row_old(row)


if __name__ == "__main__":
    main()
