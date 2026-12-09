import { Badge, Button, StatusBadge, Table, Text, toast, usePrompt } from "@medusajs/ui"
import { ArrowUpRightMini, Trash } from "@medusajs/icons"
import { Link } from "react-router-dom"
import { api, type PostRow } from "../lib/api"
import { formatDateTime, platformLabel, statusColor, TRIGGER_LABELS } from "../lib/format"

type Props = {
  posts: PostRow[]
  showProduct?: boolean
  onChanged?: () => void
  compact?: boolean
}

const CANCELLABLE = new Set(["draft", "scheduled", "pending_approval"])

export const PostHistory = ({ posts, showProduct = false, onChanged, compact = false }: Props) => {
  const prompt = usePrompt()

  const remove = async (row: PostRow) => {
    const ok = await prompt({
      title: row.status === "draft" ? "Delete draft?" : "Cancel scheduled post?",
      description: "The post is deleted in Zernio and will not be published.",
      confirmText: "Delete",
      cancelText: "Keep",
    })
    if (!ok) {
      return
    }
    try {
      await api(`/admin/zernio/posts/${row.id}`, { method: "DELETE" })
      toast.success("Post deleted")
      onChanged?.()
    } catch (e: any) {
      toast.error(e?.message ?? "Could not delete the post")
    }
  }

  if (!posts.length) {
    return (
      <div className="px-6 py-4">
        <Text size="small" className="text-ui-fg-subtle">
          No social posts yet.
        </Text>
      </div>
    )
  }

  return (
    <Table>
      <Table.Header>
        <Table.Row>
          {showProduct && <Table.HeaderCell>Product</Table.HeaderCell>}
          <Table.HeaderCell>Caption</Table.HeaderCell>
          <Table.HeaderCell>Networks</Table.HeaderCell>
          {!compact && <Table.HeaderCell>Trigger</Table.HeaderCell>}
          <Table.HeaderCell>Status</Table.HeaderCell>
          <Table.HeaderCell>When</Table.HeaderCell>
          <Table.HeaderCell className="text-right"> </Table.HeaderCell>
        </Table.Row>
      </Table.Header>
      <Table.Body>
        {posts.map((row) => {
          const when =
            row.live?.published_at ?? row.scheduled_for ?? row.live?.scheduled_for ?? row.created_at
          const links = (row.live?.platforms ?? []).filter((p) => p.url)
          return (
            <Table.Row key={row.id}>
              {showProduct && (
                <Table.Cell className="max-w-[180px]">
                  <Link
                    to={`/products/${row.product_id}`}
                    className="text-ui-fg-interactive hover:text-ui-fg-interactive-hover truncate"
                  >
                    {row.product_title ?? row.product_id}
                  </Link>
                </Table.Cell>
              )}
              <Table.Cell className="max-w-[280px]">
                <Text size="small" className="truncate" title={row.live?.content}>
                  {row.live?.content ?? row.error_message ?? "—"}
                </Text>
              </Table.Cell>
              <Table.Cell>
                <div className="flex flex-wrap gap-1">
                  {(row.live?.platforms.map((p) => p.platform) ?? row.platforms).map((p, i) => (
                    <Badge key={`${p}-${i}`} size="2xsmall" color="grey">
                      {platformLabel(p)}
                    </Badge>
                  ))}
                </div>
              </Table.Cell>
              {!compact && (
                <Table.Cell>
                  <Text size="small">{TRIGGER_LABELS[row.trigger_type] ?? row.trigger_type}</Text>
                </Table.Cell>
              )}
              <Table.Cell>
                <StatusBadge color={statusColor(row.status)}>{row.status}</StatusBadge>
              </Table.Cell>
              <Table.Cell>
                <Text size="small" className="whitespace-nowrap">
                  {formatDateTime(when)}
                </Text>
              </Table.Cell>
              <Table.Cell className="text-right">
                <div className="flex items-center justify-end gap-1">
                  {links.map((l) => (
                    <a
                      key={l.url!}
                      href={l.url!}
                      target="_blank"
                      rel="noreferrer"
                      className="text-ui-fg-interactive inline-flex items-center text-xs"
                      title={`Open on ${platformLabel(l.platform)}`}
                    >
                      {platformLabel(l.platform)}
                      <ArrowUpRightMini />
                    </a>
                  ))}
                  {CANCELLABLE.has(row.status) && (
                    <Button
                      size="small"
                      variant="transparent"
                      onClick={() => remove(row)}
                      aria-label="Delete post"
                    >
                      <Trash />
                    </Button>
                  )}
                </div>
              </Table.Cell>
            </Table.Row>
          )
        })}
      </Table.Body>
    </Table>
  )
}
