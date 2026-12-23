import pytest

from app.utils.nip import is_valid_nip, normalize_nip
from tests.conftest import login


@pytest.fixture
def create(app, make_user, clock):
    make_user("jan.kowalski", roles=("Author",))
    make_user("jan.viewer", roles=("Viewer",))

    def send(username="jan.kowalski", **body):
        client = app.test_client()
        headers = {"X-CSRF-Token": login(client, username).get_json()["csrfToken"]}
        return client.post("/api/contractors", json=body, headers=headers)

    return send


def test_create_normalizes_name_and_nip(create):
    response = create(name="  Alfa   Sp. z o.o. ", nip="PL 526-025-09-95")

    assert response.status_code == 201
    assert response.get_json()["name"] == "Alfa Sp. z o.o." and response.get_json()["nip"] == "5260250995"


def test_invisible_characters_cannot_fake_a_name(create):
    assert create(name="Alfa\u202e S\u200b.A.\x00").get_json()["name"] == "Alfa S.A."
    assert create(name="Alfa S.A.").status_code == 409
    assert create(name="\u200b\u202e").status_code == 422


def test_duplicates_are_409(create):
    create(name="Alfa", nip="5260250995")
    create(name="Łódź S.A.")

    same_nip = create(name="Inna nazwa", nip="526-025-09-95")
    same_name = create(name="łódź s.a.")

    assert [same_nip.status_code, same_name.status_code] == [409, 409]
    assert same_nip.get_json()["error"]["code"] == "already_exists"


@pytest.mark.parametrize("nip", ["5260250996", "526025099", "0000000000", "abc", "٥٢٦٠٢٥٠٩٩٥"])
def test_invalid_nip_is_422(create, nip):
    response = create(name="Alfa", nip=nip)

    assert response.status_code == 422 and response.get_json()["error"]["details"][0]["field"] == "nip"


def test_viewer_cannot_add_contractors(create):
    assert create("jan.viewer", name="Alfa").status_code == 403


def test_nip_helpers():
    assert is_valid_nip(normalize_nip("pl526–025–09–95"))
