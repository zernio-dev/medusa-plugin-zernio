import { Module } from "@medusajs/framework/utils"
import ZernioModuleService from "./service"

export const ZERNIO_MODULE = "zernio"

export default Module(ZERNIO_MODULE, {
  service: ZernioModuleService,
})

export type { ZernioPluginOptions } from "./service"
