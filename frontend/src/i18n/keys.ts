import type { ParseKeys } from "i18next";

/**
 * Any key of the "common" namespace, checked against the Spanish source
 * (see types.d.ts). Use it to type helpers that hand keys to t(), so a typo
 * fails tsc instead of rendering the raw key on screen.
 */
export type TKey = ParseKeys<"common">;
