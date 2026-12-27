import AVFoundation
import ExpoModulesCore
import RoomPlan

public class RoomScanModule: Module {
  private var isScanning = false

  public func definition() -> ModuleDefinition {
    Name("RoomScan")

    // True only on devices with a LiDAR scanner.
    Function("isSupported") { () -> Bool in
      RoomCaptureSession.isSupported
    }

    // Resolves with the scan as a JSON string, or null when the person cancels.
    AsyncFunction("scan") { (promise: Promise) in
      guard RoomCaptureSession.isSupported else {
        promise.reject("ERR_SCAN_UNSUPPORTED", "This device does not have a LiDAR scanner.")
        return
      }
      guard !self.isScanning else {
        promise.reject("ERR_SCAN_BUSY", "A scan is already open.")
        return
      }
      self.isScanning = true
      AVCaptureDevice.requestAccess(for: .video) { granted in
        DispatchQueue.main.async {
          guard granted else {
            self.isScanning = false
            promise.reject("ERR_SCAN_CAMERA", "Camera access is off for TESANORI Kitchen. Turn it on in Settings to scan.")
            return
          }
          self.present(promise)
        }
      }
    }
    .runOnQueue(.main)
  }

  private func present(_ promise: Promise) {
    guard let host = appContext?.utilities?.currentViewController() else {
      isScanning = false
      promise.reject("ERR_SCAN_PRESENT", "The scanner could not be opened.")
      return
    }
    let scanner = RoomScanViewController { [weak self] result in
      self?.isScanning = false
      switch result {
      case .success(let json):
        promise.resolve(json)
      case .failure(let error):
        promise.reject("ERR_SCAN_FAILED", error.localizedDescription)
      }
    }
    scanner.modalPresentationStyle = .fullScreen
    host.present(scanner, animated: true)
  }
}
