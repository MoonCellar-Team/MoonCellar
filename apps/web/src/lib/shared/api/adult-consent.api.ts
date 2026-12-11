export const ADULT_CONSENT_HEADER = "x-adult-consent";

let consentGranted = false;

export const setAdultConsent = (isGranted: boolean) => {
  consentGranted = isGranted;
};

export const isAdultConsentGranted = () => consentGranted;
