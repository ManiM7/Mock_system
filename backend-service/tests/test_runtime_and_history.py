import time

from tests.conftest import mock_payload


async def _history(client, **params):
    return (await client.get("/api/history", params=params)).json()


async def test_mock_is_served_and_logged(client):
    await client.post("/api/mocks", json=mock_payload())

    r = await client.get("/mock/users/42?verbose=1&tag=a&tag=b", headers={"X-Test": "yes"})
    assert r.status_code == 200
    assert r.json() == {"id": 1}
    assert r.headers["content-type"] == "application/json"
    assert r.headers["x-mock-scenario"] == "Success"
    log_id = r.headers["x-mock-log-id"]

    page = await _history(client)
    assert page["total"] == 1
    summary = page["items"][0]
    assert summary["id"] == log_id
    assert summary["status_code"] == 200
    assert summary["query_string"] == "verbose=1&tag=a&tag=b"

    detail = (await client.get(f"/api/history/{log_id}")).json()
    assert detail["outcome"] == "matched"
    assert detail["request"]["path_params"] == {"id": "42"}
    assert {"name": "x-test", "value": "yes"} in detail["request"]["headers"]
    assert detail["response"]["body"] == '{"id": 1}'
    assert detail["client_ip"] == "10.0.0.1"
    assert detail["execution_time_ms"] >= 0


async def test_post_body_is_recorded(client):
    await client.post(
        "/api/mocks",
        json=mock_payload(
            method="POST", path="/orders", scenarios=[{"name": "Created", "status_code": 201, "body": "ok"}]
        ),
    )
    r = await client.post("/mock/orders", json={"item": "book"})
    assert r.status_code == 201
    assert r.headers["content-type"].startswith("text/plain")
    detail = (await client.get(f"/api/history/{r.headers['x-mock-log-id']}")).json()
    assert detail["request"]["body"] == '{"item":"book"}'
    assert detail["request"]["content_type"] == "application/json"


async def test_binary_body_is_base64(client):
    await client.post("/api/mocks", json=mock_payload(method="PUT", path="/upload"))
    r = await client.put("/mock/upload", content=b"\xff\x00\xfe")
    detail = (await client.get(f"/api/history/{r.headers['x-mock-log-id']}")).json()
    assert detail["request"]["body_encoding"] == "base64"
    assert detail["request"]["body"] == "/wD+"


async def test_unmatched_and_disabled(client):
    r = await client.get("/mock/nothing/here")
    assert r.status_code == 404
    assert "No mock configured" in r.json()["error"]

    mock = (await client.post("/api/mocks", json=mock_payload(enabled=False))).json()
    r = await client.get("/mock/users/1")
    assert r.status_code == 503
    assert r.headers["x-mock-id"] == mock["id"]

    outcomes = {i["outcome"] for i in (await _history(client))["items"]}
    assert outcomes == {"no_match", "disabled"}


async def test_static_path_beats_param(client):
    await client.post("/api/mocks", json=mock_payload())
    await client.post(
        "/api/mocks",
        json=mock_payload(path="/users/me", scenarios=[{"name": "Me", "status_code": 200, "body": "me"}]),
    )
    assert (await client.get("/mock/users/me")).text == "me"
    assert (await client.get("/mock/users/7")).json() == {"id": 1}


async def test_switching_scenario_changes_response(client):
    mock = (await client.post("/api/mocks", json=mock_payload())).json()
    await client.patch(f"/api/mocks/{mock['id']}/active-scenario", json={"scenario_id": "nf"})
    r = await client.get("/mock/users/1")
    assert r.status_code == 404
    assert r.json() == {"error": "nope"}


async def test_delay_is_applied(client):
    await client.post(
        "/api/mocks",
        json=mock_payload(scenarios=[{"name": "Slow", "status_code": 200, "delay_ms": 300}]),
    )
    start = time.perf_counter()
    r = await client.get("/mock/users/1")
    assert time.perf_counter() - start >= 0.3
    detail = (await client.get(f"/api/history/{r.headers['x-mock-log-id']}")).json()
    assert detail["execution_time_ms"] >= 300


async def test_no_content_and_head(client):
    await client.post(
        "/api/mocks",
        json=mock_payload(method="DELETE", scenarios=[{"name": "Gone", "status_code": 204, "body": "x"}]),
    )
    r = await client.delete("/mock/users/1")
    assert r.status_code == 204
    assert r.content == b""

    await client.post("/api/mocks", json=mock_payload())
    r = await client.head("/mock/users/1")
    assert r.status_code == 200
    assert r.content == b""


async def test_replay_creates_new_linked_entry(client):
    mock = (await client.post("/api/mocks", json=mock_payload(method="POST"))).json()
    r = await client.post("/mock/users/5?x=1", content=b"hello", headers={"X-Trace": "t1"})
    original_id = r.headers["x-mock-log-id"]

    # Change the mock; the replay must reflect the current configuration.
    await client.patch(f"/api/mocks/{mock['id']}/active-scenario", json={"scenario_id": "nf"})

    r = await client.post(f"/api/history/{original_id}/replay")
    assert r.status_code == 201
    replay = r.json()
    assert replay["id"] != original_id
    assert replay["is_replay"] is True
    assert replay["replayed_from"] == original_id
    assert replay["response"]["status_code"] == 404
    assert replay["request"]["body"] == "hello"
    assert replay["request"]["path_params"] == {"id": "5"}
    assert replay["request"]["query_params"] == [{"name": "x", "value": "1"}]
    assert {"name": "x-trace", "value": "t1"} in replay["request"]["headers"]

    page = await _history(client)
    assert page["total"] == 2
    assert (await _history(client, is_replay=True))["total"] == 1


async def test_history_filters_and_delete(client):
    await client.post("/api/mocks", json=mock_payload())
    await client.get("/mock/users/1")
    await client.get("/mock/missing")

    assert (await _history(client, status_class=2))["total"] == 1
    assert (await _history(client, status_code=404))["total"] == 1
    assert (await _history(client, search="missing"))["total"] == 1
    assert (await _history(client, method="POST"))["total"] == 0

    paged = await _history(client, size=1, page=2)
    assert len(paged["items"]) == 1 and paged["total"] == 2

    first_id = paged["items"][0]["id"]
    assert (await client.delete(f"/api/history/{first_id}")).status_code == 204
    assert (await client.get(f"/api/history/{first_id}")).status_code == 404

    r = await client.delete("/api/history")
    assert r.json() == {"deleted": 1}
    assert (await _history(client))["total"] == 0
