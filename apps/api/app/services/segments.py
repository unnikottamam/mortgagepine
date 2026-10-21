"""Mortgage product segments (Canada) — the catalog of deal types a brokerage
handles, beyond plain residential purchases: refinance, renewal, HELOC, reverse,
rental, private/alternative, construction, commercial, farm, land and bridge.

Each product carries its headline qualifying rules so the UI can show "what's
different about this segment". These are indicative and change over time — the
precise numbers for an estimate live in the deterministic engines
(qualification.py / calculators.py). Verify against primary regulators before
relying on them. Grouped by category; `code` is what's stored on Deal.segment.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass, field

# Qualifying method: how affordability is assessed for this product.
#   gds_tds  — personal debt-service ratios + stress test (most residential)
#   rental   — gds/tds with rental income offset/add-back
#   dscr     — debt-service coverage ratio on property NOI (commercial/multi)
#   cashflow — farm/business cash-flow underwriting
#   equity   — primarily equity/LTV driven (private, bridge, reverse, land)


@dataclass(frozen=True)
class Segment:
    code: str
    category: str  # residential | commercial | agricultural | land | bridge
    label: str
    description: str
    qualifying_method: str
    min_down_label: str  # human text (tiers vary) e.g. "5%–20% (tiered)"
    max_ltv: float | None  # as a fraction, or None when N/A
    max_amortization_years: int | None
    insurable: bool
    highlights: list[str] = field(default_factory=list)


CATEGORIES = {
    "residential": "Residential",
    "commercial": "Commercial",
    "agricultural": "Agricultural / farm",
    "land": "Land & development",
    "bridge": "Bridge",
}

_SEGMENTS: list[Segment] = [
    # --- Residential ---
    Segment(
        "residential_purchase_insured", "residential", "Residential purchase — insured (high-ratio)",
        "Owner-occupied purchase with less than 20% down; CMHC/Sagen/Canada Guaranty insured.",
        "gds_tds", "5%–20% (tiered: 5% to $500k, 10% to $1.5M)", 0.95, 25, True,
        [
            "Insurance unavailable at/above a $1.5M price (then 20%+ down).",
            "30-yr amortization only for first-time buyers or new builds.",
            "Qualify at the stress test: max(contract+2%, 5.25%).",
        ],
    ),
    Segment(
        "residential_purchase_conventional", "residential", "Residential purchase — conventional",
        "Purchase with 20%+ down; no default insurance required.",
        "gds_tds", "20%+", 0.80, 30, False,
        ["Up to 30-yr amortization.", "Qualify at the stress test (OSFI B-20)."],
    ),
    Segment(
        "residential_refinance", "residential", "Refinance",
        "Access equity or consolidate debt on an existing property.",
        "gds_tds", "n/a (max 80% LTV)", 0.80, 30, False,
        ["Always uninsured; capped at 80% LTV.", "Stress test applies."],
    ),
    Segment(
        "residential_renewal_switch", "residential", "Renewal / switch",
        "Move an existing mortgage to a new lender at renewal (no new money).",
        "gds_tds", "n/a", 0.80, None, False,
        ["Straight switches to a new federal lender are exempt from the prescribed stress test (since Nov 2024)."],
    ),
    Segment(
        "residential_heloc", "residential", "HELOC / readvanceable",
        "Home equity line of credit, standalone or combined with a mortgage.",
        "equity", "n/a", 0.80, None, False,
        ["Standalone HELOC capped at 65% LTV; readvanceable combined at 80%.", "Qualified at the stress test."],
    ),
    Segment(
        "residential_reverse", "residential", "Reverse mortgage",
        "Equity release for homeowners 55+, no regular payments.",
        "equity", "n/a", 0.59, None, False,
        ["All on-title owners must be 55+.", "Borrow up to ~55% of value (up to ~59% on some products).", "No income/stress-test qualification."],
    ),
    Segment(
        "residential_rental", "residential", "Rental / investment (1–4 units)",
        "Non-owner-occupied residential investment property.",
        "rental", "20%+ (often 20–25%)", 0.80, 30, False,
        ["Rental income counted by offset or add-back (lender-specific).", "5+ units is commercial."],
    ),
    Segment(
        "residential_second_home", "residential", "Second home / vacation",
        "Owner-occupied second property (not a rental).",
        "gds_tds", "5%–20%", 0.95, 25, True,
        ["Type A (year-round) can be insurable with low down; seasonal needs more down."],
    ),
    Segment(
        "residential_new_to_canada", "residential", "New to Canada",
        "Newcomer programs using alternative credit history.",
        "gds_tds", "5%+ (program-dependent)", 0.95, 25, True,
        ["Insurer newcomer programs allow limited/no Canadian credit.", "PR vs work-permit treated differently."],
    ),
    Segment(
        "residential_self_employed", "residential", "Self-employed / stated income",
        "Business-for-self borrowers; income from NOAs, statements or financials.",
        "gds_tds", "5%–20% (A) / 20%+ (B)", 0.95, 25, True,
        ["Insurer self-employed programs or B-lender bank-statement underwriting."],
    ),
    Segment(
        "residential_construction", "residential", "Construction / draw",
        "Funds advanced in stages tied to build completion.",
        "equity", "20%+ (typical)", 0.80, 30, False,
        ["Progress draws with inspections; interest-only during build.", "Converts to a standard mortgage on completion."],
    ),
    Segment(
        "residential_private", "residential", "Private / alternative (B / MIC)",
        "Flexible underwriting for credit/income challenges or unusual properties.",
        "equity", "20%+", 0.80, 30, False,
        ["Higher rate + lender/broker fees.", "Short terms (1–2yr), often an exit to an A-lender."],
    ),
    # --- Commercial ---
    Segment(
        "commercial_multi_residential", "commercial", "Multi-residential (5+ units)",
        "Apartment / multi-family buildings of five or more units.",
        "dscr", "25–35%", 0.75, 25, True,
        ["Lowest-risk commercial class.", "CMHC-insured up to 85% LTV (95% under MLI Select).", "Min DSCR ~1.20 conventional, 1.10 insured."],
    ),
    Segment(
        "commercial_mli_select", "commercial", "CMHC MLI Select",
        "Points-based multi-unit program (affordability / energy / accessibility).",
        "dscr", "as low as 5–15%", 0.95, 45, True,
        ["Min 50 points; tiers at 50/70/100 unlock better terms.", "Up to 85–95% LTV and 40–45yr amortization.", "Risk-based pricing since Jul 2025."],
    ),
    Segment(
        "commercial_mixed_use", "commercial", "Mixed-use",
        "Combined residential + commercial (e.g. retail below, apartments above).",
        "dscr", "25–35%", 0.75, 25, False,
        ["Underwriting weights the residential vs commercial income split."],
    ),
    Segment(
        "commercial_office", "commercial", "Office",
        "Office buildings / commercial condo units.",
        "dscr", "30–45%", 0.70, 25, False,
        ["Higher perceived risk; LTV ~55–70%."],
    ),
    Segment(
        "commercial_retail", "commercial", "Retail",
        "Retail plazas and storefront commercial.",
        "dscr", "25–40%", 0.75, 25, False,
        ["LTV ~60–75%; tenant covenant matters."],
    ),
    Segment(
        "commercial_industrial", "commercial", "Industrial",
        "Warehouse / industrial / logistics.",
        "dscr", "25–35%", 0.75, 25, False,
        ["Currently favoured asset class; LTV ~65–75%."],
    ),
    # --- Agricultural / land / bridge ---
    Segment(
        "agricultural_farm", "agricultural", "Agricultural / farm",
        "Farmland, operations, quota and succession (FCC and bank ag divisions).",
        "cashflow", "25%+ (varies)", 0.75, 25, False,
        ["Underwritten on farm cash flow and assets, not consumer ratios.", "Farm Credit Canada is the dominant lender."],
    ),
    Segment(
        "land_lot", "land", "Land / lot (raw or serviced)",
        "Vacant land purchase; serviced lots are easier to finance than raw land.",
        "equity", "35–50%", 0.65, None, False,
        ["Higher down, shorter terms, higher rates.", "Frequently private/B-lender territory."],
    ),
    Segment(
        "land_development", "land", "Development / construction (commercial)",
        "Project financing for ground-up development.",
        "equity", "project-specific", 0.75, None, False,
        ["Draw-based; pre-leasing/pre-sales and sponsor strength are key.", "CMHC construction insurance for purpose-built rental."],
    ),
    Segment(
        "bridge_financing", "bridge", "Bridge financing",
        "Short-term financing covering a buy-before-sell closing gap.",
        "equity", "n/a (equity-based)", 0.80, None, False,
        ["Days to ~12 months; secured against existing equity.", "Interest + admin fee; common A-lender add-on and private staple."],
    ),
]

_BY_CODE = {s.code: s for s in _SEGMENTS}


def all_segments() -> list[dict]:
    """The full catalog as plain dicts (for the API / pickers)."""
    return [asdict(s) for s in _SEGMENTS]


def get(code: str | None) -> Segment | None:
    return _BY_CODE.get(code) if code else None


def is_valid(code: str | None) -> bool:
    return code is None or code in _BY_CODE


def label(code: str | None) -> str | None:
    seg = get(code)
    return seg.label if seg else None
