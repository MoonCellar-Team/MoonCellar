import { AsyncLocalStorage } from "node:async_hooks";

export const ADULT_CONSENT_HEADER = "x-adult-consent";

const storage = new AsyncLocalStorage<boolean>();

export const runWithAdultConsent = <T>(isAllowed: boolean, callback: () => T): T =>
  storage.run(isAllowed, callback);

export const isAdultAllowed = (): boolean => storage.getStore() === true;

export const getAdultConsent = (header: unknown): boolean =>
  header === "1" || header === "true";
