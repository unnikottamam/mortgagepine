from app.models import Document, DocumentStatus, DocumentType
from app.services.income import annual_income_from_documents


def _doc(doc_type, status, extracted):
    return Document(
        organization_id="o",
        contact_id="c",
        doc_type=doc_type,
        filename="f",
        storage_key="k",
        status=status,
        extracted=extracted,
    )


def test_prefers_t4_over_paystub():
    docs = [
        _doc(DocumentType.PAYSTUB, DocumentStatus.CONFIRMED,
             {"gross_pay": 3000, "pay_frequency": "monthly"}),
        _doc(DocumentType.T4, DocumentStatus.CONFIRMED,
             {"employment_income": 90000, "tax_year": 2025}),
    ]
    income, source = annual_income_from_documents(docs)
    assert income == 90000
    assert "T4" in source


def test_paystub_annualized_by_frequency():
    docs = [
        _doc(DocumentType.PAYSTUB, DocumentStatus.CONFIRMED,
             {"gross_pay": 2000, "pay_frequency": "biweekly"}),
    ]
    income, source = annual_income_from_documents(docs)
    assert income == 52000  # 2000 * 26
    assert "pay stub" in source


def test_ignores_unconfirmed_documents():
    docs = [
        _doc(DocumentType.T4, DocumentStatus.EXTRACTED,  # not confirmed
             {"employment_income": 90000}),
    ]
    income, source = annual_income_from_documents(docs)
    assert income is None and source is None


def test_handles_string_amounts():
    docs = [
        _doc(DocumentType.NOA, DocumentStatus.CONFIRMED,
             {"total_income": "$1,05,000".replace("1,05,000", "105000"), "tax_year": 2025}),
    ]
    income, _ = annual_income_from_documents(docs)
    assert income == 105000
