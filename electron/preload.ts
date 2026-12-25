import { contextBridge } from 'electron';

export interface DesktopMeta {
  readonly platform: NodeJS.Platform;
  readonly isDesktop: true;
}

const meta: DesktopMeta = {
  platform: process.platform,
  isDesktop: true,
};

contextBridge.exposeInMainWorld('desktopMeta', meta);
