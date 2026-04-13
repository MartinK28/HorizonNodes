import { Capacitor } from '@capacitor/core'
import { electronAPI } from './electron'
import { capacitorAPI } from './capacitor'

export const api = Capacitor.isNativePlatform() ? capacitorAPI : electronAPI
export type { AppAPI } from './types'
