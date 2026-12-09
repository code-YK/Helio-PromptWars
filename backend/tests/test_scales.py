import pytest

from app.scales import flare_class, g_level_from_kp, r_level_from_flux, s_level_from_pfu


@pytest.mark.parametrize(
    ("flux", "level"),
    [(9.99e-6, 0), (1e-5, 1), (4.99e-5, 1), (5e-5, 2), (9.99e-5, 2), (1e-4, 3), (9.99e-4, 3), (1e-3, 4),
     (1.99e-3, 4), (2e-3, 5), (None, 0)],
)
def test_r_thresholds(flux, level):
    assert r_level_from_flux(flux) == level


@pytest.mark.parametrize(
    ("pfu", "level"),
    [(9.99, 0), (10, 1), (99.9, 1), (100, 2), (999, 2), (1000, 3), (1e4, 4), (99999, 4), (1e5, 5), (None, 0)],
)
def test_s_thresholds(pfu, level):
    assert s_level_from_pfu(pfu) == level


@pytest.mark.parametrize(
    ("kp", "level"),
    # Pairs taken from NOAA's own 3-day forecast of 2024-05-11 (data/demo/3-day-forecast.txt):
    # 4.33 -> none, 4.67 -> G1, 5.67 -> G2, 6.67 -> G3, 7.67 -> G4, 8.00 -> G4
    [(0, 0), (3.67, 0), (4.0, 0), (4.33, 0), (4.67, 1), (5.0, 1), (5.33, 1), (5.67, 2), (6.0, 2), (6.67, 3),
     (7.0, 3), (7.67, 4), (8.0, 4), (8.33, 4), (8.67, 5), (9.0, 5), (None, 0)],
)
def test_kp_to_g(kp, level):
    assert g_level_from_kp(kp) == level


@pytest.mark.parametrize(
    ("flux", "cls"),
    [(1e-8, "A1.0"), (1e-7, "B1.0"), (9.99e-7, "B9.9"), (1e-6, "C1.0"), (1.34e-5, "M1.3"), (9.96e-6, "C9.9"),
     (1e-4, "X1.0"), (4.46e-4, "X4.4"), (2.8e-3, "X28.0"), (0, None), (None, None), (float("nan"), None)],
)
def test_flare_class(flux, cls):
    assert flare_class(flux) == cls
