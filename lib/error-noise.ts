import type { ErrorEvent } from "@sentry/browser";

const AUTOMATED_USER_AGENT =
  /bot\/|\bbot\b|crawl|spider|slurp|headless|lighthouse|chatgpt|facebookexternalhit|bingpreview/i;

const LOAD_FAILURE =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Loading (CSS )?chunk \S+ failed|ChunkLoadError/i;

const HYDRATION_MISMATCH =
  /Minified React error #(418|423|425)\b|Hydration failed/i;

const TRANSLATED_PAGE = /\btranslated-(ltr|rtl)\b/;

export const EXTENSION_URLS = [
  /^(chrome|moz|safari|safari-web|ms-browser)-extension:\/\//i,
  /^webkit-masked-url:/i,
];

export type PageState = { unloading: boolean; translated: boolean };

export function isAutomatedBrowser({
  userAgent,
  webdriver,
}: {
  userAgent: string;
  webdriver: boolean;
}): boolean {
  return webdriver || AUTOMATED_USER_AGENT.test(userAgent);
}

export function isTranslatedPage({
  className,
}: {
  className: string;
}): boolean {
  return TRANSLATED_PAGE.test(className);
}

function eventText(event: ErrorEvent): string {
  const values = event.exception?.values ?? [];
  return [
    event.message,
    ...values.flatMap((value) => [value.type, value.value]),
  ]
    .filter((part): part is string => typeof part === "string")
    .join("\n");
}

export function isNoise({
  event,
  page,
}: {
  event: ErrorEvent;
  page: PageState;
}): boolean {
  const text = eventText(event);
  return (
    (page.unloading && LOAD_FAILURE.test(text)) ||
    (page.translated && HYDRATION_MISMATCH.test(text))
  );
}
