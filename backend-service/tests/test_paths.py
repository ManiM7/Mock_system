import pytest

from app.core.paths import match_path, normalize_path, path_key, specificity, validate_mock_path


@pytest.mark.parametrize(
    ("raw", "expected"),
    [("users", "/users"), ("/users/", "/users"), ("//a//b/", "/a/b"), ("", "/"), ("/", "/")],
)
def test_normalize_path(raw, expected):
    assert normalize_path(raw) == expected


def test_match_static_and_params():
    assert match_path("/users", "/users") == {}
    assert match_path("/users/:id", "/users/42") == {"id": "42"}
    assert match_path("/a/:x/c/:y", "/a/1/c/2") == {"x": "1", "y": "2"}
    assert match_path("/users/:id", "/users") is None
    assert match_path("/users/:id", "/users/1/posts") is None
    assert match_path("/users", "/Users") is None


def test_specificity_prefers_static_segments():
    paths = ["/users/:id", "/users/me", "/:a/:b"]
    assert min(paths, key=specificity) == "/users/me"
    assert specificity("/a/:x/c") < specificity("/a/:x/:y")


def test_path_key_ignores_param_names():
    assert path_key("/users/:id") == path_key("/users/:userId") == "/users/:"


@pytest.mark.parametrize("bad", ["/users?x=1", "/a b", "/users/:1abc", "/users/:", "/x/:id/:id"])
def test_validate_rejects_bad_paths(bad):
    with pytest.raises(ValueError):
        validate_mock_path(bad)
