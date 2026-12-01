"""Mock path handling: normalisation, validation and matching.

A mock path is made of "/"-separated segments. A segment that starts with ":"
is a parameter and matches any single non-empty segment, e.g. ``/users/:id``
matches ``/users/42`` and yields ``{"id": "42"}``.
"""

import re

_PARAM_NAME = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")
_FORBIDDEN = re.compile(r"[\s?#]")


def normalize_path(path: str) -> str:
    """Return a canonical path: leading slash, no duplicate or trailing slashes."""
    path = (path or "").strip()
    segments = [s for s in path.split("/") if s]
    return "/" + "/".join(segments)


def validate_mock_path(path: str) -> str:
    """Normalise a user-supplied mock path and raise ValueError when it is invalid."""
    if _FORBIDDEN.search(path.strip()):
        raise ValueError("Path must not contain spaces, '?' or '#'. Configure only the path part.")
    normalized = normalize_path(path)
    seen: set[str] = set()
    for segment in split(normalized):
        if segment.startswith(":"):
            name = segment[1:]
            if not _PARAM_NAME.match(name):
                raise ValueError(
                    f"Invalid path parameter '{segment}'. Use letters, digits and '_' (e.g. :userId)."
                )
            if name in seen:
                raise ValueError(f"Path parameter '{segment}' is used more than once.")
            seen.add(name)
    return normalized


def split(path: str) -> list[str]:
    return [s for s in path.split("/") if s]


def path_key(path: str) -> str:
    """Shape of a path with parameter names erased, used to detect conflicting mocks."""
    return "/" + "/".join(":" if s.startswith(":") else s for s in split(path))


def param_count(path: str) -> int:
    return sum(1 for s in split(path) if s.startswith(":"))


def match_path(pattern: str, actual: str) -> dict[str, str] | None:
    """Match an incoming path against a mock pattern; return path params or None."""
    pattern_segments = split(pattern)
    actual_segments = split(actual)
    if len(pattern_segments) != len(actual_segments):
        return None
    params: dict[str, str] = {}
    for expected, got in zip(pattern_segments, actual_segments, strict=True):
        if expected.startswith(":"):
            params[expected[1:]] = got
        elif expected != got:
            return None
    return params


def specificity(path: str) -> tuple[int, ...]:
    """Sort key: static segments beat parameters, compared left to right.

    ``/users/me`` beats ``/users/:id``; ``/a/:x/c`` beats ``/a/:x/:y``.
    """
    return tuple(1 if s.startswith(":") else 0 for s in split(path))
