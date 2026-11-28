import SwiftUI

@main
struct UnlearnApp: App {
    var body: some Scene {
        WindowGroup {
            ZStack {
                Color(red: 250.0 / 255.0, green: 246.0 / 255.0, blue: 240.0 / 255.0)
                    .ignoresSafeArea()
                UnlearnWebShell()
                    .ignoresSafeArea()
            }
            .preferredColorScheme(.light)
        }
    }
}
