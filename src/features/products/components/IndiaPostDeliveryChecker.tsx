
"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
    AlertCircle,
    CheckCircle2,
    Loader2,
    MapPin,
    PackageCheck,
    Truck,
} from "lucide-react";

import {
    useLazyGetIndiaPostPincodeQuery,
    useLazyGetIndiaPostBusinessParcelTariffQuery,
} from "@/lib/redux/api/indiaPostApi";

// Company delivery policy: Pan India, except Telangana.
// Laravel must enforce the same policy at checkout.

type ProductData = Record<string, unknown> | null | undefined;

type ShippingSpec = {
    weightGrams: number;
    lengthCm: number;
    widthCm: number;
    heightCm: number;
};

type Props = {
    product?: ProductData;
    variant?: ProductData;
};

type VerifiedLocation = {
    pin: string;
    locality: string;
    district: string;
    state: string;
    blocked: boolean;
};

type RawPostOffice = Record<string, unknown>;

function asObject(value: unknown): Record<string, unknown> | null {
    return value !== null &&
        typeof value === "object" &&
        !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

function toText(value: unknown): string {
    return typeof value === "string" || typeof value === "number"
        ? String(value).trim()
        : "";
}

/**
 * Makes field matching case-insensitive and supports:
 * Name, name, office_name, OfficeName, etc.
 */
function normalizeKey(value: string): string {
    return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function getField(
    source: unknown,
    aliases: string[]
): unknown {
    const obj = asObject(source);

    if (!obj) return undefined;

    const normalizedAliases = new Set(
        aliases.map(normalizeKey)
    );

    for (const [key, value] of Object.entries(obj)) {
        if (
            normalizedAliases.has(normalizeKey(key)) &&
            value !== undefined &&
            value !== null
        ) {
            return value;
        }
    }

    return undefined;
}

const OFFICE_COLLECTION_KEYS = [
    "PostOffice",
    "post_offices",
    "postOffices",
    "offices",
    "postal_offices",
];

const RESPONSE_WRAPPER_KEYS = [
    "data",
    "result",
    "response",
    "body",
    "payload",
    "results",
    "records",
    "items",
];

/**
 * Recognizes the original India Post office structure:
 * {
 *   Name: "Modi Nagar",
 *   District: "Ghaziabad",
 *   State: "Uttar Pradesh"
 * }
 */
function isOfficeRecord(obj: Record<string, unknown>): boolean {
    const name = toText(
        getField(obj, ["Name", "office_name", "name"])
    );

    const state = toText(
        getField(obj, ["State", "state_name", "state"])
    );

    return Boolean(name && state);
}

/**
 * Handles all these response formats:
 *
 * 1. Root array:
 *    [{ Message, Status, PostOffice: [...] }]
 *
 * 2. Laravel wrapper:
 *    { success: true, data: [{ Message, Status, PostOffice: [...] }] }
 *
 * 3. Nested Node response:
 *    { success: true, data: { data: [...] } }
 *
 * 4. Direct office array:
 *    [{ Name, District, State, ... }]
 */
function readOffices(
    payload: unknown,
    depth = 0
): RawPostOffice[] {
    if (depth > 8) return [];

    if (Array.isArray(payload)) {
        return payload.flatMap((item) => {
            const obj = asObject(item);

            if (!obj) return [];

            // India Post original response: PostOffice array
            const postOffice = getField(
                obj,
                OFFICE_COLLECTION_KEYS
            );

            if (postOffice !== undefined && postOffice !== null) {
                return readOffices(postOffice, depth + 1);
            }

            // Already a normalized individual office
            if (isOfficeRecord(obj)) {
                return [obj];
            }

            // Handle additional wrappers inside arrays
            const nested = getField(
                obj,
                RESPONSE_WRAPPER_KEYS
            );

            if (nested !== undefined && nested !== null) {
                return readOffices(nested, depth + 1);
            }

            return [];
        });
    }

    const obj = asObject(payload);

    if (!obj) return [];

    // Check for PostOffice before checking generic data wrappers.
    const postOffice = getField(
        obj,
        OFFICE_COLLECTION_KEYS
    );

    if (postOffice !== undefined && postOffice !== null) {
        return readOffices(postOffice, depth + 1);
    }

    if (isOfficeRecord(obj)) {
        return [obj];
    }

    // Laravel / Node nested response wrappers
    for (const key of RESPONSE_WRAPPER_KEYS) {
        const nested = getField(obj, [key]);

        if (nested === undefined || nested === null) {
            continue;
        }

        const offices = readOffices(nested, depth + 1);

        if (offices.length) {
            return offices;
        }
    }

    return [];
}

function isTelangana(state: string): boolean {
    const normalized = state
        .toLowerCase()
        .replace(/[^a-z]/g, "");

    return (
        normalized === "telangana" ||
        normalized === "telengana" ||
        normalized === "telingana"
    );
}

/**
 * Extracts the location using both:
 * - Original India Post field names
 * - Existing Laravel / Node normalized field names
 */
function getVerifiedLocation(
    offices: RawPostOffice[],
    pin: string
): VerifiedLocation | null {
    if (!offices.length) return null;

    const hasTelangana = offices.some((office) =>
        isTelangana(
            toText(
                getField(office, [
                    "State",
                    "state_name",
                    "state",
                ])
            )
        )
    );

    // Prefer a Sub Post Office / Head Post Office.
    // Example API: BranchType = "Sub Post Office"
    const primary =
        offices.find((office) => {
            const code = toText(
                getField(office, [
                    "office_type_code",
                    "officeTypeCode",
                ])
            ).toUpperCase();

            const type = toText(
                getField(office, [
                    "BranchType",
                    "branch_type",
                    "office_type",
                    "officeType",
                ])
            ).toLowerCase();

            return (
                code === "SPO" ||
                code === "HPO" ||
                type.includes("sub post office") ||
                type.includes("head post office")
            );
        }) ??
        offices.find((office) =>
            toText(
                getField(office, [
                    "State",
                    "state_name",
                    "state",
                ])
            )
        );

    if (!primary) return null;

    const state = toText(
        getField(primary, [
            "State",
            "state_name",
            "state",
        ])
    );

    if (!state) return null;

    const officeName = toText(
        getField(primary, [
            "Name",
            "office_name",
            "name",
        ])
    ).replace(/\s+(BO|SO|HO)$/i, "");

    const locality =
        officeName ||
        toText(
            getField(primary, [
                "Block",
                "BlockName",
                "taluk_name",
                "Taluk",
                "city_name",
                "city",
            ])
        );

    const district = toText(
        getField(primary, [
            "District",
            "district_name",
            "district",
            "city_name",
        ])
    );

    return {
        pin,
        locality,
        district,
        state,
        blocked: hasTelangana || isTelangana(state),
    };
}

function getNumber(
    source: ProductData,
    keys: string[]
): number | null {
    const obj = asObject(source);

    if (!obj) return null;

    for (const key of keys) {
        const raw = obj[key];

        if (
            raw === undefined ||
            raw === null ||
            raw === ""
        ) {
            continue;
        }

        const value = Number(raw);

        if (Number.isFinite(value) && value > 0) {
            return value;
        }
    }

    return null;
}

/**
 * Never guess the unit of a generic weight or dimensions field.
 */
function readShippingSpec(
    product: ProductData,
    variant: ProductData
): ShippingSpec | null {
    for (const source of [variant, product]) {
        const weightGrams = getNumber(source, [
            "shipping_weight_grams",
            "weight_grams",
        ]);

        const lengthCm = getNumber(source, [
            "shipping_length_cm",
            "length_cm",
        ]);

        const widthCm = getNumber(source, [
            "shipping_width_cm",
            "width_cm",
        ]);

        const heightCm = getNumber(source, [
            "shipping_height_cm",
            "height_cm",
        ]);

        if (
            weightGrams !== null &&
            Number.isInteger(weightGrams) &&
            lengthCm !== null &&
            widthCm !== null &&
            heightCm !== null
        ) {
            return {
                weightGrams,
                lengthCm,
                widthCm,
                heightCm,
            };
        }
    }

    return null;
}

function buildLocationLabel(
    location: VerifiedLocation
): string {
    const entries = [
        location.locality,
        location.district,
        location.state,
    ];

    const distinct = entries.filter(
        (entry, index) =>
            Boolean(entry) &&
            entries.findIndex(
                (candidate) =>
                    candidate.toLowerCase() ===
                    entry.toLowerCase()
            ) === index
    );

    return `${distinct.join(", ")} – ${location.pin}`;
}

export default function IndiaPostDeliveryChecker({
    product,
    variant,
}: Props) {
    const [pincode, setPincode] = useState("");
    const [location, setLocation] =
        useState<VerifiedLocation | null>(null);

    const [error, setError] = useState("");
    const [quote, setQuote] = useState<number | null>(null);
    const [quoteNote, setQuoteNote] = useState("");

    const latestRequest = useRef(0);

    const [
        lookupPincode,
        { isFetching: isChecking },
    ] = useLazyGetIndiaPostPincodeQuery();

    const [
        getTariff,
        { isFetching: isQuoting },
    ] = useLazyGetIndiaPostBusinessParcelTariffQuery();

    const shippingSpec = useMemo(
        () => readShippingSpec(product, variant),
        [product, variant]
    );

    const productId = product?.id;
    const variantId = variant?.id;

    useEffect(() => {
        latestRequest.current += 1;

        setLocation(null);
        setQuote(null);
        setQuoteNote("");
        setError("");
    }, [productId, variantId]);

    const updatePincode = (value: string) => {
        latestRequest.current += 1;

        setPincode(
            value.replace(/\D/g, "").slice(0, 6)
        );

        setLocation(null);
        setQuote(null);
        setQuoteNote("");
        setError("");
    };

    const handleCheck = async (
        event: FormEvent<HTMLFormElement>
    ) => {
        event.preventDefault();

        const requestId = ++latestRequest.current;
        const pin = pincode.trim();

        setLocation(null);
        setQuote(null);
        setQuoteNote("");
        setError("");

        if (!/^\d{6}$/.test(pin)) {
            setError(
                "Please enter a valid 6-digit PIN code."
            );
            return;
        }

        try {
            // Get the complete response directly.
            const response = await lookupPincode(pin).unwrap();

            if (requestId !== latestRequest.current) {
                return;
            }

            /**
             * IMPORTANT:
             * Do not check response.success here.
             *
             * India Post original API returns:
             * [
             *   {
             *     Message: "...",
             *     Status: "Success",
             *     PostOffice: [...]
             *   }
             * ]
             *
             * Parse the actual offices instead.
             */
            const offices = readOffices(response);

            if (!offices.length) {
                console.error(
                    "India Post PIN response could not be parsed:",
                    response
                );

                setError(
                    "We couldn't verify this PIN code. Please check and try again."
                );
                return;
            }

            const match = getVerifiedLocation(
                offices,
                pin
            );

            if (!match) {
                console.error(
                    "India Post location details missing:",
                    offices
                );

                setError(
                    "We couldn't find the location details for this PIN code. Please try again."
                );
                return;
            }

            setLocation(match);

            // Do not request a tariff for excluded states.
            if (match.blocked) return;

            // Tariff is optional if product shipping details are unavailable.
            if (!shippingSpec) return;

            try {
                const tariff = await getTariff({
                    destinationPincode: pin,
                    weightGrams: shippingSpec.weightGrams,
                    lengthCm: shippingSpec.lengthCm,
                    widthCm: shippingSpec.widthCm,
                    heightCm: shippingSpec.heightCm,
                }).unwrap();

                if (requestId !== latestRequest.current) {
                    return;
                }

                const amount = Number(
                    tariff?.data?.final_amount
                );

                if (
                    tariff?.success &&
                    tariff?.data?.success !== false &&
                    Number.isFinite(amount) &&
                    amount >= 0
                ) {
                    setQuote(amount);
                } else {
                    setQuoteNote(
                        "Shipping charges will be confirmed at checkout."
                    );
                }
            } catch (tariffError) {
                console.error(
                    "India Post tariff lookup failed:",
                    tariffError
                );

                if (requestId === latestRequest.current) {
                    setQuoteNote(
                        "Shipping charges will be confirmed at checkout."
                    );
                }
            }
        } catch (apiError) {
            console.error(
                "India Post PIN lookup failed:",
                apiError
            );

            if (requestId === latestRequest.current) {
                setError(
                    "Unable to check this PIN code right now. Please try again."
                );
            }
        }
    };

    return (
        <section
            className="mt-4 overflow-hidden rounded-[9px] border border-[#E5E7EB] bg-white"
            aria-label="Check delivery availability"
        >
            {/* Header */}
            <div className="flex items-center gap-2.5 border-b border-[#F0F0F0] bg-[#FAFAFA] px-3.5 py-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EDF7F0] text-[#188447]">
                    <Truck
                        className="h-4 w-4"
                        aria-hidden="true"
                    />
                </span>

                <div className="min-w-0">
                    <p className="text-[12px] font-semibold text-[#191919]">
                        Check Delivery Availability
                    </p>

                    <p className="text-[10px] text-[#767676]">
                        Delivering across India, except Telangana
                    </p>
                </div>
            </div>

            <div className="p-3.5">
                {/* PIN Form */}
                <form
                    onSubmit={handleCheck}
                    className="flex items-stretch gap-2"
                >
                    <div className="relative min-w-0 flex-1">
                        <MapPin
                            aria-hidden="true"
                            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#888]"
                        />

                        <input
                            aria-label="Delivery PIN code"
                            autoComplete="postal-code"
                            inputMode="numeric"
                            pattern="[0-9]{6}"
                            maxLength={6}
                            value={pincode}
                            onChange={(event) =>
                                updatePincode(event.target.value)
                            }
                            placeholder="Enter your 6-digit PIN code"
                            className="h-[42px] w-full rounded-md border border-[#D8DDE3] bg-white pl-9 pr-2 text-[12px] text-[#222] outline-none transition focus:border-[#188447] focus:ring-2 focus:ring-[#188447]/10"
                        />
                    </div>

                    <button
                        type="submit"
                        disabled={isChecking || isQuoting}
                        className="inline-flex h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-md bg-[#171717] px-4 text-[11px] font-semibold text-white transition hover:bg-[#333] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        {isChecking ? (
                            <>
                                <Loader2 className="h-4 w-4 animate-spin" />
                                Checking
                            </>
                        ) : isQuoting ? (
                            <>
                                <Loader2 className="h-4 w-4 animate-spin" />
                                Checking
                            </>
                        ) : (
                            "Check"
                        )}
                    </button>
                </form>

                {/* Results */}
                <div
                    className="mt-2.5"
                    aria-live="polite"
                >
                    {error && (
                        <div
                            role="alert"
                            className="flex items-start gap-2 rounded-md border border-[#FED7AA] bg-[#FFF7ED] px-3 py-2.5 text-[11px] leading-5 text-[#9A3412]"
                        >
                            <AlertCircle
                                className="mt-0.5 h-4 w-4 shrink-0"
                                aria-hidden="true"
                            />

                            <p>{error}</p>
                        </div>
                    )}

                    {/* Telangana Blocked */}
                    {location?.blocked && (
                        <div
                            role="status"
                            className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2.5"
                        >
                            <p className="flex items-center gap-2 text-[11px] font-semibold text-[#B91C1C]">
                                <AlertCircle
                                    className="h-4 w-4 shrink-0"
                                    aria-hidden="true"
                                />

                                Sorry, we don&apos;t deliver to Telangana yet.
                            </p>

                            <p className="mt-1.5 text-[10px] leading-5 text-[#7F1D1D]">
                                {buildLocationLabel(location)}
                            </p>

                            <p className="mt-1 text-[10px] text-[#7F1D1D]">
                                Please enter a PIN code from another state.
                            </p>
                        </div>
                    )}

                    {/* Available Location */}
                    {location && !location.blocked && (
                        <div
                            role="status"
                            className="rounded-md border border-[#D5EBDD] bg-[#F6FBF7] px-3 py-2.5"
                        >
                            <p className="flex items-center gap-2 text-[11px] font-semibold text-[#166534]">
                                <CheckCircle2
                                    className="h-4 w-4 shrink-0"
                                    aria-hidden="true"
                                />

                                Delivery available for this location
                            </p>

                            <p className="mt-1.5 flex items-start gap-1.5 text-[11px] font-medium leading-5 text-[#334155]">
                                <MapPin
                                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#6B7280]"
                                    aria-hidden="true"
                                />

                                {buildLocationLabel(location)}
                            </p>

                            <p className="mt-1.5 text-[10px] leading-4 text-[#64748B]">
                                Shipping charges and delivery timelines are confirmed at checkout.
                            </p>
                        </div>
                    )}

                    {/* Indicative Shipping Tariff */}
                    {location &&
                        !location.blocked &&
                        (isQuoting ||
                            quote !== null ||
                            Boolean(quoteNote)) && (
                            <div className="mt-2 flex items-start gap-2 rounded-md border border-[#EAEAEA] px-3 py-2.5">
                                <PackageCheck
                                    className="mt-0.5 h-4 w-4 shrink-0 text-[#188447]"
                                    aria-hidden="true"
                                />

                                <div>
                                    {isQuoting ? (
                                        <p className="text-[11px] text-[#555]">
                                            Checking indicative shipping charges...
                                        </p>
                                    ) : quote !== null ? (
                                        <>
                                            <p className="text-[11px] font-semibold text-[#222]">
                                                Estimated shipping: ₹
                                                {quote.toLocaleString(
                                                    "en-IN",
                                                    {
                                                        maximumFractionDigits: 2,
                                                    }
                                                )}
                                            </p>

                                            <p className="mt-1 text-[10px] text-[#777]">
                                                Indicative only. Checkout confirms the final charge.
                                            </p>
                                        </>
                                    ) : (
                                        <p className="text-[10px] text-[#777]">
                                            {quoteNote}
                                        </p>
                                    )}
                                </div>
                            </div>
                        )}
                </div>
            </div>
        </section>
    );
}
