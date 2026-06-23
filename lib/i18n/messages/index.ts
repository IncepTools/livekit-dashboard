// Aggregates every module's message file into the per-locale dictionaries the
// I18nProvider consumes. Each module owns its own file under ./messages so the
// modules can be edited independently without touching a shared dictionary.

import * as core from "./core"
import * as calls from "./calls"
import * as customers from "./customers"
import * as dashboard from "./dashboard"
import * as dialer from "./dialer"
import * as join from "./join"
import * as logs from "./logs"
import * as monitoring from "./monitoring"
import * as rooms from "./rooms"
import * as settings from "./settings"
import * as tokens from "./tokens"
import * as trunks from "./trunks"
import * as users from "./users"

type Dict = Record<string, string>

const modules = [
  core,
  calls,
  customers,
  dashboard,
  dialer,
  join,
  logs,
  monitoring,
  rooms,
  settings,
  tokens,
  trunks,
  users,
]

export const en: Dict = Object.assign({}, ...modules.map((m) => m.en))
export const hi: Dict = Object.assign({}, ...modules.map((m) => m.hi))
