"""
run_pipeline.py

Convenience entry point that runs the full ML pipeline in the correct
order. Equivalent to running each step manually, documented in the
README, but handy for a single "make it work" command after initial
setup (migrations + .env configured).

Steps:
  1. Load the Birmingham dataset into parking_lots / occupancy_records
  2. Refresh hourly_analytics (peak-hour chart data)
  3. Train the three XGBoost models (1h / 6h / 24h horizons)
  4. Generate forecasts for every lot and write them to occupancy_forecasts

Usage:
    python run_pipeline.py
    python run_pipeline.py --skip-load     # if the dataset is already loaded
"""

import argparse
import subprocess
import sys

STEPS = [
    ("Loading Birmingham dataset", ["python", "src/inference/load_birmingham_dataset.py"]),
    ("Refreshing hourly analytics", ["python", "src/training/refresh_analytics.py"]),
    ("Training models (all horizons)", ["python", "src/training/train_model.py", "--all"]),
    ("Generating forecasts", ["python", "src/inference/generate_forecasts.py"]),
]


def run_step(label: str, command: list):
    print(f"\n{'#' * 70}\n# {label}\n{'#' * 70}\n")
    result = subprocess.run(command)
    if result.returncode != 0:
        print(f"\nStep failed: {label}. Stopping pipeline.")
        sys.exit(result.returncode)


def main():
    parser = argparse.ArgumentParser(description="Run the full SmartPark ML pipeline.")
    parser.add_argument("--skip-load", action="store_true", help="Skip the dataset-loading step.")
    args = parser.parse_args()

    steps = STEPS[1:] if args.skip_load else STEPS

    for label, command in steps:
        run_step(label, command)

    print("\nPipeline complete. The API can now serve real analytics and forecasts.")


if __name__ == "__main__":
    main()
