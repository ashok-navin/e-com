"use client";

import { ADDRESS_LIMITS, AddressField, AddressFieldErrors, INDIAN_STATES } from "@/lib/indian-address";
import { useT, useTM } from "@/lib/i18n/client";

/** The editable parts of a structured Indian delivery address (all strings, "" when empty). */
export interface AddressFormValue {
  line1: string;
  landmark: string;
  city: string;
  state: string;
  pincode: string;
}

export const EMPTY_ADDRESS: AddressFormValue = { line1: "", landmark: "", city: "", state: "", pincode: "" };

interface Props {
  /** Prefix for element ids, e.g. "ck" -> #ck-line1, #ck-landmark, #ck-city, #ck-state, #ck-pincode */
  idPrefix: string;
  value: AddressFormValue;
  onChange: (field: AddressField, value: string) => void;
  onBlur?: (field: AddressField) => void;
  /** Only the errors that should be visible right now */
  errors: AddressFieldErrors;
  inputClass: (error?: string) => string;
  labelClass: string;
}

/**
 * House / street, landmark, city, state and PIN code inputs, used by checkout and the saved-address form.
 * Rules live in src/lib/indian-address.ts (the server applies the same ones).
 */
export default function AddressFields({ idPrefix, value, onChange, onBlur, errors, inputClass, labelClass }: Props) {
  const t = useT();
  const tm = useTM();
  const id = (f: AddressField) => `${idPrefix}-${f}`;
  const errId = (f: AddressField) => `${idPrefix}-${f}-err`;
  const aria = (f: AddressField) => ({
    "aria-invalid": Boolean(errors[f]),
    "aria-describedby": errors[f] ? errId(f) : undefined,
  });
  const error = (f: AddressField) =>
    errors[f] ? (
      <p id={errId(f)} className="text-xs text-status-error font-medium mt-1">
        {tm(errors[f] || "")}
      </p>
    ) : null;
  const required = (
    <span className="text-red-400" aria-hidden="true">
      *
    </span>
  );

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor={id("line1")} className={labelClass}>
          {t("addr.line1")} {required}
        </label>
        <input
          id={id("line1")}
          type="text"
          autoComplete="address-line1"
          required
          maxLength={ADDRESS_LIMITS.line1}
          value={value.line1}
          onChange={(e) => onChange("line1", e.target.value)}
          onBlur={() => onBlur?.("line1")}
          {...aria("line1")}
          className={inputClass(errors.line1)}
          placeholder={t("addr.line1Ph")}
        />
        {error("line1")}
      </div>

      <div>
        <label htmlFor={id("landmark")} className={labelClass}>
          {t("addr.landmark")} <span className="text-[#736C66] font-normal">{t("ck.optionalParen")}</span>
        </label>
        <input
          id={id("landmark")}
          type="text"
          autoComplete="address-line2"
          maxLength={ADDRESS_LIMITS.landmark}
          value={value.landmark}
          onChange={(e) => onChange("landmark", e.target.value)}
          onBlur={() => onBlur?.("landmark")}
          {...aria("landmark")}
          className={inputClass(errors.landmark)}
          placeholder={t("addr.landmarkPh")}
        />
        {error("landmark")}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor={id("city")} className={labelClass}>
            {t("addr.city")} {required}
          </label>
          <input
            id={id("city")}
            type="text"
            autoComplete="address-level2"
            required
            maxLength={ADDRESS_LIMITS.city}
            value={value.city}
            onChange={(e) => onChange("city", e.target.value)}
            onBlur={() => onBlur?.("city")}
            {...aria("city")}
            className={inputClass(errors.city)}
            placeholder={t("addr.cityPh")}
          />
          {error("city")}
        </div>
        <div>
          <label htmlFor={id("pincode")} className={labelClass}>
            {t("addr.pin")} {required}
          </label>
          <input
            id={id("pincode")}
            type="text"
            inputMode="numeric"
            autoComplete="postal-code"
            required
            // No maxLength: a pasted "600 001" must not be cut before the spaces are removed below
            pattern="[1-9][0-9]{5}"
            value={value.pincode}
            onChange={(e) => onChange("pincode", e.target.value.replace(/\D/g, "").slice(0, 6))}
            onBlur={() => onBlur?.("pincode")}
            {...aria("pincode")}
            className={inputClass(errors.pincode)}
            placeholder={t("addr.pinPh")}
          />
          {error("pincode")}
        </div>
      </div>

      <div>
        <label htmlFor={id("state")} className={labelClass}>
          {t("addr.state")} {required}
        </label>
        <select
          id={id("state")}
          autoComplete="address-level1"
          required
          value={value.state}
          onChange={(e) => onChange("state", e.target.value)}
          onBlur={() => onBlur?.("state")}
          {...aria("state")}
          className={`${inputClass(errors.state)} bg-white ${value.state ? "" : "text-[#736C66]"}`}
        >
          <option value="">{t("addr.selectState")}</option>
          {INDIAN_STATES.map((s) => (
            <option key={s} value={s} className="text-[#0F2942]">
              {tm(s)}
            </option>
          ))}
        </select>
        {error("state")}
      </div>
    </div>
  );
}
