from main import norm, number


def test_normalizes_headers():
    assert norm("  TAMAÑO\u00a0 ") == "TAMANO"


def test_parses_localized_numbers():
    assert number("$ 1.234,56") == 1234.56
    assert number("2,5") == 2.5
