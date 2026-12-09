import { useState } from "react"
import { defineRouteConfig } from "@medusajs/admin-sdk"
import { Button, Container, Heading, Text } from "@medusajs/ui"
import { Megaphone } from "@medusajs/icons"
import { PostHistory } from "../../components/post-history"
import { useApi, type PostsResponse } from "../../lib/api"

const PAGE = 20

/** Social → post history across all products, with live status from Zernio. */
const SocialPostsPage = () => {
  const [offset, setOffset] = useState(0)
  const posts = useApi<PostsResponse>(`/admin/zernio/posts?limit=${PAGE}&offset=${offset}`)
  const count = posts.data?.count ?? 0

  return (
    <Container className="divide-y p-0">
      <div className="flex items-center justify-between px-6 py-4">
        <div>
          <Heading level="h1">Social posts</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            Everything this store sent to Zernio, with live status. Manage posts in full at{" "}
            <a
              className="text-ui-fg-interactive"
              href="https://zernio.com/dashboard"
              target="_blank"
              rel="noreferrer"
            >
              zernio.com
            </a>
            .
          </Text>
        </div>
        <Button size="small" variant="secondary" onClick={posts.reload} isLoading={posts.loading}>
          Refresh
        </Button>
      </div>
      {posts.error ? (
        <div className="px-6 py-4">
          <Text size="small" className="text-ui-fg-error">
            {posts.error}
          </Text>
        </div>
      ) : (
        <PostHistory posts={posts.data?.posts ?? []} showProduct onChanged={posts.reload} />
      )}
      {count > PAGE && (
        <div className="flex items-center justify-between px-6 py-3">
          <Text size="small" className="text-ui-fg-subtle">
            {offset + 1}–{Math.min(offset + PAGE, count)} of {count}
          </Text>
          <div className="flex gap-2">
            <Button
              size="small"
              variant="secondary"
              disabled={offset === 0}
              onClick={() => setOffset(Math.max(0, offset - PAGE))}
            >
              Previous
            </Button>
            <Button
              size="small"
              variant="secondary"
              disabled={offset + PAGE >= count}
              onClick={() => setOffset(offset + PAGE)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </Container>
  )
}

export const config = defineRouteConfig({
  label: "Social",
  icon: Megaphone,
})

export default SocialPostsPage
