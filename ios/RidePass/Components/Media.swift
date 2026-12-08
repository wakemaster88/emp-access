import SwiftUI
import UIKit
import PhotosUI
import CoreImage
import CoreImage.CIFilterBuiltins

/// Bild, das es nur mit Sitzung gibt (Profilbild, Fotos der Challenges).
/// Lädt über `APIClient`, damit das Sitzungs-Cookie mitgeht.
struct RemoteImage<Placeholder: View>: View {
    @Environment(AppModel.self) private var model
    let path: String?
    @ViewBuilder var placeholder: () -> Placeholder
    @State private var image: UIImage?

    var body: some View {
        ZStack {
            if let image {
                Image(uiImage: image)
                    .resizable()
                    .scaledToFill()
            } else {
                placeholder()
            }
        }
        .task(id: path) {
            await load()
        }
    }

    private func load() async {
        guard let path else {
            image = nil
            return
        }
        if let cached = ImageCache.shared.image(for: path) {
            image = cached
            return
        }
        image = nil
        guard let data = try? await model.api.data(path), let loaded = UIImage(data: data) else { return }
        ImageCache.shared.store(loaded, for: path)
        image = loaded
    }
}

/// Geladene Bilder im Arbeitsspeicher, solange die App läuft.
final class ImageCache {
    static let shared = ImageCache()
    private let cache = NSCache<NSString, UIImage>()

    func image(for key: String) -> UIImage? {
        cache.object(forKey: key as NSString)
    }

    func store(_ image: UIImage, for key: String) {
        cache.setObject(image, forKey: key as NSString)
    }

    func clear() {
        cache.removeAllObjects()
    }
}

/// QR-Code auf weißem Grund, wie `.rd-qr`.
struct QRCodeView: View {
    let text: String
    var size: CGFloat = 220

    var body: some View {
        ZStack {
            if let image = QRCode.image(text) {
                Image(uiImage: image)
                    .interpolation(.none)
                    .resizable()
                    .scaledToFit()
            }
        }
        .frame(width: size, height: size)
        .padding(14)
        .background(Color.white)
        .clipShape(RoundedRectangle(cornerRadius: 10))
    }
}

enum QRCode {
    private static let context = CIContext()

    static func image(_ text: String) -> UIImage? {
        let filter = CIFilter.qrCodeGenerator()
        filter.message = Data(text.utf8)
        filter.correctionLevel = "M"
        guard let output = filter.outputImage else { return nil }
        let scaled = output.transformed(by: CGAffineTransform(scaleX: 12, y: 12))
        guard let cgImage = context.createCGImage(scaled, from: scaled.extent) else { return nil }
        return UIImage(cgImage: cgImage)
    }
}

/// Fotos für den Server vorbereiten: verkleinert als JPEG-Data-URL.
enum PhotoEncoder {
    /// Profilbild: Mitte quadratisch ausschneiden, 320 Pixel.
    static func square(_ image: UIImage, side: CGFloat = 320) -> String? {
        guard image.size.width > 0, image.size.height > 0 else { return nil }
        let scale = max(side / image.size.width, side / image.size.height)
        let drawn = CGSize(width: image.size.width * scale, height: image.size.height * scale)
        let origin = CGPoint(x: (side - drawn.width) / 2, y: (side - drawn.height) / 2)
        let data = render(CGSize(width: side, height: side), quality: 0.85) {
            image.draw(in: CGRect(origin: origin, size: drawn))
        }
        return dataURL(data)
    }

    /// Foto einer Challenge: längste Kante höchstens 1600 Pixel, höchstens `maxChars` Zeichen.
    static func fitted(_ image: UIImage, longest: CGFloat = 1600, maxChars: Int = 2_000_000) -> String? {
        guard image.size.width > 0, image.size.height > 0 else { return nil }
        var edge = longest
        for quality in [0.82, 0.7, 0.55, 0.4] {
            let scale = min(1, edge / max(image.size.width, image.size.height))
            let size = CGSize(width: (image.size.width * scale).rounded(), height: (image.size.height * scale).rounded())
            let data = render(size, quality: quality) {
                image.draw(in: CGRect(origin: .zero, size: size))
            }
            let url = dataURL(data)
            if url.count <= maxChars { return url }
            edge *= 0.85
        }
        return nil
    }

    private static func render(_ size: CGSize, quality: Double, draw: @escaping () -> Void) -> Data {
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        return UIGraphicsImageRenderer(size: size, format: format).jpegData(withCompressionQuality: CGFloat(quality)) { context in
            UIColor.white.setFill()
            context.fill(CGRect(origin: .zero, size: size))
            draw()
        }
    }

    private static func dataURL(_ data: Data) -> String {
        "data:image/jpeg;base64," + data.base64EncodedString()
    }
}

/// Foto wählen: aufnehmen oder aus der Mediathek. `isPresented` öffnet die Auswahl.
struct PhotoPick: ViewModifier {
    @Binding var isPresented: Bool
    let onPick: (UIImage?) -> Void
    @State private var showLibrary = false
    @State private var showCamera = false
    @State private var item: PhotosPickerItem?

    func body(content: Content) -> some View {
        content
            .confirmationDialog("Foto wählen", isPresented: $isPresented, titleVisibility: .hidden) {
                if UIImagePickerController.isSourceTypeAvailable(.camera) {
                    Button("Foto aufnehmen") { showCamera = true }
                }
                Button("Aus der Mediathek wählen") { showLibrary = true }
                Button("Abbrechen", role: .cancel) {}
            }
            .photosPicker(isPresented: $showLibrary, selection: $item, matching: .images)
            .onChange(of: item) { _, picked in
                guard let picked else { return }
                item = nil
                Task {
                    let data = try? await picked.loadTransferable(type: Data.self)
                    onPick(data.flatMap { UIImage(data: $0) })
                }
            }
            .fullScreenCover(isPresented: $showCamera) {
                CameraPicker(onPick: onPick)
                    .ignoresSafeArea()
            }
    }
}

extension View {
    /// Auswahl „Foto aufnehmen / Aus der Mediathek“. `onPick` bekommt nil, wenn sich das Bild nicht öffnen lässt.
    func photoPick(isPresented: Binding<Bool>, onPick: @escaping (UIImage?) -> Void) -> some View {
        modifier(PhotoPick(isPresented: isPresented, onPick: onPick))
    }
}

/// Kamera des Geräts (UIKit), für „Foto aufnehmen“.
struct CameraPicker: UIViewControllerRepresentable {
    let onPick: (UIImage?) -> Void
    @Environment(\.dismiss) private var dismiss

    func makeUIViewController(context: Context) -> UIImagePickerController {
        let picker = UIImagePickerController()
        picker.sourceType = .camera
        picker.delegate = context.coordinator
        return picker
    }

    func updateUIViewController(_ controller: UIImagePickerController, context: Context) {}

    func makeCoordinator() -> Coordinator {
        Coordinator(onPick: onPick, close: { dismiss() })
    }

    final class Coordinator: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
        private let onPick: (UIImage?) -> Void
        private let close: () -> Void

        init(onPick: @escaping (UIImage?) -> Void, close: @escaping () -> Void) {
            self.onPick = onPick
            self.close = close
        }

        func imagePickerController(_ picker: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
            onPick(info[.originalImage] as? UIImage)
            close()
        }

        func imagePickerControllerDidCancel(_ picker: UIImagePickerController) {
            close()
        }
    }
}

/// Bildschirm wach halten, solange ein Code gezeigt wird. Mit `bright` wird er
/// dabei ganz hell, damit der Scanner an der Kasse den Code sicher liest; beim
/// Verlassen der Seite oder der App kommt die vorige Helligkeit zurück.
struct KeepAwake: ViewModifier {
    var bright = false
    @Environment(\.scenePhase) private var scenePhase
    @State private var before: CGFloat?

    func body(content: Content) -> some View {
        content
            .onAppear {
                UIApplication.shared.isIdleTimerDisabled = true
                raise()
            }
            .onDisappear {
                UIApplication.shared.isIdleTimerDisabled = false
                restore()
            }
            .onChange(of: scenePhase) { _, phase in
                if phase == .active {
                    raise()
                } else {
                    restore()
                }
            }
    }

    private var screen: UIScreen? {
        UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.screen }.first
    }

    private func raise() {
        guard bright, before == nil, let screen else { return }
        before = screen.brightness
        screen.brightness = 1
    }

    private func restore() {
        guard let before, let screen else { return }
        screen.brightness = before
        self.before = nil
    }
}

extension View {
    func keepAwake(bright: Bool = false) -> some View {
        modifier(KeepAwake(bright: bright))
    }
}

/// Kurze spürbare Rückmeldung des Geräts (Haptik): beim Freischalten eines
/// Awards, nach einer Stimme, beim Schalten eines Skills und wenn die Kasse
/// einen Gutschein einlöst. iOS lässt sie aus, wenn das Gerät sie abgeschaltet hat.
enum Haptics {
    static func success() {
        Task { @MainActor in
            UINotificationFeedbackGenerator().notificationOccurred(.success)
        }
    }

    static func failure() {
        Task { @MainActor in
            UINotificationFeedbackGenerator().notificationOccurred(.error)
        }
    }

    static func tap() {
        Task { @MainActor in
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
        }
    }
}
