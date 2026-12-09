import { useState } from "react"
import { defineWidgetConfig } from "@medusajs/admin-sdk"
import type { AdminProduct, DetailWidgetProps } from "@medusajs/framework/types"
import { Button, Container, Heading, Text } from "@medusajs/ui"
import { Share } from "@medusajs/icons"
import { Composer } from "../components/composer"
import { PostHistory } from "../components/post-history"
import { useApi, type PostsResponse, type StatusResponse, type Template } from "../lib/api"

/** "Share to social" card on the product detail page. */
const ProductShareToSocialWidget = ({ data: product }: DetailWidgetProps<AdminProduct>) => {
  const [open, setOpen] = useState(false)
  const status = useApi<StatusResponse>("/admin/zernio/status")
  const templates = useApi<{ templates: Template[] }>("/admin/zernio/templates")
  const posts = useApi<PostsResponse>(
    `/admin/zernio/posts?product_id=${encodeURIComponent(product.id)}&limit=5`
  )

  const connected = status.data?.connected
  const notConfigured = status.data && !status.data.settings.api_key_configured

  return (
    <Container className="divide-y p-0">
      <div className="flex items-center justify-between px-6 py-4">
        <div>
          <Heading level="h2">Share to social</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            {status.loading
              ? "Connecting to Zernio…"
              : connected
                ? `${status.data!.accounts.length} connected account${status.data!.accounts.length === 1 ? "" : "s"} via Zernio`
                : notConfigured
                  ? "Add ZERNIO_API_KEY to your Medusa environment to start posting."
                  : status.data?.error ?? status.error ?? "Zernio is not reachable."}
          </Text>
        </div>
        <Button
          size="small"
          variant="secondary"
          onClick={() => setOpen(true)}
          disabled={!connected}
        >
          <Share />
          Share to social
        </Button>
      </div>
      <div>
        {posts.loading && !posts.data ? (
          <div className="px-6 py-4">
            <Text size="small" className="text-ui-fg-subtle">
              Loading post history…
            </Text>
          </div>
        ) : (
          <PostHistory posts={posts.data?.posts ?? []} compact onChanged={posts.reload} />
        )}
      </div>
      {connected && (
        <Composer
          open={open}
          onOpenChange={setOpen}
          productId={product.id}
          status={status.data}
          templates={templates.data?.templates ?? []}
          onCreated={posts.reload}
        />
      )}
    </Container>
  )
}

export const config = defineWidgetConfig({
  zone: "product.details.after",
})

export default ProductShareToSocialWidget
