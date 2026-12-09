import type { MedusaRequest } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import type { z } from "@medusajs/framework/zod"
import { ZERNIO_MODULE } from "../../../modules/zernio"
import type ZernioModuleService from "../../../modules/zernio/service"
import { redactSecrets } from "../../../modules/zernio/client"

export function zernioService(req: MedusaRequest): ZernioModuleService {
  return req.scope.resolve<ZernioModuleService>(ZERNIO_MODULE)
}

export function parseBody<T extends z.ZodTypeAny>(schema: T, body: unknown): z.infer<T> {
  const parsed = schema.safeParse(body ?? {})
  if (!parsed.success) {
    const msg = parsed.error.issues
      .map((i) => `${i.path.join(".") || "body"}: ${i.message}`)
      .join("; ")
    throw new MedusaError(MedusaError.Types.INVALID_DATA, msg)
  }
  return parsed.data
}

/** Map Zernio SDK errors to Medusa errors with a readable message. */
export function toMedusaError(err: any): Error {
  if (err instanceof MedusaError) {
    return err
  }
  // Errors thrown inside a workflow step come back serialized: keep their type.
  // Skip SDK errors here: their `type` comes from the Zernio response body.
  if (
    err?.name !== "ZernioApiError" &&
    err?.statusCode === undefined &&
    err?.type &&
    Object.values(MedusaError.Types).includes(err.type)
  ) {
    return new MedusaError(err.type, redactSecrets(String(err.message ?? "")))
  }
  const status = err?.statusCode
  const message = redactSecrets(err?.message || "Zernio request failed")
  if (status === 401 || status === 403) {
    return new MedusaError(MedusaError.Types.NOT_ALLOWED, `Zernio rejected the API key: ${message}`)
  }
  if (status && status >= 400 && status < 500) {
    return new MedusaError(MedusaError.Types.INVALID_DATA, `Zernio: ${message}`)
  }
  return new MedusaError(MedusaError.Types.UNEXPECTED_STATE, `Zernio: ${message}`)
}
