import { useEffect, useState } from "react"
import { Button, Drawer, Input, Label, Select, Switch, Text, Textarea, toast } from "@medusajs/ui"
import { AccountPicker } from "./account-picker"
import { api, type Account, type PostMode, type Template, type TriggerType } from "../lib/api"
import { TRIGGER_LABELS } from "../lib/format"

const VARIABLES = ["title", "price", "old_price", "url", "description", "handle", "collection"]

const STARTERS: Record<TriggerType, string> = {
  manual: "{{title}} for {{price}}\n\n{{description}}\n\n{{url}}",
  new_product: "New in: {{title}} 🎉\n\n{{description}}\n\nShop now for {{price}}: {{url}}",
  price_drop: "Price drop! {{title}} is now {{price}} (was {{old_price}}).\n\n{{url}}",
  back_in_stock: "Back in stock: {{title}}. Grab it before it's gone: {{url}}",
}

type Props = {
  open: boolean
  onOpenChange: (o: boolean) => void
  template: Template | null
  accounts: Account[]
  onSaved: () => void
}

export const TemplateDrawer = ({ open, onOpenChange, template, accounts, onSaved }: Props) => {
  const [name, setName] = useState("")
  const [trigger, setTrigger] = useState<TriggerType>("manual")
  const [content, setContent] = useState(STARTERS.manual)
  const [accountIds, setAccountIds] = useState<string[]>([])
  const [isActive, setIsActive] = useState(true)
  const [postMode, setPostMode] = useState<PostMode>("draft")
  const [delay, setDelay] = useState<string>("")
  const [time, setTime] = useState<string>("")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) {
      return
    }
    setName(template?.name ?? "")
    setTrigger(template?.trigger_type ?? "manual")
    setContent(template?.content ?? STARTERS.manual)
    setAccountIds(template?.account_ids ?? [])
    setIsActive(template?.is_active ?? true)
    setPostMode(template?.post_mode ?? "draft")
    setDelay(template?.delay_minutes ? String(template.delay_minutes) : "")
    setTime(template?.publish_time ?? "")
  }, [open, template])

  const isAuto = trigger !== "manual"

  const changeTrigger = (t: TriggerType) => {
    // Swap in the starter caption when the current one is still a starter
    if (Object.values(STARTERS).includes(content)) {
      setContent(STARTERS[t])
    }
    setTrigger(t)
  }

  const save = async () => {
    if (!name.trim()) {
      toast.error("Give the template a name")
      return
    }
    if (isAuto && !accountIds.length) {
      toast.error("Auto-post templates need at least one account")
      return
    }
    setSaving(true)
    const body = {
      name: name.trim(),
      trigger_type: trigger,
      content,
      account_ids: accountIds,
      is_active: isActive,
      post_mode: postMode,
      delay_minutes: postMode === "schedule" && delay ? Number(delay) : null,
      publish_time: postMode === "schedule" && !delay && time ? time : null,
    }
    try {
      if (template) {
        await api(`/admin/zernio/templates/${template.id}`, { method: "POST", body })
      } else {
        await api(`/admin/zernio/templates`, { method: "POST", body })
      }
      toast.success("Template saved")
      onOpenChange(false)
      onSaved()
    } catch (e: any) {
      toast.error(e?.message ?? "Could not save the template")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <Drawer.Content>
        <Drawer.Header>
          <Drawer.Title>{template ? "Edit template" : "New template"}</Drawer.Title>
        </Drawer.Header>
        <Drawer.Body className="flex flex-col gap-5 overflow-y-auto">
          <div className="flex flex-col gap-2">
            <Label size="small" weight="plus" htmlFor="zrn-tpl-name">
              Name
            </Label>
            <Input id="zrn-tpl-name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="flex flex-col gap-2">
            <Label size="small" weight="plus">
              Used for
            </Label>
            <Select value={trigger} onValueChange={(v) => changeTrigger(v as TriggerType)}>
              <Select.Trigger>
                <Select.Value />
              </Select.Trigger>
              <Select.Content>
                {(Object.keys(TRIGGER_LABELS) as TriggerType[]).map((t) => (
                  <Select.Item key={t} value={t}>
                    {t === "manual" ? "Composer preset (manual)" : `Auto-post: ${TRIGGER_LABELS[t]}`}
                  </Select.Item>
                ))}
              </Select.Content>
            </Select>
          </div>
          <div className="flex flex-col gap-2">
            <Label size="small" weight="plus" htmlFor="zrn-tpl-content">
              Caption
            </Label>
            <Textarea
              id="zrn-tpl-content"
              rows={7}
              value={content}
              onChange={(e) => setContent(e.target.value)}
            />
            <div className="flex flex-wrap gap-1">
              {VARIABLES.map((v) => (
                <button
                  key={v}
                  type="button"
                  className="bg-ui-bg-component hover:bg-ui-bg-component-hover txt-compact-xsmall rounded px-1.5 py-0.5 font-mono"
                  onClick={() => setContent((c) => `${c}{{${v}}}`)}
                >
                  {`{{${v}}}`}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <Label size="small" weight="plus">
              Accounts {isAuto ? "(required)" : "(preselected in the composer)"}
            </Label>
            <AccountPicker accounts={accounts} selected={accountIds} onChange={setAccountIds} />
          </div>
          {isAuto && (
            <div className="flex flex-col gap-2">
              <Label size="small" weight="plus">
                Auto-posts are
              </Label>
              <Select value={postMode} onValueChange={(v) => setPostMode(v as PostMode)}>
                <Select.Trigger>
                  <Select.Value />
                </Select.Trigger>
                <Select.Content>
                  <Select.Item value="draft">Saved as drafts for review</Select.Item>
                  <Select.Item value="schedule">Scheduled (delay or time of day)</Select.Item>
                  <Select.Item value="publish">Published immediately</Select.Item>
                </Select.Content>
              </Select>
              {postMode === "schedule" && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1">
                    <Label size="xsmall" htmlFor="zrn-tpl-delay">
                      Delay (minutes)
                    </Label>
                    <Input
                      id="zrn-tpl-delay"
                      type="number"
                      min={0}
                      value={delay}
                      onChange={(e) => setDelay(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label size="xsmall" htmlFor="zrn-tpl-time">
                      or at time of day
                    </Label>
                    <Input
                      id="zrn-tpl-time"
                      type="time"
                      value={time}
                      disabled={!!delay}
                      onChange={(e) => setTime(e.target.value)}
                    />
                  </div>
                </div>
              )}
            </div>
          )}
          <div className="flex items-center justify-between">
            <div>
              <Label size="small" weight="plus" htmlFor="zrn-tpl-active">
                Active
              </Label>
              <Text size="xsmall" className="text-ui-fg-subtle">
                Inactive templates are ignored.
              </Text>
            </div>
            <Switch id="zrn-tpl-active" checked={isActive} onCheckedChange={setIsActive} />
          </div>
        </Drawer.Body>
        <Drawer.Footer>
          <Drawer.Close asChild>
            <Button variant="secondary" size="small">
              Cancel
            </Button>
          </Drawer.Close>
          <Button size="small" onClick={save} isLoading={saving}>
            Save
          </Button>
        </Drawer.Footer>
      </Drawer.Content>
    </Drawer>
  )
}
