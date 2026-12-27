/**
 * A choice element (`value[x]`) carries at most one of its typed variants.
 */

import { describe, expect, test } from "bun:test";
import type { Observation } from "./fhir-types/hl7-fhir-r4-core/Observation";
import type { Patient } from "./fhir-types/hl7-fhir-r4-core/Patient";
import { observation_bodyweightProfile as bodyweightProfile } from "./fhir-types/hl7-fhir-r4-core/profiles/Observation_observation_bodyweight";
import { USCoreBloodPressureProfile, USCorePatientProfile } from "./fhir-types/hl7-fhir-us-core/profiles";
import { validateElementChoiceExclusive } from "./fhir-types/profile-helpers";

const bodyweightErrors = (fields: Partial<Observation>) =>
    bodyweightProfile
        .apply({
            resourceType: "Observation",
            status: "final",
            code: { coding: [{ code: "29463-7", system: "http://loinc.org" }] },
            subject: { reference: "Patient/pt-1" },
            ...fields,
        })
        .validate().errors;

const patientErrors = (fields: Partial<Patient>) =>
    USCorePatientProfile.apply({
        resourceType: "Patient",
        identifier: [{ system: "http://hospital.example.org/mrn", value: "MRN-1" }],
        name: [{ family: "Doe" }],
        ...fields,
    }).validate().errors;

describe("choice element exclusivity", () => {
    test("required choice: one variant passes, two are rejected, none reads as before", () => {
        const effectivePeriod = { start: "2024-06-15" };
        expect(bodyweightErrors({ effectiveDateTime: "2024-06-15" })).toEqual([]);
        expect(bodyweightErrors({ effectiveDateTime: "2024-06-15", effectivePeriod })).toEqual([
            "observation-bodyweight: only one of effectiveDateTime, effectivePeriod may be present",
        ]);
        expect(bodyweightErrors({})).toEqual([
            "observation-bodyweight: at least one of effectiveDateTime, effectivePeriod is required",
        ]);
    });

    test("narrowed choice: an excluded variant keeps its own error", () => {
        const effectiveDateTime = "2024-06-15";
        expect(bodyweightErrors({ effectiveDateTime, valueString: "75 kg" })).toEqual([
            "observation-bodyweight: field 'valueString' must not be present",
        ]);
        expect(bodyweightErrors({ effectiveDateTime, valueString: "75 kg", valueQuantity: { value: 75 } })).toEqual([
            "observation-bodyweight: field 'valueString' must not be present",
            "observation-bodyweight: only one of valueQuantity, valueString may be present",
        ]);
    });

    test("optional choice the profile does not mention", () => {
        expect(patientErrors({})).toEqual([]);
        expect(patientErrors({ deceasedBoolean: false, deceasedDateTime: "2024-06-15" })).toEqual([
            "USCorePatientProfile: only one of deceasedBoolean, deceasedDateTime may be present",
        ]);
    });

    test("a primitive sibling belongs to its variant", () => {
        const extension = [{ url: "http://example.test/precision", valueCode: "day" }];
        expect(patientErrors({ deceasedDateTime: "2024-06-15", _deceasedDateTime: { extension } })).toEqual([]);
    });

    test("null counts as present, as it does for a required choice", () => {
        const nulled = { effectiveDateTime: null, effectivePeriod: {} } as unknown as Partial<Observation>;
        expect(bodyweightErrors(nulled)).toEqual([
            "observation-bodyweight: only one of effectiveDateTime, effectivePeriod may be present",
        ]);
    });

    test("each element of a sliced field carries one variant", () => {
        const bp = USCoreBloodPressureProfile.create({ status: "final", subject: { reference: "Patient/pt-1" } })
            .setEffectiveDateTime("2024-06-15")
            .setSystolic({ value: 120, unit: "mmHg" })
            .setDiastolic({ value: 80, unit: "mmHg" });
        const components = bp.toResource().component ?? [];
        // Variants in separate components are independent.
        components.push({ code: { text: "Cuff" }, valueString: "large" });
        expect(bp.validate().errors).toEqual([]);

        Object.assign(components[1] ?? {}, { valueString: "80 mmHg" });
        Object.assign(components[2] ?? {}, { valueBoolean: false });
        expect(bp.validate().errors).toEqual([
            "USCoreBloodPressureProfile.component[1]: only one of valueQuantity, valueString may be present",
            "USCoreBloodPressureProfile.component[2]: only one of valueString, valueBoolean may be present",
        ]);
    });

    test("elements of fields the profile does not slice", () => {
        const effectiveDateTime = "2024-06-15";
        const clothing = { code: { text: "Clothing" }, valueString: "light" };
        expect(bodyweightErrors({ effectiveDateTime, component: [clothing] })).toEqual([]);
        expect(bodyweightErrors({ effectiveDateTime, component: [{ ...clothing, valueBoolean: false }] })).toEqual([
            "observation-bodyweight.component[0]: only one of valueString, valueBoolean may be present",
        ]);

        const url = "http://example.test/note";
        expect(patientErrors({ extension: [{ url, valueString: "a", valueCode: "b" }] })).toEqual([
            "USCorePatientProfile.extension[0]: only one of valueCode, valueString may be present",
        ]);
    });

    test("a field that holds a single element", () => {
        const choices = ["allowedBoolean", "allowedCodeableConcept"];
        const errors = (substitution: object) =>
            validateElementChoiceExclusive({ substitution }, "Profile", "substitution", choices);
        expect(errors({ allowedBoolean: false })).toEqual([]);
        expect(errors({ allowedBoolean: false, allowedCodeableConcept: {} })).toEqual([
            "Profile.substitution: only one of allowedBoolean, allowedCodeableConcept may be present",
        ]);
    });
});
