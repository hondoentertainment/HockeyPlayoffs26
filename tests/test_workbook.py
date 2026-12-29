"""Builds the workbook in a temporary folder and checks what players rely on."""

import json
import subprocess
import sys
from pathlib import Path

import pytest
from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parent.parent
SAVED = json.loads((ROOT / "playoff_results.json").read_text())
SERIES = json.loads((ROOT / "series.json").read_text())["series"]


def build(folder, *args):
    subprocess.run([sys.executable, ROOT / "build_bracket.py", *args], cwd=folder, check=True)
    (path,) = folder.glob("*.xlsx")
    return path.name, load_workbook(path)


@pytest.fixture(scope="module")
def saved(tmp_path_factory):
    return build(tmp_path_factory.mktemp("saved"))


@pytest.fixture(scope="module")
def blank(tmp_path_factory):
    return build(tmp_path_factory.mktemp("blank"), str(SAVED["season"] + 1))


def test_sheets_and_names(saved):
    name, wb = saved
    assert name == f"NHL_Playoffs_{SAVED['season']}_Bracket_Scorer.xlsx"
    assert wb.sheetnames == [
        "Instructions", "Bracket", "Picks", "Scores", "Leaderboard", "Config", "Teams",
    ]
    assert {"R1_PTS", "R2_PTS", "CF_PTS", "SCF_PTS", "GAMES_BONUS"} <= set(wb.defined_names)


def test_saved_season_is_filled_in(saved):
    rows = {r[1]: r for r in saved[1]["Bracket"].iter_rows(min_row=2, max_row=16, values_only=True)}
    assert list(rows) == [s["id"] for s in SERIES]
    for sid, teams in SAVED["round1Matchups"].items():
        assert list(rows[sid][2:4]) == teams
    for sid, result in SAVED["results"].items():
        assert rows[sid][4:6] == (result["winner"], result["games"])


def test_another_season_starts_empty(blank):
    name, wb = blank
    year = str(SAVED["season"] + 1)
    assert year in name and year in wb["Instructions"]["A1"].value
    for row, series in enumerate(SERIES, start=2):
        winner, games = wb["Bracket"].cell(row, 5).value, wb["Bracket"].cell(row, 6).value
        assert winner is None and games is None
        if series["round"] == "R1":
            assert wb["Bracket"].cell(row, 3).value is None


def test_first_round_teams_use_the_dropdown(blank):
    rules = blank[1]["Bracket"].data_validations.dataValidation
    (teams,) = [r for r in rules if r.formula1.startswith("Teams!")]
    assert all(f"{col}{row}" in teams.sqref for col in "CD" for row in range(2, 10))


def test_winner_match_ignores_case_and_spaces(saved):
    for row in range(3, 18):
        formula = saved[1]["Scores"].cell(row, 5).value
        assert f"UPPER(TRIM(Picks!E{row}))=UPPER(TRIM(Picks!C{row}))" in formula


def test_committed_workbook_is_current(saved):
    committed = load_workbook(ROOT / saved[0])
    for sheet in saved[1]:
        assert list(committed[sheet.title].values) == list(sheet.values), sheet.title
