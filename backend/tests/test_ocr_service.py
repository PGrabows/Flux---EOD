from types import SimpleNamespace

import pytest
from tenacity import wait_none

from app.services import ocr_service as ocr_module
from app.services.ocr_service import OcrService, OcrServiceNotConfigured


def test_service_is_created_without_api_key(app):
    service = OcrService()

    with pytest.raises(OcrServiceNotConfigured):
        _ = service.client


def test_client_is_created_lazily_from_config(app, monkeypatch):
    created = []
    monkeypatch.setattr(ocr_module.genai, "Client", lambda api_key: created.append(api_key) or "client")
    app.config["GEMINI_API_KEY"] = "test-key"
    service = OcrService()

    assert created == []
    assert service.client == "client"
    assert service.client == "client"
    assert created == ["test-key"]


def test_call_gemini_retries_connection_errors(app, tmp_path, monkeypatch):
    monkeypatch.setattr(ocr_module.genai, "upload_file", lambda data, mime_type: data, raising=False)
    calls = []

    def generate_content(model, contents):
        calls.append(model)
        if len(calls) < 3:
            raise ConnectionError("temporary")
        return SimpleNamespace(text='{"ok": true}')

    client = SimpleNamespace(models=SimpleNamespace(generate_content=generate_content))
    document = tmp_path / "doc.pdf"
    document.write_bytes(b"%PDF-1.4")
    service = OcrService(client=client)

    result = OcrService._call_gemini.retry_with(wait=wait_none())(service, str(document))

    assert result == '{"ok": true}'
    assert len(calls) == 3


def test_failed_job_does_not_reveal_the_exception(app, make_user, make_document, monkeypatch):
    actor = make_user(roles=("DocManager",))
    document = make_document(actor)

    def fail(_doc):
        raise RuntimeError("/app/storage/secret")

    monkeypatch.setattr(ocr_module, "first_file_path", fail)

    job = OcrService(client=object()).start_ocr(actor, document.id)

    assert (job["status"], job["error_message"]) == ("failed", "OCR failed.")
