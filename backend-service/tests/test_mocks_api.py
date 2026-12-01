from tests.conftest import mock_payload


async def test_crud_lifecycle(client):
    r = await client.post("/api/mocks", json=mock_payload())
    assert r.status_code == 201, r.text
    mock = r.json()
    assert mock["active_scenario_id"] == "ok"
    assert mock["enabled"] is True

    r = await client.get("/api/mocks")
    assert [m["id"] for m in r.json()] == [mock["id"]]

    updated = mock_payload(name="Renamed", path="/people/:id")
    r = await client.put(f"/api/mocks/{mock['id']}", json=updated)
    assert r.status_code == 200
    assert r.json()["name"] == "Renamed"
    assert r.json()["path"] == "/people/:id"

    r = await client.delete(f"/api/mocks/{mock['id']}")
    assert r.status_code == 204
    assert (await client.get(f"/api/mocks/{mock['id']}")).status_code == 404


async def test_validation_errors(client):
    assert (await client.post("/api/mocks", json=mock_payload(scenarios=[]))).status_code == 422
    assert (await client.post("/api/mocks", json=mock_payload(method="FETCH"))).status_code == 422
    assert (await client.post("/api/mocks", json=mock_payload(path="/a?b=1"))).status_code == 422
    assert (
        await client.post("/api/mocks", json=mock_payload(active_scenario_id="missing"))
    ).status_code == 422


async def test_duplicate_method_and_path_conflict(client):
    assert (await client.post("/api/mocks", json=mock_payload())).status_code == 201
    r = await client.post("/api/mocks", json=mock_payload(path="/users/:userId"))
    assert r.status_code == 409
    # Same path with another method is fine.
    assert (await client.post("/api/mocks", json=mock_payload(method="DELETE"))).status_code == 201


async def test_toggle_and_active_scenario(client):
    mock = (await client.post("/api/mocks", json=mock_payload())).json()

    r = await client.patch(f"/api/mocks/{mock['id']}/toggle")
    assert r.json()["enabled"] is False
    r = await client.patch(f"/api/mocks/{mock['id']}/toggle", json={"enabled": True})
    assert r.json()["enabled"] is True

    r = await client.patch(f"/api/mocks/{mock['id']}/active-scenario", json={"scenario_id": "nf"})
    assert r.json()["active_scenario_id"] == "nf"
    r = await client.patch(f"/api/mocks/{mock['id']}/active-scenario", json={"scenario_id": "zzz"})
    assert r.status_code == 422


async def test_duplicate_mock(client):
    mock = (await client.post("/api/mocks", json=mock_payload())).json()
    first = (await client.post(f"/api/mocks/{mock['id']}/duplicate")).json()
    second = (await client.post(f"/api/mocks/{mock['id']}/duplicate")).json()
    assert first["path"] == "/users/:id/copy"
    assert second["path"] == "/users/:id/copy-2"
    assert first["enabled"] is False


async def test_list_filters(client):
    await client.post("/api/mocks", json=mock_payload())
    await client.post("/api/mocks", json=mock_payload(name="Orders", method="POST", path="/orders"))
    assert len((await client.get("/api/mocks", params={"method": "POST"})).json()) == 1
    assert len((await client.get("/api/mocks", params={"search": "order"})).json()) == 1


async def test_invalid_id_is_404(client):
    assert (await client.get("/api/mocks/not-an-id")).status_code == 404
