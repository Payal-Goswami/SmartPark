"""
inference/load_birmingham_dataset.py

One-time loader: reads the raw Birmingham Parking dataset CSV, maps
each SystemCodeNumber to a parking_lots row (with a realistic Birmingham
location), and bulk-inserts every reading into occupancy_records.

IMPORTANT — coordinate disclosure: the source dataset (UCI "Parking
Birmingham", originally published by Birmingham City Council under the
UK Open Government Licence) contains NO latitude/longitude information,
only a SystemCodeNumber, Capacity, Occupancy, and LastUpdated. The
coordinates below are reasonable approximate placements across known
Birmingham city-centre districts (Bullring/Markets, Colmore Row business
district, the Mailbox, Jewellery Quarter, Broad Street, NIA/Arena
area), chosen to spread lots realistically across the city for a
believable map demo — they are NOT the verified real-world coordinates
of these specific NCP facilities. This is disclosed here and in the
project README rather than presented as verified geocoding.

Two lots present in the raw CSV (NIA North, BHMBRTARC01) have far too
few readings (under 200, versus ~1,300 for the rest) to support
reliable analytics or forecasting. They are still loaded into
parking_lots and occupancy_records for completeness (so they appear on
the discovery map), but the ML training pipeline excludes them — see
build_features.filter_lots_with_sufficient_history().

Usage:
    python src/inference/load_birmingham_dataset.py
"""

import os
import sys

import pandas as pd
import psycopg2
import psycopg2.extras
from dotenv import load_dotenv

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from src.features.build_features import clean_raw_occupancy  # noqa: E402

load_dotenv()

RAW_DATA_PATH = os.path.join(os.path.dirname(__file__), "..", "..", "data", "raw", "birmingham_parking.csv")

# (longitude, latitude) — approximate placements across central
# Birmingham districts, spread out for a believable map demo.
# See module docstring for the coordinate-accuracy disclosure.
LOT_LOCATIONS = {
    "BHMBCCMKT01": (-1.8932, 52.4775, "City Centre Market", "multi_storey"),
    "BHMBCCPST01": (-1.8989, 52.4801, "Corporation Street", "multi_storey"),
    "BHMBCCSNH01": (-1.9013, 52.4822, "Snow Hill", "multi_storey"),
    "BHMBCCTHL01": (-1.8945, 52.4789, "Temple Row", "underground"),
    "BHMBRCBRG01": (-1.9098, 52.4769, "Brindleyplace North", "multi_storey"),
    "BHMBRCBRG02": (-1.9105, 52.4762, "Brindleyplace Central", "multi_storey"),
    "BHMBRCBRG03": (-1.9112, 52.4756, "Brindleyplace South", "surface"),
    "BHMBRTARC01": (-1.9087, 52.4795, "Arcadian Centre", "multi_storey"),
    "BHMEURBRD01": (-1.9132, 52.4781, "Broad Street East", "surface"),
    "BHMEURBRD02": (-1.9156, 52.4788, "Broad Street West", "surface"),
    "BHMMBMMBX01": (-1.9038, 52.4774, "The Mailbox", "underground"),
    "BHMNCPHST01": (-1.8927, 52.4805, "High Street", "multi_storey"),
    "BHMNCPLDH01": (-1.9128, 52.4838, "Ladywood / Jewellery Quarter", "surface"),
    "BHMNCPNHS01": (-1.8918, 52.4815, "New Street Station North", "multi_storey"),
    "BHMNCPNST01": (-1.8975, 52.4796, "New Street Station", "multi_storey"),
    "BHMNCPPLS01": (-1.9201, 52.4715, "Five Ways", "multi_storey"),
    "BHMNCPRAN01": (-1.8856, 52.4869, "Aston Road North", "surface"),
    "Broad Street": (-1.9144, 52.4774, "Broad Street", "street"),
    "Bull Ring": (-1.8930, 52.4779, "Bullring Shopping Centre", "multi_storey"),
    "NIA Car Parks": (-1.9089, 52.4805, "NIA / Utilita Arena", "multi_storey"),
    "NIA North": (-1.9082, 52.4812, "NIA North", "surface"),
    "NIA South": (-1.9095, 52.4798, "NIA South", "surface"),
    "Others-CCCPS105a": (-1.8967, 52.4751, "Digbeth", "surface"),
    "Others-CCCPS119a": (-1.8889, 52.4742, "Eastside", "surface"),
    "Others-CCCPS133": (-1.8845, 52.4735, "Eastside Locks", "surface"),
    "Others-CCCPS135a": (-1.8978, 52.4728, "Highgate", "surface"),
    "Others-CCCPS202": (-1.9056, 52.4847, "Jewellery Quarter South", "surface"),
    "Others-CCCPS8": (-1.9201, 52.4839, "Hockley", "surface"),
    "Others-CCCPS98": (-1.8821, 52.4791, "Aston University Area", "surface"),
    "Shopping": (-1.8941, 52.4783, "Bullring Shopping District", "multi_storey"),
}

# Approximate hourly rate by parking_type, since the dataset has no
# pricing column. Differentiated by type so the Suitability Score's
# cost weighting has something meaningful to compare.
HOURLY_RATE_BY_TYPE = {
    "multi_storey": 2.80,
    "underground": 3.20,
    "surface": 1.60,
    "street": 1.20,
}


def get_db_connection():
    database_url = os.environ.get("DATABASE_URL")
    if not database_url:
        raise RuntimeError("DATABASE_URL is not set. Copy ml/.env.example to ml/.env and configure it.")
    return psycopg2.connect(database_url)


def upsert_parking_lots(conn, raw_df: pd.DataFrame) -> dict:
    """
    Inserts one parking_lots row per unique SystemCodeNumber in the
    raw dataset (skipping any not present in LOT_LOCATIONS — there
    shouldn't be any, but this guards against a differently-shaped
    CSV being dropped in later). Returns {lot_code: lot_id}.
    """
    cur = conn.cursor()
    lot_codes = sorted(raw_df["SystemCodeNumber"].unique())
    capacities = raw_df.groupby("SystemCodeNumber")["Capacity"].first()

    code_to_id = {}
    skipped = []

    for code in lot_codes:
        if code not in LOT_LOCATIONS:
            skipped.append(code)
            continue

        lng, lat, area_name, parking_type = LOT_LOCATIONS[code]
        capacity = int(capacities[code])
        hourly_rate = HOURLY_RATE_BY_TYPE.get(parking_type, 2.0)
        display_name = f"{area_name} Car Park"
        address = f"{area_name}, Birmingham, UK"
        db_code = code if len(code) <= 20 else code[:20]  # schema allows VARCHAR(20)

        cur.execute(
            """
            INSERT INTO parking_lots (code, name, parking_type, capacity, hourly_rate, currency, address, is_synthetic, location)
            VALUES (%s, %s, %s, %s, %s, 'GBP', %s, FALSE, ST_SetSRID(ST_MakePoint(%s, %s), 4326)::geography)
            ON CONFLICT (code) DO UPDATE SET
                capacity = EXCLUDED.capacity,
                updated_at = now()
            RETURNING id
            """,
            (db_code, display_name, parking_type, capacity, hourly_rate, address, lng, lat),
        )
        lot_id = cur.fetchone()[0]
        code_to_id[code] = lot_id

    conn.commit()
    cur.close()

    if skipped:
        print(f"WARNING: {len(skipped)} lot code(s) had no location mapping and were skipped: {skipped}")

    print(f"Upserted {len(code_to_id)} real parking lots.")
    return code_to_id


def bulk_insert_occupancy(conn, cleaned_df: pd.DataFrame, code_to_id: dict):
    cur = conn.cursor()

    records = []
    for row in cleaned_df.itertuples(index=False):
        lot_id = code_to_id.get(row.lot_code)
        if lot_id is None:
            continue
        records.append((lot_id, row.timestamp, int(row.occupancy), int(row.capacity), "historical"))

    print(f"Inserting {len(records)} occupancy records (this may take a moment)...")

    psycopg2.extras.execute_values(
        cur,
        """
        INSERT INTO occupancy_records (lot_id, recorded_at, occupancy, capacity, source)
        VALUES %s
        ON CONFLICT (lot_id, recorded_at) DO NOTHING
        """,
        records,
        page_size=1000,
    )

    conn.commit()
    cur.close()
    print(f"Inserted occupancy records for {cleaned_df['lot_code'].nunique()} lots.")


def main():
    if not os.path.exists(RAW_DATA_PATH):
        raise FileNotFoundError(
            f"Expected dataset at {RAW_DATA_PATH}. Place the Birmingham Parking CSV there before running this script."
        )

    raw_df = pd.read_csv(RAW_DATA_PATH)
    print(f"Loaded raw CSV: {raw_df.shape[0]} rows, {raw_df['SystemCodeNumber'].nunique()} lots.")

    cleaned_df = clean_raw_occupancy(raw_df)
    print(f"After cleaning: {cleaned_df.shape[0]} rows.")

    conn = get_db_connection()
    try:
        code_to_id = upsert_parking_lots(conn, raw_df)
        bulk_insert_occupancy(conn, cleaned_df, code_to_id)
        print("\nBirmingham dataset loaded successfully.")
        print("Next steps: run `python src/training/refresh_analytics.py`, then")
        print("`python src/training/train_model.py --all`, then")
        print("`python src/inference/generate_forecasts.py`.")
    finally:
        conn.close()


if __name__ == "__main__":
    main()
