import SwiftUI
import SafariServices

/// Abos buchen: Der Shop läuft bei anny. Die App erklärt den Stand des eigenen
/// Abos und öffnet den Shop in der App (Safari-Ansicht), Buchen und Bezahlen
/// bleiben komplett bei anny.
struct AboShopView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette
    @State private var showShop = false

    var body: some View {
        Screen {
            Text("Abos")
                .displayStyle(40, heavy: true)
                .foregroundStyle(palette.text)
            if let abo = model.home?.abo {
                Text(abo.shopIntro)
                    .font(.system(size: 15))
                    .foregroundStyle(palette.soft)
            }
            Button {
                showShop = true
            } label: {
                Label("Abo-Shop öffnen", systemImage: "cart.fill")
            }
            .buttonStyle(.appAccent)
            Text("Buchung und Bezahlung laufen über anny. Nach der Buchung zeigt dir die App dein neues Abo, sobald es bei uns angekommen ist.")
                .font(.system(size: 12))
                .foregroundStyle(palette.muted)
        }
        .navigationTitle("Abos")
        .navigationBarTitleDisplayMode(.inline)
        .sheet(isPresented: $showShop, onDismiss: {
            // Nach dem Shop nachsehen, ob das neue Abo schon angekommen ist.
            Task { await model.refreshHome(force: true) }
        }) {
            SafariView(url: AppConfig.aboShopURL)
                .ignoresSafeArea()
        }
    }
}

/// Webseite in der App (SFSafariViewController), mit den Farben der Marke.
struct SafariView: UIViewControllerRepresentable {
    let url: URL

    func makeUIViewController(context: Context) -> SFSafariViewController {
        let controller = SFSafariViewController(url: url)
        controller.preferredControlTintColor = UIColor(red: 0.984, green: 0.749, blue: 0.141, alpha: 1)
        controller.preferredBarTintColor = UIColor(red: 0.043, green: 0.071, blue: 0.078, alpha: 1)
        controller.dismissButtonStyle = .close
        return controller
    }

    func updateUIViewController(_ controller: SFSafariViewController, context: Context) {}
}
