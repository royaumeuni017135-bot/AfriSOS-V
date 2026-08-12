export interface DeviceStatus {
  batteryLevel: number | null; // e.g. 85 for 85%
  batteryCharging: boolean | null;
  batteryAvailable: boolean;
  networkStatus: 'online' | 'offline';
}

export class DeviceStatusService {
  /**
   * Retrieves live device status (Battery API if supported, online/offline state)
   */
  static async getDeviceStatus(): Promise<DeviceStatus> {
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

    let batteryLevel: number | null = null;
    let batteryCharging: boolean | null = null;
    let batteryAvailable = false;

    try {
      if (typeof navigator !== 'undefined' && 'getBattery' in navigator) {
        const battery: any = await (navigator as any).getBattery();
        if (battery) {
          batteryLevel = Math.round(battery.level * 100);
          batteryCharging = Boolean(battery.charging);
          batteryAvailable = true;
        }
      }
    } catch (e) {
      // Battery API not supported or blocked by browser policy
      batteryAvailable = false;
    }

    return {
      batteryLevel,
      batteryCharging,
      batteryAvailable,
      networkStatus: isOnline ? 'online' : 'offline'
    };
  }
}
