import { useEffect, useMemo, useState } from "react"
import {
  Badge,
  Button,
  FocusModal,
  Heading,
  Input,
  Label,
  RadioGroup,
  Select,
  Text,
  Textarea,
  clx,
  toast,
} from "@medusajs/ui"
import { CheckCircleSolid } from "@medusajs/icons"
import { AccountPicker } from "./account-picker"
import {
  api,
  type PostMode,
  type PreviewResponse,
  type StatusResponse,
  type Template,
} from "../lib/api"
import { MEDIA_REQUIRED, PLATFORM_LIMITS, platformLabel, toLocalInput } from "../lib/format"

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  productId: string
  status: StatusResponse | null
  templates: Template[]
  onCreated: () => void
}

const DEFAULT_TEMPLATE = "__default__"

export const Composer = ({ open, onOpenChange, productId, status, templates, onCreated }: Props) => {
  const manualTemplates = templates.filter((t) => t.trigger_type === "manual" && t.is_active)
  const accounts = (status?.accounts ?? []).filter((a) => a.is_active)
  const draftOnly = !!status?.settings.draft_only

  const [templateId, setTemplateId] = useState<string>(DEFAULT_TEMPLATE)
  const [content, setContent] = useState("")
  const [images, setImages] = useState<string[]>([])
  const [media, setMedia] = useState<string[]>([])
  const [selected, setSelected] = useState<string[]>([])
  const [mode, setMode] = useState<PostMode>("schedule")
  const [when, setWhen] = useState(() => toLocalInput(new Date(Date.now() + 24 * 3600_000)))
  const [loadingPreview, setLoadingPreview] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  // Reset when opened
  useEffect(() => {
    if (!open) {
      return
    }
    const first = manualTemplates[0]
    setTemplateId(first?.id ?? DEFAULT_TEMPLATE)
    const fromTemplate = (first?.account_ids ?? []).filter((id) => accounts.some((a) => a.id === id))
    const defaults = (status?.settings.default_account_ids ?? []).filter((id) =>
      accounts.some((a) => a.id === id)
    )
    setSelected(fromTemplate.length ? fromTemplate : defaults)
    setMode(draftOnly ? "draft" : "schedule")
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  // Render the selected template for this product
  useEffect(() => {
    if (!open) {
      return
    }
    let cancelled = false
    setLoadingPreview(true)
    api<PreviewResponse>("/admin/zernio/preview", {
      method: "POST",
      body: {
        product_id: productId,
        ...(templateId !== DEFAULT_TEMPLATE ? { template_id: templateId } : {}),
      },
    })
      .then((p) => {
        if (cancelled) {
          return
        }
        setContent(p.content)
        setImages(p.images)
        setMedia((prev) => (prev.length ? prev.filter((m) => p.images.includes(m)) : p.images.slice(0, 1)))
        const t = manualTemplates.find((x) => x.id === templateId)
        const ids = (t?.account_ids ?? []).filter((id) => accounts.some((a) => a.id === id))
        if (ids.length) {
          setSelected(ids)
        }
      })
      .catch((e) => toast.error(e?.message ?? "Could not render the template"))
      .finally(() => !cancelled && setLoadingPreview(false))
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, templateId, productId])

  const selectedAccounts = accounts.filter((a) => selected.includes(a.id))
  const hasMedia = media.length > 0
  const effective = selectedAccounts.filter(
    (a) => hasMedia || !MEDIA_REQUIRED.has(a.platform.toLowerCase())
  )

  const limits = useMemo(() => {
    const seen = new Set<string>()
    return effective
      .map((a) => a.platform.toLowerCase())
      .filter((p) => (seen.has(p) ? false : (seen.add(p), true)))
      .map((p) => ({ platform: p, limit: PLATFORM_LIMITS[p] }))
      .filter((x) => x.limit)
  }, [effective])

  const toggleMedia = (url: string) =>
    setMedia((m) => (m.includes(url) ? m.filter((x) => x !== url) : [...m, url].slice(0, 10)))

  const submit = async () => {
    if (!effective.length) {
      toast.error("Pick at least one account")
      return
    }
    let scheduledFor: string | undefined
    if (mode === "schedule") {
      const d = new Date(when)
      if (Number.isNaN(d.getTime()) || d.getTime() <= Date.now()) {
        toast.error("Pick a time in the future")
        return
      }
      scheduledFor = d.toISOString()
    }
    setSubmitting(true)
    try {
      const res = await api<{ post_id?: string; status?: string }>("/admin/zernio/posts", {
        method: "POST",
        body: {
          product_id: productId,
          content,
          account_ids: effective.map((a) => a.id),
          media_urls: media,
          mode,
          ...(templateId !== DEFAULT_TEMPLATE ? { template_id: templateId } : {}),
          ...(scheduledFor ? { scheduled_for: scheduledFor } : {}),
        },
      })
      toast.success(
        res.status === "draft"
          ? "Saved as a draft in Zernio"
          : res.status === "scheduled"
            ? "Post scheduled"
            : "Post sent to Zernio for publishing"
      )
      onOpenChange(false)
      onCreated()
    } catch (e: any) {
      toast.error(e?.message ?? "Could not create the post")
    } finally {
      setSubmitting(false)
    }
  }

  const submitLabel =
    mode === "draft" ? "Save draft" : mode === "schedule" ? "Schedule post" : "Publish now"

  return (
    <FocusModal open={open} onOpenChange={onOpenChange}>
      <FocusModal.Content>
        <FocusModal.Header>
          <div className="flex w-full items-center justify-end gap-2">
            <FocusModal.Close asChild>
              <Button variant="secondary" size="small">
                Cancel
              </Button>
            </FocusModal.Close>
            <Button size="small" onClick={submit} isLoading={submitting} disabled={loadingPreview}>
              {submitLabel}
            </Button>
          </div>
        </FocusModal.Header>
        <FocusModal.Body className="flex justify-center overflow-y-auto">
          <div className="flex w-full max-w-[960px] flex-col gap-8 px-6 py-10 lg:flex-row">
            <div className="flex min-w-0 flex-1 flex-col gap-6">
              <div>
                <FocusModal.Title asChild>
                  <Heading level="h1">Share to social</Heading>
                </FocusModal.Title>
                <FocusModal.Description asChild>
                  <Text className="text-ui-fg-subtle">
                    Post this product with Zernio. Pick accounts, adjust the caption, then publish,
                    schedule or save a draft.
                  </Text>
                </FocusModal.Description>
              </div>

              {draftOnly && (
                <div className="bg-ui-bg-subtle border-ui-border-base rounded-lg border px-3 py-2">
                  <Text size="small">
                    Draft-only mode is on (plugin option <code>draftOnly</code>). Every post is saved
                    as a draft in Zernio.
                  </Text>
                </div>
              )}

              <div className="flex flex-col gap-2">
                <Label size="small" weight="plus">
                  Template
                </Label>
                <Select value={templateId} onValueChange={setTemplateId}>
                  <Select.Trigger>
                    <Select.Value placeholder="Default template" />
                  </Select.Trigger>
                  <Select.Content>
                    <Select.Item value={DEFAULT_TEMPLATE}>Default template</Select.Item>
                    {manualTemplates.map((t) => (
                      <Select.Item key={t.id} value={t.id}>
                        {t.name}
                      </Select.Item>
                    ))}
                  </Select.Content>
                </Select>
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <Label size="small" weight="plus" htmlFor="zrn-caption">
                    Caption
                  </Label>
                  <div className="flex flex-wrap gap-1">
                    {limits.map(({ platform, limit }) => (
                      <Badge
                        key={platform}
                        size="2xsmall"
                        color={content.length > limit ? "red" : "grey"}
                      >
                        {platformLabel(platform)} {content.length}/{limit}
                      </Badge>
                    ))}
                  </div>
                </div>
                <Textarea
                  id="zrn-caption"
                  rows={8}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  disabled={loadingPreview}
                />
              </div>

              <div className="flex flex-col gap-2">
                <Label size="small" weight="plus">
                  Images
                </Label>
                {images.length ? (
                  <div className="flex flex-wrap gap-2">
                    {images.map((url) => {
                      const on = media.includes(url)
                      return (
                        <button
                          key={url}
                          type="button"
                          onClick={() => toggleMedia(url)}
                          className={clx(
                            "relative h-20 w-20 overflow-hidden rounded-lg border-2",
                            on ? "border-ui-border-interactive" : "border-transparent opacity-60"
                          )}
                          aria-pressed={on}
                        >
                          <img src={url} alt="" className="h-full w-full object-cover" />
                          {on && (
                            <CheckCircleSolid className="text-ui-fg-interactive absolute right-1 top-1 rounded-full bg-white" />
                          )}
                        </button>
                      )
                    })}
                  </div>
                ) : (
                  <Text size="small" className="text-ui-fg-subtle">
                    This product has no images. Instagram, TikTok, Pinterest, YouTube and Snapchat
                    need one.
                  </Text>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <Label size="small" weight="plus">
                  Accounts
                </Label>
                <AccountPicker
                  accounts={accounts}
                  selected={selected}
                  onChange={setSelected}
                  hasMedia={hasMedia}
                />
              </div>

              <div className="flex flex-col gap-3">
                <Label size="small" weight="plus">
                  When
                </Label>
                <RadioGroup
                  value={mode}
                  onValueChange={(v) => setMode(v as PostMode)}
                  className="grid grid-cols-1 gap-2 sm:grid-cols-3"
                >
                  <RadioGroup.ChoiceBox
                    value="publish"
                    label="Publish now"
                    description="Goes live right away"
                    disabled={draftOnly}
                  />
                  <RadioGroup.ChoiceBox
                    value="schedule"
                    label="Schedule"
                    description="Pick a date and time"
                    disabled={draftOnly}
                  />
                  <RadioGroup.ChoiceBox
                    value="draft"
                    label="Save draft"
                    description="Finish it in Zernio"
                  />
                </RadioGroup>
                {mode === "schedule" && (
                  <Input
                    type="datetime-local"
                    value={when}
                    onChange={(e) => setWhen(e.target.value)}
                    className="max-w-[260px]"
                    aria-label="Scheduled time"
                  />
                )}
              </div>
            </div>

            <div className="w-full lg:w-[320px]">
              <div className="sticky top-0 flex flex-col gap-2">
                <Label size="small" weight="plus">
                  Preview
                </Label>
                <div className="shadow-elevation-card-rest bg-ui-bg-base overflow-hidden rounded-xl">
                  {media[0] ? (
                    <img src={media[0]} alt="" className="aspect-square w-full object-cover" />
                  ) : (
                    <div className="bg-ui-bg-component flex aspect-square w-full items-center justify-center">
                      <Text size="small" className="text-ui-fg-muted">
                        No image
                      </Text>
                    </div>
                  )}
                  <div className="px-4 py-3">
                    <Text size="small" className="whitespace-pre-wrap break-words">
                      {content || " "}
                    </Text>
                  </div>
                  {media.length > 1 && (
                    <div className="border-ui-border-base border-t px-4 py-2">
                      <Text size="xsmall" className="text-ui-fg-subtle">
                        +{media.length - 1} more image{media.length > 2 ? "s" : ""}
                      </Text>
                    </div>
                  )}
                </div>
                <Text size="xsmall" className="text-ui-fg-subtle">
                  {effective.length
                    ? `Posting to ${effective
                        .map((a) => `${platformLabel(a.platform)} @${a.username}`)
                        .join(", ")}`
                    : "No accounts selected"}
                </Text>
              </div>
            </div>
          </div>
        </FocusModal.Body>
      </FocusModal.Content>
    </FocusModal>
  )
}
