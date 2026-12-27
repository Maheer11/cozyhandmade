// Contact and address rules shared by the checkout (app/checkout/page.tsx)
// and the custom order delivery step. Moved here unchanged from the checkout
// page so both apply the same validation.

export type ShipInfo = {
  firstName: string; lastName: string; email: string; phone: string;
  address: string; city: string; postcode: string; country: string; state: string;
};

export const COUNTRY_OPTIONS = [
  { value: "GB", label: "United Kingdom" },
  { value: "IE", label: "Ireland" },
  { value: "US", label: "United States" },
  { value: "CA", label: "Canada" },
  { value: "AU", label: "Australia" },
  { value: "DE", label: "Germany" },
  { value: "FR", label: "France" },
  { value: "Other", label: "Other" },
];

/* Pure validation — used by both the desktop "Continue" button (inside
   ShippingStep) and the mobile sticky-bar one (in CheckoutPage), so both
   trigger points agree on what counts as a complete, submittable address. */
export type ShipErrors = Partial<Record<keyof ShipInfo, string>>;

export function validateShip(ship: ShipInfo): ShipErrors {
  const errors: ShipErrors = {};

  if (!ship.firstName.trim()) errors.firstName = "First name is required.";
  if (!ship.lastName.trim())  errors.lastName  = "Last name is required.";
  if (!ship.email.trim()) {
    errors.email = "Email address is required.";
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ship.email.trim())) {
    errors.email = "Enter a valid email address.";
  }
  if (!ship.phone.trim()) errors.phone = "Phone number is required.";
  if (!ship.address.trim()) errors.address = "Street address is required.";
  if (!ship.city.trim()) errors.city = "City / town is required.";

  if (!ship.postcode.trim()) errors.postcode = "Postcode / ZIP is required.";
  if (!ship.country) errors.country = "Select your country.";

  return errors;
}
