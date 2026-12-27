// The small print beside every signup form, and what is stored as the
// subscriber's consent. One source, so the two always match. Browser-safe.

export type SignupSource = "intro" | "newsletter";

const DETAILS = "We also save your country, region and device type.";

export const CONSENT_TEXT: Record<SignupSource, string> = {
  intro: `Get new collections and restock news from Cozi. Unsubscribe anytime. ${DETAILS}`,
  newsletter: `By subscribing you agree to receive emails from Cozi Handmade. ${DETAILS}`,
};
