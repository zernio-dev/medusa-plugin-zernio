import { useEffect, useState } from "react"
import { defineRouteConfig } from "@medusajs/admin-sdk"
import {
  Badge,
  Button,
  Container,
  Heading,
  Input,
  Label,
  Select,
  StatusBadge,
  Switch,
  Table,
  Text,
  toast,
  usePrompt,
} from "@medusajs/ui"
import { ExclamationCircle, PencilSquare, Plus, Trash } from "@medusajs/icons"
import { AccountPicker } from "../../../components/account-picker"
import { TemplateDrawer } from "../../../components/template-drawer"
import { api, useApi, type Settings, type StatusResponse, type Template } from "../../../lib/api"
import { platformLabel, TRIGGER_LABELS } from "../../../lib/format"

const AUTO_TRIGGERS = [
  {
    key: "auto_new_product",
    trigger: "new_product",
    title: "New products",
    description: "Post when a product is created as published, or a draft is published.",
  },
  {
    key: "auto_price_drop",
    trigger: "price_drop",
    title: "Price drops",
    description: "Post when a product's lowest price goes down (at most once an hour).",
  },
  {
    key: "auto_back_in_stock",
    trigger: "back_in_stock",
    title: "Back in stock",
    description: "Post when a sold-out product gets stock again (at most once a day).",
  },
] as const

const ZernioSettingsPage = () => {
  const status = useApi<StatusResponse>("/admin/zernio/status")
  const templates = useApi<{ templates: Template[] }>("/admin/zernio/templates")
  const prompt = usePrompt()

  const [form, setForm] = useState<Settings | null>(null)
  const [saving, setSaving] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [editing, setEditing] = useState<Template | null>(null)

  useEffect(() => {
    if (status.data?.settings) {
      setForm(status.data.settings)
    }
  }, [status.data])

  const accounts = status.data?.accounts ?? []
  const tpls = templates.data?.templates ?? []

  const save = async (patch: Partial<Settings>, quiet = false) => {
    if (!form) {
      return
    }
    setSaving(true)
    try {
      const { settings } = await api<{ settings: Settings }>("/admin/zernio/settings", {
        method: "POST",
        body: patch,
      })
      setForm(settings)
      if (!quiet) {
        toast.success("Settings saved")
      }
    } catch (e: any) {
      toast.error(e?.message ?? "Could not save settings")
    } finally {
      setSaving(false)
    }
  }

  const removeTemplate = async (t: Template) => {
    const ok = await prompt({
      title: `Delete "${t.name}"?`,
      description: "Auto-posts that rely on this template stop until another one is active.",
      confirmText: "Delete",
      cancelText: "Cancel",
    })
    if (!ok) {
      return
    }
    await api(`/admin/zernio/templates/${t.id}`, { method: "DELETE" })
    toast.success("Template deleted")
    templates.reload()
  }

  const readyTemplate = (trigger: string) =>
    tpls.find((t) => t.trigger_type === trigger && t.is_active && (t.account_ids ?? []).length)

  return (
    <div className="flex flex-col gap-y-3">
      {/* Connection */}
      <Container className="divide-y p-0">
        <div className="flex items-center justify-between px-6 py-4">
          <div>
            <Heading level="h1">Zernio</Heading>
            <Text size="small" className="text-ui-fg-subtle">
              Share products to your social accounts, schedule posts and auto-post catalog events.
            </Text>
          </div>
          {status.loading ? (
            <StatusBadge color="grey">Checking…</StatusBadge>
          ) : status.data?.connected ? (
            <StatusBadge color="green">Connected</StatusBadge>
          ) : (
            <StatusBadge color="red">Not connected</StatusBadge>
          )}
        </div>
        <div className="grid grid-cols-1 gap-4 px-6 py-4 md:grid-cols-3">
          <div>
            <Text size="small" weight="plus">
              API key
            </Text>
            <Text size="small" className="text-ui-fg-subtle">
              {form?.api_key_configured ? "Set via ZERNIO_API_KEY" : "Missing: set ZERNIO_API_KEY"}
            </Text>
          </div>
          <div>
            <Text size="small" weight="plus">
              Plan
            </Text>
            <Text size="small" className="text-ui-fg-subtle">
              {status.data?.plan ?? "—"}
            </Text>
          </div>
          <div>
            <Text size="small" weight="plus">
              Connected accounts
            </Text>
            <div className="mt-1 flex flex-wrap gap-1">
              {accounts.length ? (
                accounts.map((a) => (
                  <Badge key={a.id} size="2xsmall" color="grey">
                    {platformLabel(a.platform)} @{a.username}
                  </Badge>
                ))
              ) : (
                <Text size="small" className="text-ui-fg-subtle">
                  None
                </Text>
              )}
            </div>
          </div>
        </div>
        {status.data && !status.data.connected && (
          <div className="flex items-start gap-2 px-6 py-4">
            <ExclamationCircle className="text-ui-fg-error mt-0.5" />
            <Text size="small">
              {status.data.error}. Create a key at{" "}
              <a
                className="text-ui-fg-interactive"
                href="https://zernio.com/dashboard/api-keys"
                target="_blank"
                rel="noreferrer"
              >
                zernio.com
              </a>{" "}
              and add it to your Medusa environment as <code>ZERNIO_API_KEY</code>.
            </Text>
          </div>
        )}
        {form?.draft_only && (
          <div className="px-6 py-3">
            <Text size="small" className="text-ui-fg-subtle">
              Draft-only mode is on: every post is saved as a Zernio draft.
            </Text>
          </div>
        )}
      </Container>

      {/* Defaults */}
      {form && (
        <Container className="divide-y p-0">
          <div className="flex items-center justify-between px-6 py-4">
            <Heading level="h2">Defaults</Heading>
            <Button
              size="small"
              variant="secondary"
              isLoading={saving}
              onClick={() =>
                save({
                  storefront_url: form.storefront_url || null,
                  timezone: form.timezone,
                  default_profile_id: form.default_profile_id,
                  default_account_ids: form.default_account_ids,
                  utm_enabled: form.utm_enabled,
                })
              }
            >
              Save
            </Button>
          </div>
          <div className="grid grid-cols-1 gap-4 px-6 py-4 md:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label size="small" weight="plus" htmlFor="zrn-storefront">
                Storefront product URL
              </Label>
              <Input
                id="zrn-storefront"
                placeholder="https://shop.example.com/products/{{handle}}"
                value={form.storefront_url ?? ""}
                onChange={(e) => setForm({ ...form, storefront_url: e.target.value })}
              />
              <Text size="xsmall" className="text-ui-fg-subtle">
                Used for <code>{"{{url}}"}</code>. Supports <code>{"{{handle}}"}</code> and{" "}
                <code>{"{{id}}"}</code>.
              </Text>
            </div>
            <div className="flex flex-col gap-2">
              <Label size="small" weight="plus" htmlFor="zrn-tz">
                Timezone
              </Label>
              <Input
                id="zrn-tz"
                placeholder="Europe/Madrid"
                value={form.timezone}
                onChange={(e) => setForm({ ...form, timezone: e.target.value })}
              />
              <Text size="xsmall" className="text-ui-fg-subtle">
                For "publish at time of day" templates.
              </Text>
            </div>
            <div className="flex flex-col gap-2">
              <Label size="small" weight="plus">
                Zernio profile
              </Label>
              <Select
                value={form.default_profile_id ?? "__all__"}
                onValueChange={(v) =>
                  setForm({ ...form, default_profile_id: v === "__all__" ? null : v })
                }
              >
                <Select.Trigger>
                  <Select.Value />
                </Select.Trigger>
                <Select.Content>
                  <Select.Item value="__all__">All profiles</Select.Item>
                  {(status.data?.profiles ?? []).map((p) => (
                    <Select.Item key={p.id} value={p.id}>
                      {p.name}
                    </Select.Item>
                  ))}
                </Select.Content>
              </Select>
            </div>
            <div className="flex items-center justify-between gap-4">
              <div>
                <Label size="small" weight="plus" htmlFor="zrn-utm">
                  UTM tagging
                </Label>
                <Text size="xsmall" className="text-ui-fg-subtle">
                  Adds utm_source=zernio, utm_medium=social and the trigger as utm_campaign to
                  storefront links.
                </Text>
              </div>
              <Switch
                id="zrn-utm"
                checked={form.utm_enabled}
                onCheckedChange={(v) => setForm({ ...form, utm_enabled: v })}
              />
            </div>
          </div>
          <div className="flex flex-col gap-2 px-6 py-4">
            <Label size="small" weight="plus">
              Default accounts in the composer
            </Label>
            <AccountPicker
              accounts={accounts.filter(
                (a) => !form.default_profile_id || a.profile_id === form.default_profile_id
              )}
              selected={form.default_account_ids}
              onChange={(ids) => setForm({ ...form, default_account_ids: ids })}
            />
          </div>
        </Container>
      )}

      {/* Auto-posting */}
      {form && (
        <Container className="divide-y p-0">
          <div className="px-6 py-4">
            <Heading level="h2">Auto-posting</Heading>
            <Text size="small" className="text-ui-fg-subtle">
              Each trigger needs an active template with at least one account. Nothing is posted to
              accounts you did not pick.
            </Text>
          </div>
          {AUTO_TRIGGERS.map((t) => {
            const enabled = form[t.key]
            const tpl = readyTemplate(t.trigger)
            return (
              <div key={t.key} className="flex items-center justify-between gap-4 px-6 py-4">
                <div>
                  <Text size="small" weight="plus">
                    {t.title}
                  </Text>
                  <Text size="small" className="text-ui-fg-subtle">
                    {t.description}
                  </Text>
                  {enabled && !tpl && (
                    <Text size="xsmall" className="text-ui-fg-error mt-1">
                      No active "{TRIGGER_LABELS[t.trigger]}" template with accounts: nothing will
                      be posted.
                    </Text>
                  )}
                  {enabled && tpl && (
                    <Text size="xsmall" className="text-ui-fg-subtle mt-1">
                      Uses "{tpl.name}" · {tpl.post_mode === "draft" ? "saved as draft" : tpl.post_mode === "schedule" ? "scheduled" : "published immediately"}
                    </Text>
                  )}
                </div>
                <Switch
                  checked={enabled}
                  onCheckedChange={(v) => {
                    setForm({ ...form, [t.key]: v })
                    save({ [t.key]: v } as Partial<Settings>, true)
                  }}
                  aria-label={t.title}
                />
              </div>
            )
          })}
        </Container>
      )}

      {/* Templates */}
      <Container className="divide-y p-0">
        <div className="flex items-center justify-between px-6 py-4">
          <div>
            <Heading level="h2">Templates</Heading>
            <Text size="small" className="text-ui-fg-subtle">
              Captions with {"{{title}}"}, {"{{price}}"}, {"{{url}}"} and more.
            </Text>
          </div>
          <Button
            size="small"
            variant="secondary"
            onClick={() => {
              setEditing(null)
              setDrawerOpen(true)
            }}
          >
            <Plus />
            New template
          </Button>
        </div>
        {tpls.length ? (
          <Table>
            <Table.Header>
              <Table.Row>
                <Table.HeaderCell>Name</Table.HeaderCell>
                <Table.HeaderCell>Used for</Table.HeaderCell>
                <Table.HeaderCell>Caption</Table.HeaderCell>
                <Table.HeaderCell>Accounts</Table.HeaderCell>
                <Table.HeaderCell>Status</Table.HeaderCell>
                <Table.HeaderCell> </Table.HeaderCell>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {tpls.map((t) => (
                <Table.Row key={t.id}>
                  <Table.Cell>
                    <Text size="small" weight="plus">
                      {t.name}
                    </Text>
                  </Table.Cell>
                  <Table.Cell>{TRIGGER_LABELS[t.trigger_type]}</Table.Cell>
                  <Table.Cell className="max-w-[320px]">
                    <Text size="small" className="truncate">
                      {t.content}
                    </Text>
                  </Table.Cell>
                  <Table.Cell>
                    <div className="flex flex-wrap gap-1">
                      {(t.account_ids ?? []).map((id) => {
                        const a = accounts.find((x) => x.id === id)
                        return (
                          <Badge key={id} size="2xsmall" color="grey">
                            {a ? `${platformLabel(a.platform)} @${a.username}` : "unknown"}
                          </Badge>
                        )
                      })}
                    </div>
                  </Table.Cell>
                  <Table.Cell>
                    <StatusBadge color={t.is_active ? "green" : "grey"}>
                      {t.is_active ? "Active" : "Inactive"}
                    </StatusBadge>
                  </Table.Cell>
                  <Table.Cell className="text-right">
                    <Button
                      size="small"
                      variant="transparent"
                      aria-label="Edit template"
                      onClick={() => {
                        setEditing(t)
                        setDrawerOpen(true)
                      }}
                    >
                      <PencilSquare />
                    </Button>
                    <Button
                      size="small"
                      variant="transparent"
                      aria-label="Delete template"
                      onClick={() => removeTemplate(t)}
                    >
                      <Trash />
                    </Button>
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
        ) : (
          <div className="px-6 py-4">
            <Text size="small" className="text-ui-fg-subtle">
              No templates yet. The composer uses a default caption until you add one.
            </Text>
          </div>
        )}
      </Container>

      <TemplateDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        template={editing}
        accounts={accounts}
        onSaved={templates.reload}
      />
    </div>
  )
}

export const config = defineRouteConfig({
  label: "Zernio",
})

export default ZernioSettingsPage
