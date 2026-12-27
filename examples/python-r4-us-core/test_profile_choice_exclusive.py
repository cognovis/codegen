"""A choice element (``value[x]``) carries at most one of its typed variants.

Mirrors examples/typescript-r4-us-core/profile-choice-exclusive.test.ts.
"""

from typing import Any

from fhir_types.hl7_fhir_r4_core.base import CodeableConcept, Coding, HumanName, Identifier, Period, Quantity, Reference
from fhir_types.hl7_fhir_r4_core.observation import Observation
from fhir_types.hl7_fhir_r4_core.patient import Patient
from fhir_types.hl7_fhir_r4_core.profiles.observation_observation_bodyweight import ObservationBodyweightProfile
from fhir_types.hl7_fhir_us_core.profiles.observation_uscore_blood_pressure_profile import UscoreBloodPressureProfile
from fhir_types.hl7_fhir_us_core.profiles.patient_uscore_patient_profile import UscorePatientProfile
from fhir_types.profile_helpers import validate_element_choice_exclusive


def bodyweight_errors(**fields: Any) -> list[str]:
    observation = Observation(
        status="final",
        category=[
            CodeableConcept(
                coding=[Coding(code="vital-signs", system="http://terminology.hl7.org/CodeSystem/observation-category")]
            )
        ],
        code=CodeableConcept(coding=[Coding(code="29463-7", system="http://loinc.org")]),
        subject=Reference(reference="Patient/pt-1"),
        **fields,
    )
    return ObservationBodyweightProfile.apply(observation).validate()["errors"]


def patient_errors(**fields: Any) -> list[str]:
    patient = Patient(
        identifier=[Identifier(system="http://hospital.example.org/mrn", value="MRN-1")],
        name=[HumanName(family="Doe")],
        **fields,
    )
    return UscorePatientProfile.apply(patient).validate()["errors"]


def test_required_choice() -> None:
    assert bodyweight_errors(effectiveDateTime="2024-06-15") == []
    assert bodyweight_errors(effectiveDateTime="2024-06-15", effectivePeriod=Period(start="2024-06-15")) == [
        "ObservationBodyweightProfile: only one of effectiveDateTime, effectivePeriod may be present"
    ]
    assert bodyweight_errors() == [
        "ObservationBodyweightProfile: at least one of effectiveDateTime, effectivePeriod is required"
    ]


def test_excluded_variant_keeps_its_own_error() -> None:
    excluded = "ObservationBodyweightProfile: field 'valueString' must not be present"
    assert bodyweight_errors(effectiveDateTime="2024-06-15", valueString="75 kg") == [excluded]
    assert bodyweight_errors(
        effectiveDateTime="2024-06-15", valueString="75 kg", valueQuantity=Quantity(value=75)
    ) == [
        excluded,
        "ObservationBodyweightProfile: only one of valueQuantity, valueString may be present",
    ]


def test_optional_choice_the_profile_does_not_mention() -> None:
    assert patient_errors() == []
    assert patient_errors(deceasedBoolean=False, deceasedDateTime="2024-06-15") == [
        "UscorePatientProfile: only one of deceasedBoolean, deceasedDateTime may be present"
    ]


def test_primitive_sibling_belongs_to_its_variant() -> None:
    sibling = {"extension": [{"url": "http://example.test/precision", "valueCode": "day"}]}
    assert patient_errors(deceasedDateTime="2024-06-15", _deceasedDateTime=sibling) == []


def test_each_element_of_a_sliced_field_carries_one_variant() -> None:
    bp = UscoreBloodPressureProfile.create(status="final", subject=Reference(reference="Patient/pt-1"))
    bp.set_effective_date_time("2024-06-15")
    bp.set_systolic({"value": 120, "unit": "mmHg"})
    bp.set_diastolic({"value": 80, "unit": "mmHg"})
    components: list[Any] = bp.to_resource().component or []
    # Variants in separate components are independent.
    components.append({"code": {"text": "Cuff"}, "valueString": "large"})
    assert bp.validate()["errors"] == []

    components[2]["valueBoolean"] = False
    assert bp.validate()["errors"] == [
        "UscoreBloodPressureProfile.component[2]: only one of valueString, valueBoolean may be present"
    ]


def test_elements_of_fields_the_profile_does_not_slice() -> None:
    clothing = {"code": {"text": "Clothing"}, "valueString": "light"}
    assert bodyweight_errors(effectiveDateTime="2024-06-15", component=[clothing]) == []
    assert bodyweight_errors(effectiveDateTime="2024-06-15", component=[{**clothing, "valueBoolean": False}]) == [
        "ObservationBodyweightProfile.component[0]: only one of valueString, valueBoolean may be present"
    ]

    note = {"url": "http://example.test/note", "valueString": "a", "valueCode": "b"}
    assert patient_errors(extension=[note]) == [
        "UscorePatientProfile.extension[0]: only one of valueCode, valueString may be present"
    ]


def test_a_field_that_holds_a_single_element() -> None:
    def errors(substitution: dict[str, Any]) -> list[str]:
        choices = ["allowedBoolean", "allowedCodeableConcept"]
        return validate_element_choice_exclusive({"substitution": substitution}, "Profile", "substitution", choices)

    assert errors({"allowedBoolean": False}) == []
    assert errors({"allowedBoolean": False, "allowedCodeableConcept": {}}) == [
        "Profile.substitution: only one of allowedBoolean, allowedCodeableConcept may be present"
    ]
