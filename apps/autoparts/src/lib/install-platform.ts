export type InstallPlatform = 'ios' | 'mac' | 'other';
export function installPlatform(userAgent: string, platform: string, touchPoints: number): InstallPlatform {
  if (/iPhone|iPad|iPod/i.test(userAgent) || (platform === 'MacIntel' && touchPoints > 1)) return 'ios';
  return /Mac/i.test(platform) ? 'mac' : 'other';
}
