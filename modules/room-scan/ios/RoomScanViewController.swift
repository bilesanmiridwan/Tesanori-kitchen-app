import RoomPlan
import UIKit
import simd

/// Full-screen RoomPlan capture: scan, press Done, review the model, then use it or cancel.
/// RoomCaptureViewDelegate requires NSCoding, hence the explicit Objective-C name and coder initialiser.
@objc(TesanoriRoomScanViewController)
final class RoomScanViewController: UIViewController, RoomCaptureViewDelegate {
  private let completion: (Result<String?, Error>) -> Void
  private var captureView: RoomCaptureView?
  private var finalRoom: CapturedRoom?
  private var isFinished = false
  private var isRunning = false

  private let cancelButton = UIButton(type: .system)
  private let doneButton = UIButton(type: .system)
  private let spinner = UIActivityIndicatorView(style: .large)

  init(completion: @escaping (Result<String?, Error>) -> Void) {
    self.completion = completion
    super.init(nibName: nil, bundle: nil)
  }

  required init?(coder: NSCoder) {
    fatalError("RoomScanViewController is created in code only")
  }

  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = .black

    let capture = RoomCaptureView(frame: view.bounds)
    capture.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    capture.delegate = self
    view.addSubview(capture)
    captureView = capture

    style(cancelButton, title: "Cancel", filled: false)
    style(doneButton, title: "Done scanning", filled: true)
    cancelButton.addTarget(self, action: #selector(cancelTapped), for: .touchUpInside)
    doneButton.addTarget(self, action: #selector(doneTapped), for: .touchUpInside)
    spinner.color = .white
    spinner.hidesWhenStopped = true
    spinner.translatesAutoresizingMaskIntoConstraints = false
    view.addSubview(spinner)

    let safe = view.safeAreaLayoutGuide
    NSLayoutConstraint.activate([
      cancelButton.topAnchor.constraint(equalTo: safe.topAnchor, constant: 12),
      cancelButton.leadingAnchor.constraint(equalTo: safe.leadingAnchor, constant: 16),
      doneButton.topAnchor.constraint(equalTo: safe.topAnchor, constant: 12),
      doneButton.trailingAnchor.constraint(equalTo: safe.trailingAnchor, constant: -16),
      spinner.centerXAnchor.constraint(equalTo: view.centerXAnchor),
      spinner.centerYAnchor.constraint(equalTo: view.centerYAnchor),
    ])
  }

  override func viewDidAppear(_ animated: Bool) {
    super.viewDidAppear(animated)
    guard !isRunning, finalRoom == nil else { return }
    isRunning = true
    UIApplication.shared.isIdleTimerDisabled = true
    captureView?.captureSession.run(configuration: RoomCaptureSession.Configuration())
  }

  override func viewWillDisappear(_ animated: Bool) {
    super.viewWillDisappear(animated)
    UIApplication.shared.isIdleTimerDisabled = false
    stopCapture()
  }

  private func style(_ button: UIButton, title: String, filled: Bool) {
    var configuration = filled ? UIButton.Configuration.filled() : UIButton.Configuration.gray()
    configuration.title = title
    configuration.cornerStyle = .capsule
    configuration.contentInsets = NSDirectionalEdgeInsets(top: 12, leading: 18, bottom: 12, trailing: 18)
    if filled {
      // TESANORI sand #E6B896 on forest #1C2A1D.
      configuration.baseBackgroundColor = UIColor(red: 0.902, green: 0.722, blue: 0.588, alpha: 1)
      configuration.baseForegroundColor = UIColor(red: 0.110, green: 0.165, blue: 0.114, alpha: 1)
    }
    button.configuration = configuration
    button.translatesAutoresizingMaskIntoConstraints = false
    view.addSubview(button)
  }

  private func stopCapture() {
    guard isRunning else { return }
    isRunning = false
    captureView?.captureSession.stop()
  }

  @objc private func cancelTapped() {
    finish(.success(nil))
  }

  @objc private func doneTapped() {
    if let room = finalRoom {
      finish(Result { try RoomScanEncoder.json(from: room) })
      return
    }
    doneButton.isEnabled = false
    spinner.startAnimating()
    stopCapture()
  }

  private func finish(_ result: Result<String?, Error>) {
    guard !isFinished else { return }
    isFinished = true
    stopCapture()
    dismiss(animated: true) { [completion] in completion(result) }
  }

  // MARK: RoomCaptureViewDelegate

  func captureView(shouldPresent roomDataForProcessing: CapturedRoomData, error: Error?) -> Bool {
    true
  }

  func captureView(didPresent processedResult: CapturedRoom, error: Error?) {
    guard !isFinished else { return }
    spinner.stopAnimating()
    if let error, processedResult.walls.isEmpty {
      finish(.failure(error))
      return
    }
    finalRoom = processedResult
    doneButton.isEnabled = true
    doneButton.configuration?.title = "Use this scan"
  }
}

/// Flattens RoomPlan's 3D result to the fields the app needs. Keep in step with src/core/scan.ts.
enum RoomScanEncoder {
  private struct Surface: Encodable {
    let id: String
    let parentId: String?
    let x: Float, z: Float, y: Float
    let dx: Float, dz: Float
    let width: Float, height: Float
  }

  private struct Object: Encodable {
    let id: String
    let category: String
    let x: Float, z: Float, y: Float
    let dx: Float, dz: Float
    let width: Float, height: Float, depth: Float
  }

  private struct Scan: Encodable {
    let walls: [Surface]
    let doors: [Surface]
    let windows: [Surface]
    let openings: [Surface]
    let objects: [Object]
  }

  static func json(from room: CapturedRoom) throws -> String {
    let scan = Scan(
      walls: room.walls.map(surface),
      doors: room.doors.map(surface),
      windows: room.windows.map(surface),
      openings: room.openings.map(surface),
      objects: room.objects.map(object)
    )
    return String(decoding: try JSONEncoder().encode(scan), as: UTF8.self)
  }

  private static func surface(_ s: CapturedRoom.Surface) -> Surface {
    let centre = s.transform.columns.3
    let along = s.transform.columns.0
    var parent: String?
    if #available(iOS 17.0, *) {
      parent = s.parentIdentifier?.uuidString
    }
    return Surface(
      id: s.identifier.uuidString, parentId: parent,
      x: centre.x, z: centre.z, y: centre.y,
      dx: along.x, dz: along.z,
      width: s.dimensions.x, height: s.dimensions.y
    )
  }

  private static func object(_ o: CapturedRoom.Object) -> Object {
    let centre = o.transform.columns.3
    let along = o.transform.columns.0
    return Object(
      id: o.identifier.uuidString, category: name(o.category),
      x: centre.x, z: centre.z, y: centre.y,
      dx: along.x, dz: along.z,
      width: o.dimensions.x, height: o.dimensions.y, depth: o.dimensions.z
    )
  }

  private static func name(_ category: CapturedRoom.Object.Category) -> String {
    switch category {
    case .storage: return "storage"
    case .refrigerator: return "refrigerator"
    case .stove: return "stove"
    case .oven: return "oven"
    case .dishwasher: return "dishwasher"
    case .sink: return "sink"
    case .washerDryer: return "washerDryer"
    case .table: return "table"
    default: return "other"
    }
  }
}
