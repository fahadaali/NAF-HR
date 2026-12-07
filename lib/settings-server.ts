import "server-only"
import { eq } from "drizzle-orm"

import { getDb, schema } from "@/lib/db"
import { ORG_KEY, parseOrg, type Org } from "@/lib/org"
import { EXPIRY_SETTINGS_KEY, parseExpirySettings, type ExpirySettings } from "@/lib/notify-settings"

async function read(key: string): Promise<string | null> {
  const row = await getDb().query.settings.findFirst({ where: eq(schema.settings.key, key) })
  return row?.value ?? null
}

async function write(key: string, value: unknown) {
  const json = JSON.stringify(value)
  await getDb().insert(schema.settings).values({ key, value: json }).onConflictDoUpdate({ target: schema.settings.key, set: { value: json } })
}

export async function getOrg(): Promise<Org> {
  return parseOrg(await read(ORG_KEY))
}

export async function saveOrgSettings(org: Org) {
  await write(ORG_KEY, org)
}

export async function getExpirySettings(): Promise<ExpirySettings> {
  return parseExpirySettings(await read(EXPIRY_SETTINGS_KEY))
}

export async function saveExpirySettings(settings: ExpirySettings) {
  await write(EXPIRY_SETTINGS_KEY, settings)
}
