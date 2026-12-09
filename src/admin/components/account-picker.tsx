import { Checkbox, Text, clx } from "@medusajs/ui"
import type { Account } from "../lib/api"
import { MEDIA_REQUIRED, platformLabel } from "../lib/format"

type Props = {
  accounts: Account[]
  selected: string[]
  onChange: (ids: string[]) => void
  /** When false, platforms that need an image are shown disabled. */
  hasMedia?: boolean
}

export const AccountPicker = ({ accounts, selected, onChange, hasMedia = true }: Props) => {
  if (!accounts.length) {
    return (
      <Text size="small" className="text-ui-fg-subtle">
        No connected accounts. Connect social accounts in your Zernio dashboard.
      </Text>
    )
  }
  const toggle = (id: string) =>
    onChange(selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id])

  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {accounts.map((a) => {
        const blocked = !hasMedia && MEDIA_REQUIRED.has(a.platform.toLowerCase())
        const checked = selected.includes(a.id) && !blocked
        return (
          <label
            key={a.id}
            htmlFor={`zrn-acc-${a.id}`}
            className={clx(
              "flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 transition-colors",
              checked
                ? "border-ui-border-interactive bg-ui-bg-highlight"
                : "border-ui-border-base bg-ui-bg-base hover:bg-ui-bg-base-hover",
              (blocked || !a.is_active) && "cursor-not-allowed opacity-50"
            )}
          >
            <Checkbox
              id={`zrn-acc-${a.id}`}
              checked={checked}
              disabled={blocked || !a.is_active}
              onCheckedChange={() => toggle(a.id)}
            />
            {a.avatar ? (
              <img src={a.avatar} alt="" className="h-7 w-7 rounded-full object-cover" />
            ) : (
              <div className="bg-ui-bg-component h-7 w-7 rounded-full" />
            )}
            <div className="min-w-0 flex-1">
              <Text size="small" weight="plus" className="truncate">
                {a.display_name || a.username}
              </Text>
              <Text size="xsmall" className="text-ui-fg-subtle truncate">
                {platformLabel(a.platform)} · @{a.username}
                {blocked ? " · needs an image" : ""}
              </Text>
            </div>
          </label>
        )
      })}
    </div>
  )
}
