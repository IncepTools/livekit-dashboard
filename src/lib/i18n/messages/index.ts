import type { Locale } from "../locales"

import bn from "./locales/bn.json"
import en from "./locales/en.json"
import gu from "./locales/gu.json"
import hi from "./locales/hi.json"
import kn from "./locales/kn.json"
import ml from "./locales/ml.json"
import mr from "./locales/mr.json"
import pa from "./locales/pa.json"
import ta from "./locales/ta.json"
import te from "./locales/te.json"

export type MessageTree = {
  [key: string]: string | MessageTree
}

export const dictionaries = {
  en,
  hi,
  bn,
  ta,
  te,
  mr,
  gu,
  kn,
  ml,
  pa,
} satisfies Record<Locale, MessageTree>
