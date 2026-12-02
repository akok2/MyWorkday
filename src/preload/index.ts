import { contextBridge, ipcRenderer } from 'electron'
import { API_METHODS } from '../shared/api'

const api: Record<string, (...args: unknown[]) => Promise<unknown>> = {}
for (const method of API_METHODS) {
  api[method] = (...args: unknown[]) => ipcRenderer.invoke(`api:${method}`, ...args)
}

const MENU_CHANNELS = ['menu:import', 'menu:backup', 'menu:restore']

contextBridge.exposeInMainWorld('api', api)
contextBridge.exposeInMainWorld('appMenu', {
  on(channel: string, handler: () => void): () => void {
    if (!MENU_CHANNELS.includes(channel)) return () => {}
    const listener = (): void => handler()
    ipcRenderer.on(channel, listener)
    return () => ipcRenderer.removeListener(channel, listener)
  }
})
