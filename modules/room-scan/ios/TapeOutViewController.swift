import ARKit
import ExpoModulesCore
import RealityKit
import UIKit

/// Matches `TapeOut` in src/core/layout.ts. Metres from the start of the reference wall:
/// x along it, y up, z into the room.
struct TapeOutPlan: Decodable {
  struct Unit: Decodable {
    let label: String
    let size: String
    let x: Float, y: Float, z: Float
    let width: Float, height: Float, depth: Float
    let turn: Float
  }
  let wall: String
  let length: Float
  let units: [Unit]
}

/// Shows the design at full size through the camera. The person marks the two ends of one wall on the
/// floor, which places everything. Works without LiDAR.
final class TapeOutViewController: UIViewController {
  private let plan: TapeOutPlan
  private let onClose: () -> Void
  private let arView = ARView(frame: .zero)
  private let message = UILabel()
  private let markButton = UIButton(type: .system)
  private let resetButton = UIButton(type: .system)
  private let closeButton = UIButton(type: .system)
  private let reticle = UIView()
  private var start: SIMD3<Float>?
  private var anchors: [AnchorEntity] = []
  private var isClosed = false

  private static let forest = UIColor(red: 0.110, green: 0.165, blue: 0.114, alpha: 1)
  private static let sand = UIColor(red: 0.902, green: 0.722, blue: 0.588, alpha: 1)
  private static let paper = UIColor(red: 0.949, green: 0.937, blue: 0.906, alpha: 1)

  init(plan: TapeOutPlan, onClose: @escaping () -> Void) {
    self.plan = plan
    self.onClose = onClose
    super.init(nibName: nil, bundle: nil)
  }

  required init?(coder: NSCoder) {
    fatalError("TapeOutViewController is created in code only")
  }

  override func viewDidLoad() {
    super.viewDidLoad()
    arView.frame = view.bounds
    arView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    view.addSubview(arView)

    reticle.layer.borderColor = Self.sand.cgColor
    reticle.layer.borderWidth = 3
    reticle.layer.cornerRadius = 14
    reticle.isUserInteractionEnabled = false

    message.numberOfLines = 0
    message.textAlignment = .center
    message.font = .preferredFont(forTextStyle: .headline)
    message.adjustsFontForContentSizeCategory = true
    message.textColor = Self.paper
    message.backgroundColor = Self.forest.withAlphaComponent(0.86)
    message.layer.cornerRadius = 14
    message.clipsToBounds = true

    style(markButton, title: "Mark this corner", background: Self.sand, text: Self.forest)
    style(resetButton, title: "Start again", background: Self.forest, text: Self.paper)
    style(closeButton, title: "Close", background: Self.forest, text: Self.paper)
    markButton.addTarget(self, action: #selector(markTapped), for: .touchUpInside)
    resetButton.addTarget(self, action: #selector(resetTapped), for: .touchUpInside)
    closeButton.addTarget(self, action: #selector(closeTapped), for: .touchUpInside)

    for item in [reticle, message, markButton, resetButton, closeButton] as [UIView] {
      item.translatesAutoresizingMaskIntoConstraints = false
      view.addSubview(item)
    }
    let safe = view.safeAreaLayoutGuide
    NSLayoutConstraint.activate([
      reticle.widthAnchor.constraint(equalToConstant: 28),
      reticle.heightAnchor.constraint(equalToConstant: 28),
      reticle.centerXAnchor.constraint(equalTo: arView.centerXAnchor),
      reticle.centerYAnchor.constraint(equalTo: arView.centerYAnchor),
      closeButton.topAnchor.constraint(equalTo: safe.topAnchor, constant: 12),
      closeButton.leadingAnchor.constraint(equalTo: safe.leadingAnchor, constant: 16),
      resetButton.topAnchor.constraint(equalTo: safe.topAnchor, constant: 12),
      resetButton.trailingAnchor.constraint(equalTo: safe.trailingAnchor, constant: -16),
      markButton.bottomAnchor.constraint(equalTo: safe.bottomAnchor, constant: -20),
      markButton.centerXAnchor.constraint(equalTo: safe.centerXAnchor),
      message.bottomAnchor.constraint(equalTo: markButton.topAnchor, constant: -14),
      message.leadingAnchor.constraint(equalTo: safe.leadingAnchor, constant: 20),
      message.trailingAnchor.constraint(equalTo: safe.trailingAnchor, constant: -20),
      message.heightAnchor.constraint(greaterThanOrEqualToConstant: 64),
    ])
    reset()
  }

  override func viewWillAppear(_ animated: Bool) {
    super.viewWillAppear(animated)
    let configuration = ARWorldTrackingConfiguration()
    configuration.planeDetection = [.horizontal]
    arView.session.run(configuration)
    UIApplication.shared.isIdleTimerDisabled = true
  }

  override func viewWillDisappear(_ animated: Bool) {
    super.viewWillDisappear(animated)
    arView.session.pause()
    UIApplication.shared.isIdleTimerDisabled = false
  }

  private func style(_ button: UIButton, title: String, background: UIColor, text: UIColor) {
    var configuration = UIButton.Configuration.filled()
    configuration.title = title
    configuration.cornerStyle = .capsule
    configuration.baseBackgroundColor = background
    configuration.baseForegroundColor = text
    configuration.contentInsets = NSDirectionalEdgeInsets(top: 13, leading: 20, bottom: 13, trailing: 20)
    button.configuration = configuration
  }

  private func reset() {
    anchors.forEach { arView.scene.removeAnchor($0) }
    anchors = []
    start = nil
    reticle.isHidden = false
    markButton.isHidden = false
    resetButton.isHidden = true
    message.isHidden = false
    markButton.configuration?.title = "Mark this corner"
    message.text = "Stand facing \(plan.wall). Point the ring at the floor in its left corner."
  }

  @objc private func resetTapped() { reset() }

  @objc private func closeTapped() {
    guard !isClosed else { return }
    isClosed = true
    dismiss(animated: true) { [onClose] in onClose() }
  }

  @objc private func markTapped() {
    guard let point = floorPoint() else {
      message.text = "The floor is not clear yet. Move the phone slowly from side to side, then try again."
      return
    }
    guard let start else {
      self.start = point
      addMarker(at: point)
      resetButton.isHidden = false
      markButton.configuration?.title = "Mark the other end"
      message.text = "Now point the ring at the floor in the right corner of \(plan.wall)."
      return
    }
    var along = point - start
    along.y = 0
    let measured = simd_length(along)
    guard measured > 0.5 else {
      message.text = "That is too close to the first corner. Point at the far end of \(plan.wall)."
      return
    }
    place(from: start, along: along / measured)
    reticle.isHidden = true
    markButton.isHidden = true
    // A big difference means the wrong wall was marked, or the plan needs measuring again.
    if abs(measured - plan.length) > max(0.15, plan.length * 0.05) {
      message.text = String(format: "You marked %.2f m, but %@ is %.2f m on the plan. Check the corners or the plan.", measured, plan.wall, plan.length)
    } else {
      message.isHidden = true
    }
  }

  private func floorPoint() -> SIMD3<Float>? {
    let centre = CGPoint(x: arView.bounds.midX, y: arView.bounds.midY)
    let hit = arView.raycast(from: centre, allowing: .existingPlaneInfinite, alignment: .horizontal).first
      ?? arView.raycast(from: centre, allowing: .estimatedPlane, alignment: .horizontal).first
    guard let column = hit?.worldTransform.columns.3 else { return nil }
    return SIMD3(column.x, column.y, column.z)
  }

  private func addMarker(at point: SIMD3<Float>) {
    let anchor = AnchorEntity(world: point)
    anchor.addChild(ModelEntity(mesh: .generateSphere(radius: 0.02), materials: [UnlitMaterial(color: Self.sand)]))
    arView.scene.addAnchor(anchor)
    anchors.append(anchor)
  }

  private func place(from origin: SIMD3<Float>, along x: SIMD3<Float>) {
    let up = SIMD3<Float>(0, 1, 0)
    let into = simd_cross(x, up)
    let anchor = AnchorEntity(world: float4x4(
      SIMD4(x, 0), SIMD4(up, 0), SIMD4(into, 0), SIMD4(origin, 1)
    ))
    for unit in plan.units { anchor.addChild(box(for: unit)) }
    arView.scene.addAnchor(anchor)
    anchors.append(anchor)
  }

  private func box(for unit: TapeOutPlan.Unit) -> Entity {
    let holder = Entity()
    holder.position = SIMD3(unit.x, unit.y, unit.z)
    holder.orientation = simd_quatf(angle: unit.turn, axis: SIMD3(0, 1, 0))

    var glass = UnlitMaterial(color: Self.sand)
    glass.blending = .transparent(opacity: 0.45)
    let size = SIMD3(unit.width, unit.height, unit.depth)
    holder.addChild(ModelEntity(mesh: .generateBox(size: size), materials: [glass]))

    let line = UnlitMaterial(color: .white)
    let t: Float = 0.008
    for a in [Float(-0.5), 0.5] {
      for b in [Float(-0.5), 0.5] {
        let edges: [(SIMD3<Float>, SIMD3<Float>)] = [
          (SIMD3(size.x, t, t), SIMD3(0, a * size.y, b * size.z)),
          (SIMD3(t, size.y, t), SIMD3(a * size.x, 0, b * size.z)),
          (SIMD3(t, t, size.z), SIMD3(a * size.x, b * size.y, 0)),
        ]
        for (extent, position) in edges {
          let edge = ModelEntity(mesh: .generateBox(size: extent), materials: [line])
          edge.position = position
          holder.addChild(edge)
        }
      }
    }

    let text = ModelEntity(
      mesh: .generateText("\(unit.label)\n\(unit.size)", extrusionDepth: 0.001, font: .systemFont(ofSize: 0.05, weight: .semibold), containerFrame: .zero, alignment: .center),
      materials: [UnlitMaterial(color: Self.forest)]
    )
    let bounds = text.visualBounds(relativeTo: nil)
    let fit = min(1, (size.x * 0.88) / max(bounds.extents.x, 0.001))
    text.scale = SIMD3(repeating: fit)
    text.position = SIMD3(-bounds.center.x * fit, -bounds.center.y * fit, size.z / 2 + 0.01)
    holder.addChild(text)
    return holder
  }
}
